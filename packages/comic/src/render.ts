// Comic spec → SVG. Rows of panels, each panel clipped, figures first, then props in order, then lettering on top.

import { drawChart } from './chart';
import { drawCrowd } from './crowd';
import { drawFigure, heldTextBox } from './figure';
import type { Lettering } from './font';
import { Ink, Pen, fmt, pt, type Pt } from './pen';
import { deskFor, drawProp, type Anchor } from './props';
import { rng, type Rng } from './rng';
import {
  comicSchema,
  type Comic,
  type ComicParsed,
  type ElementParsed,
  type FigureEl,
  type LabelEl,
  type LineEl,
  type SayEl,
  type ShapeEl,
  type SketchEl,
  type TextEl,
} from './schema';
import { DEFAULT_CAP, cloud, drawBlock, drawTail, lineHeight, measureBlock, tailEnd, wrap, type Block } from './text';

export const COMIC_WIDTH = 740;
const MARGIN = 3;
const GUTTER = 11;
const BORDER = 1.9;
const PAD = 7;

export type PanelCtx = {
  ink: Ink;
  font: Lettering;
  r: Rng;
  pen: Pen;
  /** Panel size in px. Panel content is drawn in panel-local coordinates. */
  W: number;
  H: number;
  /** Ink colour: black on light panels, white on dark ones. */
  color: string;
  paper: string;
  dark: boolean;
  anchors: Map<string, Anchor>;
  /** Areas lettering should avoid: figures, and the free text and labels speech must not cover. */
  blocked: Blocked[];
  /** Boxes of screens, boards and frames, so speech can step off them. */
  props: { x0: number; y0: number; x1: number; y1: number; kind: string }[];
  /** The panel has something to sit on (a couch or bed), so seated figures don't get a chair by default. */
  hasSeat: boolean;
  warnings: string[];
};

type Blocked = { x0: number; y0: number; x1: number; y1: number; kind: 'figure' | 'text' | 'label'; text?: string; line?: { a: Pt; b: Pt } };

const SEATED = new Set(['type', 'sit', 'sit-slump', 'sit-back']);

export type Rendered = { svg: string; width: number; height: number; warnings: string[] };

/** Where each row starts and how tall it is, in comic px: for crops (link-preview cards) and anchors. */
export function rowBoxes(comic: Comic): { y: number; h: number }[] {
  let y = MARGIN;
  return comic.rows.map((row) => {
    const box = { y, h: row.h };
    y += row.h + GUTTER;
    return box;
  });
}

/**
 * The biggest comic, in pixels at 1x, that the server will turn into a PNG: rasterizing past this ran a small box out
 * of memory (Ceiling, the longest so far, is 5.6M at 1x; its 2x was 22M and crashed the server).
 */
export const MAX_AREA = 8_000_000;

/** The size renderComic would draw the comic at, without drawing it. */
export function comicSize(input: Comic): { width: number; height: number } {
  const comic = comicSchema.parse(input);
  const last = rowBoxes(comic).at(-1);
  return { width: comic.width ?? COMIC_WIDTH, height: Math.round(last ? last.y + last.h + MARGIN : 2 * MARGIN - GUTTER) };
}

/** `rows`: draw only these rows (by index, stacked), with the same hand-wobble they have in the whole comic. */
export function renderComic(input: Comic, font: Lettering, opts: { background?: string; rows?: readonly number[] } = {}): Rendered {
  const comic: ComicParsed = comicSchema.parse(input);
  const width = comic.width ?? COMIC_WIDTH;
  const ink = new Ink();
  const warnings: string[] = [];
  const seed = comic.seed ?? comic.title;
  let y = MARGIN;
  comic.rows.forEach((row, ri) => {
    if (opts.rows && !opts.rows.includes(ri)) return;
    const totalW = width - MARGIN * 2 - GUTTER * (row.panels.length - 1);
    const weight = row.panels.reduce((s, p) => s + (p.w ?? 1), 0);
    let x = MARGIN;
    row.panels.forEach((panel, pi) => {
      const pw = (totalW * (panel.w ?? 1)) / weight;
      const r = rng(`${seed}/${ri}/${pi}`);
      renderPanel(ink, font, r, panel, x, y, pw, row.h, warnings, `${ri}.${pi}`);
      x += pw + GUTTER;
    });
    y += row.h + GUTTER;
  });
  const height = Math.round(y - GUTTER + MARGIN);
  if (!opts.rows && width * height > MAX_AREA) {
    warnings.push(`the comic is ${width}x${height}px, too big to draw; use fewer or shorter rows (at most ${MAX_AREA / 1_000_000} million px)`);
  }
  const bg = opts.background ?? '#fff';
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `${ink.defsSvg()}<rect width="100%" height="100%" fill="${bg}"/>${ink.body()}</svg>`;
  return { svg, width, height, warnings };
}

