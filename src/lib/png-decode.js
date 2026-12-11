// A PNG reader that needs no canvas, so icons and icon sets can be opened inside a worker.
// Handles every colour type at 8 or 16 bits, not interlaced. Interlaced files fall back to the browser.
import { ConvertError } from '../core/errors.js';
import { bytesToImage } from './canvas.js';

export async function decodePng(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 33 || v.getUint32(0) !== 0x89504e47) throw new ConvertError('This is not a PNG picture.');
  let o = 8, w = 0, h = 0, depth = 0, type = 0, interlace = 0, plte = null, trns = null;
  const idat = [];
  while (o + 8 <= bytes.length) {
    const n = v.getUint32(o), t = String.fromCharCode(...bytes.subarray(o + 4, o + 8)), d = bytes.subarray(o + 8, o + 8 + n);
    if (t === 'IHDR') { w = v.getUint32(o + 8); h = v.getUint32(o + 12); depth = bytes[o + 16]; type = bytes[o + 17]; interlace = bytes[o + 20]; }
    else if (t === 'PLTE') plte = d; else if (t === 'tRNS') trns = d; else if (t === 'IDAT') idat.push(d); else if (t === 'IEND') break;
    o += 12 + n;
  }
  if (!w || !h || w * h > 2 ** 28) throw new ConvertError('This PNG has an invalid size.');
  if (interlace || depth < 8 && type !== 3 && type !== 0) return bytesToImage(bytes, 'image/png', 'PNG');
  const { unzlibSync } = await import('fflate');
  const total = idat.reduce((n, d) => n + d.length, 0), z = new Uint8Array(total);
  let p = 0; for (const d of idat) { z.set(d, p); p += d.length; }
  const raw = unzlibSync(z);
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type], bits = ch * depth, bpp = Math.max(1, bits >> 3), stride = (w * bits + 7) >> 3;
  if (!ch) throw new ConvertError('This PNG uses an unknown colour type.');
  const px = new Uint8Array(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let i = 0; i < stride; i++) {
      const x = raw[src + i], a = i >= bpp ? px[dst + i - bpp] : 0, b = y ? px[dst - stride + i] : 0, c = y && i >= bpp ? px[dst - stride + i - bpp] : 0;
      let r;
      if (f === 0) r = 0; else if (f === 1) r = a; else if (f === 2) r = b; else if (f === 3) r = (a + b) >> 1;
      else { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); r = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[dst + i] = (x + r) & 255;
    }
  }
  const out = new Uint8ClampedArray(w * h * 4);
  const sample = (row, i) => (depth === 8 ? px[row + i] : depth === 16 ? px[row + i * 2] : (px[row + ((i * depth) >> 3)] >> (8 - depth - ((i * depth) & 7))) & ((1 << depth) - 1));
  const scale = depth < 8 ? 255 / ((1 << depth) - 1) : 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const row = y * stride, d = (y * w + x) * 4;
    if (type === 3) { const k = sample(row, x); out[d] = plte[k * 3]; out[d + 1] = plte[k * 3 + 1]; out[d + 2] = plte[k * 3 + 2]; out[d + 3] = trns && k < trns.length ? trns[k] : 255; }
    else if (type === 0) { const g = sample(row, x) * scale; out[d] = out[d + 1] = out[d + 2] = g; out[d + 3] = 255; }
    else if (type === 4) { out[d] = out[d + 1] = out[d + 2] = sample(row, x * 2); out[d + 3] = sample(row, x * 2 + 1); }
    else { out[d] = sample(row, x * ch); out[d + 1] = sample(row, x * ch + 1); out[d + 2] = sample(row, x * ch + 2); out[d + 3] = type === 6 ? sample(row, x * ch + 3) : 255; }
  }
  return { width: w, height: h, data: out };
}
