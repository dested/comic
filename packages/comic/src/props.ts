// Props: the furniture of an xkcd panel. Each draws in panel pixels from (x = centre, y = floor) and may register an
// anchor so speech can point at it (a computer that says WELCOME!, a box that talks).

import { Pen, pt, type Pt } from './pen';
import type { PanelCtx } from './render';
import { rng, type Rng } from './rng';
import type { PropEl } from './schema';
import { drawBlock, measureBlock, wrap } from './text';

export type Anchor = { x: number; y: number; r: number };

type P = {
  ctx: PanelCtx;
  el: PropEl;
  x: number;
  y: number;
  s: number;
  d: 1 | -1;
  W: number;
  H: number;
  c: string;
  paper: string;
  pen: Pen;
  r: Rng;
};

const line = (p: P, a: Pt, b: Pt, w = 1.8, amount = 0.4): void => p.ctx.ink.stroke(p.pen.line(a, b, amount), { width: w, color: p.c });
const poly = (p: P, pts: Pt[], closed = false, w = 1.8, fill?: string): void => {
  const d = p.pen.poly(pts, closed, 0.35);
  if (fill) p.ctx.ink.fill(d, fill);
  p.ctx.ink.stroke(d, { width: w, color: p.c });
};
const rect = (p: P, x: number, y: number, w: number, h: number, sw = 1.8, fill?: string): void => {
  const d = p.pen.rect(x, y, w, h, 0.35);
  if (fill) p.ctx.ink.fill(d, fill);
  p.ctx.ink.stroke(d, { width: sw, color: p.c });
};
const text = (p: P, lines: string[], x: number, y: number, cap: number, align: 'left' | 'center' | 'right' = 'left', color?: string, upper = true): { w: number; h: number } => {
  const m = measureBlock(p.ctx.font, lines, cap, upper);
  const bx = align === 'center' ? x - m.w / 2 : align === 'right' ? x - m.w : x;
  drawBlock(p.ctx.ink, p.ctx.font, p.r, { x: bx, y, w: m.w, h: m.h, lines, cap, align, upper }, color ?? p.c, { jitter: 0.6 });
  return m;
};
/** Wavy grey "code" lines when a screen has no real text. */
const squiggles = (p: P, x: number, y: number, w: number, h: number, rows: number, color = '#888', indent = true): void => {
  const step = h / (rows + 0.5);
  let depth = 0;
  for (let i = 0; i < rows; i++) {
    if (indent) depth = Math.max(0, Math.min(3, depth + p.r.int(-1, 1)));
    const x0 = x + depth * 4 * p.s;
    const x1 = Math.min(x + w, x0 + p.r.range(0.25, 0.9) * (w - depth * 4 * p.s));
    const yy = y + step * (i + 0.8);
    p.ctx.ink.stroke(p.pen.line(pt(x0, yy), pt(x1, yy), 0.2), { width: 1.1 * Math.min(1, p.s), color });
  }
};

/** Lines of text on a screen. A line starting with "~" is ghost text (grey), the way autocomplete shows a suggestion. */
function screenText(p: P, el: PropEl, x: number, y: number, w: number, h: number, color: string, mono = false, center = false): void {
  const lines = el.lines ?? [];
  if (!lines.length) return;
  const fit = Math.max(3.2, Math.min(mono ? 9 : 7, (h - 6) / (lines.length * 1.62 + 0.4)));
  const cap = el.size ?? fit;
  const wrapped = lines.flatMap((l) => {
    const ghost = l.startsWith('~');
    const body = ghost ? l.slice(1) : l;
    const indent = mono ? (/^\s*/.exec(body)?.[0] ?? '') : '';
    const parts = wrap(p.ctx.font, body, cap, w - 6 - indent.length * cap * 0.6, !mono);
    return parts.map((t, i) => ({ t: (i === 0 ? indent : indent + '  ') + t, ghost }));
  });
  const total = wrapped.length * cap * 1.62;
  const y0 = center ? y + Math.max(3, (h - total) / 2) : y + 3;
  wrapped.forEach((ln, i) => text(p, [ln.t], center ? x + w / 2 : x + 3, y0 + i * cap * 1.62, cap, center ? 'center' : 'left', ln.ghost ? '#9a9a9a' : color, !mono));
}

const BOXED = new Set<PropEl['kind']>(['whiteboard', 'screen', 'terminal', 'editor', 'browser', 'frame', 'tablet', 'phone', 'wall-grid', 'calendar', 'app-grid']);

export function drawProp(ctx: PanelCtx, el: PropEl): Anchor | null {
  const s = el.scale ?? 1;
  const p: P = {
    ctx,
    el,
    x: el.x * ctx.W,
    y: (el.y ?? 0.93) * ctx.H,
    s,
    d: el.facing === 'left' ? -1 : 1,
    W: (el.w ?? 0.5) * ctx.W,
    H: (el.h ?? 0.3) * ctx.H,
    c: el.color ?? ctx.color,
    paper: ctx.paper,
    pen: ctx.pen,
    r: rng(el.seed ?? `${el.kind}/${el.x}/${el.y ?? ''}`),
  };
  const fn = DRAW[el.kind];
  const anchor = fn(p);
  if (BOXED.has(el.kind)) {
    const w = (el.w ?? 0.5) * ctx.W;
    const h = (el.h ?? 0.3) * ctx.H;
    ctx.props.push({ x0: p.x - w / 2, y0: p.y - h, x1: p.x + w / 2, y1: p.y, kind: el.kind });
  }
  if (el.id && anchor) ctx.anchors.set(el.id, anchor);
  return anchor;
}

// ---------- computers ----------

export function desk(p: P, computer: string): Anchor {
  // Side view. `facing` points from the sitter toward the desk; the near edge is the sitter's side.
  const { x, y, s, d } = p;
  const w = 50 * s;
  const top = y - 29 * s;
  const near = x - (d * w) / 2;
  const far = x + (d * w) / 2;
  poly(p, [pt(near, top), pt(far, top), pt(far, top + 3.5 * s), pt(near, top + 3.5 * s)], true, 1.8, p.paper);
  line(p, pt(near + d * 3 * s, top + 3.5 * s), pt(near + d * 3 * s, y));
  const dx0 = d > 0 ? far - 17 * s : far;
  rect(p, dx0, top + 3.5 * s, 17 * s, y - top - 3.5 * s, 1.8, p.paper);
  line(p, pt(dx0 + 4 * s, top + 12 * s), pt(dx0 + 13 * s, top + 12 * s), 1.2);
  if (computer !== 'laptop' && computer !== 'none') line(p, pt(near + d * 3 * s, top - 0.6 * s), pt(near + d * 14 * s, top - 0.6 * s), 2.6);
  if (computer === 'crt') return crtAt(p, near + d * 19 * s, top);
  if (computer === 'monitor') return monitorAt(p, near + d * 25 * s, top);
  if (computer === 'laptop') return laptopAt(p, near + d * 12 * s, top);
  return { x, y: top - 10 * s, r: 4 };
}

