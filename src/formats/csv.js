import { ConvertError } from '../core/errors.js';
import { decodeText } from '../lib/text.js';
import { csvEscape, guessType, parseCsv, toMatrix } from '../lib/table.js';

export default {
  id: 'csv', name: 'CSV', group: 'Data', exts: ['csv', 'tsv'], mime: 'text/csv',
  decode: {
    kind: 'data', status: 'local', note: 'Values stay as text unless you turn on number detection.',
    options: [
      { id: 'header', label: 'First row is a header', type: 'checkbox', value: true },
      { id: 'types', label: 'Detect numbers and true/false', type: 'checkbox', value: false },
    ],
    run: async (bytes, ctx) => {
      const rows = parseCsv(decodeText(bytes), /\.tsv$/i.test(ctx.filename) ? '\t' : undefined);
      if (!rows.length) throw new ConvertError('This CSV file is empty.');
      const cast = (s) => (ctx.options.types ? guessType(s) : s);
      if (ctx.options.header === false) return { value: rows.map((r) => r.map(cast)) };
      const [head, ...body] = rows;
      const names = head.map((h, i) => h || `column${i + 1}`);
      return { value: body.map((r) => Object.fromEntries(names.map((n, i) => [n, cast(r[i] ?? '')]))) };
    },
  },
  encode: {
    kind: 'data', status: 'local', note: 'Needs a list of rows. Nested values are written as JSON text.',
    run: async ({ value }) => {
      const { header, rows } = toMatrix(value, 'CSV');
      const lines = [];
      if (header) lines.push(header.map((h) => csvEscape(h)).join(','));
      for (const r of rows) lines.push(r.map((c) => csvEscape(c)).join(','));
      return { bytes: new TextEncoder().encode(lines.join('\n') + '\n') };
    },
  },
};