function renderPanel(
  ink: Ink,
  font: Lettering,
  r: Rng,
  panel: ComicParsed['rows'][number]['panels'][number],
  X: number,
  Y: number,
  W: number,
  H: number,
  warnings: string[],
  where: string,
): void {
  const bg = panel.bg ?? 'white';
  const dark = bg === 'black' || bg === 'night' || bg === 'glow' || bg === 'gray' || bg === 'dusk';
  const clipId = ink.id('c');
  ink.def(`<clipPath id="${clipId}"><rect x="${fmt(X)}" y="${fmt(Y)}" width="${fmt(W)}" height="${fmt(H)}"/></clipPath>`);
  ink.raw(`<g clip-path="url(#${clipId})"><g transform="translate(${fmt(X)} ${fmt(Y)})">`);
  paintBackground(ink, r, bg, W, H);
  const ctx: PanelCtx = {
    ink,
    font,
    r,
    pen: new Pen(r, 1),
    W,
    H,
    color: dark ? '#fff' : '#000',
    paper: dark ? '#000' : '#fff',
    dark,
    anchors: new Map(),
    blocked: [],
    props: [],
    hasSeat: panel.elements.some((e) => e.type === 'prop' && (e.kind === 'couch' || e.kind === 'bed')),
    warnings,
  };
  // Measure the caption first (speech starts below it) but draw it last, over anything that reaches the top.
  const caption = panel.caption ? captionLayout(ctx, panel.caption, panel.captionBox ?? true) : null;
  const top = caption ? caption.bottom : PAD;

  const says: SayEl[] = [];
  for (const el of panel.elements) {
    if (el.type === 'say') says.push(el);
    else drawElement(ctx, el, where);
  }
  layoutSpeech(ctx, says, top);
  caption?.draw();
  ink.raw('</g></g>');
  if (panel.border ?? true) {
    const pen = new Pen(r.fork('border'), 0.35);
    ink.stroke(pen.rect(X, Y, W, H, 0.5), { width: BORDER });
  }
}

function paintBackground(ink: Ink, r: Rng, bg: string, W: number, H: number): void {
  if (bg === 'white') return;
  if (bg === 'black') ink.raw(`<rect width="${fmt(W)}" height="${fmt(H)}" fill="#000"/>`);
  if (bg === 'gray') ink.raw(`<rect width="${fmt(W)}" height="${fmt(H)}" fill="#7a7a7a"/>`);
  if (bg === 'paper') ink.raw(`<rect width="${fmt(W)}" height="${fmt(H)}" fill="#f4f1e8"/>`);
  if (bg === 'glow') {
    const id = ink.id('g');
    ink.def(`<radialGradient id="${id}" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#9a9a9a"/><stop offset="0.55" stop-color="#3a3a3a"/><stop offset="1" stop-color="#050505"/></radialGradient>`);
    ink.raw(`<rect width="${fmt(W)}" height="${fmt(H)}" fill="url(#${id})"/>`);
  }
  if (bg === 'dusk') {
    const id = ink.id('g');
    ink.def(`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050505"/><stop offset="0.7" stop-color="#2b2b2b"/><stop offset="1" stop-color="#585858"/></linearGradient>`);
    ink.raw(`<rect width="${fmt(W)}" height="${fmt(H)}" fill="url(#${id})"/>`);
  }
  if (bg === 'night') {
    const id = ink.id('g');
    ink.def(`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#020202"/><stop offset="1" stop-color="#1e1e1e"/></linearGradient>`);
    ink.raw(`<rect width="${fmt(W)}" height="${fmt(H)}" fill="url(#${id})"/>`);
    const n = Math.round((W * H) / 900);
    let d = '';
    const s = r.fork('stars');
    for (let i = 0; i < n; i++) {
      const x = s.range(0, W);
      const y = s.range(0, H) ** 1.0;
      const rr = s.next() < 0.93 ? s.range(0.25, 0.7) : s.range(0.8, 1.4);
      d += `M${fmt(x - rr)} ${fmt(y)}a${fmt(rr)} ${fmt(rr)} 0 1 0 ${fmt(rr * 2)} 0a${fmt(rr)} ${fmt(rr)} 0 1 0 ${fmt(-rr * 2)} 0`;
    }
    ink.fill(d, '#fff', 0.85);
  }
}

