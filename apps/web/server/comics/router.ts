import { comicSize, crampedWarnings, EXAMPLE, SKETCHED } from '@app/comic'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'
import { Prisma } from '../generated/prisma/client'
import { prisma } from '../prisma'
import { publicProcedure, router, type Context } from '../trpc'
import { fund } from './fund'
import { createComic, generatorState, queuePosition } from './jobs'
import { comicFont, parseSpec, pngScale } from './render'
import { cleanPrompt } from './rules'

export const REPORTS_TO_HIDE = 3
export const PAGE_SIZE = 24
const VOTES_PER_HOUR = 120

const votesByAddress = new Map<string, number[]>()

function voteLimit(ipHash: string): void {
  const now = Date.now()
  const times = (votesByAddress.get(ipHash) ?? []).filter((t) => now - t < 3_600_000)
  if (times.length >= VOTES_PER_HOUR) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'That’s a lot of votes. Take a breather.' })
  times.push(now)
  votesByAddress.set(ipHash, times)
}

const modelChoice = z.enum(['opus', 'sonnet'])
const idInput = z.object({ id: z.string().min(4).max(24).regex(/^[A-Za-z0-9-]+$/) })

/** Whether a stored comic may be shown: drawn, passed both checks, and not taken down. */
const published = (row: { status: string; visible: boolean }): boolean => row.status === 'done' && row.visible

type Card = { id: string; title: string; prompt: string; model: string; votes: number; voted: boolean; source: string; featured: boolean; createdAt: Date }

async function cards(ctx: Context, ids: string[]): Promise<Card[]> {
  if (!ids.length) return []
  const [rows, mine] = await Promise.all([
    prisma.comic.findMany({ where: { id: { in: ids }, visible: true, status: 'done' }, select: { id: true, title: true, prompt: true, model: true, votes: true, source: true, featured: true, createdAt: true } }),
    prisma.vote.findMany({ where: { voter: ctx.voter, comicId: { in: ids } }, select: { comicId: true } }),
  ])
  const voted = new Set(mine.map((v) => v.comicId))
  const byId = new Map(rows.map((r) => [r.id, r]))
  return ids.flatMap((id) => {
    const r = byId.get(id)
    return r ? [{ ...r, title: r.title ?? 'Untitled', voted: voted.has(id) }] : []
  })
}

let how: { exampleJson: string; sketchJson: string; crampedWarnings: string[] } | null = null

