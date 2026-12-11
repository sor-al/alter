import { bytesToImage } from '../lib/canvas.js';

export default {
  id: 'gif', name: 'GIF', group: 'Images', exts: ['gif'], mime: 'image/gif',
  decode: { kind: 'image', status: 'lossy', note: 'Only the first frame of an animated GIF is kept.', run: (bytes) => bytesToImage(bytes, 'image/gif', 'GIF') },
};
