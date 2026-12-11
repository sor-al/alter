import { ConvertError } from '../core/errors.js';
import { triangleSoup } from '../lib/mesh.js';

function isBinary(bytes) {
  if (bytes.length < 84) return false;
  const n = new DataView(bytes.buffer, bytes.byteOffset).getUint32(80, true);
  if (84 + n * 50 === bytes.length) return true;
  // some exporters write "solid" in a binary header; a real ASCII file mentions "facet"
  const head = new TextDecoder().decode(bytes.subarray(0, 256));
  return !(/^\s*solid/i.test(head) && /facet|endsolid/i.test(new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 2048)))));
}

function decodeAscii(text) {
  const out = [];
  const re = /vertex\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)/g;
  let m;
  while ((m = re.exec(text))) out.push(+m[1], +m[2], +m[3]);
  return Float32Array.from(out);
}

export default {
  id: 'stl', name: 'STL', group: '3D models', exts: ['stl'], mime: 'model/stl',
  decode: {
    kind: 'mesh', status: 'local',
    run: async (bytes, ctx) => {
      let positions;
      if (isBinary(bytes)) {
        const n = new DataView(bytes.buffer, bytes.byteOffset).getUint32(80, true);
        if (84 + n * 50 > bytes.length) throw new ConvertError('This binary STL is cut short; its header promises more triangles than the file holds.');
        const v = new DataView(bytes.buffer, bytes.byteOffset + 84);
        positions = new Float32Array(n * 9);
        for (let t = 0; t < n; t++) {
          for (let k = 0; k < 9; k++) positions[t * 9 + k] = v.getFloat32(t * 50 + 12 + k * 4, true);
          if ((t & 0xffff) === 0) ctx.progress(t / n);
        }
      } else positions = decodeAscii(new TextDecoder().decode(bytes));
      if (!positions.length) throw new ConvertError('No triangles were found in this STL file.');
      return { meshes: [{ name: 'STL', positions }] };
    },
  },
  encode: {
    kind: 'mesh', status: 'local', note: 'Written as binary STL (triangles only, no colour or units).',
    run: async (model, ctx) => {
      const soup = triangleSoup(model), n = soup.length / 9;
      const out = new Uint8Array(84 + n * 50), v = new DataView(out.buffer);
      out.set(new TextEncoder().encode('Alter binary STL'), 0);
      v.setUint32(80, n, true);
      for (let t = 0; t < n; t++) {
        const o = t * 9, p = 84 + t * 50;
        const ux = soup[o + 3] - soup[o], uy = soup[o + 4] - soup[o + 1], uz = soup[o + 5] - soup[o + 2];
        const wx = soup[o + 6] - soup[o], wy = soup[o + 7] - soup[o + 1], wz = soup[o + 8] - soup[o + 2];
        let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
        const len = Math.hypot(nx, ny, nz) || 1;
        v.setFloat32(p, nx / len, true); v.setFloat32(p + 4, ny / len, true); v.setFloat32(p + 8, nz / len, true);
        for (let k = 0; k < 9; k++) v.setFloat32(p + 12 + k * 4, soup[o + k], true);
        if ((t & 0xffff) === 0) ctx.progress(t / n);
      }
      return { bytes: out };
    },
  },
};
