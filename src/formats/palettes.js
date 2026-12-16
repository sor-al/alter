import { ConvertError } from '../core/errors.js';
import { decodeText } from '../lib/text.js';

// Colour palettes share one shape: { colors: [ { r, g, b, name? } ] }.
const hex2 = (n) => n.toString(16).padStart(2, '0');
const enc = (s) => new TextEncoder().encode(s);
const need = (colors, what) => { if (!colors.length) throw new ConvertError(`No colours were found in this ${what} file.`); return { colors }; };
const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));

export default [
  { id: 'gpl', name: 'GIMP palette (GPL)', group: 'Palettes', exts: ['gpl'], mime: 'text/plain',
    decode: { kind: 'palette', status: 'local', run: async (b) => {
      const lines = decodeText(b).split(/\r?\n/);
      if (!/^GIMP Palette/.test(lines[0] || '')) throw new ConvertError('This is not a GIMP palette file.');
      const colors = [];
      for (const l of lines.slice(1)) { const m = /^\s*(\d+)\s+(\d+)\s+(\d+)\s*(.*)$/.exec(l); if (m) colors.push({ r: +m[1], g: +m[2], b: +m[3], name: m[4].trim() }); }
      return need(colors, 'GIMP palette');
    } },
    encode: { kind: 'palette', status: 'local', run: async ({ colors }) => ({ bytes: enc(`GIMP Palette\nName: Alter\nColumns: 8\n#\n${colors.map((c, i) => `${String(c.r).padStart(3)} ${String(c.g).padStart(3)} ${String(c.b).padStart(3)} ${c.name || 'Colour ' + (i + 1)}`).join('\n')}\n`) }) } },
  { id: 'jasc-pal', name: 'JASC palette (PAL)', group: 'Palettes', exts: ['pal'], mime: 'text/plain',
    decode: { kind: 'palette', status: 'local', run: async (b) => {
      const l = decodeText(b).split(/\r?\n/);
      if (l[0] !== 'JASC-PAL') throw new ConvertError('This is not a JASC palette file.');
      const colors = l.slice(3, 3 + (+l[2] || 0)).map((x) => x.trim().split(/\s+/).map(Number)).filter((c) => c.length >= 3).map(([r, g, bl]) => ({ r, g, b: bl }));
      return need(colors, 'JASC palette');
    } },
    encode: { kind: 'palette', status: 'lossy', note: 'Colour names are dropped.', run: async ({ colors }) => ({ bytes: enc(`JASC-PAL\r\n0100\r\n${colors.length}\r\n${colors.map((c) => `${c.r} ${c.g} ${c.b}`).join('\r\n')}\r\n`) }) } },
  { id: 'act', name: 'Adobe colour table (ACT)', group: 'Palettes', exts: ['act'], mime: 'application/octet-stream',
    decode: { kind: 'palette', status: 'lossy', note: 'Reads up to 256 colours.', run: async (b) => {
      if (b.length !== 768 && b.length !== 772) throw new ConvertError('This is not an Adobe colour table (it should be 768 or 772 bytes).');
      const n = b.length === 772 ? (b[768] << 8) | b[769] : 256, colors = [];
      for (let i = 0; i < Math.min(n || 256, 256); i++) colors.push({ r: b[i * 3], g: b[i * 3 + 1], b: b[i * 3 + 2] });
      return need(colors, 'colour table');
    } },
    encode: { kind: 'palette', status: 'lossy', note: 'Holds at most 256 colours, without names.', run: async ({ colors }) => {
      if (colors.length > 256) throw new ConvertError('An Adobe colour table holds at most 256 colours, and this palette has ' + colors.length + '.');
      const o = new Uint8Array(772); colors.forEach((c, i) => o.set([c.r, c.g, c.b], i * 3)); o[768] = colors.length >> 8; o[769] = colors.length & 255; o[770] = 255; o[771] = 255;
      return { bytes: o };
    } } },
  { id: 'hex-palette', name: 'Hex colour list', group: 'Palettes', exts: ['hex'], mime: 'text/plain',
    decode: { kind: 'palette', status: 'lossy', note: 'One #RRGGBB colour per line (names are dropped).', run: async (b) => need([...decodeText(b).matchAll(/#?\b([0-9a-fA-F]{6})\b/g)].map((m) => ({ r: parseInt(m[1].slice(0, 2), 16), g: parseInt(m[1].slice(2, 4), 16), b: parseInt(m[1].slice(4, 6), 16) })), 'colour list') },
    encode: { kind: 'palette', status: 'lossy', note: 'Names are dropped.', run: async ({ colors }) => ({ bytes: enc(colors.map((c) => hex2(c.r) + hex2(c.g) + hex2(c.b)).join('\n') + '\n') }) } },
  { id: 'css-palette', name: 'CSS colour variables', group: 'Palettes', exts: ['palette.css'], mime: 'text/css',
    decode: { kind: 'palette', status: 'lossy', note: 'Reads #hex and rgb() values; names come from the variable names.', run: async (b) => {
      const colors = [];
      for (const m of decodeText(b).matchAll(/(?:--([\w-]+)\s*:\s*)?(#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\(\s*\d+[\s,]+\d+[\s,]+\d+)/g)) {
        let r, g, bl; const v = m[2];
        if (v[0] === '#') { const h = v.length === 4 ? [...v.slice(1)].map((x) => x + x).join('') : v.slice(1); [r, g, bl] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); }
        else [r, g, bl] = v.match(/\d+/g).slice(0, 3).map(Number);
        colors.push({ r: clamp(r), g: clamp(g), b: clamp(bl), name: m[1] || '' });
      }
      return need(colors, 'CSS');
    } },
    encode: { kind: 'palette', status: 'local', run: async ({ colors }) => ({ bytes: enc(`:root {\n${colors.map((c, i) => `  --${(c.name || 'colour-' + (i + 1)).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'colour-' + (i + 1)}: #${hex2(c.r)}${hex2(c.g)}${hex2(c.b)};`).join('\n')}\n}\n`) }) } },
];
