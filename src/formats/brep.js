import { readCad, meshOptions } from '../lib/occt.js';

export default {
  id: 'brep', name: 'OpenCascade BREP', group: 'Engineering and drawings', exts: ['brep', 'brp'], mime: 'application/octet-stream',
  decode: {
    kind: 'mesh', status: 'lossy', share: 0.8, options: meshOptions,
    note: 'The exact solid is turned into a triangle mesh.',
    run: (bytes, ctx) => readCad('brep', bytes, ctx),
  },
};
