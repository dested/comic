// Stick figures. A pose is a set of limb angles; the skeleton is solved in a local frame (x forward, y down, feet on y = 0),
// then mirrored, scaled and placed. Angles are degrees from straight down, positive toward the way the figure faces.

import { Ink, Pen, add, dirDown, fmt, mul, pt, rotateAround, type Pt } from './pen';
import type { Rng } from './rng';

export const POSES = [
  'stand',
  'walk',
  'run',
  'wave',
  'point',
  'point-up',
  'point-down',
  'shrug',
  'arms-up',
  'cheer',
  'think',
  'facepalm',
  'hands-on-head',
  'hold',
  'phone',
  'type',
  'sit',
  'sit-slump',
  'sit-back',
  'sit-ground',
  'lie',
  'jump',
  'kneel',
  'lean-back',
  'lean-in',
  'arms-crossed',
  'talk',
  'present',
  'hands-hips',
  'sad',
  'reach-up',
  'dance',
  'fall',
  'float',
  'hug',
] as const;
export type PoseName = (typeof POSES)[number];

export const HAIR = ['none', 'short', 'messy', 'spiky', 'long', 'bob', 'ponytail', 'bun', 'curly', 'old'] as const;
export type Hair = (typeof HAIR)[number];
export const HATS = ['none', 'cap', 'beanie', 'tophat', 'party', 'crown', 'renaissance', 'grad', 'hardhat', 'headphones', 'wizard', 'santa'] as const;
export type Hat = (typeof HATS)[number];
export const HELD = [
  'none',
  'phone',
  'laptop',
  'mug',
  'sign',
  'paper',
  'tablet',
  'book',
  'controller',
  'carrot',
  'balloon',
  'sparkler',
  'champagne',
  'brush',
  'pointer',
  'cane',
  'box',
  'mic',
  'card',
  'keyboard',
  'flag',
] as const;
export type Held = (typeof HELD)[number];

export type Look = {
  hair?: Hair;
  hat?: Hat;
  beard?: boolean;
  glasses?: boolean;
  /** A label written on the shirt, e.g. "CODE POET". */
  shirt?: string;
};

type Limb = readonly [number, number];
type Pose = {
  lean: number;
  armF: Limb;
  armB: Limb;
  legF: Limb;
  legB: Limb;
  head?: { dx?: number; dy?: number; tilt?: number };
  rotate?: number;
  lift?: number;
};

const STAND: Pose = { lean: 0, armF: [21, 13], armB: [-19, -11], legF: [9, 5], legB: [-9, -5] };

const P: Record<PoseName, Pose> = {
  stand: STAND,
  walk: { lean: 4, armF: [-18, -6], armB: [22, 40], legF: [24, 10], legB: [-20, -34] },
  run: { lean: 16, armF: [40, 115], armB: [-45, 15], legF: [62, 0], legB: [-35, -85], lift: 3 },
  wave: { ...STAND, armF: [118, 166] },
  point: { ...STAND, armF: [82, 88] },
  'point-up': { ...STAND, armF: [124, 165] },
  'point-down': { ...STAND, armF: [40, 30] },
  shrug: { ...STAND, armF: [22, 105], armB: [-22, -105] },
  'arms-up': { ...STAND, armF: [124, 150], armB: [-124, -150] },
  cheer: { ...STAND, armF: [126, 124], armB: [-126, -124], head: { tilt: -8 } },
  think: { ...STAND, armF: [28, 162], armB: [20, 80], head: { tilt: -4 } },
  facepalm: { ...STAND, lean: 4, armF: [40, 172], head: { tilt: 10, dy: 1 } },
  'hands-on-head': { ...STAND, armF: [118, -150], armB: [-118, 150] },
  hold: { ...STAND, armF: [42, 88], armB: [32, 84] },
  phone: { ...STAND, armF: [24, 128], head: { tilt: 14, dy: 1 } },
  type: { lean: 6, armF: [52, 92], armB: [46, 90], legF: [88, 2], legB: [84, -4] },
  sit: { lean: 0, armF: [18, 70], armB: [10, 62], legF: [88, 2], legB: [84, -4] },
  'sit-slump': { lean: -10, armF: [6, 20], armB: [-4, 10], legF: [84, 10], legB: [80, 4], head: { tilt: 18, dy: 2 } },
  'sit-back': { lean: -14, armF: [-30, 120], armB: [-40, 130], legF: [80, 30], legB: [76, 10] },
  'sit-ground': { lean: -6, armF: [-20, -20], armB: [-30, -30], legF: [92, 60], legB: [88, 20] },
  lie: { lean: 0, armF: [8, 10], armB: [-8, -10], legF: [4, 2], legB: [-4, -2], rotate: -90 },
  jump: { lean: 4, armF: [124, 155], armB: [-124, -155], legF: [40, -20], legB: [10, -50], lift: 16 },
  kneel: { lean: 4, armF: [20, 40], armB: [-10, 10], legF: [86, 2], legB: [2, -88] },
  'lean-back': { lean: -14, armF: [40, 70], armB: [-20, -30], legF: [16, 10], legB: [-6, 0], head: { tilt: -10 } },
  'lean-in': { lean: 16, armF: [40, 60], armB: [-20, -10], legF: [12, 6], legB: [-14, -6] },
  'arms-crossed': { ...STAND, armF: [18, -72], armB: [14, 76] },
  talk: { ...STAND, armF: [32, 76] },
  present: { ...STAND, armF: [72, 104], armB: [-8, -4] },
  'hands-hips': { ...STAND, armF: [52, -40], armB: [-52, 40] },
  sad: { ...STAND, lean: 7, armF: [3, 1], armB: [-3, -1], head: { tilt: 22, dy: 2 } },
  'reach-up': { ...STAND, armF: [128, 174], armB: [-18, -10], lift: 2, legF: [4, -14], legB: [-4, -18] },
  dance: { lean: -6, armF: [130, 60], armB: [-60, -150], legF: [30, 0], legB: [-14, -30] },
  fall: { lean: 0, armF: [150, 120], armB: [-160, -120], legF: [30, 60], legB: [-20, -40], rotate: 70, lift: 10 },
  float: { lean: 0, armF: [60, 80], armB: [-60, -80], legF: [20, 30], legB: [-10, -20], rotate: -70, lift: 30 },
  hug: { ...STAND, lean: 6, armF: [70, 110], armB: [60, 100] },
};