function captionLayout(ctx: PanelCtx, text: string, box: boolean): { bottom: number; draw: () => void } {
  const cap = DEFAULT_CAP;
  const maxW = Math.min(ctx.W - 2 * PAD - 6, Math.max(140, ctx.W * 0.92));
  const lines = wrap(ctx.font, text, cap, maxW);
  const m = measureBlock(ctx.font, lines, cap);
  const block: Block = { x: PAD, y: PAD - 1, w: m.w, h: m.h, lines, cap, align: 'left' };
  return {
    bottom: block.y + m.h + (box ? 14 : 10),
    draw: () => {
      if (box) {
        const bx1 = block.x + m.w + 6;
        const by1 = block.y + m.h + 6;
        ctx.ink.fill(`M0 0H${fmt(bx1)}V${fmt(by1)}H0Z`, ctx.paper);
        ctx.ink.stroke(ctx.pen.poly([pt(bx1, -2), pt(bx1, by1), pt(-2, by1)], false, 0.2), { width: 1.6, color: ctx.color });
      }
      drawBlock(ctx.ink, ctx.font, ctx.r, block, ctx.color);
    },
  };
}

function drawElement(ctx: PanelCtx, el: Exclude<ElementParsed, SayEl>, where: string): void {
  switch (el.type) {
    case 'figure':
      return drawFigureEl(ctx, el);
    case 'prop':
      drawProp(ctx, el);
      return;
    case 'text':
      return drawTextEl(ctx, el);
    case 'label':
      return drawLabel(ctx, el);
    case 'line':
      return drawLine(ctx, el);
    case 'shape':
      return drawShape(ctx, el);
    case 'chart':
      return drawChart(ctx, el);
    case 'crowd':
      return drawCrowd(ctx, el);
    case 'sketch':
      return drawSketch(ctx, el);
  }
  void where;
}

