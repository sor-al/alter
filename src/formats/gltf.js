import { ConvertError } from '../core/errors.js';
import { readGltf } from '../lib/gltf-read.js';
import { decodeText } from '../lib/text.js';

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
};
