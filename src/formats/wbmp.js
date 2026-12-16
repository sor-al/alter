import { ConvertError } from '../core/errors.js';

// WBMP: the black and white picture format of old WAP mobile phones.
const mbi = (b, p) => { let n = 0; for (;;) { const c = b[p.i++]; n = (n << 7) | (c & 127); if (!(c & 128) || p.i > b.length) return n; } };
export default {
  id: 'wbmp', name: 'WBMP', group: 'Images', exts: ['wbmp'], mime: 'image/vnd.wap.wbmp',
  decode: {
    kind: 'image', status: 'local',
    run: async (b) => {
      const p = { i: 0 }; if (b[0] !== 0 || b[1] !== 0) throw new ConvertError('This is not a WBMP file.'); p.i = 2;
      const w = mbi(b, p), h = mbi(b, p), row = (w + 7) >> 3;
      if (!(w > 0 && h > 0) || w * h > 2 ** 26 || b.length < p.i + row * h) throw new ConvertError('This WBMP file is cut short or has an invalid size.');
      const out = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const on = (b[p.i + y * row + (x >> 3)] >> (7 - (x & 7))) & 1, d = (y * w + x) * 4; out[d] = out[d + 1] = out[d + 2] = on ? 255 : 0; out[d + 3] = 255; }
      return { width: w, height: h, data: out };
    },
  },
  encode: {
    kind: 'image', status: 'lossy', note: 'Black and white only; transparent pixels are white.',
    run: async ({ width, height, data }) => {
      const num = (n) => { const o = [n & 127]; while ((n >>= 7)) o.unshift((n & 127) | 128); return o; };
      const head = [0, 0, ...num(width), ...num(height)], row = (width + 7) >> 3, out = new Uint8Array(head.length + row * height); out.set(head);
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const i = (y * width + x) * 4, a = data[i + 3] / 255, lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) * a + 255 * (1 - a); if (lum >= 128) out[head.length + y * row + (x >> 3)] |= 0x80 >> (x & 7); }
      return { bytes: out };
    },
  },
};
