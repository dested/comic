// PNG out of resvg's RGBA pixels, without an image library: crop, flatten onto white, and write 8-bit grayscale
// when every pixel is grey (most comics; a quarter of the raw size) or RGB otherwise. resvg can't crop itself:
// 2.6 panics on an offset viewBox over a long comic.
import { deflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = (CRC[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

export type Crop = { x: number; y: number; w: number; h: number };

/** RGBA pixels (`width` wide) → PNG of `crop` (default: all of it), on white. */
export function encodePng(width: number, height: number, rgba: Uint8Array, crop: Crop = { x: 0, y: 0, w: width, h: height }): Buffer {
  const x0 = Math.max(0, Math.round(crop.x));
  const y0 = Math.max(0, Math.round(crop.y));
  const w = Math.min(width - x0, Math.round(crop.w));
  const h = Math.min(height - y0, Math.round(crop.h));
  const flat = (i: number, c: number): number => {
    const a = rgba[i + 3] ?? 255;
    const v = rgba[i + c] ?? 255;
    return a === 255 ? v : Math.round((v * a + 255 * (255 - a)) / 255);
  };
  let gray = true;
  for (let y = 0; y < h && gray; y++) {
    for (let x = 0; x < w; x++) {
      const i = ((y0 + y) * width + x0 + x) * 4;
      const r = flat(i, 0);
      if (r !== flat(i, 1) || r !== flat(i, 2)) {
        gray = false;
        break;
      }
    }
  }
  const ch = gray ? 1 : 3;
  const raw = Buffer.alloc(h * (w * ch + 1));
  let o = 0;
  for (let y = 0; y < h; y++) {
    raw[o++] = 0;
    for (let x = 0; x < w; x++) {
      const i = ((y0 + y) * width + x0 + x) * 4;
      if (gray) raw[o++] = flat(i, 0);
      else {
        raw[o++] = flat(i, 0);
        raw[o++] = flat(i, 1);
        raw[o++] = flat(i, 2);
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = gray ? 0 : 2;
  return Buffer.concat([SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/**
 * Shrinks an RGBA image by area averaging. Renders at a fractional scale crash resvg 2.6 on Drydock's arm64 musl box
 * (whole-number scales don't), so a card is drawn at 1x or 2x and brought down to size here.
 */
export function downscale(src: Uint8Array, w: number, h: number, w2: number, h2: number): Uint8Array {
  const out = new Uint8Array(w2 * h2 * 4);
  const sx = w / w2;
  const sy = h / h2;
  for (let y = 0; y < h2; y++) {
    const y0 = y * sy;
    const y1 = y0 + sy;
    for (let x = 0; x < w2; x++) {
      const x0 = x * sx;
      const x1 = x0 + sx;
      const sum = [0, 0, 0, 0];
      let area = 0;
      for (let yy = Math.floor(y0); yy < Math.min(h, Math.ceil(y1)); yy++) {
        const wy = Math.min(y1, yy + 1) - Math.max(y0, yy);
        if (wy <= 0) continue;
        for (let xx = Math.floor(x0); xx < Math.min(w, Math.ceil(x1)); xx++) {
          const wx = Math.min(x1, xx + 1) - Math.max(x0, xx);
          if (wx <= 0) continue;
          const k = wx * wy;
          const i = (yy * w + xx) * 4;
          for (let c = 0; c < 4; c++) sum[c] = (sum[c] ?? 0) + (src[i + c] ?? 0) * k;
          area += k;
        }
      }
      const o = (y * w2 + x) * 4;
      for (let c = 0; c < 4; c++) out[o + c] = area > 0 ? Math.round((sum[c] ?? 0) / area) : 255;
    }
  }
  return out;
}