function drawFigureEl(ctx: PanelCtx, el: FigureEl): void {
  const placed = drawFigure(ctx.ink, ctx.r, {
    x: el.x * ctx.W,
    ground: (el.y ?? 0.93) * ctx.H,
    facing: el.facing,
    pose: el.pose,
    scale: el.scale,
    look: el.look,
    hold: el.hold,
    rotate: el.rotate,
    lift: el.lift,
    // Nobody sits on air: a seated pose gets a chair unless the panel has a couch or bed, or the spec says chair: false.
    chair: el.chair ?? (el.desk !== undefined || (SEATED.has(el.pose) && !ctx.hasSeat && !el.lift)),
    holdText: el.holdText,
    tweak: el.tweak,
    opaque: el.opaque,
    color: ctx.color,
    paper: ctx.paper,
  });
  if (el.desk) {
    const a = deskFor(ctx, el.x * ctx.W, (el.y ?? 0.93) * ctx.H, el.facing, el.desk, el.scale ?? 1);
    if (el.id) ctx.anchors.set(`${el.id}.computer`, a);
  }
  if (el.id) ctx.anchors.set(el.id, { x: placed.joints.head.x, y: placed.joints.head.y, r: placed.headR });
  const h = placed.joints.head;
  ctx.blocked.push({ x0: h.x - placed.headR - 2, y0: h.y - placed.headR - 4, x1: h.x + placed.headR + 2, y1: placed.bounds.y1, kind: 'figure' });
  if (el.holdText && el.hold) {
    const b = heldTextBox(placed, el.hold);
    if (b) {
      const fit = (c: number): string[] => wrap(ctx.font, el.holdText ?? '', c, b.w - 2);
      let c = Math.min(7, b.h / 2.2);
      let lines = fit(c);
      while (c > 2.6 && measureBlock(ctx.font, lines, c).h > b.h - 2) {
        c -= 0.3;
        lines = fit(c);
      }
      const m = measureBlock(ctx.font, lines, c);
      drawBlock(ctx.ink, ctx.font, ctx.r, { x: b.x + (b.w - m.w) / 2, y: b.y + (b.h - m.h) / 2, w: m.w, h: m.h, lines, cap: c, align: 'center' }, ctx.color, { jitter: 0.5 });
    }
  }
  if (el.look?.shirt) {
    const { neck, hip } = placed.joints;
    const cap = 5.5 * (el.scale ?? 1);
    const size = ctx.font.sizeForCap(cap);
    const w = ctx.font.measure(el.look.shirt, size);
    const at = pt((neck.x + hip.x) / 2, (neck.y + hip.y) / 2 + 3);
    const lx = at.x + (placed.dir > 0 ? 6 : -6 - w);
    const drawn = ctx.font.line(el.look.shirt, lx, at.y, size, ctx.r, { jitter: 0.5 });
    ctx.ink.fill(drawn.d + drawn.emph, ctx.color);
  }
}

function drawTextEl(ctx: PanelCtx, el: TextEl): void {
  const cap = el.size ?? DEFAULT_CAP;
  const upper = !el.keepCase;
  const lines = el.width ? wrap(ctx.font, el.text, cap, el.width, upper) : el.text.split('\n');
  const m = measureBlock(ctx.font, lines, cap, upper);
  const align = el.align ?? 'center';
  const ax = el.x * ctx.W;
  let x = align === 'center' ? ax - m.w / 2 : align === 'right' ? ax - m.w : ax;
  let y = el.y * ctx.H - m.h / 2;
  // Keep unrotated text inside its panel: a block that spills over an edge is pulled back in, and one that can't
  // fit is reported so the writer can shorten it.
  if (!el.rotate) {
    const inset = el.box ? 6 : 2;
    if (m.w > ctx.W - 2 * inset || m.h > ctx.H - 2 * inset) ctx.warnings.push(`text "${el.text.slice(0, 24)}…" is bigger than its panel; shorten it, lower size, or widen the panel`);
    x = Math.max(inset, Math.min(ctx.W - inset - m.w, x));
    y = Math.max(inset, Math.min(ctx.H - inset - m.h, y));
  }
  const color = el.color ?? ctx.color;
  const rot = el.rotate ? ` transform="rotate(${fmt(el.rotate)} ${fmt(ax)} ${fmt(el.y * ctx.H)})"` : '';
  if (rot) ctx.ink.raw(`<g${rot}>`);
  if (el.box) {
    ctx.ink.fill(ctx.pen.rect(x - 5, y - 5, m.w + 10, m.h + 10, 0.2), ctx.paper);
    ctx.ink.stroke(ctx.pen.rect(x - 5, y - 5, m.w + 10, m.h + 10, 0.3), { width: 1.5, color });
  }
  drawBlock(ctx.ink, ctx.font, ctx.r, { x, y, w: m.w, h: m.h, lines, cap, align, upper }, color, { bold: cap >= 14 });
  if (rot) ctx.ink.raw('</g>');
  const pad = el.box ? 8 : 3;
  ctx.blocked.push({ ...turnedBox(x - pad, y - pad, x + m.w + pad, y + m.h + pad, el.rotate ?? 0, ax, el.y * ctx.H), kind: 'text', text: el.text });
}

