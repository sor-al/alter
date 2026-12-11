// Reads triangle geometry (with node placement) out of parsed glTF JSON.
import { ConvertError } from '../core/errors.js';
import { IDENTITY, multiply, transformPositions } from './mesh.js';

const COMP = { 5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4] };
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

function localMatrix(n) {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}

export function readGltf(json, glbBin) {
  const used = new Set([...(json.extensionsRequired || [])]);
  for (const bad of ['KHR_draco_mesh_compression', 'EXT_meshopt_compression']) {
    if (used.has(bad) || JSON.stringify(json.meshes || []).includes(bad)) throw new ConvertError('This glTF uses mesh compression (Draco or Meshopt), which Alter cannot read yet.');
  }
  const buffers = (json.buffers || []).map((b, i) => {
    if (b.uri === undefined) { if (i === 0 && glbBin) return glbBin; throw new ConvertError('This glTF is missing its binary data.'); }
    const m = /^data:[^;,]*;base64,(.*)$/.exec(b.uri);
    if (!m) throw new ConvertError(`This glTF keeps its geometry in a separate file (${b.uri}). Use a .glb, which holds everything in one file.`);
    const s = atob(m[1]), a = new Uint8Array(s.length);
    for (let k = 0; k < s.length; k++) a[k] = s.charCodeAt(k);
    return a;
  });

  function read(accIndex) {
    const acc = json.accessors[accIndex];
    if (acc.sparse) throw new ConvertError('Sparse glTF accessors are not supported.');
    const [Type, size] = COMP[acc.componentType], n = NCOMP[acc.type];
    const view = json.bufferViews[acc.bufferView], buf = buffers[view.buffer];
    const stride = view.byteStride || n * size, start = buf.byteOffset + (view.byteOffset || 0) + (acc.byteOffset || 0);
    const out = new Type(acc.count * n);
    const dv = new DataView(buf.buffer);
    const getter = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[acc.componentType];
    for (let i = 0; i < acc.count; i++) for (let k = 0; k < n; k++) out[i * n + k] = dv[getter](start + i * stride + k * size, true);
    return out;
  }

  function primitive(p) {
    if (p.attributes.POSITION === undefined) return null;
    const mode = p.mode ?? 4;
    if (mode < 4) return null; // points and lines have no surface
    const positions = read(p.attributes.POSITION);
    let idx = p.indices !== undefined ? read(p.indices) : Uint32Array.from({ length: positions.length / 3 }, (_, i) => i);
    if (mode === 5 || mode === 6) {
      const t = [];
      for (let i = 2; i < idx.length; i++) {
        if (mode === 5) t.push(i % 2 ? idx[i - 1] : idx[i - 2], i % 2 ? idx[i - 2] : idx[i - 1], idx[i]);
        else t.push(idx[0], idx[i - 1], idx[i]);
      }
      idx = Uint32Array.from(t);
    }
    return { positions, indices: Uint32Array.from(idx) };
  }

  const meshes = [];
  const visit = (ni, parent) => {
    const n = json.nodes[ni], m = multiply(parent, localMatrix(n));
    if (n.mesh !== undefined) {
      (json.meshes[n.mesh].primitives || []).forEach((p) => {
        const prim = primitive(p);
        if (prim) meshes.push({ name: n.name || json.meshes[n.mesh].name || 'mesh', positions: transformPositions(prim.positions, m), indices: prim.indices });
      });
    }
    (n.children || []).forEach((c) => visit(c, m));
  };
  const scene = (json.scenes || [])[json.scene ?? 0];
  const roots = scene ? scene.nodes : (json.nodes || []).map((_, i) => i);
  roots.forEach((r) => visit(r, IDENTITY));
  if (!meshes.length) throw new ConvertError('No triangle meshes were found in this glTF file.');
  return { meshes };
}
