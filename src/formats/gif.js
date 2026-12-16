import { bytesToImage } from '../lib/canvas.js';
import { quantize } from '../lib/quantize.js';

// GIF writer: one frame, up to 256 colours, one transparent colour.
function lzw(index, minCode) {
  const clear = 1 << minCode, end = clear + 1, out = [];
  let bits = 0, nbits = 0, size = minCode + 1, next = end + 1, dict = new Map();
  const put = (code) => { bits |= code << nbits; nbits += size; while (nbits >= 8) { out.push(bits & 255); bits >>>= 8; nbits -= 8; } };
  put(clear);
  let prefix = index[0];
  for (let i = 1; i < index.length; i++) {
    const k = index[i], key = prefix * 256 + k, hit = dict.get(key);
    if (hit !== undefined) { prefix = hit; continue; }
    put(prefix);
    if (next < 4096) { dict.set(key, next++); if (next - 1 === (1 << size) && size < 12) size++; }
    else { put(clear); dict = new Map(); next = end + 1; size = minCode + 1; }
    prefix = k;
  }
  put(prefix); put(end);
  if (nbits) out.push(bits & 255);
  return out;
}
function writeGif({ width, height, data }) {
  const { palette, index, transparent } = quantize(data, 256);
  let bitsPer = 1; while ((1 << bitsPer) < Math.max(palette.length, 2)) bitsPer++;
  const out = [...new TextEncoder().encode('GIF89a'), width & 255, width >> 8, height & 255, height >> 8, 0x80 | 0x70 | (bitsPer - 1), 0, 0];
  for (let i = 0; i < 1 << bitsPer; i++) out.push(...(palette[i] ? palette[i].slice(0, 3) : [0, 0, 0]));
  if (transparent >= 0) out.push(0x21, 0xf9, 4, 1, 0, 0, transparent, 0);
  out.push(0x2c, 0, 0, 0, 0, width & 255, width >> 8, height & 255, height >> 8, 0);
  const minCode = Math.max(2, bitsPer);
  out.push(minCode);
  const body = lzw(index, minCode);
  for (let i = 0; i < body.length; i += 255) { const chunk = body.slice(i, i + 255); out.push(chunk.length, ...chunk); }
  out.push(0, 0x3b);
  return Uint8Array.from(out);
}
export default {
  id: 'gif', name: 'GIF', group: 'Images', exts: ['gif'], mime: 'image/gif',
  decode: { kind: 'image', status: 'lossy', note: 'Only the first frame of an animated GIF is kept.', run: (bytes) => bytesToImage(bytes, 'image/gif', 'GIF') },
  encode: { kind: 'image', status: 'lossy', note: 'Reduced to 256 colours; transparency is on or off; a single frame.', run: async (img) => ({ bytes: writeGif(img) }) },
};
