import { ConvertError } from '../core/errors.js';
import { decodeText } from '../lib/text.js';

// X BitMap: a black and white picture stored as C source code (used for old X11 icons and cursors).
export default {
  id: 'xbm', name: 'XBM', group: 'Images', exts: ['xbm'], mime: 'image/x-xbitmap',
  decode: {
    kind: 'image', status: 'local',
    run: async (bytes) => {
      const t = decodeText(bytes), w = /_width\s+(\d+)/.exec(t), h = /_height\s+(\d+)/.exec(t), body = /\{([\s\S]*?)\}/.exec(t);
      if (!w || !h || !body) throw new ConvertError('This is not an XBM file.');
      const W = +w[1], H = +h[1], vals = (body[1].match(/0[xX][0-9a-fA-F]+|\d+/g) || []).map(Number), row = (W + 7) >> 3;
      if (!(W > 0 && H > 0) || W * H > 2 ** 26 || vals.length < row * H) throw new ConvertError('This XBM file is cut short or has an invalid size.');
      const out = new Uint8ClampedArray(W * H * 4);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const on = (vals[y * row + (x >> 3)] >> (x & 7)) & 1, d = (y * W + x) * 4; out[d] = out[d + 1] = out[d + 2] = on ? 0 : 255; out[d + 3] = 255; }
      return { width: W, height: H, data: out };
    },
  },
  encode: {
    kind: 'image', status: 'lossy', note: 'Black and white only: pixels darker than mid-grey become black; transparent pixels are white.',
    run: async ({ width, height, data }, ctx) => {
      const name = (ctx.filename.replace(/\.[^.]*$/, '').replace(/[^A-Za-z0-9_]/g, '_') || 'image').replace(/^(\d)/, '_$1'), row = (width + 7) >> 3, vals = [];
      for (let y = 0; y < height; y++) for (let bx = 0; bx < row; bx++) {
        let v = 0;
        for (let k = 0; k < 8; k++) { const x = bx * 8 + k; if (x >= width) continue; const i = (y * width + x) * 4, a = data[i + 3] / 255, lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) * a + 255 * (1 - a); if (lum < 128) v |= 1 << k; }
        vals.push('0x' + v.toString(16).padStart(2, '0'));
      }
      const lines = []; for (let i = 0; i < vals.length; i += 12) lines.push('  ' + vals.slice(i, i + 12).join(', '));
      return { bytes: new TextEncoder().encode(`#define ${name}_width ${width}\n#define ${name}_height ${height}\nstatic unsigned char ${name}_bits[] = {\n${lines.join(',\n')} };\n`) };
    },
  },
};
