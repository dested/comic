// Image routes, drawn on the server and cached:
//   /c/<id>.svg|png          a published comic (PNG takes ?scale=2)
//   /c/<id>/thumb.png        its top rows, for gallery cards
//   /c/<id>/card.png         1200×630 link preview
//   /ceiling.svg|png, /ceiling-card.png   the first links people shared, kept working
//   /demo/<name>.svg         the How it works drawings (packages/comic/src/demos.ts)

import ceiling from '@app/comic/story/ceiling'
import { demo, DEMOS, type Comic, type DemoName } from '@app/comic'
import type { Express, Response } from 'express'
import { prisma } from '../prisma'
import { log } from '../logger'
import { image } from './image-pool'
import { comicFont, parseSpec, pngScale } from './render'
const demos = new Map<DemoName, string>()

function send(res: Response, kind: 'svg' | 'png', body: string | Buffer): void {
  res.setHeader('Content-Type', kind === 'svg' ? 'image/svg+xml' : 'image/png')
  res.setHeader('Cache-Control', 'public, max-age=3600')
  res.send(body)
}

const scaleOf = (q: unknown): number => (q === '2' ? 2 : 1)

// Ceiling's preview is the night spread: "It took me a few days to realize. / I couldn't find the ceiling."
const CEILING_CARD_ROW = Math.max(0, ceiling.rows.findIndex((row) => /couldn.t find the ceiling/i.test(JSON.stringify(row))))
const ID = /^[A-Za-z0-9-]{4,24}$/

async function published(id: string): Promise<Comic | null> {
  if (!ID.test(id)) return null
  const row = await prisma.comic.findUnique({ where: { id }, select: { status: true, visible: true, spec: true } })
  return row && row.status === 'done' && row.visible && row.spec ? parseSpec(row.spec) : null
}

/**
 * Drawn after boot at low priority so the first visitors don't wait: Ceiling's page picture and link card (the most
 * shared link, and about five seconds to draw), then gallery thumbs for the comics people see first.
 */
export async function warmPictures(): Promise<void> {
  const first = [
    image('ceiling@1', { kind: 'png', spec: ceiling, scale: 1 }, 'low'),
    image('ceiling/card.png', { kind: 'card', spec: ceiling, only: CEILING_CARD_ROW }, 'low'),
  ]
  const rows = await prisma.comic.findMany({
    where: { status: 'done', visible: true },
    orderBy: [{ featured: 'desc' }, { votes: 'desc' }, { createdAt: 'desc' }],
    take: 24,
    select: { id: true, spec: true },
  })
  const jobs = rows.flatMap((r) => (r.spec ? [image(`${r.id}/thumb.png`, { kind: 'thumb', spec: r.spec, from: r.id === 'ceiling' ? CEILING_CARD_ROW : undefined }, 'low')] : []))
  const results = await Promise.allSettled([...first, ...jobs])
  const failed = results.filter((r) => r.status === 'rejected').length
  if (failed) log.warn(`[image] warm-up: ${failed} of ${jobs.length + first.length} pictures failed`)
}

export function mountComicImages(app: Express): void {
  app.get('/ceiling-card.png', async (_req, res) => send(res, 'png', await image('ceiling/card.png', { kind: 'card', spec: ceiling, only: CEILING_CARD_ROW })))

  app.get('/ceiling.:ext', async (req, res) => {
    const ext = req.params.ext
    if (ext !== 'svg' && ext !== 'png') return void res.status(404).end()
    if (ext === 'svg') return send(res, 'svg', await image('ceiling.svg', { kind: 'svg', spec: ceiling }))
    const scale = pngScale(ceiling, scaleOf(req.query.scale))
    if (!scale) return void res.status(404).end()
    send(res, 'png', await image(`ceiling@${scale}`, { kind: 'png', spec: ceiling, scale }))
  })

  app.get('/demo/:file', (req, res) => {
    const name = DEMOS.find((d) => `${d}.svg` === req.params.file)
    if (!name) return void res.status(404).end()
    let svg = demos.get(name)
    if (!svg) {
      svg = demo(name, comicFont())
      demos.set(name, svg)
    }
    send(res, 'svg', svg)
  })

  app.get('/c/:id/:file', async (req, res, next) => {
    const { id, file } = req.params
    if (file !== 'thumb.png' && file !== 'card.png') return next()
    const spec = await published(id)
    if (!spec) return void res.status(404).end()
    const only = id === 'ceiling' ? CEILING_CARD_ROW : undefined
    send(res, 'png', await image(`${id}/${file}`, file === 'card.png' ? { kind: 'card', spec, only } : { kind: 'thumb', spec, from: only }))
  })

  app.get('/c/:file', async (req, res, next) => {
    const m = /^([A-Za-z0-9-]{4,24})\.(svg|png)$/.exec(req.params.file)
    if (!m) return next()
    const [, id, ext] = m
    if (!id) return next()
    const spec = await published(id)
    if (!spec) return void res.status(404).end()
    if (ext === 'svg') return send(res, 'svg', await image(`${id}.svg`, { kind: 'svg', spec }))
    const scale = pngScale(spec, scaleOf(req.query.scale))
    if (!scale) return void res.status(404).end()
    send(res, 'png', await image(`${id}@${scale}`, { kind: 'png', spec, scale }))
  })
}

