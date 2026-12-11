import { ConvertError } from '../core/errors.js';
import { decodeText } from '../lib/text.js';
import { triangleSoup, welded } from '../lib/mesh.js';

// VTK legacy (.vtk), text form, polygon data: the format of ParaView and many simulation tools.
export default {
  id: 'vtk', name: 'VTK (legacy, text)', group: '3D models', exts: ['vtk'], mime: 'application/x-vtk',
  decode: {
    kind: 'mesh', status: 'lossy', note: 'Text files with polygon data only. Scalar fields, colours and non-polygon cells are dropped.',
    run: async (bytes) => {
      const text = decodeText(bytes);
      if (!/^# vtk DataFile/i.test(text)) throw new ConvertError('This is not a VTK file.');
      if (!/^\s*ASCII\s*$/m.test(text)) throw new ConvertError('This is a binary VTK file. Alter reads only the text (ASCII) form.');
      if (!/DATASET\s+POLYDATA/i.test(text)) throw new ConvertError('This VTK file does not hold polygon data (only POLYDATA is supported).');
      const t = text.split(/\s+/).filter(Boolean);
      const at = (k) => t.findIndex((x) => x.toUpperCase() === k);
      const pi = at('POINTS'); if (pi < 0) throw new ConvertError('This VTK file has no points.');
      const n = Number(t[pi + 1]), pos = Float32Array.from(t.slice(pi + 3, pi + 3 + n * 3).map(Number));
      if (pos.length !== n * 3 || pos.some(Number.isNaN)) throw new ConvertError('The point list in this VTK file is cut short.');
      const idx = [];
      for (const key of ['POLYGONS', 'TRIANGLE_STRIPS']) {
        const k = at(key); if (k < 0) continue;
        const total = Number(t[k + 2]); let p = k + 3, end = p + total;
        while (p < end) {
          const c = Number(t[p++]), f = t.slice(p, p + c).map(Number); p += c;
          if (key === 'POLYGONS') for (let j = 1; j + 1 < c; j++) idx.push(f[0], f[j], f[j + 1]);
          else for (let j = 0; j + 2 < c; j++) j % 2 ? idx.push(f[j + 1], f[j], f[j + 2]) : idx.push(f[j], f[j + 1], f[j + 2]);
        }
      }
      if (!idx.length) throw new ConvertError('No polygons were found in this VTK file.');
      if (idx.some((i) => !(i >= 0 && i < n))) throw new ConvertError('A polygon points at a point that does not exist.');
      return { meshes: [{ name: 'vtk', positions: pos, indices: Uint32Array.from(idx) }] };
    },
  },
  encode: {
    kind: 'mesh', status: 'local', note: 'Shapes only, as a text file with triangles.',
    run: async (model) => {
      const w = welded({ positions: triangleSoup(model) }), lines = ['# vtk DataFile Version 3.0', 'Alter', 'ASCII', 'DATASET POLYDATA', `POINTS ${w.positions.length / 3} float`];
      for (let i = 0; i < w.positions.length; i += 3) lines.push(`${w.positions[i]} ${w.positions[i + 1]} ${w.positions[i + 2]}`);
      lines.push(`POLYGONS ${w.indices.length / 3} ${w.indices.length / 3 * 4}`);
      for (let i = 0; i < w.indices.length; i += 3) lines.push(`3 ${w.indices[i]} ${w.indices[i + 1]} ${w.indices[i + 2]}`);
      return { bytes: new TextEncoder().encode(lines.join('\n') + '\n') };
    },
  },
};
