import { readTar, writeTar, safePath } from '../lib/tar.js';
import { ConvertError } from '../core/errors.js';

export default {
  id: 'tgz', name: 'TAR.GZ', group: 'Archives', exts: ['tar.gz', 'tgz'], mime: 'application/gzip',
  decode: {
    kind: 'archive', status: 'local',
    run: async (bytes) => {
      const { gunzipSync } = await import('fflate');
      let tar;
      try { tar = gunzipSync(bytes); } catch { throw new ConvertError('This is not a valid gzip file.'); }
      const entries = readTar(tar).map((e) => ({ ...e, path: safePath(e.path) })).filter((e) => e.path && !e.dir);
      if (!entries.length) throw new ConvertError('No files were found in this archive.');
      return { entries };
    },
  },
  encode: {
    kind: 'archive', status: 'local',
    run: async ({ entries }) => {
      const { gzipSync } = await import('fflate');
      return { bytes: gzipSync(writeTar(entries), { level: 6 }) };
    },
  },
};
