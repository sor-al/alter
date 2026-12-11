import { ConvertError } from '../core/errors.js';

// -> { sampleRate, channels: [Float32Array] }
export function readWav(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o) => String.fromCharCode(...bytes.subarray(o, o + 4));
  if (bytes.length < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new ConvertError('This is not a WAV file.');
  let fmt = null, data = null;
  for (let o = 12; o + 8 <= bytes.length;) {
    const size = v.getUint32(o + 4, true), start = o + 8;
    if (tag(o) === 'fmt ') fmt = { format: v.getUint16(start, true), ch: v.getUint16(start + 2, true), rate: v.getUint32(start + 4, true), bits: v.getUint16(start + 14, true), sub: size >= 26 ? v.getUint16(start + 24, true) : 0 };
    else if (tag(o) === 'data') data = { start, size: Math.min(size, bytes.length - start) };
    o = start + size + (size & 1);
  }
  if (!fmt || !data) throw new ConvertError('This WAV file is missing its format or sound data.');
  const kind = fmt.format === 0xfffe ? fmt.sub : fmt.format;
  const bytesPer = fmt.bits / 8, frames = Math.floor(data.size / (bytesPer * fmt.ch));
  if (!((kind === 1 && [8, 16, 24, 32].includes(fmt.bits)) || (kind === 3 && [32, 64].includes(fmt.bits)))) throw new ConvertError(`This WAV uses a sound encoding Alter can't read (format ${fmt.format}, ${fmt.bits}-bit). Compressed WAVs (ADPCM, A-law, MP3-in-WAV) are not supported.`);
  const channels = Array.from({ length: fmt.ch }, () => new Float32Array(frames));
  for (let i = 0; i < frames; i++) for (let c = 0; c < fmt.ch; c++) {
    const p = data.start + (i * fmt.ch + c) * bytesPer;
    let s;
    if (kind === 3) s = fmt.bits === 32 ? v.getFloat32(p, true) : v.getFloat64(p, true);
    else if (fmt.bits === 8) s = (v.getUint8(p) - 128) / 128;
    else if (fmt.bits === 16) s = v.getInt16(p, true) / 32768;
    else if (fmt.bits === 24) s = ((v.getUint8(p) | (v.getUint8(p + 1) << 8) | (v.getInt8(p + 2) << 16)) / 8388608);
    else s = v.getInt32(p, true) / 2147483648;
    channels[c][i] = s;
  }
  return { sampleRate: fmt.rate, channels };
}

export function writeWav({ sampleRate, channels }, bits = 16) {
  const ch = channels.length, frames = channels[0].length, bytesPer = bits / 8;
  const out = new Uint8Array(44 + frames * ch * bytesPer), v = new DataView(out.buffer);
  const put = (o, s) => { for (let i = 0; i < 4; i++) out[o + i] = s.charCodeAt(i); };
  put(0, 'RIFF'); v.setUint32(4, out.length - 8, true); put(8, 'WAVE'); put(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, bits === 32 ? 3 : 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * ch * bytesPer, true); v.setUint16(32, ch * bytesPer, true); v.setUint16(34, bits, true);
  put(36, 'data'); v.setUint32(40, frames * ch * bytesPer, true);
  let o = 44;
  for (let i = 0; i < frames; i++) for (let c = 0; c < ch; c++) {
    const s = Math.max(-1, Math.min(1, channels[c][i]));
    if (bits === 32) v.setFloat32(o, channels[c][i], true);
    else if (bits === 16) v.setInt16(o, Math.round(s < 0 ? s * 32768 : s * 32767), true);
    else { const n = Math.round(s < 0 ? s * 8388608 : s * 8388607); v.setUint8(o, n & 255); v.setUint8(o + 1, (n >> 8) & 255); v.setUint8(o + 2, (n >> 16) & 255); }
    o += bytesPer;
  }
  return out;
}
