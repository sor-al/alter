import { bytesToImage, imageToBlob } from '../lib/canvas.js';

export default {
  id: 'webp', name: 'WebP', group: 'Images', exts: ['webp'], mime: 'image/webp',
  decode: { kind: 'image', status: 'local', run: (bytes) => bytesToImage(bytes, 'image/webp', 'WebP') },
  encode: {
    kind: 'image', status: 'lossy', note: 'WebP is written with lossy compression.',
    options: [{ id: 'quality', label: 'WebP quality', type: 'range', min: 40, max: 100, value: 90 }],
    run: async (img, ctx) => ({ bytes: await imageToBlob(img, 'image/webp', (ctx.options.quality ?? 90) / 100, false) }),
  },
};
