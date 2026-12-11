// Decoding compressed audio needs the browser's own decoders, which only exist on the page.
import { ConvertError } from '../core/errors.js';

// The sample rate the file was made at, so decoding does not resample it.
function sniffRate(b) {
  const tag = (o, s) => s.split('').every((c, i) => b[o + i] === c.charCodeAt(0));
  if (tag(0, 'fLaC')) return (b[18] << 12) | (b[19] << 4) | (b[20] >> 4);
  if (tag(0, 'OggS')) { // first packet starts after the page header and its segment table
    const at = 27 + b[26];
    if (tag(at + 1, 'vorbis')) return new DataView(b.buffer, b.byteOffset).getUint32(at + 12, true);
    if (tag(at, 'OpusHead')) return 48000;
  }
  if (!(tag(0, 'ID3') || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0))) return 48000;
  for (let i = 0; i < Math.min(b.length - 4, 65536); i++) { // MPEG audio frame header
    if (b[i] === 0xff && (b[i + 1] & 0xe0) === 0xe0) {
      const ver = (b[i + 1] >> 3) & 3, idx = (b[i + 2] >> 2) & 3;
      if (ver === 1 || idx === 3) continue;
      return [[11025, 12000, 8000], null, [22050, 24000, 16000], [44100, 48000, 32000]][ver][idx];
    }
  }
  return 48000;
}

export async function decodeOnPage(bytes, ctx) {
  ctx.stage('Decoding audio');
  const rate = Math.min(Math.max(sniffRate(bytes) || 48000, 8000), 96000);
  let buffer;
  try {
    const ac = new OfflineAudioContext(1, 1, rate);
    buffer = await ac.decodeAudioData(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  } catch { throw new ConvertError("Your browser couldn't decode this audio file. It may be damaged or use a codec your browser doesn't support."); }
  return { sampleRate: buffer.sampleRate, channels: Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i).slice()) };
}
