import { readCad, meshOptions } from '../lib/occt.js';

export default {
  id: 'step', name: 'STEP', group: 'Engineering and drawings', exts: ['step', 'stp'], mime: 'model/step',
  decode: {
    kind: 'mesh', status: 'lossy', share: 0.8, options: meshOptions,
    note: 'The exact solid is turned into a triangle mesh: curves become flat facets, and assemblies, features and colours are not kept.',
    run: (bytes, ctx) => readCad('step', bytes, ctx),
  },
};
