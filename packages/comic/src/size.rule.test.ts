import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import ceiling from '../story/ceiling'
import { EXAMPLE, KITE } from './demos'
import { lettering } from './font'
import { comicSize, MAX_AREA, renderComic } from './render'
import { comicSchema, type Comic } from './schema'

// The comic page sizes its picture with comicSize so the server never draws a comic just to measure it: it has to
// agree with what renderComic draws, to the pixel.

const buf = readFileSync(join(import.meta.dir, '../fonts/xkcd-script.ttf'))
const font = lettering(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))

describe('comicSize', () => {
  for (const [name, comic] of [['Ceiling', ceiling], ['the example', EXAMPLE], ['the kite', KITE]] as const) {
    test(`matches the drawn size of ${name}`, () => {
      const r = renderComic(comic, font)
      expect(comicSize(comic)).toEqual({ width: r.width, height: r.height })
    })
  }
  test('a custom width carries through', () => {
    const wide = { ...EXAMPLE, width: 900 }
    expect(comicSize(wide).width).toBe(900)
    expect(comicSize(wide).height).toBe(renderComic(wide, font).height)
  })
})

describe('how big a comic may be', () => {
  const row = (h: number): Comic['rows'][number] => ({ h, panels: [{ elements: [{ type: 'figure', x: 0.5 }] }] })
  test('the schema caps the width and the number of rows', () => {
    expect(comicSchema.safeParse({ title: 't', width: 5000, rows: [row(180)] }).success).toBe(false)
    expect(comicSchema.safeParse({ title: 't', rows: Array.from({ length: 61 }, () => row(180)) }).success).toBe(false)
    expect(comicSchema.safeParse({ title: 't', width: 1200, rows: Array.from({ length: 60 }, () => row(180)) }).success).toBe(true)
  })
  test('a comic past MAX_AREA draws, with a warning the writer can act on', () => {
    const tall = { title: 't', rows: Array.from({ length: 12 }, () => row(1000)) }
    const { width, height } = comicSize(tall)
    expect(width * height).toBeGreaterThan(MAX_AREA)
    expect(renderComic(tall, font).warnings.some((w) => w.includes('too big to draw'))).toBe(true)
  })
  test('Ceiling fits at 1x and not at 2x', () => {
    const { width, height } = comicSize(ceiling)
    expect(width * height).toBeLessThanOrEqual(MAX_AREA)
    expect(width * height * 4).toBeGreaterThan(MAX_AREA)
  })
})
