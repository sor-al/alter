import { ConvertError } from '../core/errors.js';
import { decodeText } from '../lib/text.js';
import { guessType, parseCsv, toMatrix } from '../lib/table.js';

export default {
  id: 'tsv', name: 'TSV (tab-separated)', group: 'Data', exts: ['tsv', 'tab'], mime: 'text/tab-separated-values',
  decode: {
    kind: 'data', status: 'local', note: 'Values stay as text unless you turn on number detection.',
    options: [
      { id: 'header', label: 'First row is a header', type: 'checkbox', value: true },
      { id: 'types', label: 'Detect numbers and true/false', type: 'checkbox', value: false },
    ],
    run: async (bytes, ctx) => {
      const rows = parseCsv(decodeText(bytes), '\t');
      if (!rows.length) throw new ConvertError('This TSV file is empty.');
      const cast = (s) => (ctx.options.types ? guessType(s) : s);
      if (ctx.options.header === false) return { value: rows.map((r) => r.map(cast)) };
      const [head, ...body] = rows;
      const names = head.map((h, i) => h || `column${i + 1}`);
      return { value: body.map((r) => Object.fromEntries(names.map((n, i) => [n, cast(r[i] ?? '')]))) };
    },
  },
  encode: {
    kind: 'data', status: 'local', note: 'Needs a list of rows. Tabs and line breaks inside values become spaces.',
    run: async ({ value }) => {
      const { header, rows } = toMatrix(value, 'TSV');
      const cell = (v) => (v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v))).replace(/[\t\r\n]+/g, ' ');
      const lines = [];
      if (header) lines.push(header.map(cell).join('\t'));
      for (const r of rows) lines.push(r.map(cell).join('\t'));
      return { bytes: new TextEncoder().encode(lines.join('\n') + '\n') };
    },
  },
};
