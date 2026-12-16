import { ConvertError } from '../core/errors.js';
import { readGltf } from '../lib/gltf-read.js';
import { decodeText } from '../lib/text.js';
import glb from './glb.js';

export default {
  id: 'gltf', name: 'glTF (single file)', group: '3D models', exts: ['gltf'], mime: 'model/gltf+json',
  decode: {
    kind: 'mesh', status: 'lossy', note: 'Needs the geometry embedded in the file; a .gltf that points at separate .bin files cannot be read here.',
    run: async (bytes) => {
      let json;
      try { json = JSON.parse(decodeText(bytes)); } catch { throw new ConvertError('This is not valid glTF (the JSON could not be read).'); }
      return readGltf(json, null);
    },
  },
  encode: {
    kind: 'mesh', status: 'local', note: 'One self-contained file (geometry embedded). Shapes only: no materials or normals.',
    run: async (model, ctx) => {
      const { bytes } = await glb.encode.run(model, ctx), v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const jl = v.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jl))), bl = v.getUint32(20 + jl, true);
      const bin = bytes.subarray(28 + jl, 28 + jl + bl); let b64 = '';
      for (let i = 0; i < bin.length; i += 0x8000) b64 += String.fromCharCode(...bin.subarray(i, i + 0x8000));
      json.buffers = [{ byteLength: bl, uri: 'data:application/octet-stream;base64,' + btoa(b64) }];
      return { bytes: new TextEncoder().encode(JSON.stringify(json, null, 1)) };
    },
  },
};
