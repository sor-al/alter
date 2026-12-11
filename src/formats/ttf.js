import { requireFlavor } from '../lib/sfnt.js';

export default {
  id: 'ttf', name: 'TrueType (TTF)', group: 'Fonts', exts: ['ttf'], mime: 'font/ttf',
  decode: { kind: 'font', status: 'local', family: 'glyf', run: async (bytes) => { requireFlavor(bytes, 'glyf'); return { sfnt: bytes }; } },
  encode: { kind: 'font', status: 'local', needs: 'glyf', run: async ({ sfnt }) => { requireFlavor(sfnt, 'glyf'); return { bytes: sfnt }; } },
};