/** Side view of a tube monitor: a tall front bezel facing the sitter and a deep box behind it. */
function crtAt(p: P, fx: number, top: number): Anchor {
  const { s, d } = p;
  const fh = 23 * s;
  const depth = 19 * s;
  const base = top - 2 * s;
  const body = [pt(fx + d * 3 * s, base - 1 * s), pt(fx + d * 3 * s, base - fh + 1 * s), pt(fx + d * depth, base - fh + 4 * s), pt(fx + d * (depth + 1 * s), base - 3 * s)];
  poly(p, body, true, 1.8, p.paper);
  const bez = d > 0 ? fx : fx - 4 * s;
  rect(p, bez, base - fh, 4 * s, fh, 1.9, p.paper);
  poly(p, [pt(fx + d * 6 * s, base - 1 * s), pt(fx + d * 6 * s, top), pt(fx + d * 15 * s, top), pt(fx + d * 15 * s, base - 2 * s)], false, 1.6);
  return { x: fx + d * 8 * s, y: base - fh - 3 * s, r: 3 };
}

function monitorAt(p: P, mx: number, top: number): Anchor {
  const { s } = p;
  const mw = 4.5 * s;
  const mh = 24 * s;
  rect(p, mx - mw / 2, top - mh - 6 * s, mw, mh, 1.9, p.paper);
  line(p, pt(mx + p.d * 1 * s, top - 6 * s), pt(mx + p.d * 2 * s, top));
  line(p, pt(mx - 4 * s, top), pt(mx + 7 * s, top), 2);
  return { x: mx, y: top - mh - 8 * s, r: 3 };
}

function laptopAt(p: P, cx: number, top: number): Anchor {
  const { s, d } = p;
  const b0 = pt(cx - d * 8 * s, top - 1 * s);
  const b1 = pt(cx + d * 8 * s, top - 1 * s);
  line(p, b0, b1, 2.2);
  const hinge = b1;
  poly(p, [hinge, pt(hinge.x + d * 3 * s, hinge.y - 15 * s), pt(hinge.x + d * 1.4 * s, hinge.y - 15.6 * s), pt(hinge.x - d * 1.2 * s, hinge.y)], true, 1.8, p.paper);
  return { x: hinge.x + d * 2 * s, y: hinge.y - 18 * s, r: 3 };
}

/** A desk in front of a seated figure at (x, ground) facing `facing`. */
export function deskFor(ctx: PanelCtx, x: number, ground: number, facing: 'left' | 'right', computer: string, scale = 1, id?: string): Anchor {
  const d = facing === 'left' ? -1 : 1;
  const el: PropEl = { type: 'prop', kind: 'desk', x: (x + d * 40 * scale) / ctx.W, y: ground / ctx.H, scale, facing, variant: computer, id };
  return drawProp(ctx, el) ?? { x, y: ground, r: 3 };
}

// ---------- windows on screens ----------

function windowFrame(p: P, x: number, y: number, w: number, h: number, dark: boolean, title?: string): { x: number; y: number; w: number; h: number } {
  const bar = Math.max(8, 11 * p.s);
  rect(p, x, y, w, h, 1.8, dark ? '#111' : p.paper);
  p.ctx.ink.fill(p.pen.rect(x, y, w, bar, 0.1), dark ? '#444' : '#ddd');
  line(p, pt(x, y + bar), pt(x + w, y + bar), 1.4);
  for (let i = 0; i < 3; i++) p.ctx.ink.stroke(p.pen.circle(pt(x + 6 + i * 6, y + bar / 2), 1.6, 0.1), { width: 1, color: p.c });
  if (title) {
    const cap = Math.min(6, bar * 0.55);
    text(p, [title], x + w / 2, y + (bar - cap) / 2, cap, 'center', dark ? '#fff' : p.c);
  }
  return { x, y: y + bar, w, h: h - bar };
}

function terminal(p: P): Anchor {
  const w = p.W;
  const h = p.H;
  const x = p.x - w / 2;
  const y = p.y - h;
  const inner = windowFrame(p, x, y, w, h, true, p.el.text);
  screenText(p, { ...p.el, lines: p.el.lines ?? ['$ _'] }, inner.x + 2, inner.y + 2, inner.w - 4, inner.h - 4, '#fff', true);
  return { x: p.x, y: y - 4, r: 3 };
}

function editor(p: P): Anchor {
  const w = p.W;
  const h = p.H;
  const x = p.x - w / 2;
  const y = p.y - h;
  const inner = windowFrame(p, x, y, w, h, false, p.el.text);
  if (p.el.lines?.length) screenText(p, p.el, inner.x + 2, inner.y + 2, inner.w - 4, inner.h - 4, p.c, true);
  else {
    // gutter + code
    line(p, pt(inner.x + 12, inner.y), pt(inner.x + 12, inner.y + inner.h), 0.8);
    squiggles(p, inner.x + 16, inner.y + 2, inner.w - 22, inner.h - 4, Math.max(3, Math.round(inner.h / 9)));
  }
  return { x: p.x, y: y - 4, r: 3 };
}

function browser(p: P): Anchor {
  const w = p.W;
  const h = p.H;
  const x = p.x - w / 2;
  const y = p.y - h;
  const inner = windowFrame(p, x, y, w, h, false);
  const barH = Math.max(9, 12 * p.s);
  rect(p, inner.x + 6, inner.y + 4, inner.w - 12, barH, 1.2, p.paper);
  if (p.el.text) text(p, [p.el.text], inner.x + 10, inner.y + 4 + (barH - Math.min(6.5, barH * 0.55)) / 2, Math.min(6.5, barH * 0.55), 'left');
  const body = { x: inner.x + 6, y: inner.y + barH + 10, w: inner.w - 12, h: inner.h - barH - 14 };
  if (p.el.lines?.length) screenText(p, p.el, body.x, body.y, body.w, body.h, p.c);
  else squiggles(p, body.x, body.y, body.w, body.h, Math.max(2, Math.round(body.h / 10)), '#999', false);
  return { x: p.x, y: y - 4, r: 3 };
}

// ---------- the room ----------

function whiteboard(p: P): Anchor {
  const w = p.W;
  const h = p.H;
  const x = p.x - w / 2;
  const y = p.y - h;
  rect(p, x, y, w, h, 1.9, p.paper);
  line(p, pt(x + w * 0.2, y + h), pt(x + w * 0.2 - 4, y + h + 6), 1.4);
  if (p.el.lines?.length) screenText(p, p.el, x + 4, y + 4, w - 8, h - 8, p.c);
  else if (p.el.text) {
    const cap = p.el.size ?? 8;
    text(p, wrap(p.ctx.font, p.el.text, cap, w - 14), x + 7, y + 7, cap);
  }
  return { x: p.x, y: y - 4, r: 3 };
}

function screen(p: P): Anchor {
  const w = p.W;
  const h = p.H;
  const x = p.x - w / 2;
  const y = p.y - h;
  line(p, pt(x - 4, y), pt(x + w + 4, y), 2.6);
  rect(p, x, y + 2, w, h - 2, 1.7, p.paper);
  if (p.el.lines?.length) screenText(p, p.el, x + 6, y + 8, w - 12, h - 14, p.c);
  else if (p.el.text) {
    const cap = Math.min(14, h / 4);
    const lines = wrap(p.ctx.font, p.el.text, cap, w - 20);
    const m = measureBlock(p.ctx.font, lines, cap);
    text(p, lines, p.x, y + (h - m.h) / 2, cap, 'center');
  }
  return { x: p.x, y: y - 4, r: 3 };
}