export const DIM = { R: 9.5, gap: 1.2, torso: 25, AU: 12.5, AL: 12, LU: 15.5, LL: 15 } as const;

export type Joints = {
  head: Pt;
  neck: Pt;
  shoulder: Pt;
  hip: Pt;
  elbowF: Pt;
  handF: Pt;
  elbowB: Pt;
  handB: Pt;
  kneeF: Pt;
  footF: Pt;
  kneeB: Pt;
  footB: Pt;
};

export type FigureSpec = {
  x: number;
  /** Ground line (feet) in panel pixels. */
  ground: number;
  facing: 'left' | 'right';
  pose: PoseName;
  scale?: number;
  look?: Look;
  hold?: Held;
  /** Extra rotation in degrees (positive pitches forward). */
  rotate?: number;
  /** Raise off the ground, pixels. */
  lift?: number;
  /** Draw an office chair under a seated figure. */
  chair?: boolean;
  /** Words on a held sign, paper, card or phone. */
  holdText?: string;
  /** Overrides on top of the named pose. */
  tweak?: Partial<Pick<Pose, 'lean' | 'armF' | 'armB' | 'legF' | 'legB'>> & { headTilt?: number };
  /** Fill the head white so it hides lines behind it (crowds, overlaps). */
  opaque?: boolean;
  color?: string;
  /** Fill for an opaque head (the panel's paper colour). */
  paper?: string;
  /** Line width; defaults to 2.2 scaled gently with size. */
  width?: number;
};

export type PlacedFigure = {
  joints: Joints;
  headR: number;
  /** +1 facing right, -1 facing left. */
  dir: 1 | -1;
  scale: number;
  bounds: { x0: number; y0: number; x1: number; y1: number };
};

function solve(pose: Pose): Joints & { R: number } {
  const { R, gap, torso, AU, AL, LU, LL } = DIM;
  const yF = LU * Math.cos((pose.legF[0] * Math.PI) / 180) + LL * Math.cos((pose.legF[1] * Math.PI) / 180);
  const yB = LU * Math.cos((pose.legB[0] * Math.PI) / 180) + LL * Math.cos((pose.legB[1] * Math.PI) / 180);
  const hip = pt(0, -Math.max(yF, yB, 4));
  const up = { x: Math.sin((pose.lean * Math.PI) / 180), y: -Math.cos((pose.lean * Math.PI) / 180) };
  const neck = add(hip, mul(up, torso));
  const shoulder = add(hip, mul(up, torso - 3));
  const hd = pose.head ?? {};
  const head = add(add(neck, mul(up, gap + R)), pt(hd.dx ?? 0, hd.dy ?? 0));
  const limb = (from: Pt, l: Limb, a: number, b: number): [Pt, Pt] => {
    const mid = add(from, mul(dirDown(l[0]), a));
    return [mid, add(mid, mul(dirDown(l[1]), b))];
  };
  const [elbowF, handF] = limb(shoulder, pose.armF, AU, AL);
  const [elbowB, handB] = limb(shoulder, pose.armB, AU, AL);
  const [kneeF, footF] = limb(hip, pose.legF, LU, LL);
  const [kneeB, footB] = limb(hip, pose.legB, LU, LL);
  return { head, neck, shoulder, hip, elbowF, handF, elbowB, handB, kneeF, footF, kneeB, footB, R };
}

