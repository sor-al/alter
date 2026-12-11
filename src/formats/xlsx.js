import { ConvertError } from '../core/errors.js';
import { toMatrix } from '../lib/table.js';
import { xmlEscape, xmlUnescape } from '../lib/text.js';

const colIndex = (ref) => { let n = 0; for (const ch of /^[A-Z]+/i.exec(ref)[0].toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
const colName = (i) => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
const text = (xml) => [...xml.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => xmlUnescape(m[1])).join('');

export default {
  id: 'xlsx', name: 'Excel (XLSX)', group: 'Data', exts: ['xlsx'], mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  decode: {
    kind: 'data', status: 'lossy', note: 'Reads the first sheet as values only: formulas keep their last result, and dates arrive as serial numbers. Formatting is dropped.',
    options: [{ id: 'header', label: 'First row is a header', type: 'checkbox', value: true }],
    run: async (bytes, ctx) => {
      const { unzipSync } = await import('fflate');
      let f;
      try { f = unzipSync(bytes, { filter: (e) => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(e.name) }); }
      catch { throw new ConvertError('This is not a valid XLSX file (it is not a zip package). Old .xls files are not supported.'); }
      const dec = (n) => (f[n] ? new TextDecoder().decode(f[n]) : '');
      const wb = dec('xl/workbook.xml');
      if (!wb) throw new ConvertError('This XLSX has no workbook inside it.');
      const first = /<sheet\b[^>]*>/.exec(wb);
      const rid = first && /r:id="([^"]+)"/.exec(first[0]);
      const rels = dec('xl/_rels/workbook.xml.rels');
      let target = 'worksheets/sheet1.xml';
      if (rid) { const r = new RegExp(`<Relationship\\b[^>]*Id="${rid[1]}"[^>]*>`).exec(rels); const t = r && /Target="([^"]+)"/.exec(r[0]); if (t) target = t[1].replace(/^\/?(xl\/)?/, ''); }
      const sheet = dec('xl/' + target);
      if (!sheet) throw new ConvertError('Could not find the first sheet in this XLSX.');
      const shared = [...dec('xl/sharedStrings.xml').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) => text(m[1]));
      const rows = [];
      for (const rm of sheet.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
        const row = [];
        for (const cm of (rm[1] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const ref = /\br="([A-Z]+\d+)"/.exec(cm[1]), type = /\bt="([^"]+)"/.exec(cm[1]);
          const body = cm[2] || '';
          const v = /<v>([\s\S]*?)<\/v>/.exec(body);
          let val = null;
          if (type && type[1] === 's' && v) val = shared[+v[1]] ?? '';
          else if (type && type[1] === 'inlineStr') val = text(body);
          else if (type && type[1] === 'b' && v) val = v[1] === '1';
          else if (v) val = type && (type[1] === 'str' || type[1] === 'e') ? xmlUnescape(v[1]) : Number(v[1]);
          const at = ref ? colIndex(ref[1]) : row.length;
          while (row.length < at) row.push(null);
          row[at] = val;
        }
        rows.push(row);
      }
      if (!rows.length) throw new ConvertError('The first sheet of this XLSX is empty.');
      if (ctx.options.header === false) return { value: rows };
      const [head, ...body] = rows;
      const names = head.map((h, i) => (h == null || h === '' ? `column${i + 1}` : String(h)));
      return { value: body.map((r) => Object.fromEntries(names.map((n, i) => [n, r[i] ?? null]))) };
    },
  },
  encode: {
    kind: 'data', status: 'lossy', note: 'Written as one plain sheet; values only, no formatting. Nested values are written as JSON text.',
    run: async ({ value }) => {
      const { zipSync } = await import('fflate');
      const { header, rows } = toMatrix(value, 'A spreadsheet');
      const all = header ? [header, ...rows] : rows;
      const cell = (v, r, c) => {
        const ref = colName(c) + (r + 1);
        if (v == null || v === '') return '';
        if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}"><v>${v}</v></c>`;
        if (typeof v === 'boolean') return `<c r="${ref}" t="b"><v>${v ? 1 : 0}</v></c>`;
        const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
        return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(s)}</t></is></c>`;
      };
      const data = all.map((row, r) => `<row r="${r + 1}">${row.map((v, c) => cell(v, r, c)).join('')}</row>`).join('');
      const enc = (s) => new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${s}`);
      return {
        bytes: zipSync({
          '[Content_Types].xml': enc('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
          '_rels/.rels': enc('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
          'xl/workbook.xml': enc('<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>'),
          'xl/_rels/workbook.xml.rels': enc('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
          'xl/worksheets/sheet1.xml': enc(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${data}</sheetData></worksheet>`),
        }, { level: 6 }),
      };
    },
  },
};
