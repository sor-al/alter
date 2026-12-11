import { ConvertError } from '../core/errors.js';
import { decodeText } from '../lib/text.js';
import { parseXml, esc, local, textOf } from '../lib/xml.js';

// XML as data. Attributes become "@name" keys, text inside an element with other content becomes "#text",
// and repeated elements become a list. This is the same convention many tools use, but there is no single standard.
function toValue(n) {
  const kids = n.children.filter((c) => typeof c === 'object');
  const text = n.children.filter((c) => typeof c === 'string').join('').trim();
  const attrs = Object.entries(n.attrs).map(([k, v]) => ['@' + k, v]);
  if (!kids.length && !attrs.length) return text;
  const o = Object.fromEntries(attrs);
  for (const k of kids) {
    const key = k.name, v = toValue(k);
    if (key in o) o[key] = Array.isArray(o[key]) && o[key].__many ? (o[key].push(v), o[key]) : Object.assign([o[key], v], { __many: true });
    else o[key] = v;
  }
  if (text) o['#text'] = text;
  return JSON.parse(JSON.stringify(o));
}
function toXml(v, name, indent) {
  const pad = '  '.repeat(indent), tag = /^[A-Za-z_][\w.-]*$/.test(name) ? name : 'item';
  if (Array.isArray(v)) return v.map((x) => toXml(x, tag, indent)).join('');
  if (v === null || v === undefined) return `${pad}<${tag}/>\n`;
  if (typeof v !== 'object') return `${pad}<${tag}>${esc(v)}</${tag}>\n`;
  const attrs = Object.entries(v).filter(([k]) => k[0] === '@' && /^[A-Za-z_][\w.:-]*$/.test(k.slice(1))).map(([k, x]) => ` ${k.slice(1)}="${esc(x)}"`).join('');
  const body = Object.entries(v).filter(([k]) => k[0] !== '@' && k !== '#text');
  const text = '#text' in v ? esc(v['#text']) : '';
  if (!body.length) return text ? `${pad}<${tag}${attrs}>${text}</${tag}>\n` : `${pad}<${tag}${attrs}/>\n`;
  return `${pad}<${tag}${attrs}>${text ? text + '\n' : '\n'}${body.map(([k, x]) => toXml(x, k, indent + 1)).join('')}${pad}</${tag}>\n`;
}

export default {
  id: 'xml', name: 'XML', group: 'Data', exts: ['xml'], mime: 'application/xml',
  decode: {
    kind: 'data', status: 'lossy', note: 'Attributes become "@name" keys; the order of mixed text and elements, comments and namespaces are not kept. Everything stays text.',
    run: async (bytes) => { const root = parseXml(decodeText(bytes)); return { value: { [root.name]: toValue(root) } }; },
  },
  encode: {
    kind: 'data', status: 'lossy', note: 'Keys become element names (invalid names become "item"); "@name" keys become attributes. Types are written as text.',
    run: async ({ value }) => {
      let body;
      if (value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 1 && !Object.keys(value)[0].startsWith('@')) { const k = Object.keys(value)[0]; body = toXml(value[k], k, 0); if (Array.isArray(value[k])) body = `<root>\n${toXml(value[k], 'item', 1)}</root>\n`; }
      else body = `<root>\n${toXml(value, 'item', 1)}</root>\n`;
      return { bytes: new TextEncoder().encode('<?xml version="1.0" encoding="UTF-8"?>\n' + body) };
    },
  },
};
