// What a model needs to write a comic: the guide (system prompt), the JSON Schema for structured output, and the
// follow-up that hands render warnings back so it can fix its own layout. Built from the same lists the renderer
// uses, so the guide can't drift from the engine.

import { z } from 'zod';
import { HAIR, HATS, HELD, POSES } from './figure';
import { BACKGROUNDS, PROPS, comicSchema, type Comic } from './schema';

const EXAMPLE: Comic = {
  title: 'Standup',
  alt: 'The retro action item is "fewer retro action items".',
  rows: [
    {
      h: 190,
      panels: [
        {
          caption: 'Monday',
          elements: [
            { type: 'figure', id: 'dev', x: 0.28, pose: 'talk', facing: 'right', look: { hair: 'short' } },
            { type: 'figure', id: 'lead', x: 0.74, pose: 'stand', facing: 'left', look: { hair: 'long' } },
            { type: 'say', who: 'dev', text: 'Yesterday I fixed the build.' },
            { type: 'say', who: 'lead', text: 'And today?' },
          ],
        },
        {
          elements: [
            { type: 'figure', id: 'dev', x: 0.4, pose: 'shrug', facing: 'right', look: { hair: 'short' } },
            { type: 'say', who: 'dev', text: "Today I find out what I broke fixing it." },
          ],
        },
        {
          w: 1.4,
          elements: [
            {
              type: 'chart',
              x: 0.05,
              y: 0.04,
              w: 0.9,
              h: 0.92,
              title: 'Builds, by day',
              series: [
                { label: 'Fixed', points: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]] },
                { label: 'Broken', points: [[0, 1], [1, 2.2], [2, 3.5], [3, 4.6], [4, 6]], dashed: true },
              ],
              xTicks: [[0, 'M'], [1, 'T'], [2, 'W'], [3, 'T'], [4, 'F']],
              notes: [{ x: 4, y: 6, text: 'Net progress', dx: -50, dy: 6 }],
            },
          ],
        },
      ],
    },
    {
      h: 190,
      panels: [
        {
          elements: [
            { type: 'figure', id: 'dev', x: 0.28, pose: 'type', facing: 'right', desk: 'monitor', look: { hair: 'short' } },
            { type: 'say', who: 'dev.computer', style: 'electronic', text: 'Build failed (exit 1)' },
          ],
        },
        { elements: [{ type: 'figure', id: 'dev', x: 0.28, pose: 'sit-slump', facing: 'right', desk: 'monitor', look: { hair: 'short' } }] },
        {
          w: 1.4,
          bg: 'night',
          elements: [
            { type: 'figure', id: 'dev', x: 0.3, pose: 'sit-ground', facing: 'right', look: { hair: 'short' } },
            { type: 'prop', kind: 'moon', x: 0.8, y: 0.25 },
            { type: 'say', who: 'dev', text: 'Same time tomorrow?' },
          ],
        },
      ],
    },
  ],
};