function podium(p: P): Anchor {
  const { x, y, s } = p;
  poly(p, [pt(x - 11 * s, y), pt(x - 8 * s, y - 32 * s), pt(x + 8 * s, y - 32 * s), pt(x + 11 * s, y)], true, 1.9, p.paper);
  line(p, pt(x - 12 * s, y - 32 * s), pt(x + 12 * s, y - 34 * s), 2.2);
  line(p, pt(x + p.d * 6 * s, y - 33 * s), pt(x + p.d * 11 * s, y - 44 * s), 1.2);
  p.ctx.ink.fill(p.pen.disc(pt(x + p.d * 11.5 * s, y - 45 * s), 1.6 * s), p.c);
  return { x, y: y - 48 * s, r: 3 };
}

function stage(p: P): Anchor {
  const w = p.W;
  const x = p.x - w / 2;
  const h = 14 * p.s;
  rect(p, x, p.y - h, w, h, 1.9, p.paper);
  return { x: p.x, y: p.y - h, r: 2 };
}

function door(p: P): Anchor {
  const { x, y, s } = p;
  const w = 26 * s;
  const h = 62 * s;
  rect(p, x - w / 2, y - h, w, h, 1.9);
  p.ctx.ink.stroke(p.pen.circle(pt(x + p.d * w * 0.3, y - h * 0.48), 1.6 * s, 0.1), { width: 1.3, color: p.c });
  return { x, y: y - h - 4, r: 3 };
}

function windowProp(p: P): Anchor {
  const w = p.W || 40;
  const h = p.H || 40;
  const x = p.x - w / 2;
  const y = p.y - h;
  const night = p.el.variant === 'night';
  rect(p, x, y, w, h, 1.9, night ? '#111' : p.paper);
  line(p, pt(x + w / 2, y), pt(x + w / 2, y + h), 1.5);
  line(p, pt(x, y + h / 2), pt(x + w, y + h / 2), 1.5);
  if (night) {
    for (let i = 0; i < Math.round((w * h) / 200); i++) p.ctx.ink.fill(p.pen.disc(pt(x + p.r.range(2, w - 2), y + p.r.range(2, h - 2)), p.r.range(0.3, 0.8)), '#fff');
  }
  return { x: p.x, y: y - 4, r: 3 };
}

function wallGrid(p: P): Anchor {
  // A framed GitHub contribution graph: 7 rows of little squares, greys for commit counts.
  const w = p.W;
  const h = p.H;
  const x = p.x - w / 2;
  const y = p.y - h;
  const framed = p.el.variant !== 'bare';
  if (framed) rect(p, x, y, w, h, 2, p.paper);
  const pad = framed ? 5 : 0;
  const rows = 7;
  const cell = (h - pad * 2) / rows;
  const cols = Math.max(1, Math.floor((w - pad * 2) / cell));
  const busy = p.el.value ?? 0.6;
  const shades = ['#ebebeb', '#c6c6c6', '#9a9a9a', '#5e5e5e', '#262626'];
  let dByShade: string[] = shades.map(() => '');
  for (let c = 0; c < cols; c++) {
    for (let rr = 0; rr < rows; rr++) {
      const t = c / cols;
      const v = p.r.next() * (0.4 + busy * (p.el.variant === 'ramp' ? t * 1.6 : 1));
      const k = Math.max(0, Math.min(4, Math.floor(v * 5)));
      const cx = x + pad + c * cell + cell * 0.12;
      const cy = y + pad + rr * cell + cell * 0.12;
      const sz = cell * 0.76;
      dByShade[k] += `M${cx.toFixed(1)} ${cy.toFixed(1)}h${sz.toFixed(1)}v${sz.toFixed(1)}h${(-sz).toFixed(1)}Z`;
    }
  }
  dByShade.forEach((d, i) => p.ctx.ink.fill(d, shades[i] ?? '#000'));
  dByShade = [];
  return { x: p.x, y: y - 4, r: 3 };
}

function stickyNotes(p: P): Anchor {
  const n = p.el.value ?? 8;
  const w = p.W;
  const h = p.H;
  for (let i = 0; i < n; i++) {
    const sx = p.x - w / 2 + p.r.range(0, w - 12 * p.s);
    const sy = p.y - h + p.r.range(0, h - 12 * p.s);
    const sz = 11 * p.s;
    const d = p.pen.rect(sx, sy, sz, sz, 0.3);
    p.ctx.ink.fill(d, p.paper);
    p.ctx.ink.stroke(d, { width: 1.2, color: p.c });
    p.ctx.ink.stroke(p.pen.line(pt(sx + 2, sy + 4), pt(sx + sz - 3, sy + 4), 0.1), { width: 0.8, color: '#777' });
    p.ctx.ink.stroke(p.pen.line(pt(sx + 2, sy + 7), pt(sx + sz - 5, sy + 7), 0.1), { width: 0.8, color: '#777' });
  }
  return { x: p.x, y: p.y - h - 4, r: 3 };
}

function calendar(p: P): Anchor {
  const w = p.W || 40;
  const h = p.H || 34;
  const x = p.x - w / 2;
  const y = p.y - h;
  rect(p, x, y, w, h, 1.7, p.paper);
  p.ctx.ink.fill(p.pen.rect(x, y, w, h * 0.22, 0.1), p.c);
  if (p.el.text) text(p, [p.el.text], p.x, y + h * 0.04, Math.min(6, h * 0.14), 'center', p.paper);
  const cols = 7;
  const rows = 4;
  for (let i = 1; i < cols; i++) line(p, pt(x + (w * i) / cols, y + h * 0.22), pt(x + (w * i) / cols, y + h), 0.7, 0.1);
  for (let j = 1; j < rows; j++) line(p, pt(x, y + h * 0.22 + ((h * 0.78) * j) / rows), pt(x + w, y + h * 0.22 + ((h * 0.78) * j) / rows), 0.7, 0.1);
  return { x: p.x, y: y - 4, r: 3 };
}

function ladder(p: P): Anchor {
  const h = p.H;
  const { x, y, s } = p;
  const w = 14 * s;
  line(p, pt(x - w / 2, y), pt(x - w / 2 + 3, y - h), 1.8);
  line(p, pt(x + w / 2, y), pt(x + w / 2 + 3, y - h), 1.8);
  const n = Math.max(2, Math.floor(h / (11 * s)));
  for (let i = 1; i <= n; i++) {
    const yy = y - (h * i) / (n + 0.5);
    const off = ((y - yy) / h) * 3;
    line(p, pt(x - w / 2 + off, yy), pt(x + w / 2 + off, yy), 1.5, 0.1);
  }
  return { x, y: y - h - 4, r: 3 };
}

