import { ConvertError } from '../core/errors.js';
import { resizeImage } from '../lib/canvas.js';
import { encodePng } from '../lib/png.js';
import { decodePng } from '../lib/png-decode.js';

// Windows icons and cursors: reads the largest picture inside; writes a set of PNG sizes.
async function readIco(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length < 22 || v.getUint16(0, true) !== 0 || ![1, 2].includes(v.getUint16(2, true))) throw new ConvertError('This is not an ICO or CUR file.');
  const n = v.getUint16(4, true);
  let best = null;
  for (let i = 0; i < n; i++) {
    const e = 6 + i * 16; if (e + 16 > b.length) break;
    const w = b[e] || 256, h = b[e + 1] || 256, size = v.getUint32(e + 8, true), off = v.getUint32(e + 12, true);
    if (off + size > b.length) continue;
    if (!best || w * h > best.w * best.h) best = { w, h, size, off };
  }
  if (!best) throw new ConvertError('This icon file holds no pictures.');
  const d = b.subarray(best.off, best.off + best.size);
  if (d[0] === 0x89 && d[1] === 0x50) return decodePng(d);
  return decodeDib(d);
}
function decodeDib(d) {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  const hs = v.getUint32(0, true), w = v.getInt32(4, true), h2 = v.getInt32(8, true), bpp = v.getUint16(14, true), comp = v.getUint32(16, true);
  const h = Math.abs(h2) >> 1;
  if (comp !== 0 && comp !== 3) throw new ConvertError('This icon uses compression Alter does not read.');
  let colors = v.getUint32(32, true) || (bpp <= 8 ? 1 << bpp : 0);
  const pal = hs + (comp === 3 && hs === 40 ? 12 : 0), xor = pal + colors * 4, stride = ((w * bpp + 31) >> 5) << 2, mstride = ((w + 31) >> 5) << 2, mask = xor + stride * h;
  const out = new Uint8ClampedArray(w * h * 4);
  let anyAlpha = false;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const row = xor + (h - 1 - y) * stride, o = (y * w + x) * 4;
    let r, g, bl, a = 255;
    if (bpp === 32) { bl = d[row + x * 4]; g = d[row + x * 4 + 1]; r = d[row + x * 4 + 2]; a = d[row + x * 4 + 3]; if (a) anyAlpha = true; }
    else if (bpp === 24) { bl = d[row + x * 3]; g = d[row + x * 3 + 1]; r = d[row + x * 3 + 2]; }
    else { const k = bpp === 8 ? d[row + x] : (d[row + ((x * bpp) >> 3)] >> (8 - bpp - ((x * bpp) & 7))) & ((1 << bpp) - 1); bl = d[pal + k * 4]; g = d[pal + k * 4 + 1]; r = d[pal + k * 4 + 2]; }
    out[o] = r; out[o + 1] = g; out[o + 2] = bl; out[o + 3] = a;
  }
  if (bpp !== 32 || !anyAlpha) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const bit = (d[mask + (h - 1 - y) * mstride + (x >> 3)] >> (7 - (x & 7))) & 1;
    out[(y * w + x) * 4 + 3] = bit ? 0 : 255;
  }
  return { width: w, height: h, data: out };
}

export default {
  id: 'ico', name: 'ICO / CUR', group: 'Images', exts: ['ico', 'cur'], mime: 'image/x-icon',
  decode: { kind: 'image', status: 'lossy', note: 'Only the largest picture in the icon is used.', run: async (bytes) => readIco(bytes) },
  encode: {
    kind: 'image', status: 'lossy', note: 'The picture is resized into 16, 32, 48, 64, 128 and 256 pixel squares.',
    run: async (img, ctx) => {
      const sizes = [256, 128, 64, 48, 32, 16];
      const pngs = [];
      for (const [i, s] of sizes.entries()) { pngs.push(encodePng(await resizeImage(img, s, s))); ctx.progress((i + 1) / sizes.length); }
      const head = 6 + 16 * sizes.length;
      const out = new Uint8Array(head + pngs.reduce((n, p) => n + p.length, 0));
      const v = new DataView(out.buffer);
      v.setUint16(2, 1, true); v.setUint16(4, sizes.length, true);
      let offset = head;
      sizes.forEach((s, i) => {
        const e = 6 + 16 * i;
        out[e] = s === 256 ? 0 : s; out[e + 1] = s === 256 ? 0 : s;
        v.setUint16(e + 4, 1, true); v.setUint16(e + 6, 32, true);
        v.setUint32(e + 8, pngs[i].length, true); v.setUint32(e + 12, offset, true);
        out.set(pngs[i], offset); offset += pngs[i].length;
      });
      return { bytes: out };
    },
  },
};
