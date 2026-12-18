// Demo renders that explain the engine: the skeleton, the pen, lettering, speech warnings, custom drawing, and sheets
// of every pose, look, held thing and prop. The site's How it works page and the explainer doc both draw from here.

import type { z } from 'zod';
import { drawFigure, HAIR, HATS, HELD, placeFigure, POSES, type FigureSpec, type Hair, type Hat, type Held, type PoseName } from './figure';
import type { Lettering } from './font';
import { add, dirDown, fmt, Ink, mul, Pen, pt, smooth, straight, type Pt } from './pen';
import { renderComic } from './render';
import { rng } from './rng';
import { PROPS, type Comic, type PropKind, type propSchema } from './schema';

const svg = (w: number, h: number, ink: Ink, extra = ''): string =>
  scoped(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${ink.defsSvg()}<g fill="none" stroke-linecap="round" stroke-linejoin="round">${ink.body()}</g>${extra}</svg>`);

// Many renders share one HTML page, and every render numbers its clip paths from c1: give each its own ids.
let scopeN = 0;
export function scoped(svgText: string): string {
  const pre = `r${++scopeN}`;
  const ids = new Set([...svgText.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1] ?? ''));
  return svgText.replace(/\b(id="|url\(#|href="#)([^")]+)/g, (all, lead: string, id: string) => (ids.has(id) ? `${lead}${pre}-${id}` : all));
}

const ACCENT = '#2563eb';
const label = (x: number, y: number, text: string, anchor = 'start', size = 11, color = ACCENT): string =>
  `<text x="${fmt(x)}" y="${fmt(y)}" font-family="ui-sans-serif,system-ui,sans-serif" font-size="${size}" fill="${color}" text-anchor="${anchor}">${text}</text>`;

export function figureSvg(spec: Omit<FigureSpec, 'x' | 'ground'>, w = 90, h = 110, seed = 'f'): string {
  const ink = new Ink();
  drawFigure(ink, rng(seed), { x: w / 2, ground: h - 8, ...spec });
  return svg(w, h, ink);
}

// 1. The skeleton: joints and the two angles of one arm.
export function skeleton(): string {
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
export function penWobble(): string {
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

export function penBuild(): string {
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
export function letters(font: Lettering): string {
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
export const render = (comic: Comic, font: Lettering): { svg: string; warnings: string[] } => {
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

export const CRAMPED: Comic = {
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
export const FIXED: Comic = {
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
export const KITE: Comic = {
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

export function propPanels(font: Lettering): { kind: string; svg: string }[] {
  return PROPS.map((kind) => {
    const o = PROP_OVERRIDES[kind] ?? {};
    const { bg, ...rest } = o;
    const el: PropIn = { type: 'prop', kind, x: 0.5, ...rest };
    const comic: Comic = { title: kind, width: 150, rows: [{ h: 112, panels: [{ bg, elements: [el] }] }] };
    return { kind, svg: scoped(renderComic(comic, font).svg) };
  });
}



// A sketch: something no prop draws, as a handful of strokes in a box.
const ring = (cx: number, cy: number, rx: number, ry: number, n = 10): [number, number][] =>
  Array.from({ length: n }, (_, i): [number, number] => {
    const a = (i / n) * Math.PI * 2;
    return [Math.round((cx + Math.cos(a) * rx) * 1000) / 1000, Math.round((cy + Math.sin(a) * ry) * 1000) / 1000];
  });

export const SKETCHED: Comic = {
  title: 'Duck',
  width: 520,
  rows: [
    {
      h: 210,
      panels: [
        {
          elements: [
            { type: 'figure', id: 'dev', x: 0.2, pose: 'think', facing: 'right', look: { hair: 'short' } },
            {
              type: 'sketch',
              id: 'duck',
              x: 0.56,
              y: 0.4,
              w: 0.34,
              h: 0.53,
              strokes: [
                { points: [[0.08, 0.55], [0.25, 0.46], [0.55, 0.52], [0.8, 0.46], [0.97, 0.3], [0.95, 0.68], [0.72, 0.95], [0.3, 0.98], [0.06, 0.8]], closed: true, fill: 'paper' },
                { points: ring(0.27, 0.3, 0.12, 0.19), closed: true, fill: 'paper' },
                { points: [[0.16, 0.27], [0.0, 0.32], [0.16, 0.37]], closed: true, curve: false, fill: 'ink' },
                { points: ring(0.25, 0.25, 0.018, 0.028, 6), closed: true, fill: 'ink', width: 1 },
                { points: [[0.45, 0.64], [0.6, 0.58], [0.74, 0.66], [0.6, 0.76]] },
              ],
            },
            { type: 'say', who: 'dev', text: "It's probably a race condition." },
            { type: 'say', who: 'duck', text: 'Explain it to me out loud. *Slowly.*' },
          ],
        },
      ],
    },
  ],
};

/** Items laid out in a labelled grid, as one SVG (labels in the page's sans, so it reads at any size). */
export function sheet(items: readonly { name: string; svg: string }[], cols: number, cellW: number, cellH: number, labelH = 18): string {
  const rows = Math.ceil(items.length / cols);
  const H = rows * (cellH + labelH);
  const inner = items
    .map((it, i) => {
      const x = (i % cols) * cellW;
      const y = Math.floor(i / cols) * (cellH + labelH);
      const vb = /viewBox="([^"]+)"/.exec(it.svg)?.[1] ?? `0 0 ${cellW} ${cellH}`;
      const nested = it.svg.replace(/^<svg[^>]*>/, `<svg x="${x}" y="${y}" width="${cellW}" height="${cellH}" viewBox="${vb}">`);
      return `${nested}<text x="${x + cellW / 2}" y="${y + cellH + 12}" font-family="ui-monospace,Menlo,monospace" font-size="10" fill="#71717a" text-anchor="middle">${it.name}</text>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cols * cellW} ${H}" width="${cols * cellW}" height="${H}">${inner}</svg>`;
}