export function placeFigure(spec: FigureSpec): PlacedFigure {
  const base = P[spec.pose] ?? STAND;
  const pose: Pose = { ...base, ...spec.tweak };
  const local = solve(pose);
  const tilt = (base.head?.tilt ?? 0) + (spec.tweak?.headTilt ?? 0);
  void tilt;
  const rot = (pose.rotate ?? 0) + (spec.rotate ?? 0);
  const lift = (pose.lift ?? 0) + (spec.lift ?? 0);
  const s = spec.scale ?? 1;
  const dir: 1 | -1 = spec.facing === 'left' ? -1 : 1;
  const keys = Object.keys(local).filter((k) => k !== 'R') as (keyof Joints)[];
  const out = {} as Joints;
  for (const k of keys) {
    let p = local[k];
    if (rot) p = rotateAround(p, local.hip, rot);
    p = pt(p.x, p.y - lift);
    out[k] = pt(spec.x + p.x * dir * s, spec.ground + p.y * s);
  }
  const R = local.R * s;
  const xs = keys.map((k) => out[k].x);
  const ys = keys.map((k) => out[k].y);
  return {
    joints: out,
    headR: R,
    dir,
    scale: s,
    bounds: {
      x0: Math.min(...xs, out.head.x - R),
      x1: Math.max(...xs, out.head.x + R),
      y0: Math.min(...ys, out.head.y - R),
      y1: Math.max(...ys),
    },
  };
}

export function headTilt(spec: FigureSpec): number {
  const base = P[spec.pose] ?? STAND;
  return (base.head?.tilt ?? 0) + (spec.tweak?.headTilt ?? 0) + (base.rotate ?? 0) + (spec.rotate ?? 0);
}

/** Furniture is drawn black-on-white, then swapped to the figure's ink and paper (white-on-black in dark panels). */
function recolor(svg: string, ink: string, paper: string): string {
  if (ink === '#000' && paper === '#fff') return svg;
  return svg.replace(/"#000"/g, '"__INK__"').replace(/"#fff"/g, `"${paper}"`).replace(/"__INK__"/g, `"${ink}"`);
}

/** Where held text goes: the middle of the sign, paper, card or phone. */
export function heldTextBox(f: PlacedFigure, held: Held): { x: number; y: number; w: number; h: number } | null {
  const { handF } = f.joints;
  const s = f.scale;
  const d = f.dir;
  if (held === 'sign') return { x: handF.x - 17 * s, y: handF.y - 46 * s, w: 34 * s, h: 20 * s };
  if (held === 'paper') return { x: handF.x + d * 2 * s - 4 * s, y: handF.y - 2 * s - 5 * s, w: 8 * s, h: 10 * s };
  if (held === 'card') return { x: handF.x - 2.6 * s, y: handF.y - 8 * s, w: 5.2 * s, h: 8 * s };
  if (held === 'phone') return { x: handF.x - 2.2 * s, y: handF.y - 7 * s, w: 4.4 * s, h: 8 * s };
  return null;
}

