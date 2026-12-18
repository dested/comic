// The comic queue: who may ask for a comic right now (limits, the fund), the in-process queue, and the run that
// takes a row from queued to done, failed or rejected (pipeline.ts does the model work).

import { randomBytes } from 'node:crypto'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'
import { env, hasEnv } from '../env'
import { log } from '../logger'
import { prisma } from '../prisma'
import { canAfford, fund, record, release, reserve, setting } from './fund'
import { modelClient, ModelError, type ModelClient } from './models'
import { makeComic } from './pipeline'

export const LIMITS = {
  perHour: 4,
  perDay: 12,
  rejectedPerDay: 3,
  waiting: 40,
  concurrency: env.COMIC_WRITER === 'anthropic' ? 4 : 2,
} as const

export const IN_FLIGHT = ['queued', 'checking', 'drawing', 'reviewing'] as const

const queue: string[] = []
let running = 0
let client: ModelClient | null = null

export const newId = (): string => randomBytes(6).toString('base64url').replace(/[-_]/g, 'x').slice(0, 8)

/** Whether a writer is set up at all: the deployed site needs its key (and to be a deploy). */
export function writerReady(): boolean {
  if (env.COMIC_WRITER !== 'anthropic') return true
  return hasEnv('ANTHROPIC_API_KEY') && Boolean(env.DRYDOCK_COMMIT)
}

export type GeneratorState = { open: boolean; why: 'open' | 'not-ready' | 'paused' | 'spent' }

/** Whether the generator takes new comics: a writer, the admin switch, and money left. */
export async function generatorState(): Promise<GeneratorState> {
  if (!writerReady()) return { open: false, why: 'not-ready' }
  if (!(await setting('open', z.boolean(), true))) return { open: false, why: 'paused' }
  if (!(await canAfford('sonnet'))) return { open: false, why: 'spent' }
  return { open: true, why: 'open' }
}

const busy = (message: string): TRPCError => new TRPCError({ code: 'TOO_MANY_REQUESTS', message })

/** Throws, with a message a person can act on, when this address may not start a comic now. */
async function admit(ipHash: string, model: 'opus' | 'sonnet'): Promise<void> {
  const state = await generatorState()
  if (state.why === 'not-ready' || state.why === 'paused') {
    throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'The generator is paused right now. The gallery is still open.' })
  }
  if (!state.open) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'The fund is spent. Thanks for drawing! The gallery stays open.' })
  if (!(await canAfford(model))) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'The fund is nearly spent: Sonnet can still draw one.' })
  const hourAgo = new Date(Date.now() - 3_600_000)
  const dayAgo = new Date(Date.now() - 86_400_000)
  const [inFlight, lastHour, lastDay, rejected] = await Promise.all([
    prisma.comic.count({ where: { ipHash, status: { in: [...IN_FLIGHT] } } }),
    prisma.comic.count({ where: { ipHash, createdAt: { gte: hourAgo } } }),
    prisma.comic.count({ where: { ipHash, createdAt: { gte: dayAgo } } }),
    prisma.comic.count({ where: { ipHash, status: 'rejected', createdAt: { gte: dayAgo } } }),
  ])
  if (inFlight > 0) throw busy('Your last comic is still drawing. One at a time.')
  if (rejected >= LIMITS.rejectedPerDay) throw busy('That’s a few prompts we wouldn’t draw today. Come back tomorrow.')
  if (lastDay >= LIMITS.perDay) throw busy(`That’s ${LIMITS.perDay} comics today, the most one person gets. Come back tomorrow.`)
  if (lastHour >= LIMITS.perHour) throw busy(`That’s ${LIMITS.perHour} comics this hour. Try again in a bit.`)
  if (queue.length >= LIMITS.waiting) throw busy('Lots of people are drawing right now. Try again in a minute.')
}

export async function createComic(opts: { prompt: string; model: 'opus' | 'sonnet'; ipHash: string }): Promise<string> {
  await admit(opts.ipHash, opts.model)
  const id = newId()
  // The same words were refused before: refuse again without paying for a check.
  const before = await prisma.comic.findFirst({
    where: { prompt: { equals: opts.prompt, mode: 'insensitive' }, status: 'rejected', hiddenReason: { startsWith: 'prompt:' } },
    select: { error: true, hiddenReason: true },
  })
  if (before) {
    await prisma.comic.create({ data: { id, prompt: opts.prompt, model: opts.model, ipHash: opts.ipHash, status: 'rejected', error: before.error, hiddenReason: before.hiddenReason } })
    return id
  }
  await prisma.comic.create({ data: { id, prompt: opts.prompt, model: opts.model, ipHash: opts.ipHash, status: 'queued' } })
  reserve(id, opts.model)
  queue.push(id)
  pump()
  return id
}

/** Where a queued comic stands: 1 = next. */
export function queuePosition(id: string): number | null {
  const i = queue.indexOf(id)
  return i < 0 ? null : i + 1
}

function pump(): void {
  while (running < LIMITS.concurrency && queue.length) {
    const id = queue.shift()
    if (!id) break
    running += 1
    void run(id).finally(() => {
      running -= 1
      release(id)
      pump()
    })
  }
}

async function run(id: string): Promise<void> {
  const row = await prisma.comic.findUnique({ where: { id } })
  if (!row) return
  const model = row.model === 'opus' ? 'opus' : 'sonnet'
  const started = Date.now()
  try {
    client ??= modelClient()
    const outcome = await makeComic({
      prompt: row.prompt,
      model,
      client,
      hooks: {
        spent: (step, m, usd, result) => record({ comicId: id, step, model: m, usd, usage: result?.usage }),
        async mayContinue() {
          const f = await fund()
          if (f.spentUsd >= f.budgetUsd) throw new ModelError('The fund ran out while this one was drawing.')
        },
        async status(status) {
          await prisma.comic.update({ where: { id }, data: { status } })
        },
      },
    })
    const ms = Date.now() - started
    if (outcome.kind === 'rejected') {
      await prisma.comic.update({
        where: { id },
        data: { status: 'rejected', error: outcome.verdict.reason, hiddenReason: `${outcome.stage}:${outcome.verdict.category}`, spec: outcome.spec, ms },
      })
      log.warn(`[comic] ${id} rejected at the ${outcome.stage} (${outcome.verdict.category}): ${outcome.verdict.reason}`)
      return
    }
    await prisma.comic.update({
      where: { id },
      data: { status: 'done', visible: true, title: outcome.spec.title, spec: outcome.spec, warnings: outcome.warnings, rounds: outcome.rounds, ms },
    })
    log.info(`[comic] ${id} done in ${Math.round(ms / 1000)}s, ${outcome.rounds} fix round(s), ${outcome.warnings.length} warning(s)`)
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    log.error(`[comic] ${id} failed: ${message}`)
    await prisma.comic.update({ where: { id }, data: { status: 'failed', error: message, ms: Date.now() - started } })
  }
}

/** On boot, anything left mid-flight by a restart goes back in the queue. */
export async function resumeQueue(): Promise<void> {
  const stuck = await prisma.comic.findMany({ where: { status: { in: [...IN_FLIGHT] } }, orderBy: { createdAt: 'asc' }, select: { id: true, model: true } })
  for (const { id, model } of stuck) {
    reserve(id, model === 'opus' ? 'opus' : 'sonnet')
    queue.push(id)
  }
  pump()
}
