import { readTar, writeTar, safePath } from '../lib/tar.js';
import { ConvertError } from '../core/errors.js';

export default {
  id: 'tar', name: 'TAR', group: 'Archives', exts: ['tar'], mime: 'application/x-tar',
  decode: {
    kind: 'archive', status: 'local',
    run: async (bytes) => {
      const entries = readTar(bytes).map((e) => ({ ...e, path: safePath(e.path) })).filter((e) => e.path && !e.dir);
      if (!entries.length) throw new ConvertError('No files were found in this tar archive.');
      return { entries };
    },
  },
  encode: { kind: 'archive', status: 'local', run: async ({ entries }) => ({ bytes: writeTar(entries) }) },
};
