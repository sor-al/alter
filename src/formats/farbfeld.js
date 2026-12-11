import { ConvertError } from '../core/errors.js';

// farbfeld: a very simple lossless 16-bit format from suckless.org.
export default {
  id: 'farbfeld', name: 'farbfeld', group: 'Images', exts: ['ff', 'farbfeld'], mime: 'image/x-farbfeld',
  decode: {
    kind: 'image', status: 'lossy', note: 'Reduced from 16 to 8 bits per colour.',
    run: async (b) => {
      const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
      if (b.length < 16 || String.fromCharCode(...b.subarray(0, 8)) !== 'farbfeld') throw new ConvertError('This is not a farbfeld file.');
      const w = v.getUint32(8), h = v.getUint32(12);
      if (!(w > 0 && h > 0) || w * h > 2 ** 27 || b.length < 16 + w * h * 8) throw new ConvertError('This farbfeld file is cut short or has an invalid size.');
      const out = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h * 4; i++) out[i] = b[16 + i * 2];
      return { width: w, height: h, data: out };
    },
  },
  encode: {
    kind: 'image', status: 'local',
    run: async ({ width, height, data }) => {
      const out = new Uint8Array(16 + width * height * 8), v = new DataView(out.buffer);
      out.set(new TextEncoder().encode('farbfeld')); v.setUint32(8, width); v.setUint32(12, height);
      for (let i = 0; i < width * height * 4; i++) { out[16 + i * 2] = data[i]; out[17 + i * 2] = data[i]; }
      return { bytes: out };
    },
  },
};