/** The upright box around a box turned `deg` about (cx, cy). */
function turnedBox(x0: number, y0: number, x1: number, y1: number, deg: number, cx: number, cy: number): { x0: number; y0: number; x1: number; y1: number } {
  if (!deg) return { x0, y0, x1, y1 };
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [px, py] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const) {
    xs.push(cx + (px - cx) * c - (py - cy) * s);
    ys.push(cy + (px - cx) * s + (py - cy) * c);
  }
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

function drawLabel(ctx: PanelCtx, el: LabelEl): void {
  const cap = el.size ?? DEFAULT_CAP * 0.95;
  const lines = el.text.split('\n');
  const m = measureBlock(ctx.font, lines, cap);
  const cx = el.x * ctx.W;
  const cy = el.y * ctx.H;
  const block: Block = { x: cx - m.w / 2, y: cy - m.h / 2, w: m.w, h: m.h, lines, cap, align: 'center' };
  drawBlock(ctx.ink, ctx.font, ctx.r, block, ctx.color);
  const target = pt(el.to[0] * ctx.W, el.to[1] * ctx.H);
  const from = edgeToward(block, target, 3);
  const end = pt(target.x + (from.x - target.x) * 0.08, target.y + (from.y - target.y) * 0.08);
  ctx.ink.stroke(ctx.pen.line(from, end, 0.3), { width: 1.2, color: ctx.color });
  if (el.arrow) arrowHead(ctx, from, end, 1.2);
  ctx.blocked.push({ x0: block.x - 3, y0: block.y - 3, x1: block.x + m.w + 3, y1: block.y + m.h + 3, kind: 'label', text: el.text, line: { a: from, b: end } });
}

function edgeToward(b: { x: number; y: number; w: number; h: number }, t: Pt, gap: number): Pt {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const dx = t.x - cx;
  const dy = t.y - cy;
  const sx = dx === 0 ? Infinity : (b.w / 2 + gap) / Math.abs(dx);
  const sy = dy === 0 ? Infinity : (b.h / 2 + gap) / Math.abs(dy);
  const s = Math.min(sx, sy);
  return pt(cx + dx * s, cy + dy * s);
}

export function arrowHead(ctx: PanelCtx, from: Pt, to: Pt, width: number): void {
  const a = Math.atan2(to.y - from.y, to.x - from.x);
  const L = 6;
  const p1 = pt(to.x - L * Math.cos(a - 0.45), to.y - L * Math.sin(a - 0.45));
  const p2 = pt(to.x - L * Math.cos(a + 0.45), to.y - L * Math.sin(a + 0.45));
  ctx.ink.stroke(ctx.pen.poly([p1, to, p2], false, 0.1), { width, color: ctx.color });
}

function drawLine(ctx: PanelCtx, el: LineEl): void {
  const pts = el.points.map(([x, y]) => pt(x * ctx.W, y * ctx.H));
  const d = el.curve ? ctx.pen.curve(pts, 0.4) : ctx.pen.poly(pts, false, 0.4);
  const width = el.width ?? 1.4;
  ctx.ink.stroke(d, { width, color: el.color ?? ctx.color, dash: el.dashed ? '4 4' : undefined });
  const a = pts[pts.length - 2];
  const b = pts[pts.length - 1];
  if (el.arrow && a && b) arrowHead(ctx, a, b, width);
}

function drawShape(ctx: PanelCtx, el: ShapeEl): void {
  const x = el.x * ctx.W;
  const y = el.y * ctx.H;
  const w = el.w * ctx.W;
  const h = el.h * ctx.H;
  let d = '';
  if (el.shape === 'rect') d = ctx.pen.rect(x, y, w, h, 0.4);
  else if (el.shape === 'circle') d = ctx.pen.ellipse(pt(x + w / 2, y + h / 2), w / 2, h / 2, 0, 0.5);
  else {
    const r = rng(el.seed ?? `${x},${y}`);
    const n = 12;
    const pts: Pt[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const k = 0.78 + r.next() * 0.3;
      pts.push(pt(x + w / 2 + Math.cos(a) * (w / 2) * k, y + h / 2 + Math.sin(a) * (h / 2) * k));
    }
    d = ctx.pen.curve(pts, 0.3, true);
  }
  if (el.fill) ctx.ink.fill(d, el.fill);
  if (el.stroke ?? true) ctx.ink.stroke(d, { width: 1.8, color: ctx.color });
}