/** Draws a figure. Returns where it ended up, for speech tails and props. */
export function drawFigure(ink: Ink, r: Rng, spec: FigureSpec): PlacedFigure {
  const placed = placeFigure(spec);
  const { joints: j, headR: R, dir, scale: s } = placed;
  const pen = new Pen(r, 1);
  const width = spec.width ?? Math.max(0.9, 2.2 * Math.min(1.15, Math.sqrt(s)));
  const style = { width, color: spec.color ?? '#000' };
  const tilt = headTilt(spec) * dir;

  if (spec.chair && ['type', 'sit', 'sit-slump', 'sit-back'].includes(spec.pose)) drawChair(ink, pen, placed, style.width);

  // Body.
  const neckTop = add(j.head, mul({ x: j.neck.x - j.head.x, y: j.neck.y - j.head.y }, R / Math.max(0.01, Math.hypot(j.neck.x - j.head.x, j.neck.y - j.head.y))));
  ink.stroke(pen.line(neckTop, j.hip, 0.7), style);
  ink.stroke(pen.curve([j.shoulder, j.elbowF, j.handF], 0.5), style);
  ink.stroke(pen.curve([j.shoulder, j.elbowB, j.handB], 0.5), style);
  ink.stroke(pen.poly([j.hip, j.kneeF, j.footF], false, 0.5), style);
  ink.stroke(pen.poly([j.hip, j.kneeB, j.footB], false, 0.5), style);

  // Head.
  if (spec.opaque) ink.fill(pen.disc(j.head, R), spec.paper ?? '#fff');
  const col = style.color;
  const paper = spec.paper ?? (col === '#000' ? '#fff' : '#000');
  const scoped = new Ink();
  drawHairBack(scoped, pen, j.head, R, dir, tilt, spec.look?.hair ?? 'none', style.width);
  ink.raw(recolor(scoped.body(), col, paper));
  ink.stroke(pen.circle(j.head, R, 0.8), style);
  const top = new Ink();
  drawHairFront(top, pen, j.head, R, dir, tilt, spec.look?.hair ?? 'none', style.width);
  if (spec.look?.beard) drawBeard(top, pen, j.head, R, dir, tilt);
  if (spec.look?.glasses) drawGlasses(top, pen, j.head, R, dir, tilt, style.width);
  drawHat(top, pen, j.head, R, dir, tilt, spec.look?.hat ?? 'none', style.width);
  if (spec.hold && spec.hold !== 'none') drawHeld(top, pen, r, placed, spec.hold, style.width);
  ink.raw(recolor(top.body(), col, paper));
  return placed;
}

// ---------- head furniture ----------

/** Point on the head at an angle measured from straight up, positive toward the face. */
function onHead(c: Pt, R: number, dir: number, tilt: number, angleFromUp: number, rr = R): Pt {
  const a = ((angleFromUp + tilt) * Math.PI) / 180;
  return pt(c.x + Math.sin(a) * rr * dir, c.y - Math.cos(a) * rr);
}

function capShape(pen: Pen, c: Pt, R: number, dir: number, tilt: number, from: number, to: number, thick: number): string {
  const outer: Pt[] = [];
  const inner: Pt[] = [];
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const a = from + ((to - from) * i) / n;
    const bulge = Math.sin((i / n) * Math.PI);
    outer.push(onHead(c, R, dir, tilt, a, R + thick * (0.35 + 0.65 * bulge)));
    inner.push(onHead(c, R, dir, tilt, a, R - 0.4));
  }
  const ring = [...outer, ...inner.reverse()];
  return pen.curve(ring, 0.25, true);
}

function drawHairBack(ink: Ink, pen: Pen, c: Pt, R: number, dir: number, tilt: number, hair: Hair, w: number): void {
  if (hair === 'long' || hair === 'bob') {
    const len = hair === 'long' ? R * 2.1 : R * 1.15;
    const pts: Pt[] = [];
    for (let a = 38; a >= -168; a -= 14) pts.push(onHead(c, R, dir, tilt, a, R + 1.7));
    const back = onHead(c, R, dir, tilt, -168, R + 1.7);
    pts.push(pt(back.x - dir * 1.2, c.y + len * 0.6));
    pts.push(pt(back.x + dir * 0.5, c.y + len));
    pts.push(pt(c.x - dir * R * 0.42, c.y + len * 0.82));
    pts.push(pt(c.x - dir * R * 0.3, c.y + R * 0.25));
    pts.push(pt(c.x + dir * R * 0.05, c.y - R * 0.35));
    pts.push(onHead(c, R, dir, tilt, 30, R * 0.62));
    ink.fill(pen.curve(pts, 0.25, true), '#000');
  }
  if (hair === 'ponytail') {
    const root = onHead(c, R, dir, tilt, -95, R + 0.5);
    const tail = [root, pt(root.x - dir * 5, root.y + 2), pt(root.x - dir * 7, root.y + 9), pt(root.x - dir * 4, root.y + 14), pt(root.x - dir * 2.5, root.y + 7)];
    ink.fill(pen.curve(tail, 0.2, true), '#000');
  }
  if (hair === 'bun') {
    const bc = onHead(c, R, dir, tilt, -55, R + 3.2);
    ink.fill(pen.disc(bc, 3.8), '#000');
  }
  void w;
}

