import { describe, expect, test } from 'bun:test'
import { TRPCError } from '@trpc/server'
import { asAdmin, asAnon } from '../../test/callers'
import { appRouter } from '../router'
import { prisma } from '../prisma'
import { contextFor } from '../trpc'

async function drawn(prompt: string): Promise<string> {
  const { api } = await asAnon()
  const { id } = await api.comics.create({ prompt, model: 'sonnet' })
  for (let i = 0; i < 200; i++) {
    const c = await api.comics.get({ id })
    if (c?.status === 'done') return id
    await new Promise((r) => setTimeout(r, 25))
  }
  throw new Error('never drew')
}

async function forbidden(p: Promise<unknown>): Promise<boolean> {
  return p.then(
    () => false,
    (e: unknown) => e instanceof TRPCError && e.code === 'FORBIDDEN',
  )
}

describe('admin.overview', () => {
  test('anyone without the token, or with a wrong one, is refused', async () => {
    const anon = await asAnon()
    expect(await forbidden(anon.api.admin.overview())).toBe(true)
    const wrong = appRouter.createCaller(contextFor({ ip: '10.66.0.1', adminToken: 'guess' }))
    expect(await forbidden(wrong.admin.overview())).toBe(true)
  })

  test('shows the fund, spend by step, and what was refused', async () => {
    const { api } = await asAnon()
    const { id } = await api.comics.create({ prompt: 'reject this for the admin', model: 'sonnet' })
    for (let i = 0; i < 200 && (await api.comics.get({ id }))?.status !== 'rejected'; i++) await new Promise((r) => setTimeout(r, 25))
    const o = await (await asAdmin()).api.admin.overview()
    expect(o.fund.budgetUsd).toBe(50)
    expect(o.spend.find((s) => s.step === 'check' && s.model === 'haiku')?.calls).toBeGreaterThan(0)
    expect(o.rejected.find((r) => r.id === id)?.error).toBe('That one looks like an ad.')
    expect(o.limits.perHour).toBeGreaterThan(0)
  })
})

describe('admin.setOpen', () => {
  test('pauses and reopens the generator', async () => {
    const admin = await asAdmin()
    expect(await forbidden((await asAnon()).api.admin.setOpen({ open: false }))).toBe(true)
    try {
      expect(await admin.api.admin.setOpen({ open: false })).toEqual({ open: false })
      expect((await (await asAnon()).api.comics.fund()).open).toBe(false)
    } finally {
      await admin.api.admin.setOpen({ open: true })
    }
    expect((await (await asAnon()).api.comics.fund()).open).toBe(true)
  })
})

describe('admin.setBudget', () => {
  test('changes the fund without a deploy', async () => {
    const admin = await asAdmin()
    expect(await forbidden((await asAnon()).api.admin.setBudget({ usd: 1000 }))).toBe(true)
    try {
      await admin.api.admin.setBudget({ usd: 75 })
      expect((await (await asAnon()).api.comics.fund()).budgetUsd).toBe(75)
    } finally {
      await admin.api.admin.setBudget({ usd: 50 })
    }
  })
})

describe('admin.hide', () => {
  test('takes a comic down', async () => {
    const id = await drawn('hide this one')
    expect(await forbidden((await asAnon()).api.admin.hide({ id }))).toBe(true)
    await (await asAdmin()).api.admin.hide({ id, reason: 'off topic' })
    const row = await prisma.comic.findUniqueOrThrow({ where: { id } })
    expect(row.visible).toBe(false)
    expect(row.hiddenReason).toBe('admin:off topic')
    expect((await (await asAnon()).api.comics.get({ id }))?.status).toBe('removed')
  })
})

describe('admin.keep', () => {
  test('puts a reported comic back, and reports no longer take it down', async () => {
    const id = await drawn('keep this one')
    for (let i = 0; i < 3; i++) await (await asAnon()).api.comics.report({ id })
    expect((await prisma.comic.findUniqueOrThrow({ where: { id } })).visible).toBe(false)
    expect(await forbidden((await asAnon()).api.admin.keep({ id }))).toBe(true)
    expect(await (await asAdmin()).api.admin.keep({ id })).toEqual({ visible: true })
    for (let i = 0; i < 3; i++) await (await asAnon()).api.comics.report({ id })
    expect((await prisma.comic.findUniqueOrThrow({ where: { id } })).visible).toBe(true)
  })
})

describe('admin.feature', () => {
  test('marks a comic featured', async () => {
    const id = await drawn('feature this one')
    expect(await forbidden((await asAnon()).api.admin.feature({ id, featured: true }))).toBe(true)
    await (await asAdmin()).api.admin.feature({ id, featured: true })
    expect((await prisma.comic.findUniqueOrThrow({ where: { id } })).featured).toBe(true)
  })
})
