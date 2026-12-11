import { ConvertError } from '../core/errors.js';

// ZSoft PCX: an old DOS-era picture format, still found in scans and game assets.
function readPcx(b) {
  if (b.length < 128 || b[0] !== 10 || b[2] !== 1) throw new ConvertError('This is not a PCX file.');
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const bits = b[3], w = v.getUint16(8, true) - v.getUint16(4, true) + 1, h = v.getUint16(10, true) - v.getUint16(6, true) + 1, planes = b[65], bpl = v.getUint16(66, true);
  if (!(w > 0 && h > 0) || w * h > 2 ** 28) throw new ConvertError('This PCX file has an invalid size.');
  if (!((bits === 8 && (planes === 1 || planes === 3 || planes === 4)) || (bits === 1 && planes === 1))) throw new ConvertError(`This PCX uses ${bits}-bit, ${planes}-plane pixels, which Alter does not read.`);
  const line = bpl * planes, raw = new Uint8Array(line * h);
  let p = 128, o = 0;
  while (o < raw.length && p < b.length) {
    let c = b[p++], n = 1;
    if ((c & 0xc0) === 0xc0) { n = c & 0x3f; c = b[p++]; }
    for (let i = 0; i < n && o < raw.length; i++) raw[o++] = c;
  }
  let pal = null;
  if (bits === 8 && planes === 1) { if (b[b.length - 769] !== 12) throw new ConvertError('This PCX has no palette.'); pal = b.subarray(b.length - 768); }
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = (y * w + x) * 4, row = y * line;
    if (bits === 1) { const g = (raw[row + (x >> 3)] >> (7 - (x & 7))) & 1 ? 255 : 0; out[d] = out[d + 1] = out[d + 2] = g; out[d + 3] = 255; }
    else if (pal) { const k = raw[row + x]; out[d] = pal[k * 3]; out[d + 1] = pal[k * 3 + 1]; out[d + 2] = pal[k * 3 + 2]; out[d + 3] = 255; }
    else { out[d] = raw[row + x]; out[d + 1] = raw[row + bpl + x]; out[d + 2] = raw[row + 2 * bpl + x]; out[d + 3] = planes === 4 ? raw[row + 3 * bpl + x] : 255; }
  }
  return { width: w, height: h, data: out };
}
function writePcx({ width, height, data }) {
  if (width > 65535 || height > 65535) throw new ConvertError('PCX can only hold pictures up to 65535 pixels wide or tall.');
  const bpl = width + (width & 1), out = [], head = new Uint8Array(128), v = new DataView(head.buffer);
  head[0] = 10; head[1] = 5; head[2] = 1; head[3] = 8; v.setUint16(8, width - 1, true); v.setUint16(10, height - 1, true); v.setUint16(12, 72, true); v.setUint16(14, 72, true); head[65] = 3; v.setUint16(66, bpl, true); v.setUint16(68, 1, true);
  const rle = [];
  for (let y = 0; y < height; y++) for (let c = 0; c < 3; c++) {
    const row = new Uint8Array(bpl);
    for (let x = 0; x < width; x++) { const a = data[(y * width + x) * 4 + 3] / 255; row[x] = Math.round(data[(y * width + x) * 4 + c] * a + 255 * (1 - a)); }
    for (let i = 0; i < bpl;) {
      let n = 1; while (i + n < bpl && row[i + n] === row[i] && n < 63) n++;
      if (n > 1 || row[i] >= 0xc0) rle.push(0xc0 | n, row[i]); else rle.push(row[i]);
      i += n;
    }
  }
  const res = new Uint8Array(128 + rle.length); res.set(head); res.set(rle, 128);
  return res;
}
export default {
  id: 'pcx', name: 'PCX', group: 'Images', exts: ['pcx'], mime: 'image/vnd.zbrush.pcx',
  decode: { kind: 'image', status: 'local', run: async (b) => readPcx(b) },
  encode: { kind: 'image', status: 'lossy', note: '24-bit colour with no transparency: transparent areas become white.', run: async (img) => ({ bytes: writePcx(img) }) },
};
