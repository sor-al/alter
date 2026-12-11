import { ConvertError } from '../core/errors.js';

// QOI, the "Quite OK Image" format: lossless and very fast. Written from the public specification.
function decodeQoi(b) {
  if (b.length < 22 || String.fromCharCode(b[0], b[1], b[2], b[3]) !== 'qoif') throw new ConvertError('This is not a QOI file.');
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), width = v.getUint32(4), height = v.getUint32(8);
  if (!width || !height || width * height > 2 ** 28) throw new ConvertError('This QOI file has an unreasonable size.');
  const out = new Uint8ClampedArray(width * height * 4), idx = new Uint8Array(256);
  let r = 0, g = 0, bl = 0, a = 255, run = 0, p = 14;
  for (let i = 0; i < out.length; i += 4) {
    if (run > 0) run--;
    else if (p < b.length - 8) {
      const t = b[p++];
      if (t === 0xfe) { r = b[p++]; g = b[p++]; bl = b[p++]; }
      else if (t === 0xff) { r = b[p++]; g = b[p++]; bl = b[p++]; a = b[p++]; }
      else if ((t & 0xc0) === 0) { const k = t * 4; r = idx[k]; g = idx[k + 1]; bl = idx[k + 2]; a = idx[k + 3]; }
      else if ((t & 0xc0) === 0x40) { r = (r + ((t >> 4) & 3) - 2) & 255; g = (g + ((t >> 2) & 3) - 2) & 255; bl = (bl + (t & 3) - 2) & 255; }
      else if ((t & 0xc0) === 0x80) { const t2 = b[p++], dg = (t & 63) - 32; r = (r + dg - 8 + ((t2 >> 4) & 15)) & 255; g = (g + dg) & 255; bl = (bl + dg - 8 + (t2 & 15)) & 255; }
      else run = t & 63;
      const k = ((r * 3 + g * 5 + bl * 7 + a * 11) % 64) * 4; idx[k] = r; idx[k + 1] = g; idx[k + 2] = bl; idx[k + 3] = a;
    }
    out[i] = r; out[i + 1] = g; out[i + 2] = bl; out[i + 3] = a;
  }
  return { width, height, data: out };
}

function encodeQoi({ width, height, data }) {
  const out = new Uint8Array(14 + width * height * 5 + 8), v = new DataView(out.buffer), idx = new Uint8Array(256);
  out.set([0x71, 0x6f, 0x69, 0x66]); v.setUint32(4, width); v.setUint32(8, height); out[12] = 4; out[13] = 0;
  let p = 14, r = 0, g = 0, b = 0, a = 255, run = 0;
  const n = width * height;
  for (let i = 0; i < n; i++) {
    const R = data[i * 4], G = data[i * 4 + 1], B = data[i * 4 + 2], A = data[i * 4 + 3];
    if (R === r && G === g && B === b && A === a) { if (++run === 62 || i === n - 1) { out[p++] = 0xc0 | (run - 1); run = 0; } continue; }
    if (run > 0) { out[p++] = 0xc0 | (run - 1); run = 0; }
    const h = ((R * 3 + G * 5 + B * 7 + A * 11) % 64) * 4;
    if (idx[h] === R && idx[h + 1] === G && idx[h + 2] === B && idx[h + 3] === A) out[p++] = h / 4;
    else {
      idx[h] = R; idx[h + 1] = G; idx[h + 2] = B; idx[h + 3] = A;
      if (A === a) {
        const dr = ((R - r + 128) & 255) - 128, dg = ((G - g + 128) & 255) - 128, db = ((B - b + 128) & 255) - 128;
        const drg = dr - dg, dbg = db - dg;
        if (dr >= -2 && dr <= 1 && dg >= -2 && dg <= 1 && db >= -2 && db <= 1) out[p++] = 0x40 | ((dr + 2) << 4) | ((dg + 2) << 2) | (db + 2);
        else if (dg >= -32 && dg <= 31 && drg >= -8 && drg <= 7 && dbg >= -8 && dbg <= 7) { out[p++] = 0x80 | (dg + 32); out[p++] = ((drg + 8) << 4) | (dbg + 8); }
        else { out[p++] = 0xfe; out[p++] = R; out[p++] = G; out[p++] = B; }
      } else { out[p++] = 0xff; out[p++] = R; out[p++] = G; out[p++] = B; out[p++] = A; }
    }
    r = R; g = G; b = B; a = A;
  }
  out.set([0, 0, 0, 0, 0, 0, 0, 1], p); p += 8;
  return out.slice(0, p);
}

export default {
  id: 'qoi', name: 'QOI', group: 'Images', exts: ['qoi'], mime: 'image/qoi',
  decode: { kind: 'image', status: 'local', run: async (bytes) => decodeQoi(bytes) },
  encode: { kind: 'image', status: 'local', run: async (img) => ({ bytes: encodeQoi(img) }) },
};