function drawHairFront(ink: Ink, pen: Pen, c: Pt, R: number, dir: number, tilt: number, hair: Hair, w: number): void {
  switch (hair) {
    case 'short':
      ink.fill(capShape(pen, c, R, dir, tilt, -118, 48, 3.6), '#000');
      break;
    case 'long':
    case 'bob':
    case 'ponytail':
    case 'bun':
      ink.fill(capShape(pen, c, R, dir, tilt, -110, 50, 2.4), '#000');
      break;
    case 'messy': {
      ink.fill(capShape(pen, c, R, dir, tilt, -100, 50, 2.2), '#000');
      for (let a = -95; a <= 45; a += 18) {
        const p0 = onHead(c, R, dir, tilt, a, R + 1.5);
        const p1 = onHead(c, R, dir, tilt, a + 9 * dir * 0 + 6, R + 4.5 + Math.abs(Math.sin(a)) * 1.5);
        ink.stroke(pen.line(p0, p1, 0.2), { width: w * 0.75 });
      }
      break;
    }
    case 'spiky':
      for (let a = -90; a <= 50; a += 14) {
        const p0 = onHead(c, R, dir, tilt, a, R);
        const p1 = onHead(c, R, dir, tilt, a + 4, R + 4.5);
        ink.stroke(pen.line(p0, p1, 0.2), { width: w * 0.8 });
      }
      break;
    case 'curly':
      for (let a = -110; a <= 50; a += 20) {
        const p = onHead(c, R, dir, tilt, a, R + 1.8);
        ink.stroke(pen.circle(p, 2.3, 0.3), { width: w * 0.7 });
      }
      break;
    case 'old':
      for (const side of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          const a = side * (70 + k * 14);
          const p0 = onHead(c, R, dir, tilt, a, R);
          const p1 = onHead(c, R, dir, tilt, a + side * 8, R + 3);
          ink.stroke(pen.line(p0, p1, 0.2), { width: w * 0.6 });
        }
      }
      break;
    case 'none':
      break;
  }
}

function drawBeard(ink: Ink, pen: Pen, c: Pt, R: number, dir: number, tilt: number): void {
  // The lower front of the head, filled: jaw to chin to under the ear.
  const pts: Pt[] = [];
  for (let a = 82; a <= 215; a += 11) pts.push(onHead(c, R, dir, tilt, a, R + 1.5));
  pts.push(onHead(c, R, dir, tilt, 205, R * 0.35));
  pts.push(pt(c.x + dir * R * 0.15, c.y + R * 0.18));
  pts.push(onHead(c, R, dir, tilt, 88, R * 0.55));
  ink.fill(pen.curve(pts, 0.2, true), '#000');
}

function drawGlasses(ink: Ink, pen: Pen, c: Pt, R: number, dir: number, tilt: number, w: number): void {
  const p = onHead(c, R, dir, tilt, 78, R * 0.62);
  ink.stroke(pen.circle(p, 2.6, 0.2), { width: w * 0.6 });
  const temple = onHead(c, R, dir, tilt, 78, R * 0.2);
  ink.stroke(pen.line(pt(p.x - dir * 2.6, p.y), temple, 0.1), { width: w * 0.6 });
}

