import { toMatrix } from '../lib/table.js';
import { escapeHtml } from '../lib/doc.js';

// Write-only: a list of rows becomes a table you can paste into a README or a web page.
const text = (v) => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));
export default [
  {
    id: 'table-md', name: 'Markdown table', group: 'Data', exts: ['table.md'], mime: 'text/markdown',
    encode: {
      kind: 'data', status: 'local', note: 'Needs a list of rows.',
      run: async ({ value }) => {
        const { header, rows } = toMatrix(value, 'A Markdown table');
        const width = Math.max(header ? header.length : 0, ...rows.map((r) => r.length), 1);
        const cell = (v) => text(v).replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
        const head = header || Array.from({ length: width }, (_, i) => `column${i + 1}`);
        const lines = [`| ${head.map(cell).join(' | ')} |`, `|${head.map(() => ' --- ').join('|')}|`, ...rows.map((r) => `| ${head.map((_, i) => cell(r[i])).join(' | ')} |`)];
        return { bytes: new TextEncoder().encode(lines.join('\n') + '\n') };
      },
    },
  },
  {
    id: 'table-html', name: 'HTML table', group: 'Data', exts: ['table.html'], mime: 'text/html',
    encode: {
      kind: 'data', status: 'local', note: 'Needs a list of rows. A complete page with a plain table.',
      run: async ({ value }) => {
        const { header, rows } = toMatrix(value, 'An HTML table');
        const td = (t, v) => `<${t}>${escapeHtml(text(v))}</${t}>`;
        const html = `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>Table</title>\n<style>table{border-collapse:collapse;font:1rem system-ui,sans-serif}td,th{border:1px solid #bbb;padding:.3rem .6rem;text-align:left}th{background:#f2f2f2}</style></head>\n<body>\n<table>\n${header ? `<thead><tr>${header.map((h) => td('th', h)).join('')}</tr></thead>\n` : ''}<tbody>\n${rows.map((r) => `<tr>${r.map((c) => td('td', c)).join('')}</tr>`).join('\n')}\n</tbody>\n</table>\n</body></html>\n`;
        return { bytes: new TextEncoder().encode(html) };
      },
    },
  },
];
