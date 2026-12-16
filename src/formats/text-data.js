import { ConvertError } from '../core/errors.js';
import { decodeText } from '../lib/text.js';
import { parseXml, first, kids, textOf, find, local, esc } from '../lib/xml.js';

const enc = (s) => new TextEncoder().encode(s);

// ---- JSON5: comments, trailing commas, unquoted keys, single quotes. Read only; no code is ever run. ----
function parseJson5(src) {
  let i = 0;
  const err = (m) => { throw new ConvertError(`This is not valid JSON5 (${m} at character ${i}).`); };
  const ws = () => { for (;;) { const c = src[i]; if (c === undefined) return; if (/\s/.test(c) || c === '﻿') i++; else if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; } else if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); if (e < 0) err('unterminated comment'); i = e + 2; } else return; } };
  const str = () => {
    const q = src[i++]; let s = '';
    for (;;) {
      const c = src[i++]; if (c === undefined) err('unterminated string'); if (c === q) return s;
      if (c !== '\\') { s += c; continue; }
      const e = src[i++];
      if (e === 'n') s += '\n'; else if (e === 't') s += '\t'; else if (e === 'r') s += '\r'; else if (e === 'b') s += '\b'; else if (e === 'f') s += '\f'; else if (e === '0') s += '\0';
      else if (e === 'u') { s += String.fromCharCode(parseInt(src.slice(i, i + 4), 16)); i += 4; } else if (e === 'x') { s += String.fromCharCode(parseInt(src.slice(i, i + 2), 16)); i += 2; }
      else if (e === '\n') { /* line continuation */ } else s += e;
    }
  };
  const val = (depth) => {
    if (depth > 200) err('too deeply nested'); ws(); const c = src[i];
    if (c === '{') {
      i++; const o = {};
      for (;;) { ws(); if (src[i] === '}') { i++; return o; } let k; if (src[i] === '"' || src[i] === "'") k = str(); else { const m = /^[A-Za-z_$][\w$]*/.exec(src.slice(i)); if (!m) err('bad key'); k = m[0]; i += k.length; } ws(); if (src[i++] !== ':') err("missing ':'"); if (k === '__proto__') { val(depth + 1); } else o[k] = val(depth + 1); ws(); if (src[i] === ',') i++; else if (src[i] !== '}') err("missing ',' or '}'"); }
    }
    if (c === '[') { i++; const a = []; for (;;) { ws(); if (src[i] === ']') { i++; return a; } a.push(val(depth + 1)); ws(); if (src[i] === ',') i++; else if (src[i] !== ']') err("missing ',' or ']'"); } }
    if (c === '"' || c === "'") return str();
    const m = /^(?:[+-]?(?:Infinity|NaN)|[+-]?0[xX][0-9a-fA-F]+|[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|true|false|null)/.exec(src.slice(i));
    if (!m) err('unexpected character'); i += m[0].length;
    const t = m[0]; if (t === 'true') return true; if (t === 'false') return false; if (t === 'null') return null;
    const n = Number(t.replace(/^\+/, '')); return Number.isFinite(n) ? n : null;
  };
  const v = val(0); ws(); if (i < src.length) err('extra text'); return v;
}