function drawHat(ink: Ink, pen: Pen, c: Pt, R: number, dir: number, tilt: number, hat: Hat, w: number): void {
  const st = { width: w };
  switch (hat) {
    case 'cap': {
      ink.fill(capShape(pen, c, R, dir, tilt, -85, 75, 4.2), '#000');
      const b0 = onHead(c, R, dir, tilt, 70, R + 0.5);
      const b1 = pt(b0.x + dir * 8, b0.y + 1.5);
      ink.stroke(pen.line(b0, b1, 0.2), { width: w * 1.3 });
      break;
    }
    case 'beanie':
      ink.fill(capShape(pen, c, R, dir, tilt, -88, 88, 5.2), '#000');
      ink.fill(pen.disc(onHead(c, R, dir, tilt, 0, R + 6.5), 2.2), '#000');
      break;
    case 'tophat': {
      const l = onHead(c, R, dir, tilt, -48, R);
      const rr = onHead(c, R, dir, tilt, 48, R);
      const brimL = pt(l.x - (rr.x - l.x) * 0.25, l.y);
      const brimR = pt(rr.x + (rr.x - l.x) * 0.25, rr.y);
      ink.stroke(pen.line(brimL, brimR, 0.2), { width: w * 1.2 });
      const h = R * 1.5;
      const body = [pt(l.x + 1, l.y), pt(l.x + 1.5, l.y - h), pt(rr.x - 1.5, rr.y - h), pt(rr.x - 1, rr.y)];
      ink.fill(pen.poly(body, true, 0.2), '#000');
      break;
    }
    case 'party': {
      const l = onHead(c, R, dir, tilt, -38, R * 0.95);
      const rr = onHead(c, R, dir, tilt, 38, R * 0.95);
      const tip = onHead(c, R, dir, tilt, 8, R + 14);
      ink.shape(pen.poly([l, tip, rr], true, 0.2), '#fff', st);
      for (const t of [0.35, 0.65]) {
        const a = pt(l.x + (tip.x - l.x) * t, l.y + (tip.y - l.y) * t);
        const b = pt(rr.x + (tip.x - rr.x) * t, rr.y + (tip.y - rr.y) * t);
        ink.stroke(pen.line(a, b, 0.1), { width: w * 0.7 });
      }
      ink.stroke(pen.circle(pt(tip.x, tip.y - 1.5), 1.5, 0.1), { width: w * 0.8 });
      break;
    }
    case 'crown': {
      const pts: Pt[] = [];
      const l = onHead(c, R, dir, tilt, -50, R);
      const rr = onHead(c, R, dir, tilt, 50, R);
      const h = 7;
      pts.push(l, pt(l.x, l.y - h), pt(l.x + (rr.x - l.x) * 0.25, l.y - h * 0.45), pt(l.x + (rr.x - l.x) * 0.5, l.y - h * 1.1), pt(l.x + (rr.x - l.x) * 0.75, l.y - h * 0.45), pt(rr.x, rr.y - h), rr);
      ink.shape(pen.poly(pts, true, 0.2), '#fff', st);
      break;
    }
    case 'renaissance': {
      // A soft, floppy painter's cap slumped toward the back of the head.
      const c0 = onHead(c, R, dir, tilt, -28, R + 1.2);
      ink.fill(pen.ellipse(c0, R * 1.25, R * 0.55, -dir * 14, 0.2), '#000');
      ink.fill(capShape(pen, c, R, dir, tilt, -95, 60, 2.2), '#000');
      break;
    }
    case 'grad': {
      ink.fill(capShape(pen, c, R, dir, tilt, -70, 70, 3), '#000');
      const top = onHead(c, R, dir, tilt, 0, R + 3);
      ink.stroke(pen.line(pt(top.x - 11, top.y + 1), pt(top.x + 11, top.y - 1), 0.1), { width: w * 1.6 });
      ink.stroke(pen.line(pt(top.x + 9, top.y), pt(top.x + 10, top.y + 8), 0.1), { width: w * 0.6 });
      break;
    }
    case 'hardhat': {
      ink.shape(capShape(pen, c, R, dir, tilt, -95, 95, 5), '#fff', st);
      const l = onHead(c, R, dir, tilt, -100, R + 1);
      const rr = onHead(c, R, dir, tilt, 100, R + 1);
      ink.stroke(pen.line(pt(l.x - dir * 3, l.y), pt(rr.x + dir * 3, rr.y), 0.1), { width: w * 1.2 });
      break;
    }
    case 'headphones': {
      ink.stroke(pen.arc(c, R + 2.5, R + 2.5, -170, -10, 0.2), { width: w * 1.1 });
      ink.fill(pen.disc(pt(c.x - dir * 0.5, c.y + 1), 3.4), '#000');
      break;
    }
    case 'wizard': {
      const l = onHead(c, R, dir, tilt, -60, R);
      const rr = onHead(c, R, dir, tilt, 60, R);
      const tip = onHead(c, R, dir, tilt, -25, R + 22);
      ink.fill(pen.curve([l, pt(tip.x + dir * 3, tip.y + 8), tip, rr], 0.2, true), '#000');
      ink.stroke(pen.line(pt(l.x - dir * 4, l.y + 1), pt(rr.x + dir * 4, rr.y + 1), 0.1), { width: w * 1.3 });
      break;
    }
    case 'santa': {
      const l = onHead(c, R, dir, tilt, -75, R);
      const rr = onHead(c, R, dir, tilt, 75, R);
      const tip = onHead(c, R, dir, tilt, -120, R + 10);
      ink.shape(pen.curve([l, pt(c.x, c.y - R - 9), tip, pt(c.x, c.y - R - 3), rr], 0.2, true), '#fff', st);
      ink.stroke(pen.circle(tip, 2, 0.1), st);
      ink.stroke(pen.line(pt(l.x - dir * 2, l.y + 1), pt(rr.x + dir * 2, rr.y + 1), 0.1), { width: w * 2.2 });
      break;
    }
    case 'none':
      break;
  }
}

// ---------- seats and things in hand ----------