function ceiling(p: P): Anchor {
  // A slab across the panel at y: underside line, hatching above. Variants: solid, cracked, gone (a ragged hole).
  const y = p.y;
  const W = p.ctx.W;
  const v = p.el.variant ?? 'solid';
  const hole = p.el.w ? [p.x - p.W / 2, p.x + p.W / 2] : [W * 0.35, W * 0.65];
  const h0 = hole[0] ?? 0;
  const h1 = hole[1] ?? W;
  const spans = v === 'gone' ? [[-5, h0], [h1, W + 5]] : [[-5, W + 5]];
  for (const sp of spans) {
    const a = sp[0] ?? 0;
    const b = sp[1] ?? W;
    p.ctx.ink.fill(`M${a} ${-5}H${b}V${y}H${a}Z`, p.paper);
    line(p, pt(a, y), pt(b, y), 2.2, 0.3);
    for (let hx = a + 4; hx < b; hx += 7) line(p, pt(hx, y - 1), pt(hx + 6, y - 9), 0.9, 0.05);
  }
  if (v === 'gone') {
    // ragged edges of the hole, bits falling
    for (const ex of [h0, h1]) {
      const pts = [pt(ex, y), pt(ex + p.r.range(-4, 4), y - 4), pt(ex + p.r.range(-3, 3), y - 8), pt(ex, y - 13)];
      p.ctx.ink.stroke(p.pen.poly(pts, false, 0.2), { width: 1.6, color: p.c });
    }
    for (let i = 0; i < 5; i++) {
      const cx = p.r.range(h0 + 5, h1 - 5);
      const cy = y + p.r.range(5, 30);
      p.ctx.ink.fill(p.pen.poly([pt(cx, cy), pt(cx + 3, cy + 1), pt(cx + 1, cy + 3)], true, 0.1), p.c);
    }
  }
  if (v === 'cracked') {
    const cx = p.x;
    let cur = pt(cx, y);
    for (let i = 0; i < 4; i++) {
      const nxt = pt(cur.x + p.r.range(-12, 12), cur.y - p.r.range(2, 4));
      line(p, cur, nxt, 1.1, 0.1);
      cur = nxt;
    }
  }
  return { x: p.x, y: y + 4, r: 2 };
}

function couch(p: P): Anchor {
  const { x, y, s } = p;
  const w = 64 * s;
  const x0 = x - w / 2;
  poly(p, [pt(x0, y - 4 * s), pt(x0, y - 34 * s), pt(x0 + w, y - 34 * s), pt(x0 + w, y - 4 * s)], true, 1.9, p.paper);
  rect(p, x0 - 4 * s, y - 24 * s, 9 * s, 20 * s, 1.8, p.paper);
  rect(p, x0 + w - 5 * s, y - 24 * s, 9 * s, 20 * s, 1.8, p.paper);
  line(p, pt(x0 + 5 * s, y - 16 * s), pt(x0 + w - 5 * s, y - 16 * s), 1.6);
  line(p, pt(x0 + 2 * s, y - 4 * s), pt(x0 + 2 * s, y), 1.6);
  line(p, pt(x0 + w - 2 * s, y - 4 * s), pt(x0 + w - 2 * s, y), 1.6);
  return { x, y: y - 38 * s, r: 3 };
}

function bed(p: P): Anchor {
  const { x, y, s } = p;
  const w = 70 * s;
  const x0 = x - w / 2;
  rect(p, x0, y - 16 * s, w, 10 * s, 1.8, p.paper);
  line(p, pt(x0, y), pt(x0, y - 32 * s), 2);
  line(p, pt(x0 + w, y), pt(x0 + w, y - 22 * s), 2);
  p.ctx.ink.stroke(p.pen.ellipse(pt(x0 + 10 * s, y - 19 * s), 7 * s, 3 * s, 0, 0.2), { width: 1.5, color: p.c });
  return { x, y: y - 30 * s, r: 3 };
}

function table(p: P): Anchor {
  const { x, y, s } = p;
  const w = (p.el.w ? p.W : 56 * s) / 2;
  const top = y - 26 * s;
  line(p, pt(x - w, top), pt(x + w, top), 2.2);
  line(p, pt(x - w + 4 * s, top), pt(x - w + 6 * s, y), 1.8);
  line(p, pt(x + w - 4 * s, top), pt(x + w - 6 * s, y), 1.8);
  return { x, y: top - 4, r: 3 };
}

// ---------- outdoors ----------

function tree(p: P): Anchor {
  const { x, y, s } = p;
  const h = 70 * s;
  line(p, pt(x, y), pt(x + p.r.range(-2, 2), y - h * 0.5), 2.2);
  const blobs = 6;
  const pts: Pt[] = [];
  for (let i = 0; i < blobs * 3; i++) {
    const a = (i / (blobs * 3)) * Math.PI * 2;
    const rad = (i % 3 === 0 ? 1 : 0.84) * 24 * s;
    pts.push(pt(x + Math.cos(a) * rad * 1.05, y - h * 0.72 + Math.sin(a) * rad * 0.85));
  }
  p.ctx.ink.fill(p.pen.curve(pts, 0.4, true), p.paper);
  p.ctx.ink.stroke(p.pen.curve(pts, 0.4, true), { width: 1.8, color: p.c });
  return { x, y: y - h - 4, r: 3 };
}

function bush(p: P): Anchor {
  const { x, y, s } = p;
  const pts: Pt[] = [pt(x - 14 * s, y)];
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI + (i / 8) * Math.PI;
    pts.push(pt(x + Math.cos(a) * 14 * s, y - 2 + Math.sin(a) * 11 * s + (i % 2 ? 2 : 0)));
  }
  p.ctx.ink.stroke(p.pen.curve(pts, 0.3), { width: 1.7, color: p.c });
  return { x, y: y - 14 * s, r: 3 };
}

function cloudProp(p: P): Anchor {
  const { x, y, s } = p;
  const pts: Pt[] = [];
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = i % 2 ? 0.8 : 1.05;
    pts.push(pt(x + Math.cos(a) * 22 * s * k, y + Math.sin(a) * 9 * s * k));
  }
  p.ctx.ink.fill(p.pen.curve(pts, 0.3, true), p.paper);
  p.ctx.ink.stroke(p.pen.curve(pts, 0.3, true), { width: 1.5, color: p.c });
  return { x, y: y - 10 * s, r: 3 };
}

function sun(p: P): Anchor {
  const { x, y, s } = p;
  p.ctx.ink.stroke(p.pen.circle(pt(x, y), 9 * s, 0.3), { width: 1.7, color: p.c });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    line(p, pt(x + Math.cos(a) * 13 * s, y + Math.sin(a) * 13 * s), pt(x + Math.cos(a) * 18 * s, y + Math.sin(a) * 18 * s), 1.4, 0.1);
  }
  return { x, y, r: 10 * s };
}

function moon(p: P): Anchor {
  const { x, y, s } = p;
  const r = 9 * s;
  p.ctx.ink.fill(`M${x} ${y - r}A${r} ${r} 0 1 0 ${x} ${y + r}A${r * 0.75} ${r} 0 1 1 ${x} ${y - r}Z`, p.c);
  return { x, y, r };
}

function stars(p: P): Anchor {
  const n = p.el.value ?? 20;
  for (let i = 0; i < n; i++) {
    const sx = p.x - p.W / 2 + p.r.range(0, p.W);
    const sy = p.y - p.H + p.r.range(0, p.H);
    const big = p.r.next() < 0.2;
    if (big) {
      const k = p.r.range(2, 3.5) * p.s;
      line(p, pt(sx - k, sy), pt(sx + k, sy), 0.9, 0.05);
      line(p, pt(sx, sy - k), pt(sx, sy + k), 0.9, 0.05);
    } else p.ctx.ink.fill(p.pen.disc(pt(sx, sy), p.r.range(0.4, 0.9)), p.c);
  }
  return { x: p.x, y: p.y - p.H, r: 2 };
}

