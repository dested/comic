// The fund: what the generator may spend (budgetUsd), whether it takes new comics (open), what it has spent (the
// Spend ledger plus FUND_SPENT_BEFORE_USD), and what in-flight comics are holding. Settings live in the setting table
// so /admin changes them without a deploy; until then they come from env.
//
// The hard cap: before every paid call, hold() reserves the most that call can cost (maxCostUsd) and refuses it when
// spent + every held call + this one would pass the budget. A call's hold is released only after its real cost is in
// the ledger, so spending can't pass the budget however many comics draw at once.

import { z } from 'zod'
import { env } from '../env'
import { prisma } from '../prisma'
import { ModelError } from './models'
import { fundAllows, fundTotals, holdAllows, RESERVE_USD, type ModelKey, type Usage } from './rules'

const reserved = new Map<string, number>()

export function reserve(comicId: string, model: 'opus' | 'sonnet'): void {
  reserved.set(comicId, RESERVE_USD[model])
}
export function release(comicId: string): void {
  reserved.delete(comicId)
}
const reservedUsd = (): number => [...reserved.values()].reduce((a, b) => a + b, 0)

export async function setting<T>(key: string, schema: z.ZodType<T>, fallback: T): Promise<T> {
  const row = await prisma.setting.findUnique({ where: { key } })
  const parsed = row ? schema.safeParse(row.value) : null
  return parsed?.success ? parsed.data : fallback
}

export async function putSetting(key: string, value: string | number | boolean): Promise<void> {
  await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
}

let heldUsd = 0
let holdQueue: Promise<unknown> = Promise.resolve()

export type Fund = {
  budgetUsd: number
  /** The ledger plus what was spent before it began. */
  spentUsd: number
  spentBeforeUsd: number
  reservedUsd: number
  heldUsd: number
  open: boolean
  leftUsd: number
}

export async function fund(): Promise<Fund> {
  const [budgetUsd, open, sum] = await Promise.all([
    setting('budgetUsd', z.number().min(0), env.BUDGET_USD),
    setting('open', z.boolean(), true),
    prisma.spend.aggregate({ _sum: { usd: true } }),
  ])
  const spentBeforeUsd = env.FUND_SPENT_BEFORE_USD
  const { spentUsd, leftUsd } = fundTotals({ budgetUsd, spentBeforeUsd, ledgerUsd: sum._sum.usd ?? 0 })
  return { budgetUsd, spentUsd, spentBeforeUsd, reservedUsd: reservedUsd(), heldUsd, open, leftUsd }
}

/** Whether a new comic may start: room for its typical cost, and for its write call at the most it can cost. */
export async function canAfford(model: 'opus' | 'sonnet', writeMaxUsd: number): Promise<boolean> {
  const f = await fund()
  return fundAllows({ open: f.open, budgetUsd: f.budgetUsd, spentUsd: f.spentUsd, reservedUsd: f.reservedUsd, heldUsd: f.heldUsd, writeMaxUsd, model })
}

/**
 * Holds `usd` (the most a call can cost) against the fund, or throws when it doesn't fit. Holds are taken one at a
 * time, so two calls can't both read the same headroom. Returns the release: call it after the cost is recorded.
 */
export async function hold(usd: number): Promise<() => void> {
  const take = holdQueue.then(async () => {
    const f = await fund()
    if (!holdAllows({ budgetUsd: f.budgetUsd, spentUsd: f.spentUsd, heldUsd, usd })) throw new ModelError('The fund ran out while this one was drawing.')
    heldUsd += usd
  })
  holdQueue = take.catch(() => undefined)
  await take
  let released = false
  return () => {
    if (released) return
    released = true
    heldUsd -= usd
  }
}

export async function record(opts: { comicId: string | null; step: 'check' | 'write' | 'fix' | 'review'; model: ModelKey; usd: number; usage?: Usage }): Promise<void> {
  const u = opts.usage
  await prisma.spend.create({
    data: {
      comicId: opts.comicId,
      step: opts.step,
      model: opts.model,
      usd: opts.usd,
      inputTokens: u?.inputTokens ?? 0,
      outputTokens: u?.outputTokens ?? 0,
      cacheRead: u?.cacheRead ?? 0,
      cacheWrite: u?.cacheWrite ?? 0,
    },
  })
  if (opts.comicId) await prisma.comic.update({ where: { id: opts.comicId }, data: { costUsd: { increment: opts.usd } } })
}
