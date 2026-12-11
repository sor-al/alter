import { resizeImage } from '../lib/canvas.js';
import { encodePng } from '../lib/png.js';

export default {
  id: 'ico', name: 'ICO', group: 'Images', exts: ['ico'], mime: 'image/x-icon',
  encode: {
    kind: 'image', status: 'lossy', note: 'The picture is resized into 16, 32, 48, 64, 128 and 256 pixel squares.',
    run: async (img, ctx) => {
      const sizes = [256, 128, 64, 48, 32, 16];
      const pngs = [];
      for (const [i, s] of sizes.entries()) { pngs.push(encodePng(await resizeImage(img, s, s))); ctx.progress((i + 1) / sizes.length); }
      const head = 6 + 16 * sizes.length;
      const out = new Uint8Array(head + pngs.reduce((n, p) => n + p.length, 0));
      const v = new DataView(out.buffer);
      v.setUint16(2, 1, true); v.setUint16(4, sizes.length, true);
      let offset = head;
      sizes.forEach((s, i) => {
        const e = 6 + 16 * i;
        out[e] = s === 256 ? 0 : s; out[e + 1] = s === 256 ? 0 : s;
        v.setUint16(e + 4, 1, true); v.setUint16(e + 6, 32, true);
        v.setUint32(e + 8, pngs[i].length, true); v.setUint32(e + 12, offset, true);
        out.set(pngs[i], offset); offset += pngs[i].length;
      });
      return { bytes: out };
    },
  },
};
