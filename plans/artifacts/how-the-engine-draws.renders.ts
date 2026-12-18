// Renders for plans/artifacts/how-the-engine-draws.tsx, drawn by the engine itself.
// Run: bun plans/artifacts/how-the-engine-draws.renders.ts  → writes how-the-engine-draws.data.ts beside it.

import { readFileSync, writeFileSync } from 'node:fs';
import { HAIR, HATS, HELD, lettering, POSES, PROPS, renderComic, type Comic, type Hat, type Held, type Hair, type PoseName, type PropKind } from '../../packages/comic/src/index';
import type { propSchema } from '../../packages/comic/src/schema';
import type { z } from 'zod';
import { drawFigure, placeFigure, type FigureSpec } from '../../packages/comic/src/figure';
import { Ink, Pen, dirDown, fmt, pt, add, mul, smooth, straight, type Pt } from '../../packages/comic/src/pen';
import { rng } from '../../packages/comic/src/rng';

const here = new URL('.', import.meta.url).pathname;
const ttf = readFileSync(new URL('../../packages/comic/fonts/xkcd-script.ttf', import.meta.url));
const font = lettering(ttf.buffer.slice(ttf.byteOffset, ttf.byteOffset + ttf.byteLength));

const svg = (w: number, h: number, ink: Ink, extra = ''): string =>
  scoped(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${ink.defsSvg()}<g fill="none" stroke-linecap="round" stroke-linejoin="round">${ink.body()}</g>${extra}</svg>`);

// Many renders share one HTML page, and every render numbers its clip paths from c1: give each its own ids.
let scopeN = 0;
function scoped(svgText: string): string {
  const pre = `r${++scopeN}`;
  const ids = new Set([...svgText.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1] ?? ''));
  return svgText.replace(/\b(id="|url\(#|href="#)([^")]+)/g, (all, lead: string, id: string) => (ids.has(id) ? `${lead}${pre}-${id}` : all));
}

const ACCENT = '#2563eb';
const label = (x: number, y: number, text: string, anchor = 'start', size = 11, color = ACCENT): string =>
  `<text x="${fmt(x)}" y="${fmt(y)}" font-family="ui-sans-serif,system-ui,sans-serif" font-size="${size}" fill="${color}" text-anchor="${anchor}">${text}</text>`;

function figureSvg(spec: Omit<FigureSpec, 'x' | 'ground'>, w = 90, h = 110, seed = 'f'): string {
  const ink = new Ink();
  drawFigure(ink, rng(seed), { x: w / 2, ground: h - 8, ...spec });
  return svg(w, h, ink);
}

// 1. The skeleton: joints and the two angles of one arm.
function skeleton(): string {
  const ink = new Ink();
  const W = 520;
  const H = 300;
  const s = 2.7;
  const ground = 270;
  const wave: FigureSpec = { x: 150, ground, facing: 'right', pose: 'wave', scale: s };
  drawFigure(ink, rng('skel'), wave);
  const j = placeFigure(wave).joints;
  const sit: FigureSpec = { x: 390, ground, facing: 'right', pose: 'sit', scale: s, chair: true };
  drawFigure(ink, rng('skel2'), sit);
  const k = placeFigure(sit).joints;
  let extra = `<line x1="20" y1="${ground}" x2="${W - 20}" y2="${ground}" stroke="#a1a1aa" stroke-width="1"/>`;
  const dot = (p: Pt): string => `<circle cx="${fmt(p.x)}" cy="${fmt(p.y)}" r="3.6" fill="#fff" stroke="${ACCENT}" stroke-width="1.6"/>`;
  for (const p of [j.head, j.shoulder, j.hip, j.elbowF, j.handF, j.elbowB, j.handB, j.kneeF, j.footF, j.kneeB, j.footB]) extra += dot(p);
  for (const p of [k.hip, k.kneeF, k.footF]) extra += dot(p);
  extra += label(j.head.x - 34, j.head.y - 20, 'head', 'end');
  extra += label(j.shoulder.x - 14, j.shoulder.y + 4, 'shoulder', 'end');
  extra += label(j.hip.x + 12, j.hip.y + 4, 'hip');
  extra += label(j.elbowF.x + 26, j.elbowF.y + 8, 'elbow');
  extra += label(j.handF.x + 10, j.handF.y + 4, 'hand');
  extra += label(j.kneeF.x + 12, j.kneeF.y + 4, 'knee');
  extra += label(j.footF.x + 10, j.footF.y - 6, 'foot');
  // Angle 1: upper arm from straight down.
  const down = add(j.shoulder, mul(dirDown(0), 46));
  extra += `<line x1="${fmt(j.shoulder.x)}" y1="${fmt(j.shoulder.y)}" x2="${fmt(down.x)}" y2="${fmt(down.y)}" stroke="${ACCENT}" stroke-dasharray="3 3" stroke-width="1.2"/>`;
  const arc = (c: Pt, r: number, a0: number, a1: number): string => {
    const pts: Pt[] = [];
    for (let i = 0; i <= 24; i++) pts.push(add(c, mul(dirDown(a0 + ((a1 - a0) * i) / 24), r)));
    return `<path d="${straight(pts)}" stroke="${ACCENT}" stroke-width="1.4" fill="none"/>`;
  };
  extra += arc(j.shoulder, 22, 0, 118);
  extra += label(j.shoulder.x + 26, j.shoulder.y + 22, '118°');
  // Angle 2: forearm, also from straight down.
  const down2 = add(j.elbowF, mul(dirDown(0), 30));
  extra += `<line x1="${fmt(j.elbowF.x)}" y1="${fmt(j.elbowF.y)}" x2="${fmt(down2.x)}" y2="${fmt(down2.y)}" stroke="${ACCENT}" stroke-dasharray="3 3" stroke-width="1.2"/>`;
  extra += arc(j.elbowF, 14, 0, 166);
  extra += label(j.elbowF.x + 22, j.elbowF.y - 14, '166°');
  // The seated hip: solved from the legs.
  extra += `<line x1="${fmt(k.hip.x - 60)}" y1="${fmt(k.hip.y)}" x2="${fmt(k.hip.x + 70)}" y2="${fmt(k.hip.y)}" stroke="${ACCENT}" stroke-dasharray="3 3" stroke-width="1.2"/>`;
  extra += label(k.hip.x + 74, k.hip.y + 4, 'hip');
  extra += label(150, 292, 'wave  armF [118, 166]', 'middle', 12, '#3f3f46');
  extra += label(400, 292, 'sit  legF [88, 2]', 'middle', 12, '#3f3f46');
  return svg(W, H + 8, ink, extra);
}

// 2. The pen: one line three ways, and how a line is built.
function penWobble(): string {
  const ink = new Ink();
  let extra = '';
  [0, 1, 2].forEach((wob, i) => {
    const pen = new Pen(rng(`pen${i}`), wob);
    const y = 36 + i * 64;
    ink.stroke(pen.line(pt(110, y), pt(330, y)), { width: 2.2 });
    ink.stroke(pen.rect(360, y - 22, 60, 40), { width: 2 });
    ink.stroke(pen.circle(pt(470, y - 2), 20), { width: 2 });
    extra += label(96, y + 4, ['wobble 0', 'wobble 1 (xkcd)', 'wobble 2'][i] ?? '', 'end', 12, '#3f3f46');
  });
  return svg(520, 200, ink, extra);
}

function penBuild(): string {
  const ink = new Ink();
  let extra = '';
  const a = pt(30, 70);
  const b = pt(490, 70);
  const pen = new Pen(rng('build'), 1);
  const pts = pen.wander(a, b, 6);
  extra += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#d4d4d8" stroke-width="1.5" stroke-dasharray="4 4"/>`;
  ink.stroke(smooth(pts), { width: 2.2 });
  for (const p of pts) extra += `<circle cx="${fmt(p.x)}" cy="${fmt(p.y)}" r="3" fill="${ACCENT}"/>`;
  return svg(520, 110, ink, extra);
}

