// Render a comic to SVG and PNG.
//   bun scripts/render.ts <comic.ts|comic.json> [--out <dir>] [--scale 2] [--name <file stem>]
// A .ts module must `export default` a Comic. Prints the written paths and any warnings; exit 1 on a schema error.

import { Resvg } from '@resvg/resvg-js';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { lettering, renderComic, comicSchema, type Comic } from '../src/index';

const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const input = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1]?.startsWith('--')));
if (!input || args.includes('--help')) {
  console.log('usage: bun scripts/render.ts <comic.ts|comic.json> [--out <dir>] [--scale 2] [--name <stem>]');
  process.exit(input ? 0 : 2);
}
const path = resolve(input);
const loaded: unknown = extname(path) === '.json' ? JSON.parse(readFileSync(path, 'utf8')) : (await import(path)).default;
const parsed = comicSchema.safeParse(loaded);
if (!parsed.success) {
  console.error(`schema error in ${path}:\n${parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n')}`);
  process.exit(1);
}
const comic: Comic = parsed.data;
const fontPath = join(dirname(new URL(import.meta.url).pathname), '..', 'fonts', 'xkcd-script.ttf');
const buf = readFileSync(fontPath);
const font = lettering(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const t0 = performance.now();
const out = renderComic(comic, font);
const outDir = resolve(flag('out') ?? 'out');
mkdirSync(outDir, { recursive: true });
const stem = flag('name') ?? basename(path, extname(path));
const svgPath = join(outDir, `${stem}.svg`);
writeFileSync(svgPath, out.svg);
const scale = Number(flag('scale') ?? '1');
const png = new Resvg(out.svg, { fitTo: { mode: 'width', value: Math.round(out.width * scale) }, background: '#ffffff' }).render().asPng();
const pngPath = join(outDir, `${stem}${scale === 1 ? '' : `@${scale}x`}.png`);
writeFileSync(pngPath, png);
console.log(JSON.stringify({ svg: svgPath, png: pngPath, width: out.width, height: out.height, kb: Math.round(out.svg.length / 1024), ms: Math.round(performance.now() - t0), warnings: out.warnings }));
