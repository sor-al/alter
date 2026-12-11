import { bytesToImage, imageToBlob } from '../lib/canvas.js';

export default {
  id: 'jpg', name: 'JPEG', group: 'Images', exts: ['jpg', 'jpeg', 'jpe', 'jfif'], mime: 'image/jpeg',
  decode: { kind: 'image', status: 'local', run: (bytes) => bytesToImage(bytes, 'image/jpeg', 'JPEG') },
  encode: {
    kind: 'image', status: 'lossy', note: 'JPEG compression discards some detail, and transparency becomes white.',
    options: [{ id: 'quality', label: 'JPEG quality', type: 'range', min: 40, max: 100, value: 90 }],
    run: async (img, ctx) => ({ bytes: await imageToBlob(img, 'image/jpeg', (ctx.options.quality ?? 90) / 100, true) }),
  },
};
