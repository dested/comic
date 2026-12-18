// xkcd charts: two hand-drawn axes, wobbly series, labels beside the lines, arrows to the funny part.

import { pt, type Pt } from './pen';
import { arrowHead, type PanelCtx } from './render';
import type { ChartEl } from './schema';
import { drawBlock, measureBlock, wrap } from './text';

export function drawChart(ctx: PanelCtx, el: ChartEl): void {
  const X0 = el.x * ctx.W;
  const Y0 = el.y * ctx.H;
  const W = el.w * ctx.W;
  const H = el.h * ctx.H;
  const cap = 8;
  const c = ctx.color;
  const text = (s: string, x: number, y: number, size = cap, align: 'left' | 'center' | 'right' = 'center', maxW?: number): { w: number; h: number } => {
    const lines = maxW ? wrap(ctx.font, s, size, maxW) : s.split('\n');
    const m = measureBlock(ctx.font, lines, size);
    const bx = align === 'center' ? x - m.w / 2 : align === 'right' ? x - m.w : x;
    drawBlock(ctx.ink, ctx.font, ctx.r, { x: bx, y, w: m.w, h: m.h, lines, cap: size, align }, c);
    return m;
  };

  let top = Y0;
  if (el.title) top += text(el.title, X0 + W / 2, Y0, 9, 'center', W).h + 10;
  const left = X0 + (el.yLabel ? 18 : 4) + (el.yTicks ? 6 + Math.max(...el.yTicks.map(([, l]) => ctx.font.measure(l, ctx.font.sizeForCap(7)))) : 0);
  const bottom = Y0 + H - (el.xLabel ? 16 : 2) - (el.xTicks ? 14 : 0);
  const right = X0 + W - 4;

  const pen = ctx.pen;
  ctx.ink.stroke(pen.poly([pt(left, top), pt(left, bottom), pt(right, bottom)], false, 0.5), { width: 1.9, color: c });

  const all = el.series.flatMap((s) => s.points);
  const xs = all.map(([x]) => x);
  const ys = all.map(([, y]) => y);
  const barMax = el.bars ? Math.max(...el.bars.map(([, v]) => v)) : 1;
  const [xa, xb] = el.xRange ?? [Math.min(...xs, 0), Math.max(...xs, 1)];
  const [ya, yb] = el.yRange ?? (el.bars ? [0, barMax * 1.1] : [Math.min(...ys, el.log ? 1 : 0), Math.max(...ys, 1)]);
  const ly = (v: number): number => (el.log ? Math.log10(Math.max(v, 1e-9)) : v);
  const MX = (v: number): number => left + 6 + ((v - xa) / (xb - xa || 1)) * (right - left - 12);
  const MY = (v: number): number => bottom - 4 - ((ly(v) - ly(ya)) / (ly(yb) - ly(ya) || 1)) * (bottom - top - 10);

  for (const [v, l] of el.xTicks ?? []) {
    const x = MX(v);
    ctx.ink.stroke(pen.line(pt(x, bottom - 3), pt(x, bottom + 3), 0.1), { width: 1.3, color: c });
    text(l, x, bottom + 6, 7, 'center');
  }
  for (const [v, l] of el.yTicks ?? []) {
    const y = MY(v);
    ctx.ink.stroke(pen.line(pt(left - 3, y), pt(left + 3, y), 0.1), { width: 1.3, color: c });
    text(l, left - 6, y - 3.5, 7, 'right');
  }
  if (el.xLabel) text(el.xLabel, (left + right) / 2, Y0 + H - 9, 8, 'center');
  if (el.yLabel) {
    const cy = (top + bottom) / 2;
    ctx.ink.raw(`<g transform="rotate(-90 ${(X0 + 7).toFixed(1)} ${cy.toFixed(1)})">`);
    text(el.yLabel, X0 + 7, cy - 4, 8, 'center');
    ctx.ink.raw('</g>');
  }

  if (el.kind === 'bar' && el.bars) {
    const n = el.bars.length;
    const slot = (right - left - 10) / n;
    el.bars.forEach(([label, v], i) => {
      const bx = left + 8 + i * slot + slot * 0.18;
      const bw = slot * 0.64;
      const by = MY(v);
      const d = pen.rect(bx, by, bw, bottom - by, 0.3);
      ctx.ink.fill(d, ctx.dark ? '#555' : '#ddd');
      ctx.ink.stroke(d, { width: 1.7, color: c });
      text(label, bx + bw / 2, bottom + 6, 7, 'center', slot);
    });
  }

  for (const s of el.series) {
    const pts: Pt[] = s.points.map(([x, y]) => pt(MX(x), MY(y)));
    const d = pts.length > 2 ? pen.curve(pts, 0.25) : pen.line(pts[0] ?? pt(0, 0), pts[1] ?? pt(0, 0), 0.4);
    ctx.ink.stroke(d, { width: 2.1, color: c, dash: s.dashed ? '5 4' : undefined });
    if (s.label) {
      const i = Math.min(pts.length - 1, Math.max(0, s.labelAt ?? pts.length - 1));
      const p = pts[i] ?? pt(0, 0);
      const m = measureBlock(ctx.font, [s.label], 7.5);
      const lx = Math.min(right - m.w, p.x + 5);
      text(s.label, lx, p.y - 13, 7.5, 'left');
    }
  }

  for (const n of el.notes ?? []) {
    const target = pt(MX(n.x), MY(n.y));
    const dx = n.dx ?? -40;
    const dy = n.dy ?? -30;
    const tx = target.x + dx;
    const ty = target.y + dy;
    const lines = wrap(ctx.font, n.text, 7.5, 90);
    const m = measureBlock(ctx.font, lines, 7.5);
    drawBlock(ctx.ink, ctx.font, ctx.r, { x: tx - m.w / 2, y: ty - m.h / 2, w: m.w, h: m.h, lines, cap: 7.5, align: 'center' }, c);
    const from = pt(tx, dy < 0 ? ty + m.h / 2 + 3 : ty - m.h / 2 - 3);
    const to = pt(target.x - Math.sign(dx) * 2, target.y - Math.sign(dy) * 3);
    ctx.ink.stroke(pen.curve([from, pt((from.x + to.x) / 2 + 3, (from.y + to.y) / 2), to], 0.2), { width: 1.2, color: c });
    arrowHead(ctx, pt((from.x + to.x) / 2 + 3, (from.y + to.y) / 2), to, 1.2);
  }
}
