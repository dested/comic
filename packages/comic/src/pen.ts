// The pen: hand-drawn geometry as SVG path data, plus Ink, the SVG builder everything draws into.
// xkcd lines are clean, not sketchy: one stroke, constant width, round caps, a slow low-frequency wander.

import type { Rng } from './rng';

export type Pt = { x: number; y: number };

export const pt = (x: number, y: number): Pt => ({ x, y });
export const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
export const mul = (a: Pt, k: number): Pt => ({ x: a.x * k, y: a.y * k });
export const len = (a: Pt): number => Math.hypot(a.x, a.y);
export const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const norm = (a: Pt): Pt => {
  const l = len(a) || 1;
  return { x: a.x / l, y: a.y / l };
};
export const perp = (a: Pt): Pt => ({ x: -a.y, y: a.x });
export const deg = (d: number): number => (d * Math.PI) / 180;
/** Unit vector for an angle measured from straight down, positive toward +x. */
export const dirDown = (angleDeg: number): Pt => ({ x: Math.sin(deg(angleDeg)), y: Math.cos(deg(angleDeg)) });
export const rotateAround = (p: Pt, c: Pt, angleDeg: number): Pt => {
  const a = deg(angleDeg);
  const s = Math.sin(a);
  const k = Math.cos(a);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * k - dy * s, y: c.y + dx * s + dy * k };
};

export const fmt = (n: number): string => {
  const r = Math.round(n * 10) / 10;
  return Object.is(r, -0) ? '0' : String(r);
};

/** Catmull-Rom through the points as cubic Béziers. Starts with M unless `continued`. */
export function smooth(points: readonly Pt[], opts: { closed?: boolean; continued?: boolean } = {}): string {
  const n = points.length;
  const first = points[0];
  if (!first) return '';
  let d = opts.continued ? '' : `M${fmt(first.x)} ${fmt(first.y)}`;
  if (n === 1) return d;
  const at = (i: number): Pt => {
    if (opts.closed) return points[((i % n) + n) % n] ?? first;
    return points[Math.max(0, Math.min(n - 1, i))] ?? first;
  };
  const segs = opts.closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += `C${fmt(c1.x)} ${fmt(c1.y)} ${fmt(c2.x)} ${fmt(c2.y)} ${fmt(p2.x)} ${fmt(p2.y)}`;
  }
  if (opts.closed) d += 'Z';
  return d;
}

export const straight = (points: readonly Pt[], closed = false): string =>
  points.map((p, i) => `${i ? 'L' : 'M'}${fmt(p.x)} ${fmt(p.y)}`).join('') + (closed ? 'Z' : '');

export class Pen {
  constructor(
    readonly r: Rng,
    /** 0 = ruler-straight, 1 = xkcd, 2 = shaky. */
    readonly wobble = 1,
  ) {}

  /** Points along a gently wandering segment. Endpoints stay put (give or take a quarter pixel). */
  wander(a: Pt, b: Pt, amount = 1): Pt[] {
    const L = dist(a, b);
    const w = this.wobble * amount;
    if (L < 5 || w === 0) return [a, b];
    const n = Math.max(2, Math.min(40, Math.round(L / 12)));
    const amp = w * Math.min(1.2, 0.12 + L * 0.0045);
    const k1 = this.r.normal() * amp;
    const k2 = this.r.normal() * amp * 0.45;
    const phase = this.r.range(0, Math.PI * 2);
    const nrm = norm(perp(sub(b, a)));
    const out: Pt[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const env = Math.sin(Math.PI * t);
      const off = k1 * env + k2 * Math.sin(2 * Math.PI * t + phase) * env + (i > 0 && i < n ? this.r.normal() * 0.06 * w : 0);
      const base = lerp(a, b, t);
      const end = i === 0 || i === n ? this.r.normal() * 0.12 * w : 0;
      out.push({ x: base.x + nrm.x * (off + end), y: base.y + nrm.y * (off + end) });
    }
    return out;
  }

  line(a: Pt, b: Pt, amount = 1): string {
    return smooth(this.wander(a, b, amount));
  }

