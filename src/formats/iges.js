import { readCad, meshOptions } from '../lib/occt.js';

export default {
  id: 'iges', name: 'IGES', group: 'Engineering and drawings', exts: ['iges', 'igs'], mime: 'model/iges',
  decode: {
    kind: 'mesh', status: 'lossy', share: 0.8, options: meshOptions,
    note: 'Surfaces and solids are turned into a triangle mesh; wireframe-only IGES files have nothing to mesh.',
    run: (bytes, ctx) => readCad('iges', bytes, ctx),
  },
};