function drawSketch(ctx: PanelCtx, el: SketchEl): void {
  const x0 = el.x * ctx.W;
  const y0 = el.y * ctx.H;
  const w = el.w * ctx.W;
  const h = el.h * ctx.H;
  const fills = { ink: ctx.color, paper: ctx.paper, gray: ctx.dark ? '#555' : '#ddd' } as const;
  for (const stroke of el.strokes) {
    const pts = stroke.points.map(([px, py]) => pt(x0 + px * w, y0 + py * h));
    const closed = stroke.closed ?? false;
    const d = (stroke.curve ?? true) ? ctx.pen.curve(pts, 0.4, closed) : ctx.pen.poly(pts, closed, 0.4);
    const fill = stroke.fill && stroke.fill !== 'none' ? fills[stroke.fill] : null;
    if (fill) ctx.ink.fill(d, fill);
    ctx.ink.stroke(d, { width: stroke.width ?? 1.8, color: ctx.color });
  }
  // Speech steps off a sketch the way it does off a screen, and can come from it.
  ctx.props.push({ x0, y0, x1: x0 + w, y1: y0 + h, kind: 'sketch' });
  if (el.id) ctx.anchors.set(el.id, { x: x0 + w / 2, y: y0 + h * 0.2, r: Math.min(w, h) * 0.2 });
}

// ---------- speech ----------

type Placed = { say: SayEl; block: Block; target: { x: number; y: number; r: number } | null; edge: 'left' | 'right' | 'top' | null };

