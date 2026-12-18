// Seeded randomness. Every wobble in a comic comes from here, so the same spec always draws the same picture.

export type Rng = {
  /** Uniform in [0, 1). */
  next(): number;
  /** Uniform in [a, b). */
  range(a: number, b: number): number;
  /** Roughly normal, mean 0, sd 1. */
  normal(): number;
  /** Integer in [a, b]. */
  int(a: number, b: number): number;
  pick<T>(items: readonly T[]): T;
  /** A new independent stream, stable for the same salt. */
  fork(salt: string | number): Rng;
};

export function hash(input: string | number): number {
  const s = String(input);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function rng(seed: string | number): Rng {
  let a = hash(seed) || 1;
  const next = (): number => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const self: Rng = {
    next,
    range: (lo, hi) => lo + (hi - lo) * next(),
    normal: () => (next() + next() + next() + next() - 2) * 1.7,
    int: (lo, hi) => Math.floor(lo + (hi - lo + 1) * next()),
    pick: <T>(items: readonly T[]): T => {
      const item = items[Math.floor(next() * items.length)];
      if (item === undefined) throw new Error('rng.pick: empty list');
      return item;
    },
    fork: (salt) => rng(`${seed}/${salt}`),
  };
  return self;
}
