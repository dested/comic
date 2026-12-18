import { TRPCError } from '@trpc/server'
import { z } from 'zod'
import { prisma } from '../prisma'
import { publicProcedure, router } from '../trpc'
import { createComic, queuePosition } from './jobs'
import ceiling from '@app/comic/story/ceiling'
import { DrawCache, parseSpec } from './render'
import { modelChoice } from './writer'

export const PROMPT_MAX = 600
const HOURLY = 12
const recent = new Map<string, number[]>()

/** At most HOURLY comics per IP per hour. Throws a message that says when to come back. */
function spend(ip: string): void {
  const now = Date.now()
  const times = (recent.get(ip) ?? []).filter((t) => now - t < 3_600_000)
  if (times.length >= HOURLY) {
    const first = times[0] ?? now
    const minutes = Math.max(1, Math.ceil((3_600_000 - (now - first)) / 60_000))
    throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: `That's ${HOURLY} comics this hour. The next one frees up in ${minutes} min.` })
  }
  times.push(now)
  recent.set(ip, times)
}

const sizes = new DrawCache(1)

export const comicsRouter = router({
  /** Sal's comic: what the home page needs to lay out the image before it loads. */
  ceiling: publicProcedure.query(() => {
    const { width, height } = sizes.get('ceiling', () => ceiling)
    return { title: ceiling.title, alt: ceiling.alt ?? '', width, height }
  }),

  create: publicProcedure
    .input(z.object({ prompt: z.string().trim().min(3).max(PROMPT_MAX), model: modelChoice }))
    .mutation(async ({ input, ctx }) => {
      spend(ctx.ip)
      return { id: await createComic(input.prompt, input.model) }
    }),

  get: publicProcedure.input(z.object({ id: z.string().min(4).max(24) })).query(async ({ input }) => {
    const row = await prisma.comic.findUnique({ where: { id: input.id } })
    if (!row) return null
    const spec = row.status === 'done' && row.spec ? parseSpec(row.spec) : null
    return {
      id: row.id,
      status: row.status,
      prompt: row.prompt,
      model: row.model,
      title: row.title ?? spec?.title ?? null,
      alt: spec?.alt ?? null,
      error: row.error,
      rounds: row.rounds,
      seconds: row.ms === null ? null : Math.round(row.ms / 1000),
      queuePosition: queuePosition(row.id),
      createdAt: row.createdAt,
    }
  }),
})
