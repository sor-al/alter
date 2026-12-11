import { ConvertError } from '../core/errors.js';

// 3D Studio (.3ds), the classic format of 1990s modelling tools. Read only.
export default {
  id: '3ds', name: '3D Studio (3DS)', group: '3D models', exts: ['3ds'], mime: 'application/x-3ds',
  decode: {
    kind: 'mesh', status: 'lossy', note: 'Shapes only: materials, textures, lights, cameras and placement are dropped.',
    run: async (b) => {
      const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
      if (b.length < 6 || v.getUint16(0, true) !== 0x4d4d) throw new ConvertError('This is not a 3DS file.');
      const meshes = [];
      const walk = (start, end, name) => {
        for (let o = start; o + 6 <= end;) {
          const id = v.getUint16(o, true), len = v.getUint32(o + 2, true);
          if (len < 6 || o + len > b.length) throw new ConvertError('This 3DS file is damaged or cut short.');
          if (id === 0x3d3d) walk(o + 6, o + len, name);
          else if (id === 0x4000) { let e = o + 6; while (b[e]) e++; walk(e + 1, o + len, new TextDecoder().decode(b.subarray(o + 6, e))); }
          else if (id === 0x4100) {
            const m = { name: name || 'mesh', pos: null, idx: [] };
            for (let c = o + 6; c + 6 <= o + len;) {
              const cid = v.getUint16(c, true), clen = v.getUint32(c + 2, true);
              if (clen < 6) break;
              if (cid === 0x4110) { const n = v.getUint16(c + 6, true); m.pos = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) m.pos[i] = v.getFloat32(c + 8 + i * 4, true); }
              else if (cid === 0x4120) { const n = v.getUint16(c + 6, true); for (let i = 0; i < n; i++) m.idx.push(v.getUint16(c + 8 + i * 8, true), v.getUint16(c + 10 + i * 8, true), v.getUint16(c + 12 + i * 8, true)); }
              c += clen;
            }
            if (m.pos && m.idx.length) meshes.push({ name: m.name, positions: m.pos, indices: Uint32Array.from(m.idx) });
          }
          o += len;
        }
      };
      walk(6, Math.min(v.getUint32(2, true), b.length));
      if (!meshes.length) throw new ConvertError('No meshes were found in this 3DS file.');
      return { meshes };
    },
  },
};
