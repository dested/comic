// Crowds: many small figures scattered in a box, drawn back to front with opaque heads so they overlap cleanly.

import { drawFigure, HAIR, type Hair, type Held, type PoseName } from './figure';
import type { PanelCtx } from './render';
import { rng } from './rng';
import type { CrowdEl } from './schema';

const DEFAULT_POSES: PoseName[] = ['stand', 'stand', 'talk', 'walk', 'wave', 'phone', 'arms-crossed', 'point', 'hold'];

export function drawCrowd(ctx: PanelCtx, el: CrowdEl): void {
  const r = rng(el.seed ?? `crowd/${el.x}/${el.y}/${el.count}`);
  const x0 = el.x * ctx.W;
  const y0 = el.y * ctx.H;
  const w = el.w * ctx.W;
  const h = el.h * ctx.H;
  const scale = el.scale ?? 0.35;
  const poses = el.poses?.length ? el.poses : DEFAULT_POSES;
  const people: { x: number; y: number; s: number }[] = [];
  for (let i = 0; i < el.count; i++) {
    const t = r.next();
    people.push({ x: x0 + r.next() * w, y: y0 + t * h, s: scale * (0.85 + t * 0.3) * r.range(0.92, 1.08) });
  }
  people.sort((a, b) => a.y - b.y);
  const hairs: Hair[] = HAIR.filter((hh) => hh !== 'old');
  for (const p of people) {
    const pose = r.pick(poses);
    const hold: Held | undefined = el.hold?.length ? r.pick(el.hold) : undefined;
    drawFigure(ctx.ink, r, {
      x: p.x,
      ground: p.y,
      facing: el.facing === 'mixed' || !el.facing ? (r.next() < 0.5 ? 'left' : 'right') : el.facing,
      pose,
      scale: p.s,
      look: { hair: r.next() < 0.8 ? 'none' : r.pick(hairs) },
      hold,
      opaque: true,
      color: el.color ?? ctx.color,
      paper: ctx.paper,
      width: Math.max(0.7, 2.2 * p.s * 1.2),
    });
  }
}
