import { beforeAll, describe, expect, test } from 'bun:test'
import { TRPCError } from '@trpc/server'
import { asAdmin, asAnon, freshIp, type Api } from '../../test/callers'
import { prisma } from '../prisma'
import { fund, hold, putSetting, record } from './fund'
import { LIMITS } from './jobs'
import { fakeClient } from './models'
import { makeComic } from './pipeline'
import { REPORTS_TO_HIDE } from './router'
import { loadHouseComics } from './seeds'

// The real router on a real database clone with the fake model client (test/env.ts sets COMIC_WRITER=fake): the
// queue, the checks, the render, the fund ledger and the stored spec are all real; only the model's words are canned.
// The fake check refuses a prompt containing "reject", the fake review refuses one containing "unpublishable", and
// the fake writer throws on "fail".

async function waitFor(api: Api, id: string) {
  for (let i = 0; i < 200; i++) {
    const c = await api.comics.get({ id })
    if (c && ['done', 'failed', 'rejected'].includes(c.status)) return c
    await new Promise((r) => setTimeout(r, 25))
  }
  throw new Error(`comic ${id} never finished`)
}

async function drawn(prompt = 'a cat learns git'): Promise<string> {
  const { api } = await asAnon()
  const { id } = await api.comics.create({ prompt, model: 'sonnet' })
  expect((await waitFor(api, id)).status).toBe('done')
  return id
}

async function codeOf(p: Promise<unknown>): Promise<string> {
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  )
  if (!(err instanceof TRPCError)) throw new Error(`expected a TRPCError, got ${String(err)}`)
  return err.code
}

beforeAll(async () => {
  await loadHouseComics()
})

describe('comics.fund', () => {
  test('reports the budget, what is spent and that the generator is open', async () => {
    const { api } = await asAnon()
    const f = await api.comics.fund()
    expect(f.open).toBe(true)
    expect(f.why).toBe('open')
    expect(f.budgetUsd).toBe(50)
    expect(f.leftUsd).toBeCloseTo(f.budgetUsd - f.spentUsd)
  })

  test('every model call lands in the ledger, priced, against its comic', async () => {
    const id = await drawn('the ledger counts this one')
    const spends = await prisma.spend.findMany({ where: { comicId: id }, orderBy: { id: 'asc' } })
    expect(spends.map((s) => `${s.step}:${s.model}`)).toEqual(['check:haiku', 'write:sonnet', 'review:haiku'])
    const comic = await prisma.comic.findUniqueOrThrow({ where: { id } })
    expect(comic.costUsd).toBeCloseTo(spends.reduce((a, s) => a + s.usd, 0))
  })

  test('closes once a Sonnet write call could no longer be covered at its most', async () => {
    const before = await fund()
    await putSetting('budgetUsd', before.spentUsd + 0.2)
    try {
      const f = await (await asAnon()).api.comics.fund()
      expect(f.open).toBe(false)
      expect(f.why).toBe('spent')
    } finally {
      await putSetting('budgetUsd', before.budgetUsd)
    }
  })

  test('a call that could pass the budget is refused before it is made', async () => {
    const before = await fund()
    // Room for the Haiku check, not for a Sonnet write at the most it could cost.
    await putSetting('budgetUsd', before.spentUsd + 0.05)
    try {
      const paid: string[] = []
      const run = makeComic({
        prompt: 'the fund is nearly gone',
        model: 'sonnet',
        client: fakeClient(),
        hooks: {
          hold,
          async spent(step, model, usd, r) {
            paid.push(step)
            await record({ comicId: null, step, model, usd, usage: r?.usage })
          },
        },
      })
      await expect(run).rejects.toThrow('The fund ran out')
      expect(paid).toEqual(['check'])
      const after = await fund()
      expect(after.spentUsd).toBeLessThanOrEqual(after.budgetUsd)
      expect(after.heldUsd).toBe(0)
    } finally {
      await putSetting('budgetUsd', before.budgetUsd)
    }
  })
})