// ---- Apple property lists (XML form) ----
function plistValue(n) {
  switch (local(n.name)) {
    case 'dict': { const o = {}, c = kids(n); for (let i = 0; i < c.length; i += 2) if (local(c[i].name) === 'key' && c[i + 1]) o[textOf(c[i])] = plistValue(c[i + 1]); return o; }
    case 'array': return kids(n).map(plistValue);
    case 'string': return textOf(n); case 'integer': return Number(textOf(n)); case 'real': return Number(textOf(n));
    case 'true': return true; case 'false': return false; case 'date': return textOf(n).trim(); case 'data': return textOf(n).replace(/\s+/g, '');
    default: return textOf(n);
  }
}
function plistWrite(v, ind = '') {
  const t = ind + '\t';
  if (v === null || v === undefined) return `${ind}<string></string>`;
  if (typeof v === 'boolean') return `${ind}<${v}/>`;
  if (typeof v === 'number') return Number.isInteger(v) ? `${ind}<integer>${v}</integer>` : `${ind}<real>${v}</real>`;
  if (Array.isArray(v)) return v.length ? `${ind}<array>\n${v.map((x) => plistWrite(x, t)).join('\n')}\n${ind}</array>` : `${ind}<array/>`;
  if (typeof v === 'object') { const e = Object.entries(v); return e.length ? `${ind}<dict>\n${e.map(([k, x]) => `${t}<key>${esc(k)}</key>\n${plistWrite(x, t)}`).join('\n')}\n${ind}</dict>` : `${ind}<dict/>`; }
  return `${ind}<string>${esc(v)}</string>`;
}

