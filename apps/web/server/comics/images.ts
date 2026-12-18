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
import { cardPng, comicFont, DrawCache, parseSpec, thumbPng } from './render'

const cache = new DrawCache(64)
const small = new Map<string, Buffer>()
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

function remember(key: string, make: () => Buffer): Buffer {
  const hit = small.get(key)
  if (hit) return hit
  const png = make()
  small.set(key, png)
  if (small.size > 400) {
    const oldest = small.keys().next().value
    if (oldest !== undefined) small.delete(oldest)
  }
  return png
}

export function mountComicImages(app: Express): void {
  app.get('/ceiling-card.png', (_req, res) => send(res, 'png', remember('ceiling/card', () => cardPng(ceiling, CEILING_CARD_ROW))))

  app.get('/ceiling.:ext', (req, res) => {
    const ext = req.params.ext
    if (ext !== 'svg' && ext !== 'png') return void res.status(404).end()
    if (ext === 'svg') return send(res, 'svg', cache.get('ceiling', () => ceiling).svg)
    send(res, 'png', cache.png('ceiling', () => ceiling, scaleOf(req.query.scale)))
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
    send(res, 'png', remember(`${id}/${file}`, () => (file === 'card.png' ? cardPng(spec, only) : thumbPng(spec, only))))
  })

  app.get('/c/:file', async (req, res, next) => {
    const m = /^([A-Za-z0-9-]{4,24})\.(svg|png)$/.exec(req.params.file)
    if (!m) return next()
    const [, id, ext] = m
    if (!id) return next()
    const spec = await published(id)
    if (!spec) return void res.status(404).end()
    if (ext === 'svg') return send(res, 'svg', cache.get(id, () => spec).svg)
    send(res, 'png', cache.png(id, () => spec, scaleOf(req.query.scale)))
  })
}

