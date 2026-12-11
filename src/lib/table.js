// Data formats share one neutral shape: { value } (any JSON-like value).
import { ConvertError } from '../core/errors.js';

export function parseCsv(text, delimiter) {
  if (!delimiter) {
    const first = text.slice(0, text.search(/\r?\n|$/));
    delimiter = [',', ';', '\t', '|'].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  }
  const rows = [];
  let row = [], cell = '', i = 0, quoted = false;
  while (i < text.length) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === delimiter) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
    i++;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => !(r.length === 1 && r[0] === ''));
}

export function csvEscape(v, delimiter = ',') {
  if (v == null) return '';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /["\r\n]/.test(s) || s.includes(delimiter) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

// Rows of objects (or arrays) -> a header and a matrix of cells.
export function toMatrix(value, what) {
  if (!Array.isArray(value)) {
    if (value && typeof value === 'object') {
      const arrays = Object.values(value).filter(Array.isArray);
      if (arrays.length === 1 && Object.keys(value).length === 1) value = arrays[0];
      else throw new ConvertError(`${what} needs a list of rows, but this file holds one object. Put the rows in a list first.`);
    } else throw new ConvertError(`${what} needs a list of rows, but this file holds a single value.`);
  }
  if (value.every((r) => Array.isArray(r))) return { header: null, rows: value };
  if (value.every((r) => r && typeof r === 'object' && !Array.isArray(r))) {
    const header = [];
    const seen = new Set();
    for (const r of value) for (const k of Object.keys(r)) if (!seen.has(k)) { seen.add(k); header.push(k); }
    return { header, rows: value.map((r) => header.map((k) => r[k])) };
  }
  throw new ConvertError(`${what} needs every row to be a list or an object with the same kind of fields.`);
}

export function guessType(s) {
  if (s === '') return null;
  if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][-+]?\d+)?$/.test(s)) { const n = Number(s); if (Number.isSafeInteger(n) || !/^-?\d+$/.test(s)) return n; }
  if (/^true$/i.test(s)) return true;
  if (/^false$/i.test(s)) return false;
  return s;
}

export function safeJson(value, indent = 2) {
  return JSON.stringify(value, (k, v) => (typeof v === 'bigint' ? (Number.isSafeInteger(Number(v)) ? Number(v) : v.toString()) : v instanceof Date ? v.toISOString() : v), indent);
}
