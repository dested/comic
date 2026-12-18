// The fund: what the generator may spend (budgetUsd), whether it takes new comics (open), what it has spent (the
// Spend ledger), and what in-flight comics are holding. Settings live in the setting table so /admin changes them
// without a deploy; until then they come from env.

import { z } from 'zod'
import { env } from '../env'
import { prisma } from '../prisma'
import { fundAllows, RESERVE_USD, type ModelKey, type Usage } from './rules'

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

export type Fund = { budgetUsd: number; spentUsd: number; reservedUsd: number; open: boolean; leftUsd: number }

export async function fund(): Promise<Fund> {
  const [budgetUsd, open, sum] = await Promise.all([
    setting('budgetUsd', z.number().min(0), env.BUDGET_USD),
    setting('open', z.boolean(), true),
    prisma.spend.aggregate({ _sum: { usd: true } }),
  ])
  const spentUsd = sum._sum.usd ?? 0
  const r = reservedUsd()
  return { budgetUsd, spentUsd, reservedUsd: r, open, leftUsd: Math.max(0, budgetUsd - spentUsd) }
}

export async function canAfford(model: 'opus' | 'sonnet'): Promise<boolean> {
  const f = await fund()
  return fundAllows({ open: f.open, budgetUsd: f.budgetUsd, spentUsd: f.spentUsd, reservedUsd: f.reservedUsd, model })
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