// 3. Lettering: the same words three times, and with the hand turned off.
function letters(): string {
  const ink = new Ink();
  const size = font.sizeForCap(15);
  let extra = '';
  const rows: { text: string; seed: string; jitter: number; note: string }[] = [
    { text: 'I write *really good* code.', seed: 'a', jitter: 0, note: 'jitter 0: the font as typeset' },
    { text: 'I write *really good* code.', seed: 'a', jitter: 1, note: 'jitter 1, seed a' },
    { text: 'I write *really good* code.', seed: 'b', jitter: 1, note: 'jitter 1, seed b' },
    { text: 'I write *really good* code.', seed: 'c', jitter: 1, note: 'jitter 1, seed c' },
  ];
  rows.forEach((row, i) => {
    const y = 34 + i * 38;
    const out = font.line(row.text, 20, y, size, rng(row.seed), { jitter: row.jitter });
    ink.fill(out.d, '#000');
    ink.fill(out.emph, '#000');
    extra += label(330, y - 4, row.note, 'start', 11, '#71717a');
  });
  return svg(520, 172, ink, extra);
}

// 4. Comics through the public renderer.
const render = (comic: Comic): { svg: string; warnings: string[] } => {
  const r = renderComic(comic, font);
  return { svg: scoped(r.svg), warnings: r.warnings };
};

