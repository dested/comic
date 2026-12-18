import { describe, expect, test } from 'bun:test'
import { TRPCError } from '@trpc/server'
import { appRouter } from '../router'
import { prisma } from '../prisma'
import { contextFor } from '../trpc'

// The real router on a real database clone, with the fake writer (test/env.ts sets COMIC_WRITER=fake), so the
// queue, the render check and the stored spec are all real; only the model is canned.

let ipSeq = 0
/** A caller from its own address, so one test's rate limit never touches another's. */
const caller = () => appRouter.createCaller(contextFor(`10.9.0.${++ipSeq}`))

async function waitFor(id: string) {
  const api = caller()
  for (let i = 0; i < 100; i++) {
    const c = await api.comics.get({ id })
    if (c && (c.status === 'done' || c.status === 'failed')) return c
    await new Promise((r) => setTimeout(r, 50))
  }
  throw new Error(`comic ${id} never finished`)
}

describe('comics.ceiling', () => {
  test("returns the comic's title, hover text and drawn size", async () => {
    const c = await caller().comics.ceiling()
    expect(c.title).toBe('Ceiling')
    expect(c.alt.length).toBeGreaterThan(10)
    expect(c.width).toBe(740)
    expect(c.height).toBeGreaterThan(5000)
  })
})

describe('comics.create', () => {
  test('queues a comic, draws it and stores the spec', async () => {
    const { id } = await caller().comics.create({ prompt: 'a cat learns git', model: 'sonnet' })
    expect(id).toMatch(/^[A-Za-z0-9]{8}$/)
    const c = await waitFor(id)
    expect(c.status).toBe('done')
    expect(c.title).toBe('Test comic')
    const row = await prisma.comic.findUniqueOrThrow({ where: { id } })
    expect(row.prompt).toBe('a cat learns git')
    expect(row.model).toBe('sonnet')
    expect(row.spec).toMatchObject({ title: 'Test comic' })
    expect(row.warnings).toEqual([])
  })

  test('a writer failure ends as failed with the reason', async () => {
    const { id } = await caller().comics.create({ prompt: 'please fail', model: 'opus' })
    const c = await waitFor(id)
    expect(c.status).toBe('failed')
    expect(c.error).toContain('asked to fail')
  })

  test('rejects a prompt that is too short or too long', async () => {
    await expect(caller().comics.create({ prompt: ' a ', model: 'opus' })).rejects.toThrow()
    await expect(caller().comics.create({ prompt: 'x'.repeat(601), model: 'opus' })).rejects.toThrow()
  })

  test('stops one address after 12 in an hour, and says when to come back', async () => {
    const api = caller()
    for (let i = 0; i < 12; i++) await api.comics.create({ prompt: `limit test ${i}`, model: 'sonnet' })
    const err = await api.comics.create({ prompt: 'one too many', model: 'sonnet' }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(TRPCError)
    if (err instanceof TRPCError) {
      expect(err.code).toBe('TOO_MANY_REQUESTS')
      expect(err.message).toMatch(/frees up in \d+ min/)
    }
    // Someone else is unaffected.
    await expect(caller().comics.create({ prompt: 'another person', model: 'sonnet' })).resolves.toHaveProperty('id')
  })
})

describe('comics.get', () => {
  test('null for a link that does not exist', async () => {
    expect(await caller().comics.get({ id: 'nothere1' })).toBeNull()
  })

  test('shows the prompt while it is drawing, and the title once done', async () => {
    const { id } = await caller().comics.create({ prompt: 'standup goes long', model: 'sonnet' })
    const first = await caller().comics.get({ id })
    expect(first?.prompt).toBe('standup goes long')
    const done = await waitFor(id)
    expect(done.title).toBe('Test comic')
    expect(done.alt).toBe('Drawn without a model.')
    expect(done.seconds).not.toBeNull()
  })
})
