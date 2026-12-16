import { ConvertError } from '../core/errors.js';
import { decodeText } from '../lib/text.js';
import { quantize } from '../lib/quantize.js';

// X PixMap (.xpm): a colour picture stored as C source; used for old Linux icons.
const NAMED = { black: '000000', white: 'ffffff', red: 'ff0000', green: '00ff00', blue: '0000ff', yellow: 'ffff00', cyan: '00ffff', magenta: 'ff00ff', gray: 'bebebe', grey: 'bebebe', orange: 'ffa500', brown: 'a52a2a', pink: 'ffc0cb', purple: 'a020f0', darkgreen: '006400', navy: '000080', lightgray: 'd3d3d3', lightgrey: 'd3d3d3', darkgray: 'a9a9a9', darkgrey: 'a9a9a9' };
export default {
  id: 'xpm', name: 'XPM', group: 'Images', exts: ['xpm'], mime: 'image/x-xpixmap',
  decode: {
    kind: 'image', status: 'local',
    run: async (bytes) => {
      const strs = [...decodeText(bytes).matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
      const head = (strs[0] || '').trim().split(/\s+/).map(Number);
      if (strs.length < 2 || head.length < 4 || head.some((x, i) => i < 4 && !Number.isFinite(x))) throw new ConvertError('This is not an XPM file.');
      const [w, h, nc, cpp] = head;
      if (!(w > 0 && h > 0 && nc > 0 && cpp > 0) || w * h > 2 ** 26 || strs.length < 1 + nc + h) throw new ConvertError('This XPM file is cut short or has an invalid header.');
      const colors = new Map();
      for (let i = 0; i < nc; i++) {
        const s = strs[1 + i], key = s.slice(0, cpp), rest = s.slice(cpp).trim().split(/\s+/);
        const at = rest.findIndex((t) => t === 'c'), v = at >= 0 ? rest[at + 1] : rest[1] || '';
        let rgba;
        if (!v || /^none$/i.test(v)) rgba = [0, 0, 0, 0];
        else if (v[0] === '#') { const hx = v.slice(1); const n = hx.length / 3; rgba = [0, 1, 2].map((k) => Math.round(parseInt(hx.slice(k * n, k * n + n), 16) * 255 / (16 ** n - 1))).concat(255); }
        else { const hx = NAMED[v.toLowerCase()]; if (!hx) throw new ConvertError(`This XPM uses the colour name "${v}", which Alter does not know. Use a version with # colour codes.`); rgba = [parseInt(hx.slice(0, 2), 16), parseInt(hx.slice(2, 4), 16), parseInt(hx.slice(4, 6), 16), 255]; }
        colors.set(key, rgba);
      }
      const out = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = colors.get(strs[1 + nc + y].slice(x * cpp, x * cpp + cpp)); if (!c) throw new ConvertError(`Pixel ${x},${y} uses an undefined colour.`); out.set(c, (y * w + x) * 4); }
      return { width: w, height: h, data: out };
    },
  },
  encode: {
    kind: 'image', status: 'lossy', note: 'Reduced to 256 colours; transparency is on or off.',
    run: async ({ width, height, data }, ctx) => {
      const { palette, index, transparent } = quantize(data, 256);
      const name = (ctx.filename.replace(/\.[^.]*$/, '').replace(/[^A-Za-z0-9_]/g, '_') || 'image').replace(/^(\d)/, '_$1');
      const key = (i) => String.fromCharCode(33 + (i >> 4), 33 + (i & 15)).replace(/"/g, '~').replace(/\\/g, '|');
      const rows = [`"${width} ${height} ${palette.length} 2"`];
      palette.forEach((p, i) => rows.push(`"${key(i)} c ${i === transparent ? 'None' : '#' + p.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('')}"`));
      for (let y = 0; y < height; y++) { let r = ''; for (let x = 0; x < width; x++) r += key(index[y * width + x]); rows.push(`"${r}"`); }
      return { bytes: new TextEncoder().encode(`/* XPM */\nstatic char * ${name}_xpm[] = {\n${rows.join(',\n')}};\n`) };
    },
  },
};