function drawChair(ink: Ink, pen: Pen, f: PlacedFigure, w: number): void {
  const { hip } = f.joints;
  const s = f.scale;
  const d = f.dir;
  const seatY = hip.y + 2.5 * s;
  const seat0 = pt(hip.x - d * 8 * s, seatY);
  const seat1 = pt(hip.x + d * 9 * s, seatY);
  const st = { width: w };
  ink.stroke(pen.line(seat0, seat1, 0.3), st);
  // backrest
  const back0 = pt(hip.x - d * 9 * s, seatY - 1 * s);
  ink.stroke(pen.curve([back0, pt(back0.x - d * 3 * s, seatY - 12 * s), pt(back0.x - d * 2 * s, seatY - 24 * s)], 0.3), st);
  ink.stroke(pen.line(pt(back0.x - d * 4.5 * s, seatY - 24 * s), pt(back0.x + d * 1 * s, seatY - 25 * s), 0.2), { width: w * 1.6 });
  // post and wheels
  const post = pt(hip.x, seatY);
  const foot = pt(hip.x, f.joints.footF.y - 4 * s);
  ink.stroke(pen.line(post, foot, 0.2), st);
  ink.stroke(pen.line(pt(foot.x - 9 * s, foot.y + 2 * s), pt(foot.x + 9 * s, foot.y + 2 * s), 0.2), st);
  for (const k of [-1, 1]) ink.stroke(pen.circle(pt(foot.x + k * 9 * s, foot.y + 3.5 * s), 1.6 * s, 0.1), { width: w * 0.8 });
}