  /** A polyline with sharp corners: every segment wanders on its own. */
  poly(points: readonly Pt[], closed = false, amount = 1): string {
    const pts = closed && points.length > 0 && points[0] ? [...points, points[0]] : [...points];
    let d = '';
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (!a || !b) continue;
      const seg = this.wander(a, b, amount);
      d += i === 0 ? smooth(seg) : smooth(seg, { continued: true });
    }
    return d;
  }

  /** A smooth curve through the given points, with a little wander. */
  curve(points: readonly Pt[], amount = 1, closed = false): string {
    if (points.length < 2) return '';
    const w = this.wobble * amount;
    const jittered = points.map((p) => ({ x: p.x + this.r.normal() * 0.25 * w, y: p.y + this.r.normal() * 0.25 * w }));
    return smooth(jittered, { closed });
  }

  rect(x: number, y: number, w: number, h: number, amount = 1): string {
    return this.poly([pt(x, y), pt(x + w, y), pt(x + w, y + h), pt(x, y + h)], true, amount);
  }

  /** A hand-drawn circle: slightly out of round, and the pen overlaps where it started. */
  circle(c: Pt, r: number, amount = 1): string {
    return this.ellipse(c, r, r, 0, amount);
  }

  ellipse(c: Pt, rx: number, ry: number, rotation = 0, amount = 1): string {
    const w = this.wobble * amount;
    const n = Math.max(10, Math.min(48, Math.round(Math.max(rx, ry) * 1.1)));
    const start = this.r.range(0, Math.PI * 2);
    const overlap = w > 0 ? this.r.range(0.08, 0.28) : 0;
    const k = this.r.normal() * 0.025 * w;
    const ph = this.r.range(0, Math.PI * 2);
    const rot = deg(rotation);
    const pts: Pt[] = [];
    const steps = Math.ceil(n * (1 + overlap / (Math.PI * 2)));
    for (let i = 0; i <= steps; i++) {
      const a = start + (i / n) * Math.PI * 2;
      const wob = 1 + k * Math.sin(2 * a + ph) + this.r.normal() * 0.006 * w;
      const ex = Math.cos(a) * rx * wob;
      const ey = Math.sin(a) * ry * wob;
      pts.push({ x: c.x + ex * Math.cos(rot) - ey * Math.sin(rot), y: c.y + ex * Math.sin(rot) + ey * Math.cos(rot) });
    }
    if (w === 0) return smooth(pts.slice(0, n), { closed: true });
    return smooth(pts);
  }

  /** A closed filled-looking circle path (no overlap), for fills. */
  disc(c: Pt, r: number): string {
    const n = Math.max(10, Math.round(r * 1.2));
    const pts: Pt[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      pts.push({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r });
    }
    return smooth(pts, { closed: true });
  }

  /** Arc from a0 to a1 (degrees, 0 = +x, clockwise on screen). */
  arc(c: Pt, rx: number, ry: number, a0: number, a1: number, amount = 1): string {
    const sweep = Math.abs(a1 - a0);
    const n = Math.max(4, Math.round((sweep / 360) * Math.max(rx, ry) * 1.2));
    const pts: Pt[] = [];
    for (let i = 0; i <= n; i++) {
      const a = deg(a0 + ((a1 - a0) * i) / n);
      pts.push({ x: c.x + Math.cos(a) * rx, y: c.y + Math.sin(a) * ry });
    }
    return this.curve(pts, amount);
  }
}

export type StrokeStyle = { width?: number; color?: string; dash?: string; opacity?: number; cap?: 'round' | 'butt' };

/** SVG builder. Consecutive strokes of one style are merged into a single <path>, so big comics stay small. */
export class Ink {
  private out: string[] = [];
  private batchKey = '';
  private batchHead = '';
  private batchParts: string[] = [];
  private defs: string[] = [];
  private ids = 0;

  private flush(): void {
    if (this.batchParts.length) this.out.push(`${this.batchHead}${this.batchParts.join('')}"/>`);
    this.batchParts = [];
    this.batchKey = '';
    this.batchHead = '';
  }

  private begin(key: string, head: string): void {
    if (key === this.batchKey) return;
    this.flush();
    this.batchKey = key;
    this.batchHead = head;
  }

  stroke(d: string, style: StrokeStyle = {}): void {
    if (!d) return;
    const width = style.width ?? 2;
    const color = style.color ?? '#000';
    const cap = style.cap ?? 'round';
    const dash = style.dash ? ` stroke-dasharray="${style.dash}"` : '';
    const op = style.opacity !== undefined && style.opacity < 1 ? ` stroke-opacity="${style.opacity}"` : '';
    this.begin(
      `s|${width}|${color}|${style.dash ?? ''}|${style.opacity ?? 1}|${cap}`,
      `<path fill="none" stroke="${color}" stroke-width="${fmt(width)}" stroke-linecap="${cap}" stroke-linejoin="round"${dash}${op} d="`,
    );
    this.batchParts.push(d);
  }

  fill(d: string, color = '#000', opacity = 1): void {
    if (!d) return;
    const op = opacity < 1 ? ` fill-opacity="${opacity}"` : '';
    this.begin(`f|${color}|${opacity}`, `<path fill="${color}"${op} d="`);
    this.batchParts.push(d);
  }

  /** A filled shape (hides what's behind it), then its outline. */
  shape(d: string, fill: string, style: StrokeStyle = {}): void {
    this.fill(d, fill);
    this.stroke(d, style);
  }

  raw(svg: string): void {
    this.flush();
    this.out.push(svg);
  }

  def(svg: string): void {
    this.defs.push(svg);
  }

  id(prefix: string): string {
    this.ids += 1;
    return `${prefix}${this.ids}`;
  }

  body(): string {
    this.flush();
    return this.out.join('');
  }

  defsSvg(): string {
    return this.defs.length ? `<defs>${this.defs.join('')}</defs>` : '';
  }
}
