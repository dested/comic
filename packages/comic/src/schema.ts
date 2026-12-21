// The comic spec. Hand-written comics (story/) and model-written ones (the generator) both produce this, and the
// renderer draws it. Positions are fractions of the panel (0 = left/top, 1 = right/bottom); sizes are pixels.

import { z } from 'zod';
import { HAIR, HATS, HELD, POSES } from './figure';

export const PROPS = [
  'desk',
  'crt',
  'monitor',
  'laptop',
  'table',
  'whiteboard',
  'screen',
  'podium',
  'door',
  'window',
  'tree',
  'bush',
  'cloud',
  'sun',
  'moon',
  'stars',
  'skyline',
  'server-rack',
  'mac-mini',
  'drive',
  'magic-box',
  'terminal',
  'editor',
  'browser',
  'wall-grid',
  'sticky-notes',
  'calendar',
  'ladder',
  'ceiling',
  'couch',
  'bed',
  'pony',
  'carrot',
  'fireworks',
  'easel',
  'bookshelf',
  'plant',
  'lamp',
  'frame',
  'cards',
  'phone',
  'tablet',
  'app-grid',
  'folder-pile',
  'car',
  'ground',
  'hill',
  'stage',
  'banner',
  'speaker',
  'cobweb',
  'button',
  'gift',
  'clock',
] as const;
export type PropKind = (typeof PROPS)[number];

const frac = z.number().describe('Fraction of the panel: 0 = left/top edge, 1 = right/bottom edge');
const point = z.tuple([z.number(), z.number()]).describe('[x, y] as panel fractions');

export const lookSchema = z
  .object({
    hair: z.enum(HAIR).optional(),
    hat: z.enum(HATS).optional(),
    beard: z.boolean().optional(),
    glasses: z.boolean().optional(),
    shirt: z.string().optional().describe('A word or two lettered on the shirt'),
  })
  .describe('How a figure looks. Keep a character the same in every panel.');

const limb = z.tuple([z.number(), z.number()]);

export const figureSchema = z.object({
  type: z.literal('figure'),
  id: z.string().optional().describe('Name used by `say.who`, e.g. "sal"'),
  x: frac,
  y: frac.optional().describe('Where the feet are; default 0.93'),
  facing: z.enum(['left', 'right']).default('right'),
  pose: z.enum(POSES).default('stand'),
  scale: z.number().min(0.1).max(4).optional().describe('1 = normal (about 75px tall)'),
  look: lookSchema.optional(),
  hold: z.enum(HELD).optional(),
  holdText: z.string().optional().describe('Words on a held sign, paper, card or phone'),
  rotate: z.number().optional(),
  lift: z.number().optional().describe('Pixels off the ground'),
  chair: z.boolean().optional().describe('Draw an office chair under a seated pose'),
  desk: z.enum(['crt', 'monitor', 'laptop', 'none']).optional().describe('Seat them at a desk with this computer (pose type or sit)'),
  opaque: z.boolean().optional(),
  tweak: z
    .object({
      lean: z.number().optional(),
      armF: limb.optional(),
      armB: limb.optional(),
      legF: limb.optional(),
      legB: limb.optional(),
      headTilt: z.number().optional(),
    })
    .optional()
    .describe('Limb angles in degrees from straight down, positive toward the facing side: [upper, lower]'),
});

export const sayStyles = ['speech', 'thought', 'shout', 'electronic', 'whisper'] as const;

export const saySchema = z.object({
  type: z.literal('say'),
  who: z.string().describe('A figure or prop id, or off-left / off-right / off-top for someone out of frame'),
  text: z.string().describe('What they say. *word* for emphasis. \\n for a line break.'),
  style: z.enum(sayStyles).optional(),
  width: z.number().optional().describe('Max line width in px'),
  at: point.optional().describe('Pin the text block\'s top-left here instead of auto placement'),
  align: z.enum(['left', 'center', 'right']).optional(),
  size: z.number().optional().describe('Cap height in px; default 9'),
  tail: z.boolean().optional().describe('false: no line to the speaker'),
  keepCase: z.boolean().optional().describe('Letter it as typed instead of in capitals (for quoted lowercase text)'),
});