// ---- BibTeX ----
function readBib(text) {
  const out = [];
  const re = /@(\w+)\s*([{(])\s*([^,\s]*)\s*,/g; let m;
  while ((m = re.exec(text))) {
    const type = m[1].toLowerCase(); if (/^(comment|preamble|string)$/.test(type)) continue;
    const entry = { type, key: m[3] }; let i = re.lastIndex;
    for (;;) {
      const f = /^\s*([\w-]+)\s*=\s*/.exec(text.slice(i)); if (!f) break;
      i += f[0].length; let v = '';
      if (text[i] === '{') { let d = 0, j = i; for (; j < text.length; j++) { if (text[j] === '{') d++; else if (text[j] === '}' && --d === 0) break; } v = text.slice(i + 1, j); i = j + 1; }
      else if (text[i] === '"') { let j = i + 1; while (j < text.length && !(text[j] === '"' && text[j - 1] !== '\\')) j++; v = text.slice(i + 1, j); i = j + 1; }
      else { const r = /^[^,}\s]+/.exec(text.slice(i)); v = r ? r[0] : ''; i += v.length; }
      entry[f[1].toLowerCase()] = v.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
      const c = /^\s*,?/.exec(text.slice(i)); i += c[0].length;
      if (text[i] === '}' || text[i] === ')' || i >= text.length) break;
    }
    out.push(entry); re.lastIndex = i;
  }
  if (!out.length) throw new ConvertError('No references were found in this BibTeX file.');
  return out;
}

// ---- SQL INSERT statements ----
const sqlName = (s) => '"' + String(s).replace(/"/g, '""') + '"';
const sqlVal = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' || typeof v === 'boolean' ? (typeof v === 'boolean' ? (v ? '1' : '0') : String(v)) : "'" + (typeof v === 'object' ? JSON.stringify(v) : String(v)).replace(/'/g, "''") + "'");

// ---- OPML and RSS/Atom to a list ----
function readOpml(root) {
  const out = [], walk = (n, path) => { for (const o of kids(n, 'outline')) { const a = o.attrs, kidsO = kids(o, 'outline'); if (a.xmlUrl || a.htmlUrl || !kidsO.length) out.push({ title: a.title || a.text || '', url: a.xmlUrl || a.htmlUrl || a.url || '', folder: path.join(' / ') }); walk(o, [...path, a.title || a.text || '']); } };
  const body = find(root, 'body')[0]; if (body) walk(body, []);
  if (!out.length) throw new ConvertError('No entries were found in this OPML file.'); return out;
}
function readFeed(root) {
  const items = [...find(root, 'item'), ...find(root, 'entry')], t = (n, k) => { const e = first(n, k); return e ? textOf(e).trim() : ''; };
  const out = items.map((n) => { const l = first(n, 'link'); return { title: t(n, 'title'), link: (l && (l.attrs.href || textOf(l).trim())) || '', date: t(n, 'pubDate') || t(n, 'updated') || t(n, 'published') || t(n, 'date'), summary: t(n, 'description') || t(n, 'summary') }; });
  if (!out.length) throw new ConvertError('No posts were found in this feed.'); return out;
}

export default [
  { id: 'json5', name: 'JSON5', group: 'Data', exts: ['json5'], mime: 'application/json5',
    decode: { kind: 'data', status: 'local', run: async (b) => ({ value: parseJson5(decodeText(b)) }) } },
  { id: 'plist', name: 'Property list (plist)', group: 'Data', exts: ['plist'], mime: 'application/x-plist',
    decode: { kind: 'data', status: 'lossy', note: 'XML property lists only. Dates and binary data are kept as text.', run: async (b) => {
      const t = decodeText(b); if (t.startsWith('bplist')) throw new ConvertError('This is a binary property list. Alter reads the XML kind; in macOS run: plutil -convert xml1 file.plist');
      const root = parseXml(t, 'property list'), top = find(root, 'dict')[0] || find(root, 'array')[0]; if (!top) throw new ConvertError('This is not a property list.'); return { value: plistValue(top) };
    } },
    encode: { kind: 'data', status: 'lossy', note: 'Empty values become empty text.', run: async ({ value }) => ({ bytes: enc(`<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n${plistWrite(value)}\n</plist>\n`) }) } },
  { id: 'bibtex', name: 'BibTeX', group: 'Data', exts: ['bib'], mime: 'application/x-bibtex',
    decode: { kind: 'data', status: 'lossy', note: 'A list of references: type, key and each field. Text macros are not expanded.', run: async (b) => ({ value: readBib(decodeText(b)) }) },
    encode: { kind: 'data', status: 'lossy', note: 'Needs a list of objects; "type" and "key" are used if present.', run: async ({ value }) => {
      if (!Array.isArray(value) || !value.every((x) => x && typeof x === 'object')) throw new ConvertError('BibTeX needs a list of references (objects).');
      return { bytes: enc(value.map((e, i) => { const { type, key, ...rest } = e; return `@${type || 'misc'}{${key || 'ref' + (i + 1)},\n${Object.entries(rest).map(([k, v]) => `  ${k} = {${String(v).replace(/[{}]/g, '')}}`).join(',\n')}\n}\n`; }).join('\n')) };
    } } },
  { id: 'sql', name: 'SQL INSERT statements', group: 'Data', exts: ['sql'], mime: 'application/sql',
    encode: { kind: 'data', status: 'lossy', note: 'Writes one CREATE TABLE and one INSERT per row. Every column is declared as TEXT, and nested values become JSON text.', run: async ({ value }, ctx) => {
      if (!Array.isArray(value) || !value.length || !value.every((r) => r && typeof r === 'object' && !Array.isArray(r))) throw new ConvertError('SQL needs a list of rows (objects with the same fields).');
      const cols = [...new Set(value.flatMap((r) => Object.keys(r)))], table = ctx.filename.replace(/\.[^.]*$/, '').replace(/[^\w]+/g, '_') || 'data';
      return { bytes: enc(`CREATE TABLE ${sqlName(table)} (${cols.map((c) => sqlName(c) + ' TEXT').join(', ')});\n${value.map((r) => `INSERT INTO ${sqlName(table)} (${cols.map(sqlName).join(', ')}) VALUES (${cols.map((c) => sqlVal(r[c])).join(', ')});`).join('\n')}\n`) };
    } } },
  { id: 'opml', name: 'OPML', group: 'Data', exts: ['opml'], mime: 'text/x-opml',
    decode: { kind: 'data', status: 'lossy', note: 'A list of title, address and folder.', run: async (b) => ({ value: readOpml(parseXml(decodeText(b), 'OPML')) }) } },
  { id: 'feed', name: 'RSS / Atom feed', group: 'Data', exts: ['rss', 'atom'], mime: 'application/rss+xml',
    decode: { kind: 'data', status: 'lossy', note: 'A list of posts: title, link, date and summary.', run: async (b) => ({ value: readFeed(parseXml(decodeText(b), 'feed')) }) } },
];
