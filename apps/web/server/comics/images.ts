// Image routes: /ceiling.svg|png (Sal's comic, drawn from the story at first request) and /c/<id>.svg|png for
// generated comics. PNGs take ?scale=2 for retina and serve as link-preview images.

import ceiling from '@app/comic/story/ceiling'
import type { Express, Response } from 'express'
import { prisma } from '../prisma'
import { cardPng, DrawCache, parseSpec } from './render'

const cache = new DrawCache(64)

function send(res: Response, kind: 'svg' | 'png', body: string | Buffer, immutable: boolean): void {
  res.setHeader('Content-Type', kind === 'svg' ? 'image/svg+xml' : 'image/png')
  res.setHeader('Cache-Control', immutable ? 'public, max-age=86400' : 'no-store')
  res.send(body)
}

const scaleOf = (q: unknown): number => (q === '2' ? 2 : 1)

// The link-preview card is the night spread: "It took me a few days to realize. / I couldn't find the ceiling."
const CARD_ROW = Math.max(0, ceiling.rows.findIndex((row) => /couldn.t find the ceiling/i.test(JSON.stringify(row))))
let card: Buffer | undefined

export function mountComicImages(app: Express): void {
  app.get('/ceiling-card.png', (_req, res) => {
    card ??= cardPng(ceiling, CARD_ROW)
    send(res, 'png', card, true)
  })

  app.get('/ceiling.:ext', (req, res) => {
    const ext = req.params.ext
    if (ext !== 'svg' && ext !== 'png') return void res.status(404).end()
    const make = () => ceiling
    if (ext === 'svg') return send(res, 'svg', cache.get('ceiling', make).svg, true)
    send(res, 'png', cache.png('ceiling', make, scaleOf(req.query.scale)), true)
  })

  app.get('/c/:file', async (req, res, next) => {
    const m = /^([A-Za-z0-9]{4,24})\.(svg|png)$/.exec(req.params.file)
    if (!m) return next()
    const [, id, ext] = m
    if (!id) return next()
    const row = await prisma.comic.findUnique({ where: { id }, select: { status: true, spec: true } })
    if (!row || row.status !== 'done' || !row.spec) return void res.status(404).end()
    const spec = parseSpec(row.spec)
    const make = () => spec
    if (ext === 'svg') return send(res, 'svg', cache.get(id, make).svg, true)
    send(res, 'png', cache.png(id, make, scaleOf(req.query.scale)), true)
  })
}
