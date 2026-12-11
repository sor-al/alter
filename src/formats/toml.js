import { ConvertError } from '../core/errors.js';
import { decodeText } from '../lib/text.js';

export default {
  id: 'toml', name: 'TOML', group: 'Data', exts: ['toml'], mime: 'application/toml',
  decode: {
    kind: 'data', status: 'local',
    run: async (bytes) => {
      const T = await import('smol-toml');
      try { return { value: T.parse(decodeText(bytes)) }; }
      catch (e) { throw new ConvertError('This is not valid TOML: ' + (e.message || '').split('\n')[0]); }
    },
  },
  encode: {
    kind: 'data', status: 'lossy', note: 'TOML has no null and needs a top-level table; empty values are left out.',
    run: async ({ value }) => {
      const T = await import('smol-toml');
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ConvertError('TOML needs a top-level table (key = value pairs), but this data is a list or a single value. Wrap it in an object first.');
      const clean = (v) => {
        if (Array.isArray(v)) return v.filter((x) => x != null).map(clean);
        if (v && typeof v === 'object' && !(v instanceof Date)) return Object.fromEntries(Object.entries(v).filter(([, x]) => x != null).map(([k, x]) => [k, clean(x)]));
        return v;
      };
      return { bytes: new TextEncoder().encode(T.stringify(clean(value)) + '\n') };
    },
  },
};
