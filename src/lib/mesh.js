// The neutral 3D shape: { meshes: [{ name, positions: Float32Array xyz, indices: Uint32Array }] }.
// Always triangles. Geometry only: no colours, textures or materials.

export function triangleCount(model) {
  return model.meshes.reduce((n, m) => n + (m.indices ? m.indices.length : m.positions.length / 3) / 3, 0);
}

// Merge triangles that share an exact position, so indexed formats stay small.
export function welded(mesh) {
  if (mesh.indices) return mesh;
  const pos = mesh.positions, n = pos.length / 3;
  const seen = new Map(), outPos = [], indices = new Uint32Array(n);
  const f = new Float32Array(3), u = new Uint32Array(f.buffer);
  for (let i = 0; i < n; i++) {
    f[0] = pos[3 * i]; f[1] = pos[3 * i + 1]; f[2] = pos[3 * i + 2];
    const key = u[0] + ',' + u[1] + ',' + u[2];
    let idx = seen.get(key);
    if (idx === undefined) { idx = outPos.length / 3; seen.set(key, idx); outPos.push(f[0], f[1], f[2]); }
    indices[i] = idx;
  }
  return { name: mesh.name, positions: Float32Array.from(outPos), indices };
}

// One flat list of triangles (3 positions each) across every mesh.
export function triangleSoup(model) {
  let count = 0;
  for (const m of model.meshes) count += m.indices ? m.indices.length : m.positions.length / 3;
  const out = new Float32Array(count * 3);
  let o = 0;
  for (const m of model.meshes) {
    if (m.indices) for (let i = 0; i < m.indices.length; i++) { const v = m.indices[i] * 3; out[o++] = m.positions[v]; out[o++] = m.positions[v + 1]; out[o++] = m.positions[v + 2]; }
    else { out.set(m.positions, o); o += m.positions.length; }
  }
  return out;
}

export function emptyModelError(model) {
  return triangleCount(model) === 0;
}

// 4x4 column-major matrix helpers for glTF/3MF placement.
export const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export function multiply(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}
export function transformPositions(pos, m) {
  const out = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    out[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
    out[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
    out[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
  }
  return out;
}
