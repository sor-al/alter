import { ConvertError } from '../core/errors.js';

// TIFF through UTIF (MIT): reads the first page of most TIFFs (including LZW, PackBits, Deflate); writes uncompressed RGBA.
async function utif() { const m = await import('utif'); return m.default || m; }
export default {
  id: 'tiff', name: 'TIFF', group: 'Images', exts: ['tif', 'tiff'], mime: 'image/tiff',
  decode: {
    kind: 'image', status: 'lossy', note: 'Only the first page is read, at 8 bits per colour.',
    run: async (bytes) => {
      const U = await utif();
      let ifds;
      try { ifds = U.decode(bytes); } catch { throw new ConvertError('This is not a readable TIFF file.'); }
      if (!ifds.length) throw new ConvertError('This TIFF file has no pictures.');
      const ifd = ifds[0];
      try { U.decodeImage(bytes, ifd); } catch { throw new ConvertError('This TIFF uses a compression Alter cannot read.'); }
      if (!ifd.width || !ifd.height || !ifd.data || !ifd.data.length) throw new ConvertError('This TIFF uses a compression or colour layout Alter cannot read.');
      return { width: ifd.width, height: ifd.height, data: new Uint8ClampedArray(U.toRGBA8(ifd)) };
    },
  },
  encode: {
    kind: 'image', status: 'local', note: 'Uncompressed RGBA, so the file is large.',
    run: async ({ width, height, data }) => {
      const U = await utif();
      return { bytes: new Uint8Array(U.encodeImage(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), width, height)) };
    },
  },
};