export function comicSystemPrompt(): string {
  return `You write comics in the style of xkcd: stick figures, hand lettering, dry wit, very few words. You don't draw; you write the comic as JSON and a renderer draws it exactly. Return only the comic JSON.

# What makes one good
- One idea, told in beats: setup, turn, payoff. The last panel lands it. The alt text (hover text) is a second, quieter joke.
- Few words. A speech is one or two short sentences. A panel holds about 25 words at most, usually far fewer. Let pictures carry it: a beat panel with no words, a repeated composition, a chart, a crowd.
- Specific beats generic. Real numbers, real names of tools and things, the precise detail people recognise.
- Characters keep their look in every panel (same hair/hat/beard). Stick figures have no faces.
- Plain, wry voice. No exclamation-mark enthusiasm, no explaining the joke.
- Never draw real logos or named brands' marks; words are fine.

# The canvas
- The comic is 740px wide. It is a list of rows; each row has a height \`h\` in px and 1 to 5 panels side by side. A panel's \`w\` is its relative width in the row (default 1).
- Normal rows are 180 to 210 tall with 3 or 4 panels. A big moment is one full-width panel 240 to 360 tall. Most comics are 2 to 6 rows; long stories can run to 20.
- Inside a panel, positions are fractions: x 0 is the left edge, 1 the right; y 0 the top, 1 the bottom.
- A figure stands with its feet at y 0.93 (default). At scale 1 it is about 75px tall, so in a 190px row its head is near y 0.5. Everything above the heads is for words.

# Speech
- \`say\` elements are placed automatically, top to bottom in the order you list them, each above its speaker with a thin line to the head. List them in the order people talk.
- Two speakers: put them on opposite sides (one x ≈ 0.25–0.3 facing right, the other x ≈ 0.7–0.75 facing left) so their words can sit side by side.
- The narrower the panel, the fewer words fit. In a normal 4-panel row keep it to about 3 short lines per speaker and 2 speeches per panel. If a panel needs more, give it w 1.3–1.6 or make the row taller.
- who: a figure's id, a prop's id (give the prop an id), \`<figure id>.computer\` for the computer at a figure's desk, or off-left / off-right / off-top for someone out of frame.
- style: speech (default), thought (cloud), shout (bigger, bold), electronic (zigzag tail: phones, computers, robots), whisper (dashed).
- *word* in text is emphasis (bold italic, the xkcd way). keepCase: true letters text as typed (for quoted code or lowercase messages); otherwise everything is capitals.
- Narration goes in the panel's \`caption\` (a box in the top-left corner). Keep captions under ten words. Text that isn't anyone's speech: a \`text\` element.

# Elements (all in a panel's \`elements\` array)
- figure: { type, id?, x, y?, facing: left|right, pose, scale?, look?: { hair?, hat?, beard?, glasses? }, hold?, holdText?, desk?, chair?, lift?, rotate?, tweak? }
  - poses: ${POSES.join(', ')}
  - hair: ${HAIR.join(', ')}. hats: ${HATS.join(', ')}.
  - hold: ${HELD.filter((h) => h !== 'none').join(', ')}. holdText writes words on a held sign/paper/card/phone.
  - desk: crt | monitor | laptop | none seats a type/sit pose at a desk with a chair and that computer (the desk sits on the facing side). For someone at a computer this is the way: { pose: "type", desk: "monitor", x: 0.28, facing: "right" }.
  - lift raises them in px (standing on a ladder, jumping). scale 0.6 is a child; 0.2–0.4 for distant people.
- say: { type, who, text, style?, width? (max line width px), at? ([x,y] to pin the block's top-left), keepCase? }
- text: { type, x, y, text, size? (cap height px, default 9), align?, width? (wrap px), rotate?, box? } x, y is the CENTRE of the block (align: 'left' makes x its left edge). Text is kept inside its panel; keep a sign or document short enough to fit.
- label: { type, x, y, text, to: [x,y] } a word with a line pointing at something.
- prop: { type, kind, id?, x, y? (its floor/bottom, default 0.93), w?, h? (fractions, for screens/boards/frames), scale?, facing?, text?, lines?, value?, variant?, color?, size? }
  - kinds: ${PROPS.join(', ')}
  - Screens with text: terminal (dark; lines kept as typed), editor (code; a line starting with ~ is grey autocomplete), browser (text = URL), whiteboard, screen (projector), frame, phone, tablet, monitor. Give them w and h.
  - desk takes variant crt|monitor|laptop|none. ceiling takes variant solid|cracked|gone and draws across the whole panel at y. wall-grid is a GitHub contribution graph. magic-box is a glowing box (value = glow). fireworks/stars/skyline/hill/ground/cloud/sun/moon for scenery; clock value = hour (14.5 = 2:30).
- line: { type, points: [[x,y],...], curve?, dashed?, arrow?, width? } motion lines, arrows, leashes, cables.
- shape: { type, shape: rect|circle|blob, x, y, w, h, fill? }
- sketch: { type, id?, x, y, w, h, strokes: [{ points: [[x,y],...], closed?, curve?, fill?: none|ink|paper|gray, width? }] } draws anything the props don't have (a dragon, a rocket, a cat, a rubber duck) as a few strokes in your own hand. x, y, w, h place the box in the panel; points are 0..1 inside the box. Keep it simple, the way xkcd draws: an outline, a couple of details, 3 to 12 strokes. Give it an id to make it speak (who: its id). Draw the main outline first; fill: "paper" on an outline hides what's behind it.
- chart: { type, kind: line|bar, x, y, w, h, title?, xLabel?, yLabel?, log?, series: [{ label?, points: [[x,y],...], dashed? }], bars?: [[label, value],...], xTicks?, yTicks?, xRange?, yRange?, notes?: [{ x, y, text, dx?, dy? }] } in data units; notes are arrows to the funny part. Charts are a classic xkcd move: use one when the joke is a trend.
- crowd: { type, x, y, w, h, count, scale?, poses?, hold?, facing?: left|right|mixed } many small people.

# Panels
- { w?, bg?: ${BACKGROUNDS.join('|')}, border? (false for a borderless text panel), caption?, captionBox?, elements }
- Dark backgrounds (black, night, glow, dusk, gray) draw everything white. night has stars.

# Example
${JSON.stringify(EXAMPLE)}`;
}

/** The request for a first draft. */
export function comicUserPrompt(prompt: string): string {
  return `Write an xkcd-style comic about this:\n\n${prompt.trim()}\n\nPick the length the idea needs (most land in 2 to 4 rows). Return the comic JSON only.`;
}

/** The follow-up when the renderer found layout problems: hand back the draft and what went wrong. */
export function comicFixPrompt(prompt: string, draft: Comic, warnings: readonly string[]): string {
  return `You wrote this comic for the request "${prompt.trim()}":\n\n${JSON.stringify(draft)}\n\nThe renderer drew it and reported these problems:\n${warnings.map((w) => `- ${w}`).join('\n')}\n\nFix every one (shorten words, widen panels with w, make rows taller, move props or speakers apart) without losing the joke. Return the whole corrected comic JSON only.`;
}

/** JSON Schema for structured output, from the zod schema. */
export function comicJsonSchema() {
  return z.toJSONSchema(comicSchema, { io: 'input', unrepresentable: 'any', target: 'draft-7' });
}