function skyline(p: P): Anchor {
  const w = p.W;
  const x0 = p.x - w / 2;
  let x = x0;
  const night = p.ctx.dark;
  while (x < x0 + w) {
    const bw = p.r.range(14, 34) * p.s;
    const bh = p.r.range(0.3, 1) * p.H;
    const d = p.pen.rect(x, p.y - bh, bw, bh + 3, 0.15);
    p.ctx.ink.fill(d, night ? '#0b0b0b' : p.paper);
    p.ctx.ink.stroke(d, { width: 1.5, color: p.c });
    for (let wy = p.y - bh + 5; wy < p.y - 4; wy += 7 * p.s) {
      for (let wx = x + 4; wx < x + bw - 4; wx += 6 * p.s) {
        if (p.r.next() < (night ? 0.35 : 0.5)) p.ctx.ink.fill(`M${wx.toFixed(1)} ${wy.toFixed(1)}h2.4v3h-2.4Z`, night ? '#e8e0b0' : '#999');
      }
    }
    x += bw + p.r.range(-2, 3);
  }
  return { x: p.x, y: p.y - p.H, r: 2 };
}

function ground(p: P): Anchor {
  const W = p.ctx.W;
  line(p, pt(-5, p.y), pt(W + 5, p.y), 1.6, 0.5);
  for (let i = 0; i < W / 22; i++) {
    const gx = p.r.range(0, W);
    line(p, pt(gx, p.y + 2), pt(gx + 2, p.y - 2), 0.8, 0.05);
  }
  return { x: p.x, y: p.y, r: 2 };
}

function hill(p: P): Anchor {
  const w = p.W;
  const h = p.H;
  const pts: Pt[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    pts.push(pt(p.x - w / 2 + w * t, p.y - Math.sin(t * Math.PI) * h));
  }
  p.ctx.ink.fill(p.pen.curve([...pts, pt(p.x + w / 2, p.y + 50), pt(p.x - w / 2, p.y + 50)], 0.2, true), p.ctx.dark ? '#0a0a0a' : p.paper);
  p.ctx.ink.stroke(p.pen.curve(pts, 0.3), { width: 1.8, color: p.c });
  return { x: p.x, y: p.y - h, r: 3 };
}

function car(p: P): Anchor {
  const { x, y, s, d } = p;
  const w = 56 * s;
  const x0 = x - w / 2;
  const body = [pt(x0, y - 6 * s), pt(x0, y - 16 * s), pt(x - d * 12 * s, y - 17 * s), pt(x - d * 6 * s, y - 27 * s), pt(x + d * 12 * s, y - 27 * s), pt(x + d * 18 * s, y - 17 * s), pt(x0 + w, y - 15 * s), pt(x0 + w, y - 6 * s)];
  poly(p, body, true, 1.9, p.paper);
  for (const k of [-1, 1]) {
    const c = pt(x + k * 17 * s, y - 5 * s);
    p.ctx.ink.fill(p.pen.disc(c, 6 * s), p.paper);
    p.ctx.ink.stroke(p.pen.circle(c, 6 * s, 0.2), { width: 1.9, color: p.c });
  }
  return { x, y: y - 30 * s, r: 3 };
}

// ---------- machines and boxes ----------

function serverRack(p: P): Anchor {
  const { x, y, s } = p;
  const w = 28 * s;
  const h = 70 * s;
  rect(p, x - w / 2, y - h, w, h, 1.9, p.paper);
  const n = 8;
  for (let i = 1; i < n; i++) {
    const yy = y - h + (h * i) / n;
    line(p, pt(x - w / 2, yy), pt(x + w / 2, yy), 1.1, 0.1);
    p.ctx.ink.fill(p.pen.disc(pt(x + w / 2 - 4 * s, yy - h / n / 2), 0.9 * s), p.c);
  }
  return { x, y: y - h - 4, r: 3 };
}

function macMini(p: P): Anchor {
  // A small flat box with rounded corners and a status light. No logos.
  const { x, y, s } = p;
  const w = 22 * s;
  const h = 6 * s;
  const d = `M${x - w / 2 + 2} ${y - h}H${x + w / 2 - 2}Q${x + w / 2} ${y - h} ${x + w / 2} ${y - h + 2}V${y}H${x - w / 2}V${y - h + 2}Q${x - w / 2} ${y - h} ${x - w / 2 + 2} ${y - h}Z`;
  p.ctx.ink.fill(d, p.paper);
  p.ctx.ink.stroke(p.pen.poly([pt(x - w / 2, y), pt(x - w / 2, y - h + 1.5), pt(x - w / 2 + 1.5, y - h), pt(x + w / 2 - 1.5, y - h), pt(x + w / 2, y - h + 1.5), pt(x + w / 2, y)], true, 0.2), { width: 1.7, color: p.c });
  p.ctx.ink.fill(p.pen.disc(pt(x + w / 2 - 3.5 * s, y - h / 2), 0.8 * s), p.c);
  return { x, y: y - h - 4, r: 3 };
}

function drive(p: P): Anchor {
  const { x, y, s } = p;
  const w = 26 * s;
  const h = 34 * s;
  rect(p, x - w / 2, y - h, w, h, 1.9, p.paper);
  p.ctx.ink.fill(p.pen.disc(pt(x + w / 2 - 4 * s, y - 4 * s), 1 * s), p.c);
  if (p.el.text) text(p, [p.el.text], x, y - h / 2 - 4 * s, Math.min(8, 7 * s), 'center');
  return { x, y: y - h - 4, r: 3 };
}

function magicBox(p: P): Anchor {
  // A plain cardboard-ish cube with light spilling out of the top. This is how the comic draws the model.
  const { x, y, s } = p;
  const w = 24 * s;
  const h = 20 * s;
  const dx = 8 * s;
  const dy = 6 * s;
  const glow = p.el.value ?? 1;
  const x0 = x - w / 2 - dx / 2;
  const front = [pt(x0, y), pt(x0, y - h), pt(x0 + w, y - h), pt(x0 + w, y)];
  const topFace = [pt(x0, y - h), pt(x0 + dx, y - h - dy), pt(x0 + w + dx, y - h - dy), pt(x0 + w, y - h)];
  const side = [pt(x0 + w, y), pt(x0 + w, y - h), pt(x0 + w + dx, y - h - dy), pt(x0 + w + dx, y - dy)];
  if (glow > 0) {
    const cx = x0 + w / 2 + dx / 2;
    const cy = y - h - dy / 2;
    const n = Math.round(7 + glow * 4);
    for (let i = 0; i < n; i++) {
      const a = Math.PI + (i / (n - 1)) * Math.PI;
      const r0 = (w / 2 + 3) * (0.7 + 0.1 * (i % 2));
      const r1 = r0 + (6 + glow * 8) * s * (i % 2 ? 0.7 : 1);
      line(p, pt(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.75), pt(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.75), 1.1, 0.05);
    }
  }
  poly(p, side, true, 1.8, p.paper);
  poly(p, topFace, true, 1.8, p.ctx.dark ? '#fff' : '#f2f2f2');
  poly(p, front, true, 1.9, p.paper);
  return { x: x0 + w / 2 + dx / 2, y: y - h - dy / 2, r: 6 * s };
}

function frame(p: P): Anchor {
  const w = p.W || 40;
  const h = p.H || 30;
  const x = p.x - w / 2;
  const y = p.y - h;
  rect(p, x, y, w, h, 2, p.paper);
  rect(p, x + 3, y + 3, w - 6, h - 6, 1);
  if (p.el.lines?.length) screenText(p, p.el, x + 4, y + 4, w - 8, h - 8, p.c, false, true);
  else if (p.el.text) {
    const cap = Math.min(9, h / 4);
    const lines = wrap(p.ctx.font, p.el.text, cap, w - 12);
    const m = measureBlock(p.ctx.font, lines, cap);
    text(p, lines, p.x, y + (h - m.h) / 2, cap, 'center');
  }
  return { x: p.x, y: y - 4, r: 3 };
}