export const comicsRouter = router({
  /** The text half of How it works: a comic's JSON, a sketch's strokes, and what the renderer said about a cramped draft. */
  how: publicProcedure.query(() => {
    how ??= {
      exampleJson: JSON.stringify(EXAMPLE, null, 2),
      sketchJson: JSON.stringify(SKETCHED.rows.at(0)?.panels.at(0)?.elements?.at(1) ?? {}, null, 2),
      crampedWarnings: crampedWarnings(comicFont()),
    }
    return how
  }),

  /** What the generator can do right now, and how much of the fund is left. */
  fund: publicProcedure.query(async () => {
    const [f, state] = await Promise.all([fund(), generatorState()])
    return { open: state.open, why: state.why, budgetUsd: f.budgetUsd, spentUsd: f.spentUsd, leftUsd: f.leftUsd }
  }),

  create: publicProcedure
    .input(z.object({ prompt: z.string().max(4000), model: modelChoice }))
    .mutation(async ({ input, ctx }) => {
      const clean = cleanPrompt(input.prompt)
      if (!clean.ok) throw new TRPCError({ code: 'BAD_REQUEST', message: clean.error })
      return { id: await createComic({ prompt: clean.prompt, model: input.model, ipHash: ctx.ipHash }) }
    }),

  get: publicProcedure.input(idInput).query(async ({ input, ctx }) => {
    const row = await prisma.comic.findUnique({ where: { id: input.id } })
    if (!row) return null
    const shown = published(row)
    const takenDown = row.status === 'done' && !row.visible
    const spec = shown && row.spec ? parseSpec(row.spec) : null
    const size = spec ? comicSize(spec) : null
    const voted = shown ? (await prisma.vote.count({ where: { comicId: row.id, voter: ctx.voter } })) > 0 : false
    const status = takenDown ? ('removed' as const) : z.enum(['queued', 'checking', 'drawing', 'reviewing', 'done', 'failed', 'rejected']).catch('failed').parse(row.status)
    return {
      id: row.id,
      status,
      prompt: row.prompt,
      model: row.model,
      source: row.source,
      title: spec?.title ?? null,
      alt: spec?.alt ?? null,
      width: size?.width ?? null,
      height: size?.height ?? null,
      /** Whether a 2x PNG fits the server's budget (Ceiling's doesn't). */
      png2x: spec ? pngScale(spec, 2) === 2 : false,
      // Only a refusal's reason is for the visitor; a failure's details stay in the log.
      reason: row.status === 'rejected' ? row.error : null,
      rounds: row.rounds,
      seconds: row.ms === null ? null : Math.round(row.ms / 1000),
      queuePosition: queuePosition(row.id),
      votes: row.votes,
      voted,
      createdAt: row.createdAt,
    }
  }),

  list: publicProcedure
    // cursor is the page number, so the client can page with useInfiniteQuery.
    .input(z.object({ sort: z.enum(['hot', 'top', 'new']).default('hot'), cursor: z.number().int().min(0).max(200).nullish(), limit: z.number().int().min(1).max(PAGE_SIZE).default(PAGE_SIZE) }))
    .query(async ({ input, ctx }) => {
      const page = input.cursor ?? 0
      const take = input.limit
      const skip = page * take
      let ids: string[]
      if (input.sort === 'hot') {
        const rows = z.array(z.object({ id: z.string() })).parse(
          await prisma.$queryRaw`SELECT id FROM comic WHERE visible AND status = 'done'
            ORDER BY (votes + 1) / power(greatest(0, extract(epoch from (now() - created_at)) / 3600) + 2, 1.5) DESC, created_at DESC
            LIMIT ${take + 1} OFFSET ${skip}`,
        )
        ids = rows.map((r) => r.id)
      } else {
        const rows = await prisma.comic.findMany({
          where: { visible: true, status: 'done' },
          orderBy: input.sort === 'top' ? [{ votes: 'desc' }, { createdAt: 'desc' }] : [{ createdAt: 'desc' }],
          skip,
          take: take + 1,
          select: { id: true },
        })
        ids = rows.map((r) => r.id)
      }
      return { items: await cards(ctx, ids.slice(0, take)), nextCursor: ids.length > take ? page + 1 : null }
    }),

  /** Upvote (up: true) or take a vote back. One per visitor and one per address. */
  vote: publicProcedure.input(idInput.extend({ up: z.boolean() })).mutation(async ({ input, ctx }) => {
    voteLimit(ctx.ipHash)
    const comic = await prisma.comic.findUnique({ where: { id: input.id }, select: { status: true, visible: true } })
    if (!comic || !published(comic)) throw new TRPCError({ code: 'NOT_FOUND', message: 'No comic here.' })
    if (input.up) {
      try {
        await prisma.$transaction([
          prisma.vote.create({ data: { comicId: input.id, voter: ctx.voter, ipHash: ctx.ipHash } }),
          prisma.comic.update({ where: { id: input.id }, data: { votes: { increment: 1 } } }),
        ])
      } catch (e) {
        if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e
      }
    } else {
      const gone = await prisma.vote.deleteMany({ where: { comicId: input.id, voter: ctx.voter } })
      if (gone.count) await prisma.comic.update({ where: { id: input.id }, data: { votes: { decrement: gone.count } } })
    }
    const [after, mine] = await Promise.all([
      prisma.comic.findUniqueOrThrow({ where: { id: input.id }, select: { votes: true } }),
      prisma.vote.count({ where: { comicId: input.id, voter: ctx.voter } }),
    ])
    return { votes: after.votes, voted: mine > 0 }
  }),

  /** Flag a comic. Enough different addresses take it down until an admin looks. */
  report: publicProcedure.input(idInput.extend({ reason: z.string().trim().max(200).optional() })).mutation(async ({ input, ctx }) => {
    const comic = await prisma.comic.findUnique({ where: { id: input.id }, select: { status: true, visible: true, source: true, hiddenReason: true } })
    if (!comic || !published(comic)) throw new TRPCError({ code: 'NOT_FOUND', message: 'No comic here.' })
    try {
      await prisma.$transaction([
        prisma.report.create({ data: { comicId: input.id, reporter: ctx.ipHash, reason: input.reason } }),
        prisma.comic.update({ where: { id: input.id }, data: { reports: { increment: 1 } } }),
      ])
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e
      return { hidden: false }
    }
    const after = await prisma.comic.findUniqueOrThrow({ where: { id: input.id }, select: { reports: true } })
    // House comics and ones an admin chose to keep stay up; anything else comes down at the threshold.
    const hide = after.reports >= REPORTS_TO_HIDE && comic.source !== 'house' && comic.hiddenReason !== 'kept'
    if (hide) await prisma.comic.update({ where: { id: input.id }, data: { visible: false, hiddenReason: 'reported' } })
    return { hidden: hide }
  }),
})

