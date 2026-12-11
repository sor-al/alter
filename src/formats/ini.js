import { ConvertError } from '../core/errors.js';
import { decodeText } from '../lib/text.js';
import { guessType } from '../lib/table.js';

// INI / .properties / .env style key=value files: one module, three extensions.
function parseIni(text) {
  const root = {};
  let cur = root;
  for (const raw of text.replace(/^﻿/, '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^[#;]/.test(line)) continue;
    let m;
    if ((m = /^\[([^\]]+)\]$/.exec(line))) { cur = root[m[1].trim()] = {}; continue; }
    const i = line.search(/[=:]/);
    if (i < 1) { cur[line] = ''; continue; }
    let v = line.slice(i + 1).trim();
    if (/^(['"]).*\1$/.test(v)) v = v.slice(1, -1); else v = guessType(v.replace(/\s+[#;].*$/, ''));
    cur[line.slice(0, i).trim().replace(/^export\s+/, '')] = v === null ? '' : v;
  }
  return root;
}
const fmt = (v) => (typeof v === 'string' && /[#;\n=]|^\s|\s$/.test(v) ? JSON.stringify(v) : String(v ?? ''));
function writeIni(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ConvertError('INI needs an object of settings, not a list or a single value.');
  const lines = [];
  const flat = Object.entries(value).filter(([, v]) => v === null || typeof v !== 'object');
  for (const [k, v] of flat) lines.push(`${k}=${fmt(v)}`);
  for (const [k, v] of Object.entries(value)) {
    if (v === null || typeof v !== 'object') continue;
    if (Array.isArray(v) || Object.values(v).some((x) => x && typeof x === 'object')) lines.push('', `[${k}]`, ...Object.entries(Array.isArray(v) ? Object.assign({}, v) : v).map(([a, b]) => `${a}=${typeof b === 'object' && b !== null ? JSON.stringify(b) : fmt(b)}`));
    else lines.push('', `[${k}]`, ...Object.entries(v).map(([a, b]) => `${a}=${fmt(b)}`));
  }
  return lines.join('\n').replace(/^\n/, '') + '\n';
}
export default {
  id: 'ini', name: 'INI / properties / .env', group: 'Data', exts: ['ini', 'properties', 'env', 'cfg', 'conf'], mime: 'text/plain',
  decode: { kind: 'data', status: 'local', note: '[sections] become objects; numbers and true/false are detected; comments are not kept.', run: async (bytes) => ({ value: parseIni(decodeText(bytes)) }) },
  encode: { kind: 'data', status: 'lossy', note: 'Only one level of sections fits: deeper lists and objects are written as JSON text.', run: async ({ value }) => ({ bytes: new TextEncoder().encode(writeIni(value)) }) },
};
