import { ConvertError } from '../core/errors.js';

export default {
  id: 'gz', name: 'GZ (single file)', group: 'Archives', exts: ['gz'], mime: 'application/gzip',
  decode: {
    kind: 'archive', status: 'local',
    run: async (bytes, ctx) => {
      const { gunzipSync } = await import('fflate');
      let data;
      try { data = gunzipSync(bytes); } catch { throw new ConvertError('This is not a valid gzip file.'); }
      return { entries: [{ path: (ctx.filename || 'file.gz').replace(/\.gz$/i, '') || 'file', data }] };
    },
  },
  encode: {
    kind: 'archive', status: 'local', note: 'Gzip holds one file; use ZIP or TAR.GZ for several.',
    run: async ({ entries }) => {
      if (entries.length !== 1) throw new ConvertError(`Gzip can only hold one file, but this archive has ${entries.length}. Choose ZIP or TAR.GZ instead.`);
      const { gzipSync } = await import('fflate');
      return { bytes: gzipSync(entries[0].data, { level: 6 }) };
    },
  },
};
