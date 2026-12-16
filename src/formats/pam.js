import { ConvertError } from '../core/errors.js';

// PAM (Netpbm "P7"): like PPM but with a transparency channel.
export default {
  id: 'pam', name: 'PAM', group: 'Images', exts: ['pam'], mime: 'image/x-portable-arbitrarymap',
  decode: {
    kind: 'image', status: 'local',
    run: async (b) => {
      if (b[0] !== 0x50 || b[1] !== 0x37) throw new ConvertError('This is not a PAM file.');
      const head = new TextDecoder('latin1').decode(b.subarray(0, Math.min(b.length, 512))), end = head.indexOf('ENDHDR');
      if (end < 0) throw new ConvertError('This PAM file has no header end.');
      const get = (k) => { const m = new RegExp(`^${k}\\s+(\\S+)`, 'm').exec(head); return m && m[1]; };
      const w = +get('WIDTH'), h = +get('HEIGHT'), depth = +get('DEPTH'), max = +get('MAXVAL'), type = get('TUPLTYPE') || '';
      if (!(w > 0 && h > 0 && depth >= 1 && depth <= 4 && max > 0 && max < 65536) || w * h > 2 ** 27) throw new ConvertError('This PAM file has an invalid header.');
      const per = max > 255 ? 2 : 1, o = end + 7, out = new Uint8ClampedArray(w * h * 4);
      if (b.length < o + w * h * depth * per) throw new ConvertError('This PAM file is cut short.');
      const val = (i, c) => { const p = o + (i * depth + c) * per, n = per === 2 ? (b[p] << 8) | b[p + 1] : b[p]; return Math.round((n * 255) / max); };
      const rgb = depth >= 3;
      for (let i = 0; i < w * h; i++) {
        const g = val(i, 0);
        out[i * 4] = g; out[i * 4 + 1] = rgb ? val(i, 1) : g; out[i * 4 + 2] = rgb ? val(i, 2) : g;
        out[i * 4 + 3] = (depth === 4 || (depth === 2 && !rgb)) ? val(i, depth - 1) : 255;
      }
      if (/BLACKANDWHITE/.test(type)) for (let i = 0; i < w * h; i++) if (max === 1) { const v = out[i * 4] ? 0 : 255; out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v; }
      return { width: w, height: h, data: out };
    },
  },
  encode: {
    kind: 'image', status: 'local',
    run: async ({ width, height, data }) => {
      const head = new TextEncoder().encode(`P7\nWIDTH ${width}\nHEIGHT ${height}\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n`);
      const out = new Uint8Array(head.length + data.length); out.set(head); out.set(data, head.length);
      return { bytes: out };
    },
  },
};
