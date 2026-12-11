import { ConvertError } from '../core/errors.js';

// Sun / NeXT audio (.au): simple big-endian audio, still used on Unix systems and in telephony (mu-law).
const MULAW = (b) => { b = ~b & 255; const s = b & 128, e = (b >> 4) & 7, m = b & 15; const v = (((m << 3) + 132) << e) - 132; return (s ? -v : v) / 32768; };
const ALAW = (b) => { b ^= 0x55; const s = b & 128, e = (b >> 4) & 7, m = b & 15; let v = e ? ((m << 4) + 264) << (e - 1) : (m << 4) + 8; return (s ? v : -v) / 32768; };
export default {
  id: 'au', name: 'AU (Sun audio)', group: 'Audio', exts: ['au', 'snd'], mime: 'audio/basic',
  decode: {
    kind: 'audio', status: 'local', note: 'PCM (8 to 32-bit), float, mu-law and A-law.',
    run: async (b) => {
      const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
      if (b.length < 24 || v.getUint32(0) !== 0x2e736e64) throw new ConvertError('This is not an AU file.');
      const off = v.getUint32(4), enc = v.getUint32(12), rate = v.getUint32(16), ch = v.getUint32(20);
      const per = { 1: 1, 2: 1, 3: 2, 4: 3, 5: 4, 6: 4, 7: 8, 27: 1 }[enc];
      if (!per || !ch || ch > 16) throw new ConvertError(`This AU file uses a sound encoding Alter does not read (code ${enc}).`);
      const frames = Math.floor((b.length - off) / (per * ch)), channels = Array.from({ length: ch }, () => new Float32Array(frames));
      for (let i = 0; i < frames; i++) for (let c = 0; c < ch; c++) {
        const p = off + (i * ch + c) * per; let s;
        if (enc === 1) s = MULAW(b[p]); else if (enc === 27) s = ALAW(b[p]); else if (enc === 2) s = v.getInt8(p) / 128; else if (enc === 3) s = v.getInt16(p) / 32768;
        else if (enc === 4) s = ((v.getInt8(p) << 16) | (b[p + 1] << 8) | b[p + 2]) / 8388608; else if (enc === 5) s = v.getInt32(p) / 2147483648; else if (enc === 6) s = v.getFloat32(p); else s = v.getFloat64(p);
        channels[c][i] = s;
      }
      return { sampleRate: rate, channels };
    },
  },
  encode: {
    kind: 'audio', status: 'local', note: '16-bit PCM.',
    run: async ({ sampleRate, channels }) => {
      const ch = channels.length, frames = channels[0].length, out = new Uint8Array(24 + frames * ch * 2), v = new DataView(out.buffer);
      v.setUint32(0, 0x2e736e64); v.setUint32(4, 24); v.setUint32(8, 0xffffffff); v.setUint32(12, 3); v.setUint32(16, sampleRate); v.setUint32(20, ch);
      let o = 24;
      for (let i = 0; i < frames; i++) for (let c = 0; c < ch; c++) { const s = Math.max(-1, Math.min(1, channels[c][i])); v.setInt16(o, Math.round(s < 0 ? s * 32768 : s * 32767)); o += 2; }
      return { bytes: out };
    },
  },
};
