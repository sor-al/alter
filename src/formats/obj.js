import { ConvertError } from '../core/errors.js';
import { welded } from '../lib/mesh.js';
import { decodeText } from '../lib/text.js';

export default {
  id: 'obj', name: 'Wavefront OBJ', group: '3D models', exts: ['obj'], mime: 'model/obj',
  decode: {
    kind: 'mesh', status: 'lossy', note: 'Reads shapes only: materials, textures, normals and groups are dropped.',
    run: async (bytes, ctx) => {
      const text = decodeText(bytes), lines = text.split(/\r?\n/);
      const pos = [], idx = [];
      for (let li = 0; li < lines.length; li++) {
        const line = lines[li];
        const c = line.charCodeAt(0);
        if (c === 118 && line.charCodeAt(1) === 32) { // "v "
          const p = line.trim().split(/\s+/); pos.push(+p[1], +p[2], +p[3]);
        } else if (c === 102 && (line.charCodeAt(1) === 32 || line.charCodeAt(1) === 9)) { // "f "
          const p = line.trim().split(/\s+/).slice(1);
          const f = p.map((s) => { const i = parseInt(s, 10); return i < 0 ? pos.length / 3 + i : i - 1; });
          if (f.some((i) => !(i >= 0 && i < pos.length / 3))) throw new ConvertError(`Face on line ${li + 1} points at a vertex that does not exist.`);
          for (let k = 1; k + 1 < f.length; k++) idx.push(f[0], f[k], f[k + 1]);
        }
        if ((li & 0x3fff) === 0) ctx.progress(li / lines.length);
      }
      if (!idx.length) throw new ConvertError('No faces were found in this OBJ file.');
      return { meshes: [{ name: 'OBJ', positions: Float32Array.from(pos), indices: Uint32Array.from(idx) }] };
    },
  },
  encode: {
    kind: 'mesh', status: 'local', note: 'Shapes only (no materials).',
    run: async (model, ctx) => {
      const out = ['# Written by Alter'];
      let base = 1;
      model.meshes.forEach((m0, mi) => {
        const m = welded(m0);
        out.push(`o ${(m.name || 'mesh' + mi).replace(/\s+/g, '_')}`);
        for (let i = 0; i < m.positions.length; i += 3) out.push(`v ${+m.positions[i].toPrecision(9)} ${+m.positions[i + 1].toPrecision(9)} ${+m.positions[i + 2].toPrecision(9)}`);
        for (let i = 0; i < m.indices.length; i += 3) out.push(`f ${m.indices[i] + base} ${m.indices[i + 1] + base} ${m.indices[i + 2] + base}`);
        base += m.positions.length / 3;
        ctx.progress((mi + 1) / model.meshes.length);
      });
      return { bytes: new TextEncoder().encode(out.join('\n') + '\n') };
    },
  },
};
