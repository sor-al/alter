import { ConvertError } from '../core/errors.js';
import { decodeText } from '../lib/text.js';
import { parseXml, find, first, kids, textOf, num, esc } from '../lib/xml.js';
import { welded, triangleSoup } from '../lib/mesh.js';

// Additive Manufacturing File (.amf): read plain or zip-compressed files; write plain XML in millimetres. Colours and materials are dropped.
export default {
  id: 'amf', name: 'AMF', group: '3D models', exts: ['amf'], mime: 'application/x-amf',
  decode: {
    kind: 'mesh', status: 'lossy', note: 'Shapes only: colours, materials and curved patches are dropped.',
    run: async (bytes) => {
      if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
        const { unzipSync } = await import('fflate');
        const files = unzipSync(bytes), name = Object.keys(files).find((n) => /\.amf$/i.test(n));
        if (!name) throw new ConvertError('This zipped AMF file has no .amf inside.');
        bytes = files[name];
      }
      const root = parseXml(decodeText(bytes), 'AMF'), meshes = [];
      const scale = { inch: 25.4, millimeter: 1, meter: 1000, micron: 0.001, feet: 304.8 }[root.attrs.unit || 'millimeter'] || 1;
      for (const obj of kids(root, 'object')) {
        const mesh = first(obj, 'mesh'); if (!mesh) continue;
        const pos = [], vertices = first(mesh, 'vertices');
        for (const v of find(vertices || { children: [] }, 'vertex')) { const c = first(v, 'coordinates'); pos.push(num(textOf(first(c, 'x'))) * scale, num(textOf(first(c, 'y'))) * scale, num(textOf(first(c, 'z'))) * scale); }
        const idx = [];
        for (const vol of kids(mesh, 'volume')) for (const t of kids(vol, 'triangle')) idx.push(num(textOf(first(t, 'v1'))), num(textOf(first(t, 'v2'))), num(textOf(first(t, 'v3'))));
        if (idx.some((i) => !(i >= 0 && i < pos.length / 3))) throw new ConvertError('A triangle points at a vertex that does not exist.');
        if (idx.length) meshes.push({ name: 'object ' + (obj.attrs.id ?? meshes.length), positions: Float32Array.from(pos), indices: Uint32Array.from(idx) });
      }
      if (!meshes.length) throw new ConvertError('No meshes were found in this AMF file.');
      return { meshes };
    },
  },
  encode: {
    kind: 'mesh', status: 'local', note: 'Shapes only, written as plain XML in millimetres.',
    run: async (model) => {
      const objs = model.meshes.map((m, i) => {
        const w = welded({ positions: triangleSoup({ meshes: [m] }) }); let v = '', t = '';
        for (let k = 0; k < w.positions.length; k += 3) v += `<vertex><coordinates><x>${w.positions[k]}</x><y>${w.positions[k + 1]}</y><z>${w.positions[k + 2]}</z></coordinates></vertex>`;
        for (let k = 0; k < w.indices.length; k += 3) t += `<triangle><v1>${w.indices[k]}</v1><v2>${w.indices[k + 1]}</v2><v3>${w.indices[k + 2]}</v3></triangle>`;
        return `<object id="${i}"><mesh><vertices>${v}</vertices><volume>${t}</volume></mesh></object>`;
      });
      return { bytes: new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8"?>\n<amf unit="millimeter" version="1.1">\n${objs.join('\n')}\n</amf>\n`) };
    },
  },
};
