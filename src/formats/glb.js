import { ConvertError } from '../core/errors.js';
import { welded } from '../lib/mesh.js';
import { readGltf } from '../lib/gltf-read.js';

const pad4 = (n) => (n + 3) & ~3;

export default {
  id: 'glb', name: 'glTF binary (GLB)', group: '3D models', exts: ['glb'], mime: 'model/gltf-binary',
  decode: {
    kind: 'mesh', status: 'lossy', note: 'Reads shapes and their placement; materials, textures, animation and skins are dropped.',
    run: async (bytes) => {
      const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      if (bytes.length < 20 || v.getUint32(0, true) !== 0x46546c67) throw new ConvertError('This is not a GLB file (missing the "glTF" header).');
      let json = null, bin = null, o = 12;
      while (o + 8 <= bytes.length) {
        const len = v.getUint32(o, true), type = v.getUint32(o + 4, true);
        const body = bytes.subarray(o + 8, o + 8 + len);
        if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(body));
        else if (type === 0x004e4942 && !bin) bin = body;
        o += 8 + pad4(len);
      }
      if (!json) throw new ConvertError('This GLB has no JSON section.');
      return readGltf(json, bin);
    },
  },
  encode: {
    kind: 'mesh', status: 'local', note: 'Shapes only: no materials or normals, so viewers shade it flat grey.',
    run: async (model) => {
      const meshes = model.meshes.map(welded);
      const chunks = [], accessors = [], views = [], nodes = [], gltfMeshes = [];
      let offset = 0;
      const push = (arr) => { const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); const at = offset; chunks.push(bytes); const padded = pad4(bytes.length); if (padded > bytes.length) chunks.push(new Uint8Array(padded - bytes.length)); offset += padded; return [at, bytes.length]; };
      meshes.forEach((m, i) => {
        const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
        for (let k = 0; k < m.positions.length; k += 3) for (let a = 0; a < 3; a++) { const x = m.positions[k + a]; if (x < min[a]) min[a] = x; if (x > max[a]) max[a] = x; }
        const [pAt, pLen] = push(m.positions);
        views.push({ buffer: 0, byteOffset: pAt, byteLength: pLen, target: 34962 });
        accessors.push({ bufferView: views.length - 1, componentType: 5126, count: m.positions.length / 3, type: 'VEC3', min, max });
        const posAcc = accessors.length - 1;
        const small = m.positions.length / 3 < 65536;
        const [iAt, iLen] = push(small ? Uint16Array.from(m.indices) : m.indices);
        views.push({ buffer: 0, byteOffset: iAt, byteLength: iLen, target: 34963 });
        accessors.push({ bufferView: views.length - 1, componentType: small ? 5123 : 5125, count: m.indices.length, type: 'SCALAR' });
        gltfMeshes.push({ name: m.name || `mesh${i}`, primitives: [{ attributes: { POSITION: posAcc }, indices: accessors.length - 1, mode: 4 }] });
        nodes.push({ mesh: i, name: m.name || `mesh${i}` });
      });
      const json = { asset: { version: '2.0', generator: 'Alter' }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes: gltfMeshes, accessors, bufferViews: views, buffers: [{ byteLength: offset }] };
      let js = new TextEncoder().encode(JSON.stringify(json));
      const jsPad = pad4(js.length);
      if (jsPad > js.length) { const t = new Uint8Array(jsPad).fill(32); t.set(js); js = t; }
      const total = 12 + 8 + js.length + 8 + offset;
      const out = new Uint8Array(total), v = new DataView(out.buffer);
      v.setUint32(0, 0x46546c67, true); v.setUint32(4, 2, true); v.setUint32(8, total, true);
      v.setUint32(12, js.length, true); v.setUint32(16, 0x4e4f534a, true); out.set(js, 20);
      let p = 20 + js.length;
      v.setUint32(p, offset, true); v.setUint32(p + 4, 0x004e4942, true); p += 8;
      for (const c of chunks) { out.set(c, p); p += c.length; }
      return { bytes: out };
    },
  },
};
