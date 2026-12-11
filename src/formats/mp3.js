import { ConvertError } from '../core/errors.js';
import { decodeOnPage } from '../lib/audio-page.js';

const RATES = [48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000];

function resample(x, from, to) {
  if (from === to) return x;
  const n = Math.round(x.length * to / from), out = new Float32Array(n), k = from / to;
  for (let i = 0; i < n; i++) { const p = i * k, a = Math.floor(p), f = p - a; out[i] = x[a] * (1 - f) + (x[Math.min(a + 1, x.length - 1)] ?? 0) * f; }
  return out;
}

export default {
  id: 'mp3', name: 'MP3', group: 'Audio', exts: ['mp3'], mime: 'audio/mpeg',
  decode: { kind: 'audio', status: 'local', mainThread: true, note: 'Decoded by your browser.', run: (bytes, ctx) => decodeOnPage(bytes, ctx) },
  encode: {
    kind: 'audio', status: 'lossy', note: 'MP3 compression discards some sound. More than two channels are mixed down to stereo.',
    options: [{ id: 'kbps', label: 'MP3 bitrate', type: 'select', value: '192', choices: [['128', '128 kbps'], ['192', '192 kbps'], ['256', '256 kbps'], ['320', '320 kbps']] }],
    run: async ({ sampleRate, channels }, ctx) => {
      ctx.stage('Loading the MP3 encoder');
      const lame = await ctx.vendor('lamejs.js');
      const Mp3Encoder = lame.Mp3Encoder || (lame.default && lame.default.Mp3Encoder);
      if (!Mp3Encoder) throw new ConvertError('The MP3 encoder could not be loaded.');
      let chans = channels;
      if (chans.length > 2) { // simple fold-down: left gets the first half of the channels, right the rest
        const l = new Float32Array(chans[0].length), r = new Float32Array(chans[0].length), half = Math.ceil(chans.length / 2);
        chans.forEach((c, i) => { const t = i < half ? l : r, g = 1 / (i < half ? half : chans.length - half); for (let k = 0; k < c.length; k++) t[k] += c[k] * g; });
        chans = [l, r];
      }
      const rate = RATES.reduce((best, r) => (Math.abs(r - sampleRate) < Math.abs(best - sampleRate) ? r : best), 44100);
      const pcm = chans.map((c) => { const x = resample(c, sampleRate, rate), o = new Int16Array(x.length); for (let i = 0; i < x.length; i++) { const s = Math.max(-1, Math.min(1, x[i])); o[i] = s < 0 ? s * 32768 : s * 32767; } return o; });
      const enc = new Mp3Encoder(pcm.length, rate, Number(ctx.options.kbps) || 192);
      const parts = [], block = 1152 * 16, len = pcm[0].length;
      for (let i = 0; i < len; i += block) {
        const part = pcm.length === 1 ? enc.encodeBuffer(pcm[0].subarray(i, i + block)) : enc.encodeBuffer(pcm[0].subarray(i, i + block), pcm[1].subarray(i, i + block));
        if (part.length) parts.push(part);
        ctx.progress(Math.min(i / len, 1));
      }
      const tail = enc.flush(); if (tail.length) parts.push(tail);
      const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0;
      for (const p of parts) { out.set(p, o); o += p.length; }
      return { bytes: out };
    },
  },
};
