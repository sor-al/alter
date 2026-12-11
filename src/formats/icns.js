import { ConvertError } from '../core/errors.js';
import { resizeImage } from '../lib/canvas.js';
import { encodePng } from '../lib/png.js';
import { decodePng } from '../lib/png-decode.js';

// macOS icons. Modern icons hold PNG pictures at several sizes.
const TYPES = [['icp4', 16], ['icp5', 32], ['icp6', 64], ['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic10', 1024]];
export default {
  id: 'icns', name: 'ICNS (macOS icon)', group: 'Images', exts: ['icns'], mime: 'image/icns',
  decode: {
    kind: 'image', status: 'lossy', note: 'Only the largest PNG picture in the icon is used. Very old icons without PNG are not supported.',
    run: async (b) => {
      const v = new DataView(b.buffer, b.byteOffset, b.byteLength), tag = (o) => String.fromCharCode(...b.subarray(o, o + 4));
      if (b.length < 16 || tag(0) !== 'icns') throw new ConvertError('This is not an ICNS file.');
      let best = null;
      for (let o = 8; o + 8 <= b.length;) {
        const size = v.getUint32(o + 4);
        if (size < 8) break;
        const data = b.subarray(o + 8, o + size);
        if (data[0] === 0x89 && data[1] === 0x50 && (!best || data.length > best.length)) best = data;
        o += size;
      }
      if (!best) throw new ConvertError('This icon has no PNG pictures inside. Old-style ICNS icons are not supported.');
      return decodePng(best);
    },
  },
  encode: {
    kind: 'image', status: 'lossy', note: 'The picture is resized into square icons from 16 to 1024 pixels.',
    run: async (img, ctx) => {
      const parts = [];
      for (const [i, [type, size]] of TYPES.entries()) { parts.push([type, encodePng(await resizeImage(img, size, size))]); ctx.progress((i + 1) / TYPES.length); }
      const total = 8 + parts.reduce((n, [, d]) => n + 8 + d.length, 0), out = new Uint8Array(total), v = new DataView(out.buffer);
      out.set(new TextEncoder().encode('icns')); v.setUint32(4, total);
      let o = 8;
      for (const [type, d] of parts) { out.set(new TextEncoder().encode(type), o); v.setUint32(o + 4, 8 + d.length); out.set(d, o + 8); o += 8 + d.length; }
      return { bytes: out };
    },
  },
};