export const EXAMPLE: Comic = {
  title: 'Merge',
  width: 520,
  rows: [
    {
      h: 190,
      panels: [
        {
          elements: [
            { type: 'figure', id: 'me', x: 0.3, pose: 'type', facing: 'right', desk: 'monitor', look: { hair: 'short' } },
            { type: 'say', who: 'me', text: 'Ship it?' },
            { type: 'say', who: 'me.computer', style: 'electronic', text: 'All 412 tests pass.' },
          ],
        },
        {
          w: 1.3,
          elements: [
            { type: 'figure', id: 'me', x: 0.25, pose: 'point', facing: 'right', look: { hair: 'short' } },
            { type: 'prop', kind: 'magic-box', id: 'opus', x: 0.72, value: 1 },
            { type: 'say', who: 'me', text: 'Did you write *any* tests that can fail?' },
            { type: 'say', who: 'opus', style: 'electronic', text: "You're absolutely right!" },
          ],
        },
      ],
    },
  ],
};

const cramped: Comic = {
  title: 'Cramped',
  width: 300,
  rows: [
    {
      h: 150,
      panels: [
        {
          elements: [
            { type: 'figure', id: 'a', x: 0.3, pose: 'talk', facing: 'right' },
            { type: 'figure', id: 'b', x: 0.72, pose: 'stand', facing: 'left', look: { hair: 'long' } },
            { type: 'prop', kind: 'whiteboard', x: 0.5, y: 0.55, w: 0.5, h: 0.3, text: 'Q3 PLAN' },
            { type: 'say', who: 'a', text: 'So the plan is we rewrite the whole thing in a language neither of us has heard of, because the model said it was ideal.' },
            { type: 'say', who: 'b', text: 'Sounds good to me honestly.' },
          ],
        },
      ],
    },
  ],
};
const fixed: Comic = {
  title: 'Cramped, fixed',
  width: 300,
  rows: [
    {
      h: 190,
      panels: [
        {
          elements: [
            { type: 'figure', id: 'a', x: 0.26, pose: 'talk', facing: 'right' },
            { type: 'figure', id: 'b', x: 0.76, pose: 'stand', facing: 'left', look: { hair: 'long' } },
            { type: 'say', who: 'a', text: "We rewrite it in a language we've never heard of." },
            { type: 'say', who: 'b', text: 'Sounds good.' },
          ],
        },
      ],
    },
  ],
};

// 5. Custom drawing with what the DSL already has: tweak, line and shape.
const KITE_W = 520 - 6;
const KITE_H = 230;
const flyer = placeFigure({ x: 0.2 * KITE_W, ground: 0.93 * KITE_H, facing: 'right', pose: 'stand', tweak: { armF: [112, 150], armB: [-30, -20], lean: -4 } });
const hand: [number, number] = [Math.round((flyer.joints.handF.x / KITE_W) * 1000) / 1000, Math.round((flyer.joints.handF.y / KITE_H) * 1000) / 1000];
const custom: Comic = {
  title: 'Kite',
  width: 520,
  rows: [
    {
      h: 230,
      panels: [
        {
          elements: [
            { type: 'figure', x: 0.2, pose: 'stand', facing: 'right', tweak: { armF: [112, 150], armB: [-30, -20], lean: -4 }, look: { hair: 'messy' } },
            { type: 'line', points: [[0.62, 0.12], [0.74, 0.04], [0.82, 0.16], [0.7, 0.28], [0.62, 0.12]] },
            { type: 'line', points: [[0.62, 0.12], [0.82, 0.16]] },
            { type: 'line', points: [[0.74, 0.04], [0.7, 0.28]] },
            { type: 'line', curve: true, points: [[0.7, 0.28], [0.66, 0.38], [0.71, 0.46], [0.65, 0.55]] },
            { type: 'line', curve: true, points: [hand, [0.4, 0.3], [0.55, 0.22], [0.7, 0.28]], width: 1 },
            { type: 'shape', shape: 'blob', x: 0.84, y: 0.84, w: 0.1, h: 0.08, fill: '#000' },
            { type: 'label', x: 0.9, y: 0.6, text: 'rock', to: [0.86, 0.8] },
            { type: 'prop', kind: 'ground', x: 0.5 },
          ],
        },
      ],
    },
  ],
};

