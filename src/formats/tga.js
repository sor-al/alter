import { ConvertError } from '../core/errors.js';

// Targa (.tga): the format of many game textures. Reads uncompressed and RLE, truecolour, grey and palette files.
function decodeTga(bytes) {
  if (bytes.length < 18) throw new ConvertError('This is not a TGA file (too short).');
  const idLen = bytes[0], mapType = bytes[1], type = bytes[2];
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const mapFirst = v.getUint16(3, true), mapLen = v.getUint16(5, true), mapBits = bytes[7];
  const width = v.getUint16(12, true), height = v.getUint16(14, true), bpp = bytes[16], desc = bytes[17];
  if (![1, 2, 3, 9, 10, 11].includes(type) || !width || !height) throw new ConvertError('This TGA uses a layout Alter does not read (only palette, truecolour and grey images, plain or RLE).');
  if (![8, 15, 16, 24, 32].includes(bpp)) throw new ConvertError(`This TGA has ${bpp} bits per pixel, which Alter does not read.`);
  const px = Math.ceil(bpp / 8), rle = type >= 9, grey = type === 3 || type === 11, paletted = type === 1 || type === 9;
  let o = 18 + idLen;
  let map = null;
  if (mapType === 1) {
    const mp = Math.ceil(mapBits / 8);
    map = new Uint8Array(mapLen * 4);
    for (let i = 0; i < mapLen; i++) readPixel(bytes, o + i * mp, mapBits, map, i * 4, false);
    o += mapLen * mp;
  }
  if (paletted && !map) throw new ConvertError('This palette TGA has no palette.');
  const out = new Uint8ClampedArray(width * height * 4);
  const total = width * height, raw = new Uint8Array(4);
  const put = (i, p) => {
    const flipY = !(desc & 0x20), flipX = !!(desc & 0x10);
    const x = i % width, y = (i / width) | 0, dx = flipX ? width - 1 - x : x, dy = flipY ? height - 1 - y : y, d = (dy * width + dx) * 4;
    if (paletted) { const k = (p - mapFirst) * 4; out.set(map.subarray(k, k + 4), d); }
    else out.set(raw, d);
  };
  const pixelAt = (p) => {
    if (paletted) return bytes[p];
    readPixel(bytes, p, bpp, raw, 0, grey);
    return 0;
  };
  let n = 0;
  while (n < total) {
    if (o >= bytes.length) throw new ConvertError('This TGA file is cut short.');
    if (rle) {
      const head = bytes[o++], count = (head & 127) + 1;
      if (head & 128) { const idx = pixelAt(o); o += px; for (let k = 0; k < count && n < total; k++) put(n++, idx); }
      else for (let k = 0; k < count && n < total; k++) { const idx = pixelAt(o); o += px; put(n++, idx); }
    } else { const idx = pixelAt(o); o += px; put(n++, idx); }
  }
  if (!(desc & 15) && bpp !== 32 && !(paletted && mapBits === 32)) for (let i = 3; i < out.length; i += 4) out[i] = 255;
  return { width, height, data: out };
}

function readPixel(b, p, bits, out, d, grey) {
  if (bits === 8) { out[d] = out[d + 1] = out[d + 2] = b[p]; out[d + 3] = 255; }
  else if (bits === 15 || bits === 16) {
    const w = b[p] | (b[p + 1] << 8), s = (n) => (n << 3) | (n >> 2);
    out[d] = s((w >> 10) & 31); out[d + 1] = s((w >> 5) & 31); out[d + 2] = s(w & 31); out[d + 3] = bits === 16 && !(w & 0x8000) ? 0 : 255;
  } else { out[d] = b[p + 2]; out[d + 1] = b[p + 1]; out[d + 2] = b[p]; out[d + 3] = bits === 32 ? b[p + 3] : 255; }
}

function encodeTga({ width, height, data }) {
  if (width > 65535 || height > 65535) throw new ConvertError('TGA can only hold pictures up to 65535 pixels wide or tall.');
  const out = new Uint8Array(18 + width * height * 4 + 26), v = new DataView(out.buffer);
  out[2] = 2; v.setUint16(12, width, true); v.setUint16(14, height, true); out[16] = 32; out[17] = 8 | 0x20; // top-left origin, 8 alpha bits
  let o = 18;
  for (let i = 0; i < width * height; i++) { out[o++] = data[i * 4 + 2]; out[o++] = data[i * 4 + 1]; out[o++] = data[i * 4]; out[o++] = data[i * 4 + 3]; }
  out.set(new TextEncoder().encode('TRUEVISION-XFILE.\0'), o + 8);
  return out;
}

export default {
  id: 'tga', name: 'Targa (TGA)', group: 'Images', exts: ['tga', 'icb', 'vda', 'vst'], mime: 'image/x-tga',
  decode: { kind: 'image', status: 'local', run: async (bytes) => decodeTga(bytes) },
  encode: { kind: 'image', status: 'local', note: 'Written as 32-bit with transparency.', run: async (img) => ({ bytes: encodeTga(img) }) },
};
