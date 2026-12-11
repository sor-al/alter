import { bytesToImage } from '../lib/canvas.js';

export default {
  id: 'avif', name: 'AVIF', group: 'Images', exts: ['avif'], mime: 'image/avif',
  decode: { kind: 'image', status: 'local', note: 'Uses your browser to read AVIF.', run: (bytes) => bytesToImage(bytes, 'image/avif', 'AVIF') },
};
