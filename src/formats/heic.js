import { ConvertError } from '../core/errors.js';

export default {
  id: 'heic', name: 'HEIC / HEIF', group: 'Images', exts: ['heic', 'heif'], mime: 'image/heic',
  decode: {
    kind: 'image', status: 'local', note: 'Only the main picture is read; depth maps and burst frames are ignored.',
    run: async (bytes, ctx) => {
      ctx.stage('Loading the HEIC reader');
      const [lib, wasm] = await Promise.all([ctx.vendor('libheif.js'), fetchWasm(ctx, 'libheif.wasm')]);
      const heif = (lib.default || lib)({ wasmBinary: wasm });
      const libheif = heif.then ? await heif : heif;
      ctx.stage('Decoding picture');
      const images = new libheif.HeifDecoder().decode(bytes);
      if (!images || !images.length) throw new ConvertError('This HEIC file has no readable picture.');
      const image = images[0];
      const width = image.get_width(), height = image.get_height();
      const target = { data: new Uint8ClampedArray(width * height * 4), width, height };
      await new Promise((resolve, reject) => image.display(target, (r) => (r ? resolve() : reject(new ConvertError('The HEIC decoder could not process this picture (it may use an unsupported codec).')))));
      return target;
    },
  },
};

async function fetchWasm(ctx, name) {
  if (ctx.readAsset) return ctx.readAsset(name);
  const res = await fetch(ctx.asset(name));
  if (!res.ok) throw new ConvertError('Could not load the HEIC reader.');
  return new Uint8Array(await res.arrayBuffer());
}
