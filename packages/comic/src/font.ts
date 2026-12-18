/// <reference path="./opentype.d.ts" />
// Lettering: the xkcd-script handwriting font (CC BY-NC 3.0, github.com/ipython/xkcd-font), turned into paths so a comic
// needs no font at view time. Every glyph gets a hair of rotation and bounce, the way a hand letters.

import { parse, type Font, type Glyph, type PathCommand } from 'opentype.js';
import { fmt } from './pen';
import type { Rng } from './rng';

export type Run = { text: string; emph: boolean };

/** `*word*` marks emphasis (bold italic, as xkcd does it). */
export function runs(text: string): Run[] {
  const out: Run[] = [];
  const re = /\*([^*]+)\*/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), emph: false });
    out.push({ text: m[1] ?? '', emph: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), emph: false });
  return out;
}

export const plain = (text: string): string => text.replace(/\*/g, '');

/** Stand-ins for characters xkcd-script lacks. */
export const SUBSTITUTES: Record<string, string> = {
  '·': '-', '•': '-', '∙': '-', '…': '...', '▲': '^', '△': '^', '▼': 'v', '▽': 'v', '°': 'o', '€': 'EUR', '£': 'GBP', '¥': 'JPY',
  '©': '(c)', '®': '(R)', '™': '(TM)', '✓': 'v', '✔': 'v', '✗': 'x', '✘': 'x', '★': '*', '☆': '*', '♥': '<3', '½': '1/2',
  '¼': '1/4', '¾': '3/4', '²': '^2', '³': '^3', 'µ': 'u', '≡': '=', '⌘': 'Cmd', '⏎': 'Enter', '\u00a0': ' ',
};

export type Drawn = { d: string; emph: string };

export type Lettering = {
  /** Font size whose capitals are `capPx` tall. */
  sizeForCap(capPx: number): number;
  capHeight(size: number): number;
  /** Width of a line (markup allowed). */
  measure(text: string, size: number, upper?: boolean): number;
  /** Paths for one line of text whose baseline starts at (x, y). */
  line(text: string, x: number, y: number, size: number, r: Rng, opts?: { jitter?: number; upper?: boolean }): Drawn;
};

type Xform = (x: number, y: number) => [number, number];

function pathData(cmds: readonly PathCommand[], t: Xform): string {
  let d = '';
  const p = (x: number, y: number): string => {
    const [a, b] = t(x, y);
    return `${fmt(a)} ${fmt(b)}`;
  };
  for (const c of cmds) {
    switch (c.type) {
      case 'Z':
        d += 'Z';
        break;
      case 'M':
      case 'L':
        d += `${c.type}${p(c.x, c.y)}`;
        break;
      case 'Q':
        d += `Q${p(c.x1, c.y1)} ${p(c.x, c.y)}`;
        break;
      case 'C':
        d += `C${p(c.x1, c.y1)} ${p(c.x2, c.y2)} ${p(c.x, c.y)}`;
        break;
    }
  }
  return d;
}

export function lettering(bytes: ArrayBuffer): Lettering {
  const font: Font = parse(bytes);
  const upm = font.unitsPerEm;
  const capUnits = font.tables.os2?.sCapHeight || upm * 0.7;
  const glyphCache = new Map<string, Glyph>();
  const glyph = (ch: string): Glyph => {
    let g = glyphCache.get(ch);
    if (!g) {
      g = font.charToGlyph(font.hasChar(ch) ? ch : ch === '’' ? "'" : ch === '“' || ch === '”' ? '"' : ch === '—' ? '-' : '?');
      glyphCache.set(ch, g);
    }
    return g;
  };
  const advance = (g: Glyph, size: number): number => ((g.advanceWidth ?? upm * 0.5) * size) / upm;
  const capHeight = (size: number): number => (capUnits * size) / upm;
  // Characters the hand-lettered font doesn't have, written the way a person would letter them instead of a "?".
  const prep = (s: string, upper: boolean): string =>
    (upper ? s.toUpperCase() : s).replace(/[‘’]/g, "'").replace(/[^\n]/g, (ch) => (font.hasChar(ch) ? ch : (SUBSTITUTES[ch] ?? ch)));

  const measureRun = (s: string, size: number, emph: boolean): number => {
    let w = 0;
    let prev: Glyph | undefined;
    for (const ch of s) {
      const g = glyph(ch);
      if (prev) w += (font.getKerningValue(prev, g) * size) / upm;
      w += advance(g, size);
      prev = g;
    }
    return w * (emph ? 1.06 : 1);
  };

  return {
    sizeForCap: (capPx) => (capPx * upm) / capUnits,
    capHeight,
    measure(text, size, upper = true) {
      return runs(prep(text, upper)).reduce((w, r) => w + measureRun(r.text, size, r.emph), 0);
    },
    line(text, x0, y0, size, r, opts = {}) {
      const jitter = opts.jitter ?? 1;
      let d = '';
      let emph = '';
      let x = x0;
      for (const run of runs(prep(text, opts.upper ?? true))) {
        let prev: Glyph | undefined;
        const scaleX = run.emph ? 1.06 : 1;
        for (const ch of run.text) {
          const g = glyph(ch);
          if (prev) x += (font.getKerningValue(prev, g) * size) / upm;
          const adv = advance(g, size) * scaleX;
          if (ch.trim()) {
            const rot = ((r.normal() * 1.1 * jitter) * Math.PI) / 180;
            const dy = r.normal() * 0.28 * jitter;
            const sc = 1 + r.normal() * 0.015 * jitter;
            const cx = x + adv / 2;
            const cy = y0 - capHeight(size) / 2;
            const skew = run.emph ? -0.2 : 0;
            const cos = Math.cos(rot);
            const sin = Math.sin(rot);
            const t: Xform = (px, py) => {
              let dx = (px - cx) * sc * scaleX;
              const dyy = (py - cy) * sc;
              dx += skew * dyy;
              return [cx + dx * cos - dyy * sin, cy + dy + dx * sin + dyy * cos];
            };
            const p = g.getPath(x, y0, size);
            const part = pathData(p.commands, t);
            if (run.emph) emph += part;
            else d += part;
          }
          x += adv;
          prev = g;
        }
      }
      return { d, emph };
    },
  };
}
