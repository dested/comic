import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { lettering } from './font'
import { renderComic } from './render'
import { comicSchema } from './schema'

// Speech and free text: speech settles below any text or label it would land on, and the writer is told when a
// tail or a label's line still runs through words (live comic QMdjjxlz printed "3 HOURS LATER" over a line).

const buf = readFileSync(join(import.meta.dir, '../fonts/xkcd-script.ttf'))
const font = lettering(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))

const two = (extra: unknown[], says: unknown[]) => ({
  title: 't',
  rows: [
    {
      h: 210,
      panels: [
        {
          elements: [
            { type: 'figure', id: 'a', x: 0.25, pose: 'talk', facing: 'right' },
            { type: 'figure', id: 'b', x: 0.75, pose: 'stand', facing: 'left' },
            ...extra,
            ...says,
          ],
        },
        { elements: [{ type: 'figure', id: 'c', x: 0.5 }] },
      ],
    },
  ],
})
const warningsOf = (spec: unknown): string[] => renderComic(comicSchema.parse(spec), font).warnings

describe('speech and free text', () => {
  test('speech that would land on a scene line settles below it', () => {
    const spec = two(
      [{ type: 'text', text: '3 hours later', x: 0.5, y: 0.3, size: 9 }],
      [
        { type: 'say', who: 'a', text: 'You make an excellent point.' },
        { type: 'say', who: 'b', text: "I couldn't have put it better." },
      ],
    )
    // Any overlap would be reported: an empty list means nothing is printed over the scene line.
    expect(warningsOf(spec)).toEqual([])
  })

  test('a wide caption at the top pushes every line below it', () => {
    const spec = two(
      [{ type: 'text', text: 'Meanwhile, in production', x: 0.5, y: 0.12, size: 11 }],
      [
        { type: 'say', who: 'a', text: 'Did anyone test this?' },
        { type: 'say', who: 'b', text: 'Define test.' },
      ],
    )
    expect(warningsOf(spec)).toEqual([])
  })

  test('speech pinned on top of text is reported', () => {
    const spec = two([{ type: 'text', text: 'SALE', x: 0.5, y: 0.2, size: 14 }], [{ type: 'say', who: 'a', text: 'Ooh.', at: [0.46, 0.17] }])
    expect(warningsOf(spec).some((w) => w.includes('sits on top of the text "SALE"'))).toBe(true)
  })

  test('a tail cutting through text is reported', () => {
    // A sign just above a's head, with a's line above it: the tail has to pass through the sign.
    const spec = two([{ type: 'text', text: 'EXIT', x: 0.25, y: 0.5, size: 12 }], [{ type: 'say', who: 'a', text: 'Hi.' }])
    expect(warningsOf(spec).some((w) => w.includes('its tail cuts through the text "EXIT"'))).toBe(true)
  })

  test('speech crossed by a label line is reported', () => {
    const spec = two([{ type: 'label', text: 'the bug', x: 0.85, y: 0.08, to: [0.1, 0.4] }], [{ type: 'say', who: 'b', text: 'Where?', at: [0.4, 0.2] }])
    expect(warningsOf(spec).some((w) => w.includes('the line from the label "the bug" runs through it'))).toBe(true)
  })
})
