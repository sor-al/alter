import { bytesToImage } from '../lib/canvas.js';
import { encodePng } from '../lib/png.js';

export default {
  id: 'png', name: 'PNG', group: 'Images', exts: ['png'], mime: 'image/png',
  decode: { kind: 'image', status: 'local', run: (bytes) => bytesToImage(bytes, 'image/png', 'PNG') },
  encode: { kind: 'image', status: 'local', run: async (img, ctx) => ({ bytes: encodePng(img, ctx.progress) }) },
};
