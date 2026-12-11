import { ConvertError } from '../core/errors.js';
import { decodeText } from '../lib/text.js';
import { safeJson } from '../lib/table.js';

export default {
  id: 'json', name: 'JSON', group: 'Data', exts: ['json'], mime: 'application/json',
  decode: {
    kind: 'data', status: 'local',
    run: async (bytes) => {
      try { return { value: JSON.parse(decodeText(bytes)) }; }
      catch (e) { throw new ConvertError('This is not valid JSON: ' + e.message); }
    },
  },
  encode: { kind: 'data', status: 'local', run: async ({ value }) => ({ bytes: new TextEncoder().encode(safeJson(value) + '\n') }) },
};
