// A small, forgiving XML reader and writer. It never fetches anything and ignores DTDs, so it is safe on any file.
import { ConvertError } from '../core/errors.js';
import { decodeEntities } from './doc.js';

// -> { name, attrs: {}, children: [node | string] }
export function parseXml(text, what = 'XML') {
  const root = { name: '#root', attrs: {}, children: [] };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>[]*(?:\[[\s\S]*?\])?\s*>|<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(text))) {
    const top = stack.at(-1);
    if (m[1] !== undefined) top.children.push(m[1]);
    else if (m[6] !== undefined) { if (m[6].trim() || top.children.length) top.children.push(decodeEntities(m[6])); }
    else if (m[3] !== undefined) {
      if (m[2]) { // closing tag
        if (stack.length > 1) { let i = stack.length - 1; while (i > 0 && stack[i].name !== m[3]) i--; if (i > 0) stack.length = i; }
      } else {
        const attrs = {};
        for (const a of m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = decodeEntities(a[2] ?? a[3]);
        const node = { name: m[3], attrs, children: [] };
        top.children.push(node);
        if (m[0].endsWith('/>')) continue;
        stack.push(node);
        if (stack.length > 500) throw new ConvertError(`This ${what} file is nested too deeply.`);
      }
    }
  }
  const el = root.children.find((c) => typeof c === 'object');
  if (!el) throw new ConvertError(`This is not a valid ${what} file.`);
  return el;
}

export const local = (name) => name.replace(/^.*:/, '');
export const kids = (n, name) => n.children.filter((c) => typeof c === 'object' && (!name || local(c.name) === name));
export const first = (n, name) => kids(n, name)[0];
export const textOf = (n) => n.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
export function find(n, name, out = []) { for (const c of kids(n)) { if (local(c.name) === name) out.push(c); find(c, name, out); } return out; }

export const esc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const num = (s) => { const n = Number(s); return Number.isFinite(n) ? n : 0; };
