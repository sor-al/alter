import { ConvertError } from '../core/errors.js';

// DirectDraw Surface: game textures. Reads uncompressed and DXT1/DXT3/DXT5 (the first picture only); writes uncompressed.
function color565(c) { return [((c >> 11) & 31) * 255 / 31, ((c >> 5) & 63) * 255 / 63, (c & 31) * 255 / 31]; }
function readDds(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length < 128 || v.getUint32(0, true) !== 0x20534444) throw new ConvertError('This is not a DDS file.');
  const h = v.getUint32(12, true), w = v.getUint32(16, true), pf = 76, flags = v.getUint32(pf + 4, true), fourcc = String.fromCharCode(...b.subarray(pf + 8, pf + 12));
  if (!(w > 0 && h > 0) || w * h > 2 ** 28) throw new ConvertError('This DDS file has an invalid size.');
  const out = new Uint8ClampedArray(w * h * 4);
  let o = 128;
  if (fourcc === 'DX10') throw new ConvertError('This DDS uses the newer DX10 layout, which Alter does not read yet.');
  if (flags & 4) {
    if (!['DXT1', 'DXT3', 'DXT5'].includes(fourcc)) throw new ConvertError(`This DDS uses ${fourcc} compression, which Alter does not read. Only DXT1, DXT3 and DXT5 are supported.`);
    const bs = fourcc === 'DXT1' ? 8 : 16;
    if (o + Math.ceil(w / 4) * Math.ceil(h / 4) * bs > b.length) throw new ConvertError('This DDS file is cut short.');
    for (let by = 0; by < h; by += 4) for (let bx = 0; bx < w; bx += 4) {
      const cb = o + (bs === 16 ? 8 : 0), c0 = v.getUint16(cb, true), c1 = v.getUint16(cb + 2, true), bits = v.getUint32(cb + 4, true);
      const p = [color565(c0), color565(c1)];
      if (c0 > c1 || bs === 16) { p.push(p[0].map((x, i) => (2 * x + p[1][i]) / 3), p[0].map((x, i) => (x + 2 * p[1][i]) / 3)); }
      else { p.push(p[0].map((x, i) => (x + p[1][i]) / 2), [0, 0, 0]); }
      const al = new Array(16).fill(255);
      if (fourcc === 'DXT3') for (let i = 0; i < 16; i++) al[i] = ((b[o + (i >> 1)] >> ((i & 1) * 4)) & 15) * 17;
      else if (fourcc === 'DXT5') {
        const a0 = b[o], a1 = b[o + 1], t = [a0, a1];
        if (a0 > a1) for (let i = 1; i < 7; i++) t.push(((7 - i) * a0 + i * a1) / 7); else { for (let i = 1; i < 5; i++) t.push(((5 - i) * a0 + i * a1) / 5); t.push(0, 255); }
        let ab = 0n; for (let i = 0; i < 6; i++) ab |= BigInt(b[o + 2 + i]) << BigInt(8 * i);
        for (let i = 0; i < 16; i++) al[i] = t[Number((ab >> BigInt(3 * i)) & 7n)];
      }
      for (let i = 0; i < 16; i++) {
        const x = bx + (i & 3), y = by + (i >> 2); if (x >= w || y >= h) continue;
        const idx = (bits >> (2 * i)) & 3, d = (y * w + x) * 4;
        out[d] = p[idx][0]; out[d + 1] = p[idx][1]; out[d + 2] = p[idx][2];
        out[d + 3] = fourcc === 'DXT1' && c0 <= c1 && idx === 3 ? 0 : al[i];
      }
      o += bs;
    }
  } else {
    const bpp = v.getUint32(pf + 12, true), masks = [v.getUint32(pf + 16, true), v.getUint32(pf + 20, true), v.getUint32(pf + 24, true), v.getUint32(pf + 28, true)];
    if (![16, 24, 32].includes(bpp) && !(flags & 0x20000)) throw new ConvertError(`This DDS uses ${bpp}-bit pixels, which Alter does not read.`);
    const by = bpp / 8;
    if (o + w * h * by > b.length) throw new ConvertError('This DDS file is cut short.');
    const shift = (m) => { if (!m) return null; let s = 0; while (!((m >>> s) & 1)) s++; let n = 0; while ((m >>> (s + n)) & 1) n++; return [s, (2 ** n) - 1]; };
    const ch = masks.map(shift), hasA = !!(flags & 1) && ch[3];
    for (let i = 0; i < w * h; i++) {
      let px = 0; for (let k = 0; k < by; k++) px += b[o + i * by + k] * 2 ** (8 * k);
      const get = (c, def) => (c ? Math.round((((px / 2 ** c[0]) & c[1]) * 255) / c[1]) : def);
      if (flags & 0x20000) { out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = get(ch[0], 0); out[i * 4 + 3] = 255; continue; }
      out[i * 4] = get(ch[0], 0); out[i * 4 + 1] = get(ch[1], 0); out[i * 4 + 2] = get(ch[2], 0); out[i * 4 + 3] = hasA ? get(ch[3], 255) : 255;
    }
  }
  return { width: w, height: h, data: out };
}
function writeDds({ width, height, data }) {
  const out = new Uint8Array(128 + width * height * 4), v = new DataView(out.buffer);
  v.setUint32(0, 0x20534444, true); v.setUint32(4, 124, true); v.setUint32(8, 0x1007, true); v.setUint32(12, height, true); v.setUint32(16, width, true); v.setUint32(20, width * 4, true);
  v.setUint32(76, 32, true); v.setUint32(80, 0x41, true); v.setUint32(88, 32, true);
  v.setUint32(92, 0xff0000, true); v.setUint32(96, 0xff00, true); v.setUint32(100, 0xff, true); v.setUint32(104, 0xff000000, true); v.setUint32(108, 0x1000, true);
  for (let i = 0; i < width * height; i++) { out[128 + i * 4] = data[i * 4 + 2]; out[129 + i * 4] = data[i * 4 + 1]; out[130 + i * 4] = data[i * 4]; out[131 + i * 4] = data[i * 4 + 3]; }
  return out;
}
export default {
  id: 'dds', name: 'DDS texture', group: 'Images', exts: ['dds'], mime: 'image/vnd-ms.dds',
  decode: { kind: 'image', status: 'lossy', note: 'Only the largest picture is read (no smaller sizes, cube faces or layers).', run: async (b) => readDds(b) },
  encode: { kind: 'image', status: 'local', note: 'Uncompressed 32-bit, without smaller sizes.', run: async (img) => ({ bytes: writeDds(img) }) },
};
