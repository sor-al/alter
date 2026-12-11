import { ConvertError } from '../core/errors.js';
import { buildSfnt, sfntTables } from '../lib/sfnt.js';

export default {
  id: 'woff', name: 'WOFF', group: 'Fonts', exts: ['woff'], mime: 'font/woff',
  decode: {
    kind: 'font', status: 'local',
    run: async (bytes) => {
      const { unzlibSync } = await import('fflate');
      const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      if (bytes.length < 44 || v.getUint32(0) !== 0x774f4646) throw new ConvertError('This is not a WOFF font (missing the "wOFF" header).');
      const flavor = v.getUint32(4), n = v.getUint16(12), tables = [];
      for (let i = 0; i < n; i++) {
        const e = 44 + i * 20;
        const tag = String.fromCharCode(...bytes.subarray(e, e + 4)), off = v.getUint32(e + 4), comp = v.getUint32(e + 8), orig = v.getUint32(e + 12);
        const raw = bytes.subarray(off, off + comp);
        let data;
        try { data = comp < orig ? unzlibSync(raw) : raw; } catch { throw new ConvertError(`The "${tag}" table in this WOFF is damaged.`); }
        tables.push({ tag, checksum: v.getUint32(e + 16), data });
      }
      tables.sort((a, b) => (a.tag < b.tag ? -1 : 1));
      return { sfnt: buildSfnt(flavor, tables) };
    },
  },
  encode: {
    kind: 'font', status: 'local',
    run: async ({ sfnt }) => {
      const { zlibSync } = await import('fflate');
      const v0 = new DataView(sfnt.buffer, sfnt.byteOffset, sfnt.byteLength);
      const tables = sfntTables(sfnt).map((t) => {
        const raw = sfnt.subarray(t.offset, t.offset + t.length), z = zlibSync(raw, { level: 9 });
        return { ...t, raw, stored: z.length < raw.length ? z : raw };
      });
      let size = 44 + 20 * tables.length, sfntSize = 12 + 16 * tables.length;
      for (const t of tables) { size += (t.stored.length + 3) & ~3; sfntSize += (t.length + 3) & ~3; }
      const out = new Uint8Array(size), v = new DataView(out.buffer);
      v.setUint32(0, 0x774f4646); v.setUint32(4, v0.getUint32(0)); v.setUint32(8, size);
      v.setUint16(12, tables.length); v.setUint32(16, sfntSize);
      let o = 44 + 20 * tables.length;
      tables.forEach((t, i) => {
        const e = 44 + 20 * i;
        for (let k = 0; k < 4; k++) out[e + k] = t.tag.charCodeAt(k);
        v.setUint32(e + 4, o); v.setUint32(e + 8, t.stored.length); v.setUint32(e + 12, t.length); v.setUint32(e + 16, t.checksum);
        out.set(t.stored, o);
        o += (t.stored.length + 3) & ~3;
      });
      return { bytes: out };
    },
  },
};