export const textSchema = z.object({
  type: z.literal('text'),
  x: frac,
  y: frac,
  text: z.string(),
  size: z.number().optional().describe('Cap height in px; default 9'),
  align: z.enum(['left', 'center', 'right']).optional(),
  rotate: z.number().optional(),
  width: z.number().optional().describe('Wrap at this many px'),
  box: z.boolean().optional().describe('Draw a box around it'),
  keepCase: z.boolean().optional().describe('Letter it as typed instead of in capitals'),
  color: z.string().optional(),
});

export const labelSchema = z.object({
  type: z.literal('label'),
  x: frac,
  y: frac,
  text: z.string(),
  to: point.describe('What the label points at'),
  size: z.number().optional(),
  arrow: z.boolean().optional(),
});

export const propSchema = z.object({
  type: z.literal('prop'),
  kind: z.enum(PROPS),
  id: z.string().optional(),
  x: frac,
  y: frac.optional().describe('Usually the bottom of the prop (its floor); default 0.93'),
  w: frac.optional().describe('Width as a panel fraction, for props that stretch (whiteboard, wall-grid, ceiling, skyline)'),
  h: frac.optional(),
  scale: z.number().optional(),
  facing: z.enum(['left', 'right']).optional(),
  text: z.string().optional().describe('Words on it: a screen, a sign, a whiteboard, a title bar'),
  lines: z.array(z.string()).optional().describe('Lines of text inside it (terminal, editor, whiteboard)'),
  value: z.number().optional().describe('A number some props use (how full, how many, how bright)'),
  color: z.string().optional().describe('Ink colour, e.g. "#fff" for something glowing in a dark panel'),
  size: z.number().optional().describe('Cap height in px for the text on it'),
  variant: z.string().optional().describe('A sub-kind: desk crt|monitor|laptop|none, ceiling solid|cracked|gone, window day|night'),
  seed: z.string().optional(),
});

export const lineSchema = z.object({
  type: z.literal('line'),
  points: z.array(point).min(2),
  curve: z.boolean().optional(),
  dashed: z.boolean().optional(),
  arrow: z.boolean().optional(),
  width: z.number().optional(),
  color: z.string().optional(),
});

export const shapeSchema = z.object({
  type: z.literal('shape'),
  shape: z.enum(['rect', 'circle', 'blob']),
  x: frac,
  y: frac,
  w: frac,
  h: frac,
  fill: z.string().optional(),
  stroke: z.boolean().optional(),
  seed: z.string().optional(),
});

export const strokeSchema = z.object({
  points: z.array(z.tuple([z.number(), z.number()])).min(2).max(80).describe('[x, y] as fractions of the sketch box (0..1)'),
  closed: z.boolean().optional().describe('Join the last point back to the first'),
  curve: z.boolean().optional().describe('Smooth curve through the points (default true); false for sharp corners'),
  fill: z.enum(['none', 'ink', 'paper', 'gray']).optional().describe('Fill a closed stroke: ink (solid), paper (hides what is behind), gray'),
  width: z.number().min(0.5).max(6).optional().describe('Line width, default 1.8'),
});

export const sketchSchema = z
  .object({
    type: z.literal('sketch'),
    id: z.string().optional().describe('So speech can come from it (a dragon, a robot)'),
    x: frac.describe('Left edge of the sketch box, panel fraction'),
    y: frac.describe('Top edge of the sketch box, panel fraction'),
    w: frac.describe('Box width, panel fraction'),
    h: frac.describe('Box height, panel fraction'),
    strokes: z.array(strokeSchema).min(1).max(40),
  })
  .describe('Draw anything the props do not have, as a few hand-drawn strokes inside a box. Points are 0..1 of the box, so the drawing moves and scales with it.');

