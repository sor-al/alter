import { ConvertError } from '../core/errors.js';

// Netpbm: PBM / PGM / PPM (P1 to P6). Plain text and binary. A simple format many scientific tools write.
function decodePnm(b) {
  let p = 0;
  const token = () => {
    for (;;) {
      while (p < b.length && b[p] <= 32) p++;
      if (b[p] === 35) { while (p < b.length && b[p] !== 10) p++; } else break;
    }
    const s = p;
    while (p < b.length && b[p] > 32) p++;
    return new TextDecoder().decode(b.subarray(s, p));
  };
  const magic = token(), kind = /^P([1-6])$/.exec(magic)?.[1];
  if (!kind) throw new ConvertError('This is not a PBM, PGM or PPM file.');
  const k = +kind, width = +token(), height = +token();
  const maxval = k === 1 || k === 4 ? 1 : +token();
  if (!(width > 0 && height > 0 && maxval > 0 && maxval < 65536) || width * height > 2 ** 28) throw new ConvertError('This file has an invalid size or range.');
  const out = new Uint8ClampedArray(width * height * 4), ch = k === 3 || k === 6 ? 3 : 1, plain = k <= 3;
  const wide = maxval > 255;
  if (!plain) p++;
  let rowBytes = k === 4 ? Math.ceil(width / 8) : 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const d = (y * width + x) * 4, vals = [];
    for (let c = 0; c < ch; c++) {
      let n;
      if (k === 4) n = 1 - ((b[p + y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1);
      else if (k === 1) { const t = token(); n = t === '' ? 0 : 1 - +t[0]; if (t.length > 1) p -= t.length - 1; }
      else if (plain) n = +token();
      else if (wide) { n = (b[p] << 8) | b[p + 1]; p += 2; } else n = b[p++];
      vals.push(k === 1 || k === 4 ? n * 255 : Math.round((n * 255) / maxval));
    }
    if (p > b.length + 1 && !plain) throw new ConvertError('This file is cut short.');
    out[d] = vals[0]; out[d + 1] = vals[ch === 3 ? 1 : 0]; out[d + 2] = vals[ch === 3 ? 2 : 0]; out[d + 3] = 255;
  }
  return { width, height, data: out };
}

function encodePpm({ width, height, data }) {
  const head = new TextEncoder().encode(`P6\n${width} ${height}\n255\n`), out = new Uint8Array(head.length + width * height * 3);
  out.set(head);
  let o = head.length;
  for (let i = 0; i < width * height; i++) {
    const a = data[i * 4 + 3] / 255;
    for (let c = 0; c < 3; c++) out[o++] = Math.round(data[i * 4 + c] * a + 255 * (1 - a));
  }
  return out;
}

export default {
  id: 'pnm', name: 'Netpbm (PPM/PGM/PBM)', group: 'Images', exts: ['ppm', 'pgm', 'pbm', 'pnm'], mime: 'image/x-portable-anymap',
  decode: { kind: 'image', status: 'local', run: async (bytes) => decodePnm(bytes) },
  encode: { kind: 'image', status: 'lossy', note: 'Written as a colour PPM. It has no transparency, so transparent areas become white.', run: async (img) => ({ bytes: encodePpm(img) }) },
};
