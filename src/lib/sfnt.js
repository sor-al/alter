// Fonts: everything goes through plain sfnt bytes (what .ttf and .otf files are).
import { ConvertError } from '../core/errors.js';

export function flavorOf(sfnt) {
  const tag = String.fromCharCode(...sfnt.subarray(0, 4));
  if (tag === 'OTTO') return 'cff';
  if (tag === '\0\x01\0\0' || tag === 'true') return 'glyf';
  if (tag === 'ttcf') throw new ConvertError('This is a font collection (.ttc), which holds several fonts. Alter converts single fonts.');
  throw new ConvertError('This does not look like a TrueType or OpenType font.');
}

export function requireFlavor(sfnt, needs) {
  const f = flavorOf(sfnt);
  if (needs && f !== needs) {
    throw new ConvertError(f === 'cff'
      ? 'This font has PostScript (CFF) outlines. Writing it as TrueType would mean redrawing every curve, which Alter does not do. Use WOFF, WOFF2 or OTF instead.'
      : 'This font has TrueType outlines. Writing it as OpenType/CFF would mean redrawing every curve, which Alter does not do. Use WOFF, WOFF2 or TTF instead.');
  }
  return f;
}

export function sfntTables(sfnt) {
  const v = new DataView(sfnt.buffer, sfnt.byteOffset, sfnt.byteLength);
  const n = v.getUint16(4);
  const tables = [];
  for (let i = 0; i < n; i++) {
    const e = 12 + i * 16;
    tables.push({ tag: String.fromCharCode(...sfnt.subarray(e, e + 4)), checksum: v.getUint32(e + 4), offset: v.getUint32(e + 8), length: v.getUint32(e + 12) });
  }
  return tables;
}

export function buildSfnt(flavorTag, tables) { // tables: [{tag, checksum, data}] sorted by tag
  const n = tables.length;
  let size = 12 + 16 * n;
  for (const t of tables) size += (t.data.length + 3) & ~3;
  const out = new Uint8Array(size), v = new DataView(out.buffer);
  v.setUint32(0, flavorTag);
  v.setUint16(4, n);
  let pow = 1, log = 0; while (pow * 2 <= n) { pow *= 2; log++; }
  v.setUint16(6, pow * 16); v.setUint16(8, log); v.setUint16(10, n * 16 - pow * 16);
  let o = 12 + 16 * n;
  tables.forEach((t, i) => {
    const e = 12 + 16 * i;
    for (let k = 0; k < 4; k++) out[e + k] = t.tag.charCodeAt(k);
    v.setUint32(e + 4, t.checksum); v.setUint32(e + 8, o); v.setUint32(e + 12, t.data.length);
    out.set(t.data, o);
    o += (t.data.length + 3) & ~3;
  });
  return out;
}