export const seriesSchema = z.object({
  label: z.string().optional(),
  points: z.array(z.tuple([z.number(), z.number()])).min(2).describe('[x, y] in data units'),
  dashed: z.boolean().optional(),
  labelAt: z.number().optional().describe('Index of the point the label sits next to'),
});

export const chartSchema = z.object({
  type: z.literal('chart'),
  x: frac,
  y: frac,
  w: frac,
  h: frac,
  kind: z.enum(['line', 'bar']).default('line'),
  title: z.string().optional(),
  xLabel: z.string().optional(),
  yLabel: z.string().optional(),
  log: z.boolean().optional().describe('Log scale on y'),
  xTicks: z.array(z.tuple([z.number(), z.string()])).optional(),
  yTicks: z.array(z.tuple([z.number(), z.string()])).optional(),
  xRange: z.tuple([z.number(), z.number()]).optional(),
  yRange: z.tuple([z.number(), z.number()]).optional(),
  series: z.array(seriesSchema).default([]),
  bars: z.array(z.tuple([z.string(), z.number()])).optional(),
  notes: z
    .array(z.object({ x: z.number(), y: z.number(), text: z.string(), dx: z.number().optional(), dy: z.number().optional() }))
    .optional()
    .describe('Arrows pointing at data points, with text offset by dx, dy pixels'),
});

export const crowdSchema = z.object({
  type: z.literal('crowd'),
  x: frac,
  y: frac,
  w: frac,
  h: frac,
  count: z.number().int().min(1).max(4000),
  scale: z.number().optional(),
  poses: z.array(z.enum(POSES)).optional(),
  hold: z.array(z.enum(HELD)).optional(),
  facing: z.enum(['left', 'right', 'mixed']).optional(),
  seed: z.string().optional(),
  color: z.string().optional(),
});

export const elementSchema = z.discriminatedUnion('type', [
  figureSchema,
  saySchema,
  textSchema,
  labelSchema,
  propSchema,
  lineSchema,
  shapeSchema,
  chartSchema,
  crowdSchema,
  sketchSchema,
]);

export const BACKGROUNDS = ['white', 'black', 'gray', 'glow', 'night', 'dusk', 'paper'] as const;

export const panelSchema = z.object({
  w: z.number().positive().optional().describe('Relative width within its row; default 1'),
  bg: z.enum(BACKGROUNDS).optional(),
  border: z.boolean().optional(),
  caption: z.string().optional().describe('Narration in a box at the top-left'),
  captionBox: z.boolean().optional().describe('false: narration as plain text across the top'),
  elements: z.array(elementSchema).default([]),
});

export const rowSchema = z.object({
  h: z.number().min(30).max(2000).describe('Row height in px; a normal row is about 180'),
  panels: z.array(panelSchema).min(1),
});

export const comicSchema = z.object({
  title: z.string(),
  alt: z.string().optional().describe('The hover text'),
  width: z.number().positive().max(1200).optional().describe('Default 740'),
  seed: z.string().optional(),
  rows: z.array(rowSchema).min(1).max(60),
});

export type Comic = z.input<typeof comicSchema>;
export type ComicParsed = z.output<typeof comicSchema>;
export type Row = z.input<typeof rowSchema>;
export type Panel = z.input<typeof panelSchema>;
export type Element = z.input<typeof elementSchema>;
export type ElementParsed = z.output<typeof elementSchema>;
export type FigureEl = z.output<typeof figureSchema>;
export type SayEl = z.output<typeof saySchema>;
export type TextEl = z.output<typeof textSchema>;
export type LabelEl = z.output<typeof labelSchema>;
export type PropEl = z.output<typeof propSchema>;
export type LineEl = z.output<typeof lineSchema>;
export type ShapeEl = z.output<typeof shapeSchema>;
export type ChartEl = z.output<typeof chartSchema>;
export type CrowdEl = z.output<typeof crowdSchema>;
export type SketchEl = z.output<typeof sketchSchema>;