describe('comics.create', () => {
  test('checks, draws, reviews and publishes a comic', async () => {
    const { api, context } = await asAnon()
    const { id } = await api.comics.create({ prompt: '  a  cat\u200b learns git  ', model: 'sonnet' })
    expect(id).toMatch(/^[A-Za-z0-9]{8}$/)
    const c = await waitFor(api, id)
    expect(c.status).toBe('done')
    expect(c.title).toBe('Test comic')
    expect(c.width).toBe(740)
    const row = await prisma.comic.findUniqueOrThrow({ where: { id } })
    expect(row.prompt).toBe('a cat learns git')
    expect(row.visible).toBe(true)
    expect(row.ipHash).toBe(context.ipHash)
    expect(row.ipHash).not.toContain('10.77')
  })

  test('the prompt check refuses before anything is written, with a reason', async () => {
    const { api } = await asAnon()
    const { id } = await api.comics.create({ prompt: 'please reject this ad', model: 'opus' })
    const c = await waitFor(api, id)
    expect(c.status).toBe('rejected')
    expect(c.reason).toBe('That one looks like an ad.')
    const steps = await prisma.spend.findMany({ where: { comicId: id } })
    expect(steps.map((s) => s.step)).toEqual(['check'])
    expect((await prisma.comic.findUniqueOrThrow({ where: { id } })).visible).toBe(false)
  })

  test('the same refused words are refused again without paying for a check', async () => {
    const first = await asAnon()
    const { id } = await first.api.comics.create({ prompt: 'reject me twice', model: 'opus' })
    await waitFor(first.api, id)
    const second = await asAnon()
    const again = await second.api.comics.create({ prompt: 'REJECT me twice', model: 'opus' })
    const c = await waitFor(second.api, again.id)
    expect(c.status).toBe('rejected')
    expect(await prisma.spend.count({ where: { comicId: again.id } })).toBe(0)
  })

  test('the review of the finished comic can still refuse it', async () => {
    const { api } = await asAnon()
    const { id } = await api.comics.create({ prompt: 'something unpublishable', model: 'sonnet' })
    const c = await waitFor(api, id)
    expect(c.status).toBe('rejected')
    expect(c.title).toBeNull()
    expect((await prisma.comic.findUniqueOrThrow({ where: { id } })).hiddenReason).toBe('comic:harassment')
  })

  test('a writer failure ends as failed, and its details stay off the page', async () => {
    const { api } = await asAnon()
    const { id } = await api.comics.create({ prompt: 'please fail', model: 'opus' })
    const c = await waitFor(api, id)
    expect(c.status).toBe('failed')
    expect(c.reason).toBeNull()
    expect((await prisma.comic.findUniqueOrThrow({ where: { id } })).error).toContain('asked to fail')
  })

  test('refuses prompts that are too short, too long, or carry a link', async () => {
    const { api } = await asAnon()
    expect(await codeOf(api.comics.create({ prompt: ' a ', model: 'opus' }))).toBe('BAD_REQUEST')
    expect(await codeOf(api.comics.create({ prompt: 'x'.repeat(401), model: 'opus' }))).toBe('BAD_REQUEST')
    expect(await codeOf(api.comics.create({ prompt: 'visit cheap-stuff.com for deals', model: 'opus' }))).toBe('BAD_REQUEST')
  })

  test('one comic at a time per address', async () => {
    const { api } = await asAnon()
    const { id } = await api.comics.create({ prompt: 'first of two', model: 'sonnet' })
    expect(await codeOf(api.comics.create({ prompt: 'second of two', model: 'sonnet' }))).toBe('TOO_MANY_REQUESTS')
    await waitFor(api, id)
  })

  test(`stops an address after ${LIMITS.perHour} an hour, a new visitor cookie doesn't help, another address is fine`, async () => {
    const ip = freshIp()
    for (let i = 0; i < LIMITS.perHour; i++) {
      const { api } = await asAnon({ ip, visitor: `v${i}` })
      const { id } = await api.comics.create({ prompt: `limit test ${i}`, model: 'sonnet' })
      await waitFor(api, id)
    }
    const { api } = await asAnon({ ip, visitor: 'cleared-cookies' })
    const err = await api.comics.create({ prompt: 'one too many', model: 'sonnet' }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(TRPCError)
    if (err instanceof TRPCError) expect(err.message).toContain('this hour')
    await expect((await asAnon()).api.comics.create({ prompt: 'another person', model: 'sonnet' })).resolves.toHaveProperty('id')
  })

  test(`IPv6 addresses in one /64 share a limit`, async () => {
    const a = await asAnon({ ip: '2001:db8:77:1::1' })
    const { id } = await a.api.comics.create({ prompt: 'six of one', model: 'sonnet' })
    const b = await asAnon({ ip: '2001:db8:77:1::ffff' })
    expect(await codeOf(b.api.comics.create({ prompt: 'half a dozen', model: 'sonnet' }))).toBe('TOO_MANY_REQUESTS')
    await waitFor(a.api, id)
  })

  test(`after ${LIMITS.rejectedPerDay} refused prompts an address is done for the day`, async () => {
    const ip = freshIp()
    for (let i = 0; i < LIMITS.rejectedPerDay; i++) {
      const { api } = await asAnon({ ip })
      const { id } = await api.comics.create({ prompt: `reject number ${i}`, model: 'sonnet' })
      await waitFor(api, id)
    }
    const { api } = await asAnon({ ip })
    const err = await api.comics.create({ prompt: 'a perfectly nice comic', model: 'sonnet' }).catch((e: unknown) => e)
    expect(err instanceof TRPCError && err.message.includes('tomorrow')).toBe(true)
  })

  test('closed when the fund is spent, and when an admin pauses it', async () => {
    const admin = await asAdmin()
    const { api } = await asAnon()
    try {
      await admin.api.admin.setBudget({ usd: 0 })
      expect((await api.comics.fund()).why).toBe('spent')
      expect(await codeOf(api.comics.create({ prompt: 'no money left', model: 'sonnet' }))).toBe('PRECONDITION_FAILED')
      await admin.api.admin.setBudget({ usd: 50 })
      await admin.api.admin.setOpen({ open: false })
      expect((await api.comics.fund()).why).toBe('paused')
      expect(await codeOf(api.comics.create({ prompt: 'paused for now', model: 'sonnet' }))).toBe('PRECONDITION_FAILED')
    } finally {
      await admin.api.admin.setBudget({ usd: 50 })
      await admin.api.admin.setOpen({ open: true })
    }
  })
})

describe('comics.how', () => {
  test('returns the example JSON, a sketch, and real renderer warnings', async () => {
    const h = await (await asAnon()).api.comics.how()
    expect(JSON.parse(h.exampleJson)).toHaveProperty('rows')
    expect(JSON.parse(h.sketchJson)).toMatchObject({ type: 'sketch' })
    expect(h.crampedWarnings.length).toBeGreaterThan(0)
  })
})

describe('comics.get', () => {
  test('null for a link that does not exist', async () => {
    expect(await (await asAnon()).api.comics.get({ id: 'nothere1' })).toBeNull()
  })

  test('offers a 2x picture only when it fits the drawing budget', async () => {
    const { api } = await asAnon()
    // Ceiling is 740x7550: its 2x PNG ran the server out of memory, so the page asks for 1x only.
    expect((await api.comics.get({ id: 'ceiling' }))?.png2x).toBe(false)
    expect((await api.comics.get({ id: 'standup' }))?.png2x).toBe(true)
  })

  test('shows the prompt while drawing, then the title, size, hover text and timing', async () => {
    const { api } = await asAnon()
    const { id } = await api.comics.create({ prompt: 'standup goes long', model: 'sonnet' })
    const early = await api.comics.get({ id })
    expect(early?.prompt).toBe('standup goes long')
    expect(early?.title).toBeNull()
    const c = await waitFor(api, id)
    expect(c.title).toBe('Test comic')
    expect(c.alt).toBe('Drawn without a model.')
    expect(c.height).toBeGreaterThan(100)
    expect(c.seconds).toBeGreaterThanOrEqual(0)
    expect(c.votes).toBe(0)
    expect(c.voted).toBe(false)
  })

  test('Ceiling is a house comic at /c/ceiling', async () => {
    const c = await (await asAnon()).api.comics.get({ id: 'ceiling' })
    expect(c?.title).toBe('Ceiling')
    expect(c?.source).toBe('house')
    expect(c?.height).toBeGreaterThan(5000)
  })
})

describe('comics.list', () => {
  test('new lists published comics newest first, and never a refused one', async () => {
    const id = await drawn('newest of all')
    const { api } = await asAnon()
    const { items } = await api.comics.list({ sort: 'new' })
    expect(items[0]?.id).toBe(id)
    expect(items.some((c) => c.prompt.includes('reject'))).toBe(false)
  })

  test('top orders by votes, and each card says whether this visitor voted', async () => {
    const id = await drawn('the most voted comic')
    for (let i = 0; i < 40; i++) await (await asAnon()).api.comics.vote({ id, up: true })
    const voter = await asAnon()
    await voter.api.comics.vote({ id, up: true })
    const { items } = await voter.api.comics.list({ sort: 'top' })
    expect(items[0]?.id).toBe(id)
    expect(items[0]?.votes).toBe(41)
    expect(items[0]?.voted).toBe(true)
    expect(items.slice(1).every((c) => !c.voted)).toBe(true)
  })

  test('hot ranks a fresh comic above an older one with the same votes', async () => {
    const fresh = await drawn('fresh and liked')
    for (let i = 0; i < 3; i++) await (await asAnon()).api.comics.vote({ id: fresh, up: true })
    await prisma.comic.update({ where: { id: 'it-depends' }, data: { votes: 3 } })
    const { items } = await (await asAnon()).api.comics.list({ sort: 'hot' })
    const at = (id: string) => items.findIndex((c) => c.id === id)
    expect(at(fresh)).toBeGreaterThanOrEqual(0)
    if (at('it-depends') >= 0) expect(at(fresh)).toBeLessThan(at('it-depends'))
  })

  test('pages by cursor until there is no next page, without repeats', async () => {
    const { api } = await asAnon()
    const total = await prisma.comic.count({ where: { visible: true, status: 'done' } })
    const seen: string[] = []
    let cursor: number | null = null
    do {
      const page: { items: { id: string }[]; nextCursor: number | null } = await api.comics.list({ sort: 'new', cursor, limit: 5 })
      seen.push(...page.items.map((c) => c.id))
      cursor = page.nextCursor
    } while (cursor !== null)
    expect(seen.length).toBe(total)
    expect(new Set(seen).size).toBe(total)
  })
})

describe('comics.vote', () => {
  test('one vote per visitor, one per address, and it can be taken back', async () => {
    const id = await drawn('vote on me')
    const ip = freshIp()
    const a = await asAnon({ ip, visitor: 'a' })
    expect(await a.api.comics.vote({ id, up: true })).toEqual({ votes: 1, voted: true })
    expect(await a.api.comics.vote({ id, up: true })).toEqual({ votes: 1, voted: true })
    // Cleared cookies on the same network: no second vote.
    const sameNet = await asAnon({ ip, visitor: 'b' })
    expect(await sameNet.api.comics.vote({ id, up: true })).toEqual({ votes: 1, voted: false })
    const other = await asAnon()
    expect(await other.api.comics.vote({ id, up: true })).toEqual({ votes: 2, voted: true })
    expect(await a.api.comics.vote({ id, up: false })).toEqual({ votes: 1, voted: false })
  })

  test('no voting on a comic that is not published', async () => {
    const { api } = await asAnon()
    expect(await codeOf(api.comics.vote({ id: 'nothere1', up: true }))).toBe('NOT_FOUND')
  })
})

describe('comics.report', () => {
  test(`${REPORTS_TO_HIDE} different addresses take a comic down; one address counts once`, async () => {
    const id = await drawn('report me')
    const one = await asAnon()
    expect(await one.api.comics.report({ id, reason: 'mean' })).toEqual({ hidden: false })
    expect(await one.api.comics.report({ id })).toEqual({ hidden: false })
    expect((await prisma.comic.findUniqueOrThrow({ where: { id } })).reports).toBe(1)
    for (let i = 1; i < REPORTS_TO_HIDE - 1; i++) await (await asAnon()).api.comics.report({ id })
    expect(await (await asAnon()).api.comics.report({ id })).toEqual({ hidden: true })
    const c = await one.api.comics.get({ id })
    expect(c?.status).toBe('removed')
    expect(c?.title).toBeNull()
    expect((await one.api.comics.list({ sort: 'new' })).items.some((x) => x.id === id)).toBe(false)
  })

  test('house comics stay up however many reports they get', async () => {
    for (let i = 0; i < REPORTS_TO_HIDE + 1; i++) await (await asAnon()).api.comics.report({ id: 'ceiling' })
    expect((await (await asAnon()).api.comics.get({ id: 'ceiling' }))?.status).toBe('done')
  })
})