// 6. Every prop, one small panel each.
type PropIn = z.input<typeof propSchema>;
const PROP_OVERRIDES: Partial<Record<PropKind, Partial<Omit<PropIn, 'type' | 'kind'>> & { bg?: 'night' }>> = {
  whiteboard: { w: 0.8, h: 0.5, y: 0.75, text: 'TODO' },
  screen: { w: 0.8, h: 0.55, y: 0.7, text: 'SLIDE 1' },
  terminal: { w: 0.86, h: 0.6, y: 0.8, lines: ['$ git init', '$ claude'] },
  editor: { w: 0.86, h: 0.6, y: 0.8, lines: ['for (x of xs)', '~ total += x'] },
  browser: { w: 0.86, h: 0.6, y: 0.8, text: 'slop.dested.com' },
  frame: { w: 0.6, h: 0.5, y: 0.7, text: 'HOME' },
  tablet: { w: 0.5, h: 0.6, y: 0.85 },
  phone: { w: 0.3, h: 0.6, y: 0.85 },
  'wall-grid': { w: 0.86, h: 0.5, y: 0.7 },
  calendar: { w: 0.6, h: 0.6, y: 0.8 },
  'app-grid': { w: 0.6, h: 0.6, y: 0.8 },
  'sticky-notes': { w: 0.7, h: 0.5, y: 0.7 },
  ceiling: { y: 0.3, variant: 'cracked' },
  stars: { bg: 'night' },
  moon: { y: 0.5, bg: 'night' },
  fireworks: { y: 0.6, bg: 'night' },
  sun: { y: 0.5 },
  cloud: { y: 0.5 },
  banner: { y: 0.4, w: 0.8, text: 'SHIP IT' },
  'folder-pile': { lines: ['orbital', 'mmo'] },
  button: { text: 'MERGE' },
  'magic-box': { value: 1 },
  crt: { scale: 1.6 },
  laptop: { scale: 1.6 },
  'mac-mini': { scale: 1.8 },
  drive: { scale: 1.6 },
  carrot: { scale: 2 },
  speaker: { scale: 1.5 },
  gift: { scale: 1.4 },
  cobweb: { y: 0.35, x: 0.8, scale: 1.6 },
  clock: { y: 0.6, value: 2.5, scale: 1.8 },
  plant: { scale: 1.4 },
};

function propPanels(): { kind: string; svg: string }[] {
  return PROPS.map((kind) => {
    const o = PROP_OVERRIDES[kind] ?? {};
    const { bg, ...rest } = o;
    const el: PropIn = { type: 'prop', kind, x: 0.5, ...rest };
    const comic: Comic = { title: kind, width: 150, rows: [{ h: 112, panels: [{ bg, elements: [el] }] }] };
    return { kind, svg: scoped(renderComic(comic, font).svg) };
  });
}

const held = HELD.filter((h): h is Exclude<Held, 'none'> => h !== 'none');
const holdPose = (h: Held): PoseName => (h === 'balloon' || h === 'sparkler' || h === 'flag' ? 'point-up' : h === 'phone' ? 'phone' : h === 'keyboard' || h === 'laptop' || h === 'box' ? 'hold' : h === 'cane' ? 'stand' : 'hold');

const data = {
  skeleton: skeleton(),
  penWobble: penWobble(),
  penBuild: penBuild(),
  letters: letters(),
  poses: POSES.map((pose) => ({ name: pose, svg: figureSvg({ facing: 'right', pose, chair: ['type', 'sit', 'sit-slump', 'sit-back'].includes(pose) }, 90, 110, pose) })),
  hair: HAIR.map((h: Hair) => ({ name: h, svg: figureSvg({ facing: 'right', pose: 'stand', look: { hair: h } }, 70, 100, `h${h}`) })),
  hats: HATS.map((h: Hat) => ({ name: h, svg: figureSvg({ facing: 'right', pose: 'stand', look: { hat: h } }, 70, 110, `t${h}`) })),
  held: held.map((h) => ({ name: h, svg: figureSvg({ facing: 'right', pose: holdPose(h), hold: h }, 80, 120, `held${h}`) })),
  example: render(EXAMPLE),
  cramped: render(cramped),
  fixed: render(fixed),
  custom: render(custom),
  props: propPanels(),
};

const out = `// Generated by how-the-engine-draws.renders.ts: do not edit.\nexport const R = ${JSON.stringify(data)} as const;\n\nexport const EXAMPLE_JSON = ${JSON.stringify(JSON.stringify(EXAMPLE, null, 2))};\nexport const CUSTOM_JSON = ${JSON.stringify(JSON.stringify(custom.rows[0]?.panels[0]?.elements, null, 2))};\nexport const CRAMPED_WARNINGS = ${JSON.stringify(data.cramped.warnings)};\n`;
writeFileSync(`${here}how-the-engine-draws.data.ts`, out);
console.log(
  JSON.stringify({
    kb: Math.round(out.length / 1024),
    warnings: { example: data.example.warnings, cramped: data.cramped.warnings, fixed: data.fixed.warnings, custom: data.custom.warnings },
    propsKb: Math.round(JSON.stringify(data.props).length / 1024),
  }),
);
