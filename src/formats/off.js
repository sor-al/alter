import { ConvertError } from '../core/errors.js';
import { decodeText } from '../lib/text.js';
import { triangleSoup, welded } from '../lib/mesh.js';

// Object File Format (.off): a plain-text mesh used in geometry research and the ModelNet datasets.
function readOff(bytes) {
  const lines = decodeText(bytes).split(/\r?\n/).map((l) => l.replace(/#.*/, '').trim()).filter(Boolean);
  let head = lines.shift() || '';
  if (!/^(ST)?C?N?4?n?OFF/.test(head)) throw new ConvertError('This is not an OFF file (no "OFF" header).');
  head = head.replace(/^\S*OFF\s*/, '');
  if (head) lines.unshift(head);
  const [nv, nf] = (lines.shift() || '').split(/\s+/).map(Number);
  if (!(nv > 0) || !(nf >= 0)) throw new ConvertError('This OFF file is missing its vertex and face counts.');
  const positions = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    const p = (lines[i] || '').split(/\s+/).map(Number);
    if (p.length < 3 || p.slice(0, 3).some((n) => !Number.isFinite(n))) throw new ConvertError(`Vertex ${i + 1} is not valid.`);
    positions.set(p.slice(0, 3), i * 3);
  }
  const idx = [];
  for (let f = 0; f < nf; f++) {
    const p = (lines[nv + f] || '').split(/\s+/).map(Number), n = p[0];
    if (!(n >= 3) || p.length < n + 1) continue;
    for (let k = 1; k < n - 1; k++) idx.push(p[1], p[1 + k], p[2 + k]);
  }
  if (!idx.length) throw new ConvertError('This OFF file has no faces.');
  if (idx.some((i) => !(i >= 0 && i < nv))) throw new ConvertError('A face points at a vertex that does not exist.');
  return { meshes: [{ name: 'mesh', positions, indices: Uint32Array.from(idx) }] };
}

function writeOff(model) {
  const m = welded({ positions: triangleSoup(model) });
  const rows = [`OFF`, `${m.positions.length / 3} ${m.indices.length / 3} 0`];
  for (let i = 0; i < m.positions.length; i += 3) rows.push(`${m.positions[i]} ${m.positions[i + 1]} ${m.positions[i + 2]}`);
  for (let i = 0; i < m.indices.length; i += 3) rows.push(`3 ${m.indices[i]} ${m.indices[i + 1]} ${m.indices[i + 2]}`);
  return new TextEncoder().encode(rows.join('\n') + '\n');
}

export default {
  id: 'off', name: 'OFF', group: '3D models', exts: ['off'], mime: 'text/plain',
  decode: { kind: 'mesh', status: 'lossy', note: 'Shapes only: colours are dropped and polygons are split into triangles.', run: async (bytes) => readOff(bytes) },
  encode: { kind: 'mesh', status: 'local', note: 'Shapes only (no colours).', run: async (model) => ({ bytes: writeOff(model) }) },
};
