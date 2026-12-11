import { bytesToImage } from '../lib/canvas.js';

// 32-bit BMP with an alpha channel (BITMAPV4HEADER).
function encodeBmp({ width, height, data }) {
  const stride = width * 4, size = stride * height, head = 14 + 108;
  const out = new Uint8Array(head + size), v = new DataView(out.buffer);
  out[0] = 0x42; out[1] = 0x4d;
  v.setUint32(2, out.length, true); v.setUint32(10, head, true);
  v.setUint32(14, 108, true); v.setInt32(18, width, true); v.setInt32(22, height, true);
  v.setUint16(26, 1, true); v.setUint16(28, 32, true); v.setUint32(30, 3, true); v.setUint32(34, size, true);
  v.setUint32(38, 2835, true); v.setUint32(42, 2835, true);
  v.setUint32(54, 0x00ff0000, true); v.setUint32(58, 0x0000ff00, true); v.setUint32(62, 0x000000ff, true); v.setUint32(66, 0xff000000, true);
  v.setUint32(70, 0x57696e20, true); // "Win "
  let o = head;
  for (let y = height - 1; y >= 0; y--) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      out[o++] = data[i + 2]; out[o++] = data[i + 1]; out[o++] = data[i]; out[o++] = data[i + 3];
    }
  }
  return out;
}

export default {
  id: 'bmp', name: 'BMP', group: 'Images', exts: ['bmp'], mime: 'image/bmp',
  decode: { kind: 'image', status: 'local', run: (bytes) => bytesToImage(bytes, 'image/bmp', 'BMP') },
  encode: { kind: 'image', status: 'local', run: async (img) => ({ bytes: encodeBmp(img) }) },
};
