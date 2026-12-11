import { ConvertError } from '../core/errors.js';

export default {
  id: 'woff2', name: 'WOFF2', group: 'Fonts', exts: ['woff2'], mime: 'font/woff2',
  decode: {
    kind: 'font', status: 'local',
    run: async (bytes, ctx) => {
      ctx.stage('Loading the WOFF2 reader');
      const mod = await import('wawoff2');
      const w = mod.default || mod;
      try { return { sfnt: new Uint8Array(await w.decompress(bytes)) }; }
      catch { throw new ConvertError('This is not a valid WOFF2 font.'); }
    },
  },
  encode: {
    kind: 'font', status: 'local',
    run: async ({ sfnt }, ctx) => {
      ctx.stage('Loading the WOFF2 writer');
      const mod = await import('wawoff2');
      const w = mod.default || mod;
      return { bytes: new Uint8Array(await w.compress(sfnt)) };
    },
  },
};
