import { ConvertError } from '../core/errors.js';

// AIFF / AIFF-C (uncompressed PCM): Apple's audio format, common in music software.
function readAiff(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), tag = (o) => String.fromCharCode(...b.subarray(o, o + 4));
  if (b.length < 12 || tag(0) !== 'FORM' || !['AIFF', 'AIFC'].includes(tag(8))) throw new ConvertError('This is not an AIFF file.');
  let comm = null, ssnd = null;
  for (let o = 12; o + 8 <= b.length;) {
    const size = v.getUint32(o + 4), s = o + 8;
    if (tag(o) === 'COMM') {
      const e = v.getUint16(s + 8), hi = v.getUint32(s + 10), lo = v.getUint32(s + 14);
      const rate = (hi * 2 ** -31 + lo * 2 ** -63) * 2 ** ((e & 0x7fff) - 16383);
      comm = { ch: v.getUint16(s), frames: v.getUint32(s + 2), bits: v.getUint16(s + 6), rate: Math.round(rate), comp: size >= 22 ? tag(s + 18) : 'NONE' };
    } else if (tag(o) === 'SSND') { const off = v.getUint32(s); ssnd = { start: s + 8 + off, size: size - 8 - off }; }
    o = s + size + (size & 1);
  }
  if (!comm || !ssnd) throw new ConvertError('This AIFF file is missing its format or sound data.');
  const little = comm.comp === 'sowt';
  if (!['NONE', 'sowt', 'twos'].includes(comm.comp) || ![8, 16, 24, 32].includes(comm.bits)) throw new ConvertError(`This AIFF uses a sound encoding Alter can't read (${comm.comp}, ${comm.bits}-bit).`);
  const per = comm.bits / 8, frames = Math.min(comm.frames, Math.floor(Math.min(ssnd.size, b.length - ssnd.start) / (per * comm.ch)));
  const channels = Array.from({ length: comm.ch }, () => new Float32Array(frames));
  for (let i = 0; i < frames; i++) for (let c = 0; c < comm.ch; c++) {
    const p = ssnd.start + (i * comm.ch + c) * per; let s;
    if (per === 1) s = v.getInt8(p) / 128;
    else if (per === 2) s = v.getInt16(p, little) / 32768;
    else if (per === 3) s = (little ? (b[p] | (b[p + 1] << 8) | (v.getInt8(p + 2) << 16)) : ((v.getInt8(p) << 16) | (b[p + 1] << 8) | b[p + 2])) / 8388608;
    else s = v.getInt32(p, little) / 2147483648;
    channels[c][i] = s;
  }
  return { sampleRate: comm.rate, channels };
}

function writeAiff({ sampleRate, channels }, bits) {
  const ch = channels.length, frames = channels[0].length, per = bits / 8, dataSize = frames * ch * per;
  const out = new Uint8Array(12 + 26 + 16 + dataSize + (dataSize & 1)), v = new DataView(out.buffer);
  const put = (o, s) => { for (let i = 0; i < 4; i++) out[o + i] = s.charCodeAt(i); };
  put(0, 'FORM'); v.setUint32(4, out.length - 8); put(8, 'AIFF'); put(12, 'COMM'); v.setUint32(16, 18);
  v.setUint16(20, ch); v.setUint32(22, frames); v.setUint16(26, bits);
  const e = Math.floor(Math.log2(sampleRate)); v.setUint16(28, 16383 + e); v.setUint32(30, Math.round((sampleRate / 2 ** e) * 2 ** 31) >>> 0);
  put(38, 'SSND'); v.setUint32(42, dataSize + 8);
  let o = 54;
  for (let i = 0; i < frames; i++) for (let c = 0; c < ch; c++) {
    const s = Math.max(-1, Math.min(1, channels[c][i])), n = Math.round(s < 0 ? s * 2 ** (bits - 1) : s * (2 ** (bits - 1) - 1));
    if (per === 2) v.setInt16(o, n); else { out[o] = (n >> 16) & 255; out[o + 1] = (n >> 8) & 255; out[o + 2] = n & 255; }
    o += per;
  }
  return out;
}

export default {
  id: 'aiff', name: 'AIFF', group: 'Audio', exts: ['aiff', 'aif', 'aifc'], mime: 'audio/aiff',
  decode: { kind: 'audio', status: 'local', note: 'Uncompressed PCM files.', run: async (bytes) => readAiff(bytes) },
  encode: {
    kind: 'audio', status: 'local',
    options: [{ id: 'bits', label: 'Bit depth', type: 'select', value: '16', choices: [['16', '16-bit'], ['24', '24-bit']] }],
    run: async (audio, ctx) => ({ bytes: writeAiff(audio, Number(ctx.options.bits) === 24 ? 24 : 16) }),
  },
};
