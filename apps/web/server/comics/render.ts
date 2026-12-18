// Server-side drawing: the font loaded once, SVG for any spec, PNG through resvg, and a small cache so a popular
// comic is drawn once.

import { comicSchema, encodePng, lettering, renderComic, type Comic, type Lettering, type Rendered } from '@app/comic'
import { Resvg } from '@resvg/resvg-js'
import { existsSync, readFileSync } from 'node:fs'
import * as path from 'node:path'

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

/** A 1200×630 link-preview card: one row of a comic, drawn at card height, cropped from the left. */
export function cardPng(spec: Comic, row: number): Buffer {
  const r = renderComic(spec, comicFont(), { rows: [row] })
  const img = new Resvg(r.svg, { fitTo: { mode: 'height', value: 630 }, background: '#ffffff' }).render()
  return encodePng(img.width, img.height, img.pixels, { x: Math.min(4, Math.max(0, img.width - 1200)), y: 0, w: 1200, h: 630 })
}

type Entry = { svg: string; width: number; height: number; png: Map<number, Buffer> }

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
    const entry: Entry = { svg: r.svg, width: r.width, height: r.height, png: new Map() }
    this.map.set(key, entry)
    while (this.map.size > this.max) {
      const oldest = this.map.keys().next().value
      if (oldest === undefined) break
      this.map.delete(oldest)
    }
    return entry
  }

  png(key: string, make: () => Comic, scale: number): Buffer {
    const e = this.get(key, make)
    const cached = e.png.get(scale)
    if (cached) return cached
    const png = toPng(e.svg, e.width, scale)
    e.png.set(scale, png)
    return png
  }
}

export const parseSpec = (value: unknown): Comic => comicSchema.parse(value)
