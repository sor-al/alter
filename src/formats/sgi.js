import { ConvertError } from '../core/errors.js';

// Silicon Graphics image (.sgi / .rgb / .bw): reads plain and run-length files; writes plain.
export default {
  id: 'sgi', name: 'SGI image', group: 'Images', exts: ['sgi', 'rgb', 'rgba', 'bw'], mime: 'image/x-sgi',
  decode: {
    kind: 'image', status: 'local',
    run: async (b) => {
      const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
      if (b.length < 512 || v.getUint16(0) !== 474) throw new ConvertError('This is not an SGI image.');
      const rle = b[2] === 1, bpc = b[3], dim = v.getUint16(4), w = v.getUint16(6), h = dim === 1 ? 1 : v.getUint16(8), ch = dim < 3 ? 1 : v.getUint16(10);
      if (bpc !== 1 && bpc !== 2 || !(w > 0 && h > 0 && ch >= 1 && ch <= 4) || w * h > 2 ** 26) throw new ConvertError('This SGI image has a layout Alter does not read.');
      const planes = Array.from({ length: ch }, () => new Uint8Array(w * h));
      const sample = (o) => (bpc === 2 ? v.getUint16(o) >> 8 : b[o]);
      for (let c = 0; c < ch; c++) for (let y = 0; y < h; y++) {
        const row = new Uint8Array(w), dst = (h - 1 - y) * w;
        if (!rle) { const o = 512 + (c * h + y) * w * bpc; if (o + w * bpc > b.length) throw new ConvertError('This SGI image is cut short.'); for (let x = 0; x < w; x++) row[x] = sample(o + x * bpc); }
        else {
          const start = v.getUint32(512 + (c * h + y) * 4); let p = start, x = 0;
          while (x < w) { const t = sample(p); p += bpc; const n = t & 0x7f; if (!n) break; if (t & 0x80) for (let i = 0; i < n && x < w; i++) { row[x++] = sample(p); p += bpc; } else { const val = sample(p); p += bpc; for (let i = 0; i < n && x < w; i++) row[x++] = val; } }
        }
        planes[c].set(row, dst);
      }
      const out = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i++) {
        if (ch <= 2) { out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = planes[0][i]; out[i * 4 + 3] = ch === 2 ? planes[1][i] : 255; }
        else { out[i * 4] = planes[0][i]; out[i * 4 + 1] = planes[1][i]; out[i * 4 + 2] = planes[2][i]; out[i * 4 + 3] = ch === 4 ? planes[3][i] : 255; }
      }
      return { width: w, height: h, data: out };
    },
  },
  encode: {
    kind: 'image', status: 'local', note: 'Uncompressed RGBA.',
    run: async ({ width, height, data }) => {
      if (width > 65535 || height > 65535) throw new ConvertError('SGI can only hold pictures up to 65535 pixels wide or tall.');
      const out = new Uint8Array(512 + width * height * 4), v = new DataView(out.buffer);
      v.setUint16(0, 474); out[3] = 1; v.setUint16(4, 3); v.setUint16(6, width); v.setUint16(8, height); v.setUint16(10, 4); v.setUint16(14, 255);
      for (let c = 0; c < 4; c++) for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) out[512 + (c * height + y) * width + x] = data[((height - 1 - y) * width + x) * 4 + c];
      return { bytes: out };
    },
  },
};
