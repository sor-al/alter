import { ConvertError } from '../core/errors.js';
import { safePath } from '../lib/tar.js';

// Zip dates run from 1980 to 2099; tar files from Python often say 1970.
const zipDate = (d) => (d && d.getFullYear() >= 1980 && d.getFullYear() <= 2099 ? d : new Date());
const MAX_UNPACKED = 1.5 * 2 ** 30;

export default {
  id: 'zip', name: 'ZIP', group: 'Archives', exts: ['zip'], mime: 'application/zip',
  decode: {
    kind: 'archive', status: 'local', note: 'Password-protected zips cannot be opened.',
    run: async (bytes, ctx) => {
      const { unzipSync } = await import('fflate');
      let total = 0;
      let files;
      try {
        files = unzipSync(bytes, { filter: (f) => { total += f.originalSize; if (total > MAX_UNPACKED) throw new ConvertError('This zip unpacks to more than 1.5 GB, which is more than Alter will hold in memory.'); return true; } });
      } catch (e) {
        if (e instanceof ConvertError) throw e;
        throw new ConvertError('This zip cannot be read. It may be damaged, encrypted, or use an unsupported compression method.');
      }
      const entries = Object.entries(files).filter(([p]) => !p.endsWith('/')).map(([p, data]) => ({ path: safePath(p), data })).filter((e) => e.path);
      if (!entries.length) throw new ConvertError('This zip is empty.');
      return { entries };
    },
  },
  encode: {
    kind: 'archive', status: 'local',
    run: async ({ entries }, ctx) => {
      const { zipSync } = await import('fflate');
      const tree = {};
      entries.forEach((e) => { if (!e.dir) tree[e.path] = [e.data, { mtime: zipDate(e.mtime) }]; });
      ctx.progress(0.5);
      return { bytes: zipSync(tree, { level: 6 }) };
    },
  },
};