function drawHeld(ink: Ink, pen: Pen, r: Rng, f: PlacedFigure, held: Held, w: number): void {
  const { handF, handB } = f.joints;
  const s = f.scale;
  const d = f.dir;
  const st = { width: w * 0.9 };
  const mid = pt((handF.x + handB.x) / 2, (handF.y + handB.y) / 2);
  switch (held) {
    case 'phone': {
      const c = pt(handF.x, handF.y - 3 * s);
      ink.shape(pen.rect(c.x - 2.5 * s, c.y - 4.5 * s, 5 * s, 9 * s, 0.1), '#fff', st);
      break;
    }
    case 'tablet':
    case 'book':
    case 'paper': {
      const wd = (held === 'paper' ? 9 : 12) * s;
      const ht = (held === 'paper' ? 12 : 9) * s;
      const c = pt(handF.x + d * 2 * s, handF.y - 2 * s);
      ink.shape(pen.rect(c.x - wd / 2, c.y - ht / 2, wd, ht, 0.1), '#fff', st);
      if (held === 'paper') for (let i = 0; i < 3; i++) ink.stroke(pen.line(pt(c.x - wd / 2 + 2 * s, c.y - ht / 2 + 3 * s + i * 3 * s), pt(c.x + wd / 2 - 2 * s, c.y - ht / 2 + 3 * s + i * 3 * s), 0.1), { width: w * 0.4 });
      break;
    }
    case 'laptop': {
      const base0 = pt(mid.x - d * 4 * s, mid.y);
      const base1 = pt(mid.x + d * 10 * s, mid.y);
      ink.stroke(pen.line(base0, base1, 0.1), st);
      ink.shape(pen.poly([base0, pt(base0.x - d * 3 * s, base0.y - 11 * s), pt(base0.x - d * 1 * s, base0.y - 11.5 * s), pt(base0.x + d * 2 * s, base0.y)], true, 0.1), '#fff', st);
      break;
    }
    case 'mug': {
      const c = pt(handF.x + d * 1.5 * s, handF.y - 1 * s);
      ink.shape(pen.rect(c.x - 3 * s, c.y - 4 * s, 6 * s, 7 * s, 0.1), '#fff', st);
      ink.stroke(pen.arc(pt(c.x + d * 3 * s, c.y), 2.2 * s, 2.2 * s, -90, 90, 0.1), { width: w * 0.7 });
      break;
    }
    case 'sign': {
      const top = pt(handF.x, handF.y - 26 * s);
      ink.stroke(pen.line(pt(handF.x, handF.y + 3 * s), top, 0.2), st);
      ink.shape(pen.rect(top.x - 19 * s, top.y - 22 * s, 38 * s, 24 * s, 0.2), '#fff', st);
      break;
    }
    case 'controller': {
      ink.shape(pen.curve([pt(mid.x - 5 * s, mid.y - 2 * s), pt(mid.x + 5 * s, mid.y - 2 * s), pt(mid.x + 6 * s, mid.y + 2 * s), pt(mid.x - 6 * s, mid.y + 2 * s)], 0.1, true), '#fff', st);
      break;
    }
    case 'carrot': {
      const a = pt(handF.x, handF.y);
      const b = pt(handF.x + d * 9 * s, handF.y - 4 * s);
      ink.shape(pen.poly([pt(a.x, a.y - 2 * s), b, pt(a.x, a.y + 2 * s)], true, 0.1), '#fff', st);
      for (const k of [-1, 0, 1]) ink.stroke(pen.line(a, pt(a.x - d * 4 * s, a.y - 2 * s + k * 2.5 * s), 0.1), { width: w * 0.6 });
      break;
    }
    case 'balloon': {
      const top = pt(handF.x + d * 3 * s, handF.y - 34 * s);
      ink.stroke(pen.curve([handF, pt(handF.x + d * 3 * s, handF.y - 15 * s), pt(top.x, top.y + 8 * s)], 0.3), { width: w * 0.5 });
      ink.shape(pen.ellipse(top, 6 * s, 8 * s, 0, 0.3), '#fff', st);
      break;
    }
    case 'sparkler': {
      const tip = pt(handF.x + d * 6 * s, handF.y - 12 * s);
      ink.stroke(pen.line(handF, tip, 0.1), { width: w * 0.6 });
      for (let i = 0; i < 9; i++) {
        const a = r.range(0, Math.PI * 2);
        const l0 = r.range(1, 3) * s;
        const l1 = r.range(5, 9) * s;
        ink.stroke(pen.line(pt(tip.x + Math.cos(a) * l0, tip.y + Math.sin(a) * l0), pt(tip.x + Math.cos(a) * l1, tip.y + Math.sin(a) * l1), 0.1), { width: w * 0.45 });
      }
      break;
    }
    case 'champagne': {
      const c = pt(handF.x, handF.y - 4 * s);
      ink.shape(pen.poly([pt(c.x - 2.5 * s, c.y - 4 * s), pt(c.x + 2.5 * s, c.y - 4 * s), pt(c.x, c.y + 1 * s)], true, 0.1), '#fff', st);
      ink.stroke(pen.line(pt(c.x, c.y + 1 * s), pt(c.x, c.y + 5 * s), 0.1), { width: w * 0.6 });
      break;
    }
    case 'brush': {
      const tip = pt(handF.x + d * 9 * s, handF.y - 6 * s);
      ink.stroke(pen.line(pt(handF.x - d * 2 * s, handF.y + 1.5 * s), tip, 0.1), { width: w * 0.7 });
      ink.fill(pen.disc(tip, 1.4 * s), '#000');
      break;
    }
    case 'pointer': {
      const tip = pt(handF.x + d * 16 * s, handF.y - 8 * s);
      ink.stroke(pen.line(handF, tip, 0.1), { width: w * 0.6 });
      break;
    }
    case 'cane': {
      const foot = pt(handF.x + d * 2 * s, f.joints.footF.y);
      ink.stroke(pen.line(pt(handF.x, handF.y), foot, 0.1), st);
      ink.stroke(pen.arc(pt(handF.x - d * 2 * s, handF.y), 2.5 * s, 2.5 * s, 180, 360, 0.1), st);
      break;
    }
    case 'box': {
      ink.shape(pen.rect(mid.x - 6 * s + d * 4 * s, mid.y - 10 * s, 12 * s, 11 * s, 0.1), '#fff', st);
      break;
    }
    case 'mic': {
      const tip = pt(handF.x + d * 2 * s, handF.y - 6 * s);
      ink.stroke(pen.line(handF, tip, 0.1), { width: w * 1.1 });
      ink.fill(pen.disc(tip, 1.9 * s), '#000');
      break;
    }
    case 'card': {
      const c = pt(handF.x, handF.y - 4 * s);
      ink.shape(pen.rect(c.x - 3 * s, c.y - 4.5 * s, 6 * s, 9 * s, 0.1), '#fff', st);
      break;
    }
    case 'keyboard': {
      ink.shape(pen.rect(mid.x - 9 * s, mid.y - 2 * s, 18 * s, 4 * s, 0.1), '#fff', st);
      break;
    }
    case 'flag': {
      const top = pt(handF.x, handF.y - 26 * s);
      ink.stroke(pen.line(pt(handF.x, handF.y + 4 * s), top, 0.1), st);
      ink.shape(pen.curve([top, pt(top.x + d * 7 * s, top.y + 2 * s), pt(top.x + d * 13 * s, top.y), pt(top.x + d * 13 * s, top.y + 8 * s), pt(top.x + d * 6 * s, top.y + 9 * s), pt(top.x, top.y + 8 * s)], 0.2, true), '#fff', st);
      break;
    }
    case 'none':
      break;
  }
}

export const describeFigure = (f: PlacedFigure): string => `head ${fmt(f.joints.head.x)},${fmt(f.joints.head.y)}`;