function easel(p: P): Anchor {
  const { x, y, s } = p;
  line(p, pt(x - 12 * s, y), pt(x, y - 62 * s), 1.6);
  line(p, pt(x + 12 * s, y), pt(x, y - 62 * s), 1.6);
  line(p, pt(x, y), pt(x + p.d * -3 * s, y - 50 * s), 1.4);
  const cw = 36 * s;
  const ch = 30 * s;
  rect(p, x - cw / 2, y - 56 * s, cw, ch, 1.9, p.paper);
  line(p, pt(x - cw / 2 - 2, y - 26 * s), pt(x + cw / 2 + 2, y - 26 * s), 1.8);
  if (p.el.variant === 'portrait') {
    const hc = pt(x, y - 46 * s);
    p.ctx.ink.fill(p.pen.ellipse(pt(hc.x, hc.y + 1 * s), 8.5 * s, 9 * s, 0, 0.2), '#555');
    p.ctx.ink.fill(p.pen.ellipse(hc, 5 * s, 6.5 * s, 0, 0.2), p.paper);
    p.ctx.ink.stroke(p.pen.ellipse(hc, 5 * s, 6.5 * s, 0, 0.2), { width: 1, color: p.c });
    const smile = p.el.value ?? 0.3;
    p.ctx.ink.stroke(p.pen.curve([pt(hc.x - 2 * s, hc.y + 3 * s), pt(hc.x, hc.y + (3 + smile * 2) * s), pt(hc.x + 2 * s, hc.y + 3 * s)], 0.05), { width: 0.8, color: p.c });
    line(p, pt(x - 9 * s, y - 27 * s), pt(x - 4 * s, y - 36 * s), 1, 0.05);
    line(p, pt(x + 9 * s, y - 27 * s), pt(x + 4 * s, y - 36 * s), 1, 0.05);
  }
  if (p.el.text) text(p, wrap(p.ctx.font, p.el.text, 5.5 * s, cw - 6), x, y - 52 * s, 5.5 * s, 'center');
  return { x, y: y - 60 * s, r: 3 };
}

function bookshelf(p: P): Anchor {
  const { x, y, s } = p;
  const w = 36 * s;
  const h = 64 * s;
  rect(p, x - w / 2, y - h, w, h, 1.9, p.paper);
  for (let i = 1; i < 4; i++) {
    const sy = y - (h * i) / 4;
    line(p, pt(x - w / 2, sy), pt(x + w / 2, sy), 1.5, 0.1);
    let bx = x - w / 2 + 2;
    while (bx < x + w / 2 - 4) {
      const bw = p.r.range(2.5, 4.5) * s;
      const bh = p.r.range(0.6, 0.9) * (h / 4);
      line(p, pt(bx, sy), pt(bx, sy - bh), 1, 0.05);
      line(p, pt(bx, sy - bh), pt(bx + bw, sy - bh), 1, 0.05);
      bx += bw;
    }
  }
  return { x, y: y - h - 4, r: 3 };
}

function plant(p: P): Anchor {
  const { x, y, s } = p;
  poly(p, [pt(x - 7 * s, y - 12 * s), pt(x + 7 * s, y - 12 * s), pt(x + 5 * s, y), pt(x - 5 * s, y)], true, 1.7, p.paper);
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i - 2.5) * 0.35;
    const tip = pt(x + Math.cos(a) * 18 * s, y - 12 * s + Math.sin(a) * 18 * s);
    p.ctx.ink.stroke(p.pen.curve([pt(x, y - 12 * s), pt((x + tip.x) / 2 + (i - 2.5) * 1.5, (y - 12 * s + tip.y) / 2), tip], 0.2), { width: 1.3, color: p.c });
  }
  return { x, y: y - 32 * s, r: 3 };
}

function lamp(p: P): Anchor {
  const { x, y, s } = p;
  line(p, pt(x, y), pt(x, y - 50 * s), 1.6);
  line(p, pt(x - 7 * s, y), pt(x + 7 * s, y), 1.8);
  poly(p, [pt(x - 6 * s, y - 50 * s), pt(x + 6 * s, y - 50 * s), pt(x + 9 * s, y - 40 * s), pt(x - 9 * s, y - 40 * s)], true, 1.6, p.paper);
  return { x, y: y - 54 * s, r: 3 };
}

function cards(p: P): Anchor {
  // Planning-poker cards, fanned, with the values from `lines`.
  const vals = p.el.lines ?? ['1', '2', '3', '5', '8', '13', '?'];
  const n = vals.length;
  const { x, y, s } = p;
  vals.forEach((v, i) => {
    const a = (i - (n - 1) / 2) * 11;
    const cw = 14 * s;
    const ch = 20 * s;
    const cx = x + (i - (n - 1) / 2) * 7 * s;
    p.ctx.ink.raw(`<g transform="rotate(${a.toFixed(1)} ${cx.toFixed(1)} ${(y + ch).toFixed(1)})">`);
    rect(p, cx - cw / 2, y - ch, cw, ch, 1.4, p.paper);
    text(p, [v], cx, y - ch + 4 * s, 6 * s, 'center');
    p.ctx.ink.raw('</g>');
  });
  return { x, y: y - 26 * s, r: 3 };
}

function phoneProp(p: P): Anchor {
  const w = p.W || 40;
  const h = p.H || 70;
  const x = p.x - w / 2;
  const y = p.y - h;
  const d = p.pen.rect(x, y, w, h, 0.2);
  p.ctx.ink.fill(d, p.paper);
  p.ctx.ink.stroke(d, { width: 2, color: p.c });
  line(p, pt(p.x - 5, y + 5), pt(p.x + 5, y + 5), 1.4, 0.05);
  const inner = { x: x + 4, y: y + 10, w: w - 8, h: h - 18 };
  if (p.el.lines?.length) screenText(p, p.el, inner.x, inner.y, inner.w, inner.h, p.c);
  return { x: p.x, y: y - 4, r: 3 };
}

function appGrid(p: P): Anchor {
  // A phone screen tiled with app icons: `value` is how many.
  const w = p.W || 40;
  const h = p.H || 70;
  const x = p.x - w / 2;
  const y = p.y - h;
  rect(p, x, y, w, h, 2, p.paper);
  const n = p.el.value ?? 24;
  const cols = 4;
  const cell = (w - 8) / cols;
  for (let i = 0; i < n; i++) {
    const cx = x + 4 + (i % cols) * cell + cell * 0.15;
    const cy = y + 8 + Math.floor(i / cols) * cell + cell * 0.15;
    if (cy + cell * 0.7 > y + h - 4) break;
    const d = p.pen.rect(cx, cy, cell * 0.7, cell * 0.7, 0.1);
    p.ctx.ink.fill(d, p.r.pick(['#fff', '#ddd', '#aaa', '#666']));
    p.ctx.ink.stroke(d, { width: 0.9, color: p.c });
  }
  return { x: p.x, y: y - 4, r: 3 };
}

