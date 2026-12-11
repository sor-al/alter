import { ConvertError } from '../core/errors.js';
import { decodeText } from '../lib/text.js';
import { parseXml, find, first, kids, textOf, esc, local } from '../lib/xml.js';
import { welded, triangleSoup } from '../lib/mesh.js';

// COLLADA (.dae): reads every mesh's triangles, polygons and polygon lists. Node transforms, materials, textures and animation are dropped.
const nums = (n) => textOf(n).trim().split(/\s+/).filter(Boolean).map(Number);
function readDae(text) {
  const root = parseXml(text, 'COLLADA'), meshes = [];
  if (local(root.name) !== 'COLLADA') throw new ConvertError('This is not a COLLADA file.');
  for (const geo of find(root, 'geometry')) {
    const mesh = first(geo, 'mesh'); if (!mesh) continue;
    const sources = {};
    for (const s of kids(mesh, 'source')) { const fa = first(s, 'float_array'); if (fa) sources[s.attrs.id] = { data: nums(fa), stride: Number(first(first(s, 'technique_common') || { children: [] }, 'accessor')?.attrs.stride || 3) }; }
    const vertexSrc = {};
    for (const v of kids(mesh, 'vertices')) { const inp = kids(v, 'input').find((i) => i.attrs.semantic === 'POSITION'); if (inp) vertexSrc[v.attrs.id] = inp.attrs.source.slice(1); }
    const pos = [], idx = [];
    for (const prim of kids(mesh).filter((k) => ['triangles', 'polylist', 'polygons', 'tristrips', 'trifans'].includes(local(k.name)))) {
      const inputs = kids(prim, 'input'), vin = inputs.find((i) => i.attrs.semantic === 'VERTEX'); if (!vin) continue;
      const srcId = vertexSrc[vin.attrs.source.slice(1)] || vin.attrs.source.slice(1), src = sources[srcId]; if (!src || src.stride < 3) continue;
      const stride = Math.max(...inputs.map((i) => Number(i.attrs.offset || 0))) + 1, off = Number(vin.attrs.offset || 0), base = pos.length / 3;
      for (let i = 0; i + 2 < src.data.length; i += src.stride) pos.push(src.data[i], src.data[i + 1], src.data[i + 2]);
      const corner = (p, k) => base + p[k * stride + off];
      const type = local(prim.name);
      if (type === 'triangles') { const p = nums(first(prim, 'p') || { children: [] }); for (let k = 0; k + 2 < p.length / stride; k += 3) idx.push(corner(p, k), corner(p, k + 1), corner(p, k + 2)); }
      else if (type === 'polylist') { const vc = nums(first(prim, 'vcount')), p = nums(first(prim, 'p')); let at = 0; for (const n of vc) { for (let k = 1; k + 1 < n; k++) idx.push(base + p[at * stride + off], base + p[(at + k) * stride + off], base + p[(at + k + 1) * stride + off]); at += n; } }
      else if (type === 'polygons') for (const pe of kids(prim, 'p')) { const p = nums(pe), n = p.length / stride; for (let k = 1; k + 1 < n; k++) idx.push(corner(p, 0), corner(p, k), corner(p, k + 1)); }
    }
    if (idx.length) meshes.push({ name: geo.attrs.name || geo.attrs.id || 'mesh', positions: Float32Array.from(pos), indices: Uint32Array.from(idx) });
  }
  if (!meshes.length) throw new ConvertError('No triangle meshes were found in this COLLADA file.');
  return { meshes };
}
export default {
  id: 'dae', name: 'COLLADA (DAE)', group: '3D models', exts: ['dae'], mime: 'model/vnd.collada+xml',
  decode: { kind: 'mesh', status: 'lossy', note: 'Shapes only: placement of parts, materials, textures and animation are dropped.', run: async (bytes) => readDae(decodeText(bytes)) },
  encode: {
    kind: 'mesh', status: 'local', note: 'Shapes only (no materials).',
    run: async (model) => {
      const parts = model.meshes.map((m, i) => {
        const w = welded({ positions: triangleSoup({ meshes: [m] }) }), name = esc(m.name || 'mesh' + i);
        return `    <geometry id="g${i}" name="${name}"><mesh>
      <source id="g${i}-pos"><float_array id="g${i}-arr" count="${w.positions.length}">${Array.from(w.positions).join(' ')}</float_array><technique_common><accessor source="#g${i}-arr" count="${w.positions.length / 3}" stride="3"><param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source>
      <vertices id="g${i}-vtx"><input semantic="POSITION" source="#g${i}-pos"/></vertices>
      <triangles count="${w.indices.length / 3}"><input semantic="VERTEX" source="#g${i}-vtx" offset="0"/><p>${Array.from(w.indices).join(' ')}</p></triangles>
    </mesh></geometry>`;
      });
      const nodes = model.meshes.map((m, i) => `      <node id="n${i}" name="${esc(m.name || 'mesh' + i)}"><instance_geometry url="#g${i}"/></node>`);
      return { bytes: new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8"?>\n<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">\n  <asset><unit name="millimeter" meter="0.001"/><up_axis>Z_UP</up_axis></asset>\n  <library_geometries>\n${parts.join('\n')}\n  </library_geometries>\n  <library_visual_scenes><visual_scene id="scene">\n${nodes.join('\n')}\n  </visual_scene></library_visual_scenes>\n  <scene><instance_visual_scene url="#scene"/></scene>\n</COLLADA>\n`) };
    },
  },
};
