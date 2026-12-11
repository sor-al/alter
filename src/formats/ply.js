import { ConvertError } from '../core/errors.js';
import { welded } from '../lib/mesh.js';

const TYPES = {
  char: ['getInt8', 1], int8: ['getInt8', 1], uchar: ['getUint8', 1], uint8: ['getUint8', 1],
  short: ['getInt16', 2], int16: ['getInt16', 2], ushort: ['getUint16', 2], uint16: ['getUint16', 2],
  int: ['getInt32', 4], int32: ['getInt32', 4], uint: ['getUint32', 4], uint32: ['getUint32', 4],
  float: ['getFloat32', 4], float32: ['getFloat32', 4], double: ['getFloat64', 8], float64: ['getFloat64', 8],
};

function parseHeader(bytes) {
  const limit = Math.min(bytes.length, 65536);
  const text = new TextDecoder('latin1').decode(bytes.subarray(0, limit));
  const end = text.indexOf('end_header');
  if (!text.startsWith('ply') || end < 0) throw new ConvertError('This is not a PLY file (no "ply" header).');
  let bodyStart = end + 'end_header'.length;
  if (text[bodyStart] === '\r') bodyStart++;
  if (text[bodyStart] === '\n') bodyStart++;
  const elements = [];
  let format = 'ascii';
  for (const line of text.slice(0, end).split(/\r?\n/)) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'format') format = p[1];
    else if (p[0] === 'element') elements.push({ name: p[1], count: +p[2], props: [] });
    else if (p[0] === 'property') {
      const el = elements.at(-1);
      if (p[1] === 'list') el.props.push({ name: p[4], list: true, countType: p[2], type: p[3] });
      else el.props.push({ name: p[2], type: p[1] });
    }
  }
  return { format, elements, bodyStart };
}

export default {
  id: 'ply', name: 'PLY', group: '3D models', exts: ['ply'], mime: 'model/ply',
  decode: {
    kind: 'mesh', status: 'lossy', note: 'Reads vertices and faces; colours, normals and other properties are dropped.',
    run: async (bytes, ctx) => {
      const { format, elements, bodyStart } = parseHeader(bytes);
      const pos = [], idx = [];
      const addFace = (f) => { for (let k = 1; k + 1 < f.length; k++) idx.push(f[0], f[k], f[k + 1]); };
      if (format === 'ascii') {
        const tokens = new TextDecoder().decode(bytes.subarray(bodyStart)).split(/\s+/).filter(Boolean);
        let t = 0;
        for (const el of elements) for (let i = 0; i < el.count; i++) {
          const row = {};
          for (const p of el.props) {
            if (p.list) { const n = +tokens[t++]; row[p.name] = tokens.slice(t, t + n).map(Number); t += n; }
            else row[p.name] = +tokens[t++];
          }
          if (el.name === 'vertex') pos.push(row.x, row.y, row.z);
          else if (el.name === 'face') addFace(row.vertex_indices || row.vertex_index || []);
        }
      } else if (format.startsWith('binary')) {
        const little = format === 'binary_little_endian';
        const v = new DataView(bytes.buffer, bytes.byteOffset + bodyStart);
        let o = 0;
        const read = (type) => { const [fn, size] = TYPES[type] || (() => { throw new ConvertError(`PLY property type "${type}" is not supported.`); })(); const r = v[fn](o, little); o += size; return r; };
        for (const el of elements) for (let i = 0; i < el.count; i++) {
          const row = {};
          for (const p of el.props) {
            if (p.list) { const n = read(p.countType), a = []; for (let k = 0; k < n; k++) a.push(read(p.type)); row[p.name] = a; }
            else row[p.name] = read(p.type);
          }
          if (el.name === 'vertex') pos.push(row.x, row.y, row.z);
          else if (el.name === 'face') addFace(row.vertex_indices || row.vertex_index || []);
          if ((i & 0xffff) === 0) ctx.progress(o / v.byteLength);
        }
      } else throw new ConvertError(`PLY format "${format}" is not supported.`);
      if (!idx.length) throw new ConvertError('This PLY holds points but no faces, so there is no surface to convert.');
      return { meshes: [{ name: 'PLY', positions: Float32Array.from(pos), indices: Uint32Array.from(idx) }] };
    },
  },
  encode: {
    kind: 'mesh', status: 'local', note: 'Written as binary PLY, shapes only.',
    run: async (model) => {
      const meshes = model.meshes.map(welded);
      const nv = meshes.reduce((n, m) => n + m.positions.length / 3, 0), nf = meshes.reduce((n, m) => n + m.indices.length / 3, 0);
      const head = new TextEncoder().encode(`ply\nformat binary_little_endian 1.0\ncomment Written by Alter\nelement vertex ${nv}\nproperty float x\nproperty float y\nproperty float z\nelement face ${nf}\nproperty list uchar uint vertex_indices\nend_header\n`);
      const out = new Uint8Array(head.length + nv * 12 + nf * 13), v = new DataView(out.buffer);
      out.set(head, 0);
      let o = head.length;
      for (const m of meshes) for (let i = 0; i < m.positions.length; i++, o += 4) v.setFloat32(o, m.positions[i], true);
      let base = 0;
      for (const m of meshes) {
        for (let i = 0; i < m.indices.length; i += 3) {
          v.setUint8(o++, 3);
          for (let k = 0; k < 3; k++, o += 4) v.setUint32(o, m.indices[i + k] + base, true);
        }
        base += m.positions.length / 3;
      }
      return { bytes: out };
    },
  },
};