function folderPile(p: P): Anchor {
  // A heap of project folders, each with a name from `lines` (or blank).
  const names = p.el.lines ?? [];
  const n = Math.max(names.length, p.el.value ?? 12);
  const w = p.W;
  const h = p.H;
  const items: { x: number; y: number; a: number; name: string }[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const fx = p.x - w / 2 + p.r.range(0.05, 0.95) * w;
    const fy = p.y - h * (1 - t) + p.r.range(-6, 6);
    items.push({ x: fx, y: fy, a: p.r.range(-12, 12), name: names[i] ?? '' });
  }
  items.sort((a, b) => a.y - b.y);
  for (const it of items) {
    const fw = 30 * p.s;
    const fh = 20 * p.s;
    p.ctx.ink.raw(`<g transform="rotate(${it.a.toFixed(1)} ${it.x.toFixed(1)} ${it.y.toFixed(1)})">`);
    const body = [pt(it.x - fw / 2, it.y - fh), pt(it.x - fw / 2 + 9 * p.s, it.y - fh), pt(it.x - fw / 2 + 11 * p.s, it.y - fh + 3 * p.s), pt(it.x + fw / 2, it.y - fh + 3 * p.s), pt(it.x + fw / 2, it.y), pt(it.x - fw / 2, it.y)];
    poly(p, body, true, 1.3, p.paper);
    if (it.name) text(p, [it.name], it.x, it.y - fh + 7 * p.s, Math.min(4.2, 4.2 * p.s), 'center');
    p.ctx.ink.raw('</g>');
  }
  return { x: p.x, y: p.y - h - 6, r: 3 };
}

function tablet(p: P): Anchor {
  const w = p.W || 70;
  const h = p.H || 50;
  const x = p.x - w / 2;
  const y = p.y - h;
  rect(p, x, y, w, h, 2.1, p.paper);
  rect(p, x + 5, y + 5, w - 10, h - 10, 1.1);
  if (p.el.lines?.length) screenText(p, p.el, x + 6, y + 6, w - 12, h - 12, p.c);
  return { x: p.x, y: y - 4, r: 3 };
}

function pony(p: P): Anchor {
  // A small pony, drawn like the figures: lines and an oval. `facing` sets the head side.
  const { x, y, s, d } = p;
  const body = pt(x, y - 22 * s);
  const bodyD = p.pen.ellipse(body, 14 * s, 7.5 * s, 0, 0.3);
  p.ctx.ink.fill(bodyD, p.paper);
  p.ctx.ink.stroke(bodyD, { width: 1.8, color: p.c });
  for (const k of [-9, -5, 6, 10]) line(p, pt(x + k * s, y - 17 * s), pt(x + k * s + (k > 0 ? 1 : -1) * s, y), 1.7, 0.1);
  const neck0 = pt(x + d * 11 * s, y - 26 * s);
  const head = pt(x + d * 19 * s, y - 39 * s);
  line(p, neck0, pt(head.x - d * 3 * s, head.y + 3 * s), 1.8);
  line(p, pt(x + d * 8 * s, y - 28 * s), pt(head.x - d * 5 * s, head.y + 1 * s), 1.8);
  const headD = p.pen.ellipse(pt(head.x + d * 2 * s, head.y + 1 * s), 6.5 * s, 4 * s, d * 25, 0.2);
  p.ctx.ink.fill(headD, p.paper);
  p.ctx.ink.stroke(headD, { width: 1.8, color: p.c });
  line(p, pt(head.x - d * 2 * s, head.y - 3 * s), pt(head.x - d * 1 * s, head.y - 8 * s), 1.4, 0.05);
  // mane and tail
  for (let i = 0; i < 4; i++) line(p, pt(head.x - d * (4 + i * 2.2) * s, head.y + (1 + i * 2.6) * s), pt(head.x - d * (8 + i * 2.4) * s, head.y + (0 + i * 2.6) * s), 1.3, 0.05);
  p.ctx.ink.stroke(p.pen.curve([pt(x - d * 14 * s, y - 24 * s), pt(x - d * 21 * s, y - 20 * s), pt(x - d * 21 * s, y - 10 * s)], 0.2), { width: 2.4, color: p.c });
  p.ctx.ink.fill(p.pen.disc(pt(head.x + d * 3 * s, head.y - 0.5 * s), 0.9 * s), p.c);
  return { x: head.x, y: head.y, r: 6 * s };
}

function carrot(p: P): Anchor {
  const { x, y, s } = p;
  poly(p, [pt(x - 3 * s, y - 14 * s), pt(x + 3 * s, y - 14 * s), pt(x, y)], true, 1.5, p.paper);
  for (const k of [-1, 0, 1]) line(p, pt(x, y - 14 * s), pt(x + k * 3 * s, y - 20 * s), 1.1, 0.05);
  return { x, y: y - 20 * s, r: 3 };
}

function fireworks(p: P): Anchor {
  // A burst centred at (x, y): `value` rays, size by scale.
  const { x, y, s } = p;
  const n = p.el.value ?? 18;
  const R = 28 * s;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + p.r.range(-0.08, 0.08);
    const r0 = R * p.r.range(0.25, 0.4);
    const r1 = R * p.r.range(0.8, 1.05);
    const droop = p.r.range(1, 4) * s;
    p.ctx.ink.stroke(p.pen.curve([pt(x + Math.cos(a) * r0, y + Math.sin(a) * r0), pt(x + Math.cos(a) * (r0 + r1) / 2, y + Math.sin(a) * (r0 + r1) / 2 + droop * 0.3), pt(x + Math.cos(a) * r1, y + Math.sin(a) * r1 + droop)], 0.1), { width: 1.1 * Math.min(1.3, s), color: p.c });
    p.ctx.ink.fill(p.pen.disc(pt(x + Math.cos(a) * (r1 + 3 * s), y + Math.sin(a) * (r1 + 3 * s) + droop * 1.3), 0.9 * s), p.c);
  }
  return { x, y, r: R };
}

function banner(p: P): Anchor {
  const w = p.W;
  const y = p.y;
  const x0 = p.x - w / 2;
  const sag = 8;
  // It hangs down from y: lettering keeps off it.
  const flag = p.el.text ? Math.min(16, (w / Math.max(1, p.el.text.length)) * 0.9) * 1.2 : 0;
  p.ctx.props.push({ x0, y0: y - 3, x1: x0 + w, y1: y + sag + flag + 3, kind: 'banner' });
  p.ctx.ink.stroke(p.pen.curve([pt(x0, y), pt(p.x, y + sag), pt(x0 + w, y)], 0.2), { width: 1.4, color: p.c });
  if (p.el.text) {
    const chars = p.el.text.split('');
    const n = chars.length;
    chars.forEach((ch, i) => {
      if (!ch.trim()) return;
      const t = (i + 0.5) / n;
      const cx = x0 + w * t;
      const cy = y + sag * 4 * t * (1 - t) + 1;
      const fw = Math.min(16, (w / n) * 0.9);
      poly(p, [pt(cx - fw / 2, cy), pt(cx + fw / 2, cy), pt(cx, cy + fw * 1.2)], true, 1.2, p.paper);
      text(p, [ch], cx, cy + 2, Math.min(7, fw * 0.45), 'center');
    });
  }
  return { x: p.x, y: y - 4, r: 3 };
}

function speaker(p: P): Anchor {
  const { x, y, s } = p;
  rect(p, x - 9 * s, y - 30 * s, 18 * s, 30 * s, 1.8, p.paper);
  p.ctx.ink.stroke(p.pen.circle(pt(x, y - 10 * s), 5 * s, 0.2), { width: 1.4, color: p.c });
  p.ctx.ink.stroke(p.pen.circle(pt(x, y - 22 * s), 2.5 * s, 0.2), { width: 1.2, color: p.c });
  return { x, y: y - 34 * s, r: 3 };
}

