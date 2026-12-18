// Lettering blocks: wrapping, drawing, and xkcd speech (text floating above the speaker, a thin line down to the head).

import { runs, type Lettering } from './font';
import { Ink, Pen, fmt, pt, type Pt } from './pen';
import type { Rng } from './rng';

export const DEFAULT_CAP = 10;
export const lineHeight = (cap: number): number => cap * 1.62;

/** Splits on spaces and \n, keeping *emphasis* on exactly the characters it covers ("*there*." stays one word). */
function words(text: string): string[][] {
  return text.split('\n').map((para) => {
    const out: string[] = [];
    let emph = false;
    let cur: { ch: string; emph: boolean }[] = [];
    const flush = (): void => {
      if (!cur.length) return;
      let w = '';
      let on = false;
      for (const c of cur) {
        if (c.emph !== on) {
          w += '*';
          on = c.emph;
        }
        w += c.ch;
      }
      if (on) w += '*';
      out.push(w);
      cur = [];
    };
    for (const ch of para) {
      if (ch === '*') emph = !emph;
      else if (/\s/.test(ch)) flush();
      else cur.push({ ch, emph });
    }
    flush();
    return out;
  });
}

export function wrap(font: Lettering, text: string, cap: number, maxW: number, upper = true): string[] {
  const size = font.sizeForCap(cap);
  const lines: string[] = [];
  for (const para of words(text)) {
    let cur = '';
    for (const w of para) {
      const next = cur ? `${cur} ${w}` : w;
      if (cur && font.measure(next, size, upper) > maxW) {
        lines.push(cur);
        cur = w;
      } else cur = next;
    }
    lines.push(cur);
  }
  // Merge "*a* *b*" back into "*a b*" so emphasis reads as one run.
  return lines.map((l) => l.replace(/\* \*/g, ' '));
}

export type Block = { x: number; y: number; w: number; h: number; lines: string[]; cap: number; align: 'left' | 'center' | 'right'; upper?: boolean };

export function measureBlock(font: Lettering, lines: string[], cap: number, upper = true): { w: number; h: number } {
  const size = font.sizeForCap(cap);
  const w = Math.max(0, ...lines.map((l) => font.measure(l, size, upper)));
  const h = lines.length ? (lines.length - 1) * lineHeight(cap) + cap : 0;
  return { w, h };
}

export function drawBlock(ink: Ink, font: Lettering, r: Rng, b: Block, color: string, opts: { jitter?: number; bold?: boolean } = {}): void {
  const size = font.sizeForCap(b.cap);
  b.lines.forEach((line, i) => {
    const upper = b.upper ?? true;
    const lw = font.measure(line, size, upper);
    const x = b.align === 'center' ? b.x + (b.w - lw) / 2 : b.align === 'right' ? b.x + b.w - lw : b.x;
    const y = b.y + b.cap + i * lineHeight(b.cap);
    const drawn = font.line(line, x, y, size, r, { jitter: opts.jitter ?? 1, upper });
    ink.fill(drawn.d, color);
    if (opts.bold) ink.stroke(drawn.d, { width: Math.max(0.5, b.cap * 0.07), color });
    if (drawn.emph) {
      ink.fill(drawn.emph, color);
      ink.stroke(drawn.emph, { width: Math.max(0.45, b.cap * 0.075), color });
    }
  });
}

export type Target = { x: number; y: number; r: number };

/** The point where a tail from `from` should stop: just short of the head's edge. */
export function tailEnd(from: Pt, t: Target, gap = 3.5): Pt {
  const dx = from.x - t.x;
  const dy = from.y - t.y;
  const l = Math.hypot(dx, dy) || 1;
  const k = (t.r + gap) / l;
  return pt(t.x + dx * k, t.y + dy * k);
}

export function drawTail(ink: Ink, pen: Pen, r: Rng, a: Pt, b: Pt, style: 'speech' | 'thought' | 'shout' | 'electronic' | 'whisper', color: string): void {
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  if (L < 3) return;
  if (style === 'electronic') {
    const n = Math.max(3, Math.round(L / 9));
    const pts: Pt[] = [a];
    const nx = -(b.y - a.y) / L;
    const ny = (b.x - a.x) / L;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const side = i % 2 ? 1 : -1;
      pts.push(pt(a.x + (b.x - a.x) * t + nx * 3 * side, a.y + (b.y - a.y) * t + ny * 3 * side));
    }
    pts.push(b);
    ink.stroke(pen.poly(pts, false, 0.1), { width: 1.3, color });
    return;
  }
  if (style === 'thought') {
    const n = Math.max(2, Math.min(4, Math.round(L / 10)));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const c = pt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
      ink.stroke(pen.circle(c, 2.6 - t * 1.4, 0.2), { width: 1.1, color });
    }
    return;
  }
  const bend = r.normal() * Math.min(3, L * 0.05);
  const mid = pt((a.x + b.x) / 2 + bend, (a.y + b.y) / 2);
  ink.stroke(pen.curve([a, mid, b], 0.15), { width: style === 'shout' ? 1.6 : 1.25, color, dash: style === 'whisper' ? '3 3' : undefined });
}

/** A cloud around a block, for thoughts. */
export function cloud(pen: Pen, r: Rng, x: number, y: number, w: number, h: number): string {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = w / 2 + 10;
  const ry = h / 2 + 8;
  const n = Math.max(8, Math.round((rx + ry) / 7));
  let d = '';
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push(pt(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry));
  }
  for (let i = 0; i < n; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % n];
    if (!p0 || !p1) continue;
    const mx = (p0.x + p1.x) / 2;
    const my = (p0.y + p1.y) / 2;
    const ox = (mx - cx) * 0.22 + r.normal() * 0.4;
    const oy = (my - cy) * 0.22 + r.normal() * 0.4;
    d += `${i === 0 ? `M${fmt(p0.x)} ${fmt(p0.y)}` : ''}Q${fmt(mx + ox)} ${fmt(my + oy)} ${fmt(p1.x)} ${fmt(p1.y)}`;
  }
  return `${d}Z`;
}
