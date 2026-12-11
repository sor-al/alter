import { ConvertError } from '../core/errors.js';
import { decodeText } from '../lib/text.js';

// Newline-delimited JSON: one JSON value per line. Common for logs and database exports.
export default {
  id: 'ndjson', name: 'JSON Lines (NDJSON)', group: 'Data', exts: ['ndjson', 'jsonl'], mime: 'application/x-ndjson',
  decode: {
    kind: 'data', status: 'local', note: 'Becomes a list with one entry per line.',
    run: async (bytes) => {
      const value = [];
      decodeText(bytes).split(/\r?\n/).forEach((line, i) => {
        if (!line.trim()) return;
        try { value.push(JSON.parse(line)); } catch (e) { throw new ConvertError(`Line ${i + 1} is not valid JSON: ${e.message}`); }
      });
      if (!value.length) throw new ConvertError('This file has no JSON lines.');
      return { value };
    },
  },
  encode: {
    kind: 'data', status: 'local', note: 'Needs a list. Each entry becomes one line.',
    run: async ({ value }) => {
      if (!Array.isArray(value)) throw new ConvertError('JSON Lines needs a list of entries, and this data is a single object.');
      return { bytes: new TextEncoder().encode(value.map((v) => JSON.stringify(v)).join('\n') + '\n') };
    },
  },
};