export const DEMOS = ['skeleton', 'pen-wobble', 'pen-build', 'letters', 'example', 'cramped', 'fixed', 'kite', 'sketch', 'poses', 'hair', 'hats', 'held', 'props'] as const;
export type DemoName = (typeof DEMOS)[number];

export const held = HELD.filter((h): h is Exclude<Held, 'none'> => h !== 'none');
export const holdPose = (h: Held): PoseName => (h === 'balloon' || h === 'sparkler' || h === 'flag' ? 'point-up' : h === 'phone' ? 'phone' : h === 'cane' ? 'stand' : 'hold');
const SEATED_POSES: readonly PoseName[] = ['type', 'sit', 'sit-slump', 'sit-back'];

/** One demo as SVG. Deterministic: the same name always draws the same picture. */
export function demo(name: DemoName, font: Lettering): string {
  switch (name) {
    case 'skeleton':
      return skeleton();
    case 'pen-wobble':
      return penWobble();
    case 'pen-build':
      return penBuild();
    case 'letters':
      return letters(font);
    case 'example':
      return render(EXAMPLE, font).svg;
    case 'cramped':
      return render(CRAMPED, font).svg;
    case 'fixed':
      return render(FIXED, font).svg;
    case 'kite':
      return render(KITE, font).svg;
    case 'sketch':
      return render(SKETCHED, font).svg;
    case 'poses':
      return sheet(POSES.map((pose) => ({ name: pose, svg: figureSvg({ facing: 'right', pose, chair: SEATED_POSES.includes(pose) }, 90, 110, pose) })), 7, 90, 110);
    case 'hair':
      return sheet(HAIR.map((h: Hair) => ({ name: h, svg: figureSvg({ facing: 'right', pose: 'stand', look: { hair: h } }, 70, 100, `h${h}`) })), 10, 70, 100);
    case 'hats':
      return sheet(HATS.map((h: Hat) => ({ name: h, svg: figureSvg({ facing: 'right', pose: 'stand', look: { hat: h } }, 70, 110, `t${h}`) })), 12, 70, 110);
    case 'held':
      return sheet(held.map((h) => ({ name: h, svg: figureSvg({ facing: 'right', pose: holdPose(h), hold: h }, 80, 120, `held${h}`) })), 10, 80, 120);
    case 'props':
      return sheet(propPanels(font).map((p) => ({ name: p.kind, svg: p.svg })), 6, 150, 112);
  }
}

/** The warnings the cramped example produces (shown next to it). */
export const crampedWarnings = (font: Lettering): string[] => render(CRAMPED, font).warnings;
