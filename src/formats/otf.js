import { requireFlavor } from '../lib/sfnt.js';

export default {
  id: 'otf', name: 'OpenType (OTF)', group: 'Fonts', exts: ['otf'], mime: 'font/otf',
  decode: { kind: 'font', status: 'local', family: 'cff', run: async (bytes) => { requireFlavor(bytes, 'cff'); return { sfnt: bytes }; } },
  encode: { kind: 'font', status: 'local', needs: 'cff', run: async ({ sfnt }) => { requireFlavor(sfnt, 'cff'); return { bytes: sfnt }; } },
};