function layoutSpeech(ctx: PanelCtx, says: SayEl[], top: number): void {
  let cursor = top;
  const placed: Placed[] = [];
  // Free text and labels are drawn before speech; speech settles below any it would land on, so a scene line like
  // "3 hours later" is read first and never printed over.
  const words = ctx.blocked.filter((b) => b.kind !== 'figure');
  // Provisional tails (block bottom → head) so later blocks can step around them.
  const tails: { a: Pt; b: Pt }[] = [];
  for (const say of says) {
    const cap = say.size ?? (say.style === 'shout' ? DEFAULT_CAP * 1.15 : DEFAULT_CAP);
    const maxW = say.width ?? Math.max(88, Math.min(172, ctx.W * 0.55));
    const upper = !say.keepCase;
    const lines = wrap(ctx.font, say.text, cap, Math.min(maxW, ctx.W - 2 * PAD), upper);
    const m = measureBlock(ctx.font, lines, cap, upper);
    const anchor = ctx.anchors.get(say.who);
    const edge = say.who === 'off-left' ? 'left' : say.who === 'off-right' ? 'right' : say.who === 'off-top' ? 'top' : null;
    if (!anchor && !edge) ctx.warnings.push(`say: no figure or prop with id "${say.who}"`);
    const target = anchor ?? null;
    const hx = target ? target.x : edge === 'left' ? 0 : edge === 'right' ? ctx.W : ctx.W / 2;
    const leftHalf = hx < ctx.W / 2;
    const clampX = (x: number): number => Math.max(PAD, Math.min(ctx.W - PAD - m.w, x));
    let x: number;
    let y: number;
    if (say.at) {
      x = say.at[0] * ctx.W;
      y = say.at[1] * ctx.H;
    } else {
      x = clampX(leftHalf ? hx - Math.min(m.w * 0.3, 26) : hx - m.w + Math.min(m.w * 0.3, 26));
      const prev = placed[placed.length - 1];
      if (prev && prev.say.who === say.who) x = clampX(leftHalf ? prev.block.x + 8 : prev.block.x + prev.block.w - m.w - 8);
      // Pack upward: below any block it overlaps sideways, but still read after the previous block.
      const pad = say.style === 'thought' ? 12 : 0;
      const packY = (bx: number): number => {
        let py = top;
        for (const q of placed) {
          const b = q.block;
          const qpad = (q.say.style === 'thought' ? 12 : 0) + pad;
          if (bx < b.x + b.w + 8 + qpad && bx + m.w > b.x - 8 - qpad) py = Math.max(py, b.y + b.h + 9 + qpad);
        }
        if (prev) {
          const pb = prev.block;
          const leftOfPrev = bx + m.w <= pb.x + pb.w * 0.5;
          py = Math.max(py, pb.y + lineHeight(cap) * (leftOfPrev ? Math.max(1, pb.lines.length) : 0.9));
        }
        // Only text it actually meets moves it, so speech can still sit above a sign lower in the panel.
        for (let moved = true, n = 0; moved && n < words.length + 1; n++) {
          moved = false;
          for (const w of words) {
            // The boxes carry their own padding, so touching is the test.
            if (bx < w.x1 && bx + m.w > w.x0 && py < w.y1 && py + m.h > w.y0) {
              py = w.y1 + 6;
              moved = true;
            }
          }
        }
        return py;
      };
      y = packY(x);
      void cursor;
      // Step around tails of earlier blocks that pass through this band.
      for (const t of tails) {
        const yMid = y + m.h / 2;
        if (yMid < Math.min(t.a.y, t.b.y) || yMid > Math.max(t.a.y, t.b.y)) continue;
        const k = (yMid - t.a.y) / (t.b.y - t.a.y || 1);
        const tx = t.a.x + (t.b.x - t.a.x) * k;
        if (tx > x - 9 && tx < x + m.w + 9) {
          const right = clampX(tx + 11);
          const left = clampX(tx - 11 - m.w);
          const fitsRight = right >= tx + 9;
          const fitsLeft = left + m.w <= tx - 9;
          if (fitsRight && (!fitsLeft || hx >= tx)) x = right;
          else if (fitsLeft) x = left;
        }
      }
      // Slide sideways off props it would sit on (screens, boards), if there's room.
      for (const b of ctx.props) {
        const hit = x < b.x1 + 3 && x + m.w > b.x0 - 3 && y < b.y1 + 3 && y + m.h > b.y0 - 3;
        if (!hit) continue;
        const toLeft = clampX(b.x0 - 6 - m.w);
        const toRight = clampX(b.x1 + 6);
        const fitsLeft = toLeft + m.w <= b.x0 - 3;
        const fitsRight = toRight >= b.x1 + 3;
        // Step to the speaker's side of the prop first, so the tail doesn't cross the panel.
        const speakerRight = hx >= (b.x0 + b.x1) / 2;
        if (fitsRight && (speakerRight || !fitsLeft)) x = toRight;
        else if (fitsLeft) x = toLeft;
      }
      // A sideways step can land on an earlier block: settle below it again.
      y = Math.max(y, packY(x));
      if (target && y + m.h > target.y - target.r - 6) ctx.warnings.push(`say "${say.text.slice(0, 24)}…": text runs down past ${say.who}'s head; shorten it, widen the panel, or make the row taller`);
      for (const b of ctx.props) {
        if (x < b.x1 && x + m.w > b.x0 && y < b.y1 && y + m.h > b.y0) ctx.warnings.push(`say "${say.text.slice(0, 24)}…": text sits on top of a ${b.kind}; move the prop or the text`);
      }
      if (y + m.h > ctx.H - PAD) ctx.warnings.push(`say "${say.text.slice(0, 24)}…": text runs off the bottom of the panel; shorten it, widen the panel, or make the row taller`);
    }
    for (const w of words) {
      const label = `the ${w.kind} "${(w.text ?? '').slice(0, 24)}"`;
      if (x < w.x1 && x + m.w > w.x0 && y < w.y1 && y + m.h > w.y0) ctx.warnings.push(`say "${say.text.slice(0, 24)}…": text sits on top of ${label}; move one of them`);
      else if (w.line && segmentHits(w.line.a, w.line.b, { x0: x - 2, y0: y - 2, x1: x + m.w + 2, y1: y + m.h + 2 })) {
        ctx.warnings.push(`say "${say.text.slice(0, 24)}…": the line from ${label} runs through it; move the label or what it points at`);
      }
      else if (target && say.tail !== false && segmentHits(pt(Math.max(x + 3, Math.min(x + m.w - 3, target.x)), y + m.h + 3), pt(target.x, target.y - target.r), w)) {
        ctx.warnings.push(`say "${say.text.slice(0, 24)}…": its tail cuts through ${label}; move the text off the line from the words to ${say.who}`);
      }
    }
    const block: Block = { x, y, w: m.w, h: m.h, lines, cap, align: say.align ?? 'left', upper };
    placed.push({ say, block, target, edge });
    if (target) {
      const fx = Math.max(x + 3, Math.min(x + m.w - 3, target.x));
      tails.push({ a: pt(fx, y + m.h + 3), b: pt(target.x, target.y - target.r) });
    }
    cursor = y + m.h + (say.style === 'thought' ? 16 : 9);
  }

  for (let i = 0; i < placed.length; i++) {
    const p = placed[i];
    if (!p) continue;
    const { say, block, target, edge } = p;
    const style = say.style ?? 'speech';
    if (style === 'thought') {
      const d = cloud(ctx.pen, ctx.r, block.x, block.y, block.w, block.h);
      ctx.ink.fill(d, ctx.paper);
      ctx.ink.stroke(d, { width: 1.3, color: ctx.color });
    }
    drawBlock(ctx.ink, ctx.font, ctx.r, block, ctx.color, { bold: style === 'shout' });
    if (say.tail === false) continue;
    const next = placed[i + 1];
    const chained = next && next.say.who === say.who && !next.say.at && (next.say.style ?? 'speech') === style;
    const below = block.y + block.h + (style === 'thought' ? 11 : 3);
    if (chained) {
      // A short tick down to the next block by the same speaker; that block carries the tail.
      const nb = next.block;
      const x = Math.max(Math.max(block.x, nb.x) + 4, Math.min(Math.min(block.x + block.w, nb.x + nb.w) - 4, target ? target.x : block.x + 10));
      ctx.ink.stroke(ctx.pen.line(pt(x, below), pt(x, nb.y - 2.5), 0.1), { width: 1.25, color: ctx.color });
      continue;
    }
    let to: Pt;
    let from: Pt;
    if (target) {
      const fx = Math.max(block.x + 3, Math.min(block.x + block.w - 3, target.x + (target.x < block.x + block.w / 2 ? 6 : -6)));
      from = pt(fx, below);
      if (target.y < block.y) from = pt(fx, block.y - 3);
      if (target.y >= block.y - 2 && target.y <= block.y + block.h + 2) {
        // Speaker level with the block: leave from the side.
        from = target.x < block.x ? pt(block.x - 3, block.y + block.h / 2) : pt(block.x + block.w + 3, block.y + block.h / 2);
      }
      to = tailEnd(from, target, style === 'thought' ? 4 : 3.5);
    } else if (edge === 'left') {
      from = pt(block.x - 3, block.y + block.h / 2);
      to = pt(-2, from.y + 6);
    } else if (edge === 'right') {
      from = pt(block.x + block.w + 3, block.y + block.h / 2);
      to = pt(ctx.W + 2, from.y + 6);
    } else {
      from = pt(block.x + block.w / 2, block.y - 3);
      to = pt(from.x + 4, -2);
    }
    drawTail(ctx.ink, ctx.pen, ctx.r, from, to, style, ctx.color);
  }
}

/** Whether the segment a→b passes through the box (shrunk by a point, so grazing an edge doesn't count). */
function segmentHits(a: Pt, b: Pt, box: { x0: number; y0: number; x1: number; y1: number }): boolean {
  const steps = Math.max(8, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 3));
  for (let i = 0; i <= steps; i++) {
    const x = a.x + ((b.x - a.x) * i) / steps;
    const y = a.y + ((b.y - a.y) * i) / steps;
    if (x > box.x0 + 1 && x < box.x1 - 1 && y > box.y0 + 1 && y < box.y1 - 1) return true;
  }
  return false;
}

export { lineHeight };
