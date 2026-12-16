import { ConvertError } from '../core/errors.js';

export default {
  id: 'psd', name: 'Photoshop PSD', group: 'Images', exts: ['psd'], mime: 'image/vnd.adobe.photoshop',
  decode: {
    kind: 'image', status: 'lossy', note: 'Flattened: layers, masks and effects are merged into one picture.',
    run: async (bytes, ctx) => {
      ctx.stage('Loading the PSD reader');
      const mod = await import('ag-psd');
      const { readPsd, initializeCanvas } = mod.readPsd ? mod : mod.default; // bundlers wrap this CommonJS package differently
      // We only want the flattened pixels, so no real canvas is needed; give the reader plain pixel buffers.
      initializeCanvas(
        (w, h) => { if (typeof OffscreenCanvas === 'undefined') throw new ConvertError('This PSD needs a canvas that your browser does not provide here.'); return new OffscreenCanvas(w, h); },
        (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      );
      ctx.stage('Reading document');
      const psd = readPsd(bytes, { skipLayerImageData: true, skipThumbnail: true, useImageData: true });
      if (!psd.imageData) throw new ConvertError('This PSD has no flattened picture saved in it. In Photoshop, save it with "Maximize Compatibility" turned on.');
      const { width, height, data } = psd.imageData;
      return { width, height, data: data instanceof Uint8ClampedArray ? data : new Uint8ClampedArray(data) };
    },
  },
  encode: {
    kind: 'image', status: 'local', note: 'One flat layer (no layers, masks or effects).',
    run: async ({ width, height, data }) => {
      const mod = await import('ag-psd');
      const { writePsd } = mod.writePsd ? mod : mod.default;
      const out = writePsd({ width, height, imageData: { width, height, data: new Uint8ClampedArray(data) } }, { generateThumbnail: false, noBackground: true });
      return { bytes: new Uint8Array(out) };
    },
  },
};
