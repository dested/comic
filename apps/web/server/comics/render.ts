// Server-side drawing: the font loaded once, SVG for any spec, PNG through resvg, and a small cache so a popular
// comic is drawn once.

import { comicSchema, downscale, encodePng, lettering, renderComic, rowBoxes, type Comic, type Lettering, type Rendered } from '@app/comic'
import { Resvg } from '@resvg/resvg-js'
import { existsSync, readFileSync } from 'node:fs'
import * as path from 'node:path'
import { z } from 'zod'

let font: Lettering | undefined

// The same TTF the page uses: public/fonts in dev (cwd is apps/web), dist/client/fonts once built.
const FONT_CANDIDATES = ['public/fonts/xkcd-script.ttf', 'dist/client/fonts/xkcd-script.ttf', '../../packages/comic/fonts/xkcd-script.ttf']

export function comicFont(): Lettering {
  if (font) return font
  const file = FONT_CANDIDATES.map((p) => path.resolve(process.cwd(), p)).find((p) => existsSync(p))
  if (!file) throw new Error(`xkcd-script.ttf not found from ${process.cwd()} (looked in ${FONT_CANDIDATES.join(', ')})`)
  const buf = readFileSync(file)
  font = lettering(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
  return font
}

export function draw(spec: Comic): Rendered {
  return renderComic(spec, comicFont())
}

export function toPng(svg: string, width: number, scale = 1): Buffer {
  const img = new Resvg(svg, { fitTo: { mode: 'width', value: Math.round(width * scale) }, background: '#ffffff' }).render()
  return encodePng(img.width, img.height, img.pixels)
}

/** The rows a preview shows: the first, then more while the total stays under maxH (or the one row asked for). */
export function previewRows(spec: Comic, maxH = 420, only?: number): number[] {
  if (only !== undefined) return [only]
  const boxes = rowBoxes(spec)
  const rows: number[] = []
  let h = 0
  boxes.forEach((b, i) => {
    if (rows.length === i && (i === 0 || h + b.h <= maxH)) {
      rows.push(i)
      h += b.h + 12
    }
  })
  return rows
}

export const THUMB_H = 440

/** A gallery card's picture: 740×440, rows from `from` until the card is full (the last one cut). */
export function thumbPng(spec: Comic, from = 0): Buffer {
  const boxes = rowBoxes(spec)
  const top = boxes[from]?.y ?? 0
  const rows = boxes.flatMap((b, i) => (i === from || (i > from && b.y - top < THUMB_H) ? [i] : []))
  const r = renderComic(spec, comicFont(), { rows })
  const img = new Resvg(r.svg, { fitTo: { mode: 'width', value: r.width }, background: '#ffffff' }).render()
  const out = new Uint8Array(img.width * THUMB_H * 4).fill(255)
  out.set(img.pixels.subarray(0, Math.min(img.height, THUMB_H) * img.width * 4))
  return encodePng(img.width, THUMB_H, out)
}

/** A 1200×630 link-preview card: the comic's top rows, as large as fit, centred on white. */
export function cardPng(spec: Comic, only?: number): Buffer {
  const W = 1200
  const H = 630
  const r = renderComic(spec, comicFont(), { rows: previewRows(spec, 420, only) })
  const k = Math.min(W / r.width, H / r.height)
  // Draw at a whole-number scale (a fractional one crashes resvg on the arm64 box), then shrink to fit.
  const zoom = Math.max(1, Math.ceil(k))
  const img = new Resvg(r.svg, { fitTo: { mode: 'width', value: Math.round(r.width * zoom) }, background: '#ffffff' }).render()
  const w2 = Math.min(W, Math.max(1, Math.floor(r.width * k)))
  const h2 = Math.min(H, Math.max(1, Math.floor(r.height * k)))
  const small = downscale(img.pixels, img.width, img.height, w2, h2)
  const out = new Uint8Array(W * H * 4).fill(255)
  const ox = Math.floor((W - w2) / 2)
  const oy = Math.floor((H - h2) / 2)
  for (let y = 0; y < h2; y++) out.set(small.subarray(y * w2 * 4, (y + 1) * w2 * 4), ((y + oy) * W + ox) * 4)
  return encodePng(W, H, out)
}

type Entry = { svg: string; width: number; height: number }

/** A tiny LRU of drawn comics, keyed by id. */
export class DrawCache {
  private map = new Map<string, Entry>()
  constructor(private readonly max = 64) {}

  get(key: string, make: () => Comic): Entry {
    const hit = this.map.get(key)
    if (hit) {
      this.map.delete(key)
      this.map.set(key, hit)
      return hit
    }
    const r = draw(make())
    const entry: Entry = { svg: r.svg, width: r.width, height: r.height }
    this.map.set(key, entry)
    while (this.map.size > this.max) {
      const oldest = this.map.keys().next().value
      if (oldest === undefined) break
      this.map.delete(oldest)
    }
    return entry
  }

}

/** A picture for the PNG worker to draw (png-pool.ts): the spec crosses the thread as plain data and is parsed again. */
export const pngJobSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('thumb'), spec: z.unknown(), from: z.number().int().min(0).optional() }),
  z.object({ kind: z.literal('card'), spec: z.unknown(), only: z.number().int().min(0).optional() }),
  z.object({ kind: z.literal('png'), spec: z.unknown(), scale: z.number().min(1).max(2) }),
])
export type PngJob = z.infer<typeof pngJobSchema>

export function runPngJob(job: PngJob): Buffer {
  const spec = parseSpec(job.spec)
  switch (job.kind) {
    case 'thumb':
      return thumbPng(spec, job.from ?? 0)
    case 'card':
      return cardPng(spec, job.only)
    case 'png': {
      const r = draw(spec)
      return toPng(r.svg, r.width, job.scale)
    }
  }
}

export const parseSpec = (value: unknown): Comic => comicSchema.parse(value)
