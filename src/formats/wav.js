import { readWav, writeWav } from '../lib/wav.js';

export default {
  id: 'wav', name: 'WAV', group: 'Audio', exts: ['wav', 'wave'], mime: 'audio/wav',
  decode: { kind: 'audio', status: 'local', note: 'PCM and float WAV files.', run: async (bytes) => readWav(bytes) },
  encode: {
    kind: 'audio', status: 'local',
    options: [{ id: 'bits', label: 'Bit depth', type: 'select', value: '16', choices: [['16', '16-bit'], ['24', '24-bit'], ['32', '32-bit float']] }],
    run: async (audio, ctx) => ({ bytes: writeWav(audio, Number(ctx.options.bits) || 16) }),
  },
};
