// /admin: the fund, the switch, and what the checks refused or visitors reported. Every procedure needs the
// x-admin-token header to match ADMIN_TOKEN.

import { z } from 'zod'
import { prisma } from '../prisma'
import { adminProcedure, router } from '../trpc'
import { fund, putSetting } from './fund'
import { generatorState, LIMITS } from './jobs'

const idInput = z.object({ id: z.string().min(4).max(24) })

export const adminRouter = router({
  overview: adminProcedure.query(async () => {
    const [f, state, byStatus, bySteps, rejected, reported, recent] = await Promise.all([
      fund(),
      generatorState(),
      prisma.comic.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.spend.groupBy({ by: ['step', 'model'], _sum: { usd: true }, _count: { _all: true } }),
      prisma.comic.findMany({ where: { status: 'rejected' }, orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, prompt: true, error: true, hiddenReason: true, createdAt: true } }),
      prisma.comic.findMany({ where: { reports: { gt: 0 } }, orderBy: { reports: 'desc' }, take: 50, select: { id: true, title: true, prompt: true, reports: true, visible: true, hiddenReason: true } }),
      prisma.comic.findMany({ where: { source: 'user' }, orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, title: true, prompt: true, status: true, model: true, costUsd: true, visible: true, createdAt: true } }),
    ])
    return {
      fund: { ...f, open: state.open, why: state.why },
      limits: LIMITS,
      statuses: byStatus.map((s) => ({ status: s.status, count: s._count._all })),
      spend: bySteps.map((s) => ({ step: s.step, model: s.model, calls: s._count._all, usd: s._sum.usd ?? 0 })),
      rejected,
      reported,
      recent,
    }
  }),

  /** Open or pause the generator (the gallery stays up either way). */
  setOpen: adminProcedure.input(z.object({ open: z.boolean() })).mutation(async ({ input }) => {
    await putSetting('open', input.open)
    return { open: input.open }
  }),

  /** The fund's total. Lower than what's spent closes the generator. */
  setBudget: adminProcedure.input(z.object({ usd: z.number().min(0).max(5000) })).mutation(async ({ input }) => {
    await putSetting('budgetUsd', input.usd)
    return { budgetUsd: input.usd }
  }),

  hide: adminProcedure.input(idInput.extend({ reason: z.string().trim().min(1).max(120).default('admin') })).mutation(async ({ input }) => {
    await prisma.comic.update({ where: { id: input.id }, data: { visible: false, hiddenReason: `admin:${input.reason}` } })
    return { visible: false }
  }),

  /** Put a comic back up and keep it up: reports no longer take it down. */
  keep: adminProcedure.input(idInput).mutation(async ({ input }) => {
    const row = await prisma.comic.findUniqueOrThrow({ where: { id: input.id }, select: { status: true } })
    const visible = row.status === 'done'
    await prisma.comic.update({ where: { id: input.id }, data: { visible, hiddenReason: 'kept' } })
    return { visible }
  }),

  feature: adminProcedure.input(idInput.extend({ featured: z.boolean() })).mutation(async ({ input }) => {
    await prisma.comic.update({ where: { id: input.id }, data: { featured: input.featured } })
    return { featured: input.featured }
  }),
})