function monitorProp(p: P): Anchor {
  const w = p.W || 60;
  const h = p.H || 42;
  const x = p.x - w / 2;
  const y = p.y - h - 10 * p.s;
  rect(p, x, y, w, h, 2, p.paper);
  rect(p, x + 4, y + 4, w - 8, h - 8, 1.1);
  if (p.el.variant === 'pretty') {
    // A designed page: a gradient hero band, a heading, buttons. What "so pretty" looked like.
    const gid = p.ctx.ink.id('pg');
    p.ctx.ink.def(`<linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3b3b3b"/><stop offset="1" stop-color="#9c9c9c"/></linearGradient>`);
    p.ctx.ink.raw(`<rect x="${(x + 5).toFixed(1)}" y="${(y + 5).toFixed(1)}" width="${(w - 10).toFixed(1)}" height="${((h - 10) * 0.38).toFixed(1)}" fill="url(#${gid})"/>`);
    line(p, pt(x + 10, y + 8 + (h - 10) * 0.48), pt(x + w * 0.62, y + 8 + (h - 10) * 0.48), 1.6, 0.1);
    for (let i = 0; i < 3; i++) rect(p, x + 10 + i * (w - 20) / 3, y + (h - 10) * 0.66, (w - 26) / 3, (h - 10) * 0.22, 1, '#e6e6e6');
  }
  line(p, pt(p.x, y + h), pt(p.x, p.y), 2);
  line(p, pt(p.x - 10 * p.s, p.y), pt(p.x + 10 * p.s, p.y), 2.2);
  if (p.el.lines?.length) screenText(p, p.el, x + 5, y + 5, w - 10, h - 10, p.c);
  return { x: p.x, y: y - 4, r: 3 };
}

function crtProp(p: P): Anchor {
  return crtAt(p, p.x - p.d * 10 * p.s, p.y);
}

function laptopProp(p: P): Anchor {
  return laptopAt(p, p.x, p.y);
}


function cobweb(p: P): Anchor {
  // A corner cobweb, hung at (x, y) and spreading down-right (or down-left when facing left).
  const { x, y, s, d } = p;
  const R = 26 * s;
  const spokes = 6;
  const ends: Pt[] = [];
  for (let i = 0; i < spokes; i++) {
    const a = (i / (spokes - 1)) * (Math.PI / 2);
    const e = pt(x + d * Math.cos(a) * R, y + Math.sin(a) * R);
    ends.push(e);
    line(p, pt(x, y), e, 0.7, 0.1);
  }
  for (const k of [0.3, 0.55, 0.8]) {
    const ring = ends.map((e) => pt(x + (e.x - x) * k, y + (e.y - y) * k));
    for (let i = 0; i < ring.length - 1; i++) {
      const a = ring[i];
      const b = ring[i + 1];
      if (!a || !b) continue;
      const mid = pt((a.x + b.x) / 2 - d * 1.2, (a.y + b.y) / 2 - 1.2);
      p.ctx.ink.stroke(p.pen.curve([a, mid, b], 0.05), { width: 0.7, color: p.c });
    }
  }
  return { x, y, r: 2 };
}

function button(p: P): Anchor {
  const w = p.W || 60;
  const h = p.H || 22;
  const x = p.x - w / 2;
  const y = p.y - h;
  const d = `M${x + 5} ${y}H${x + w - 5}Q${x + w} ${y} ${x + w} ${y + 5}V${y + h - 5}Q${x + w} ${y + h} ${x + w - 5} ${y + h}H${x + 5}Q${x} ${y + h} ${x} ${y + h - 5}V${y + 5}Q${x} ${y} ${x + 5} ${y}Z`;
  p.ctx.ink.fill(d, p.el.variant === 'dark' ? p.c : '#d9d9d9');
  p.ctx.ink.stroke(p.pen.rect(x, y, w, h, 0.25), { width: 1.9, color: p.c });
  if (p.el.text) {
    const cap = Math.min(10, h * 0.42);
    text(p, [p.el.text], p.x, y + (h - cap) / 2, cap, 'center', p.el.variant === 'dark' ? p.paper : p.c);
  }
  return { x: p.x, y: y - 4, r: 3 };
}

function gift(p: P): Anchor {
  const { x, y, s } = p;
  const w = 26 * s;
  const h = 20 * s;
  rect(p, x - w / 2, y - h, w, h, 1.9, p.paper);
  rect(p, x - w / 2 - 2 * s, y - h - 6 * s, w + 4 * s, 6 * s, 1.9, p.paper);
  line(p, pt(x, y), pt(x, y - h - 6 * s), 2.6, 0.1);
  p.ctx.ink.stroke(p.pen.curve([pt(x, y - h - 6 * s), pt(x - 7 * s, y - h - 13 * s), pt(x - 9 * s, y - h - 7 * s), pt(x, y - h - 6 * s)], 0.1), { width: 1.6, color: p.c });
  p.ctx.ink.stroke(p.pen.curve([pt(x, y - h - 6 * s), pt(x + 7 * s, y - h - 13 * s), pt(x + 9 * s, y - h - 7 * s), pt(x, y - h - 6 * s)], 0.1), { width: 1.6, color: p.c });
  if (p.el.text) text(p, [p.el.text], x, y - h / 2 - 2 * s, Math.min(6, 5 * s), 'center');
  return { x, y: y - h - 14 * s, r: 3 };
}

function clock(p: P): Anchor {
  // A wall clock; `value` is the time as hours (14.75 = 2:45).
  const { x, y, s } = p;
  const R = 11 * s;
  const c = pt(x, y - R);
  p.ctx.ink.fill(p.pen.disc(c, R), p.paper);
  p.ctx.ink.stroke(p.pen.circle(c, R, 0.3), { width: 1.8, color: p.c });
  const t = p.el.value ?? 2.75;
  const hA = ((t % 12) / 12) * Math.PI * 2 - Math.PI / 2;
  const mA = ((t % 1) * Math.PI * 2) - Math.PI / 2;
  line(p, c, pt(c.x + Math.cos(hA) * R * 0.5, c.y + Math.sin(hA) * R * 0.5), 1.8, 0.05);
  line(p, c, pt(c.x + Math.cos(mA) * R * 0.8, c.y + Math.sin(mA) * R * 0.8), 1.3, 0.05);
  return { x, y: y - 2 * R - 4, r: 3 };
}

const DRAW: Record<PropEl['kind'], (p: P) => Anchor> = {
  desk: (p) => desk(p, p.el.variant ?? 'crt'),
  crt: crtProp,
  monitor: monitorProp,
  laptop: laptopProp,
  table,
  whiteboard,
  screen,
  podium,
  door,
  window: windowProp,
  tree,
  bush,
  cloud: cloudProp,
  sun,
  moon,
  stars,
  skyline,
  'server-rack': serverRack,
  'mac-mini': macMini,
  drive,
  'magic-box': magicBox,
  terminal,
  editor,
  browser,
  'wall-grid': wallGrid,
  'sticky-notes': stickyNotes,
  calendar,
  ladder,
  ceiling,
  couch,
  bed,
  pony,
  carrot,
  fireworks,
  easel,
  bookshelf,
  plant,
  lamp,
  frame,
  cards,
  phone: phoneProp,
  tablet,
  'app-grid': appGrid,
  'folder-pile': folderPile,
  car,
  ground,
  hill,
  stage,
  banner,
  speaker,
  cobweb,
  button,
  gift,
  clock,
};
