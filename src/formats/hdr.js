import { ConvertError } from '../core/errors.js';

// Radiance HDR (RGBE): high dynamic range pictures. Alter's pictures are 8-bit, so reading squeezes the range
// (exposure is adjustable) and writing stores the 8-bit picture as a normal-range HDR.
function readHdr(b) {
  let p = 0;
  const line = () => { let s = ''; while (p < b.length && b[p] !== 10) s += String.fromCharCode(b[p++]); p++; return s; };
  if (!/^#\?(RADIANCE|RGBE)/.test(line())) throw new ConvertError('This is not a Radiance HDR file.');
  let l; while ((l = line()) !== '' && p < b.length) { if (/^FORMAT=(?!32-bit_rle_rgbe)/.test(l)) throw new ConvertError('This HDR file is not in RGBE format.'); }
  const m = /^([-+])Y (\d+) ([-+])X (\d+)/.exec(line());
  if (!m) throw new ConvertError('This HDR file has an unreadable size line.');
  const h = +m[2], w = +m[4];
  if (!(w > 0 && h > 0) || w * h > 2 ** 27) throw new ConvertError('This HDR file has an invalid size.');
  const rgbe = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    if (w >= 8 && w < 32768 && b[p] === 2 && b[p + 1] === 2 && !(b[p + 2] & 128)) {
      if (((b[p + 2] << 8) | b[p + 3]) !== w) throw new ConvertError('A scanline in this HDR file has the wrong width.');
      p += 4;
      for (let c = 0; c < 4; c++) for (let x = 0; x < w;) {
        let n = b[p++];
        if (n > 128) { n -= 128; const val = b[p++]; for (let i = 0; i < n && x < w; i++) rgbe[row + (x++) * 4 + c] = val; }
        else for (let i = 0; i < n && x < w; i++) rgbe[row + (x++) * 4 + c] = b[p++];
      }
    } else for (let x = 0; x < w; x++, p += 4) rgbe.set(b.subarray(p, p + 4), row + x * 4);
    if (p > b.length) throw new ConvertError('This HDR file is cut short.');
  }
  return { w, h, rgbe, flipY: m[1] === '+' };
}
const toSrgb = (x) => { x = x / (1 + x); return 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055); };
export default {
  id: 'hdr', name: 'Radiance HDR', group: 'Images', exts: ['hdr', 'pic'], mime: 'image/vnd.radiance',
  decode: {
    kind: 'image', status: 'lossy', note: 'The wide brightness range is squeezed into a normal picture (tone mapped).',
    options: [{ id: 'exposure', label: 'Exposure (stops)', type: 'number', min: -6, max: 6, value: 0 }],
    run: async (bytes, ctx) => {
      const { w, h, rgbe, flipY } = readHdr(bytes), k = 2 ** (Number(ctx.options.exposure) || 0);
      const out = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const s = ((flipY ? h - 1 - y : y) * w + x) * 4, d = (y * w + x) * 4, e = rgbe[s + 3];
        const f = e ? 2 ** (e - 136) * k : 0;
        out[d] = toSrgb(rgbe[s] * f); out[d + 1] = toSrgb(rgbe[s + 1] * f); out[d + 2] = toSrgb(rgbe[s + 2] * f); out[d + 3] = 255;
      }
      return { width: w, height: h, data: out };
    },
  },
  encode: {
    kind: 'image', status: 'lossy', note: 'The picture has 8 bits per colour, so the file is a normal-range HDR; transparency is dropped.',
    run: async ({ width, height, data }) => {
      const head = new TextEncoder().encode(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`), parts = [head];
      const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
      for (let y = 0; y < height; y++) {
        const ch = [new Uint8Array(width), new Uint8Array(width), new Uint8Array(width), new Uint8Array(width)];
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4, r = lin(data[i]), g = lin(data[i + 1]), bl = lin(data[i + 2]), m = Math.max(r, g, bl);
          if (m < 1e-32) continue;
          const e = Math.ceil(Math.log2(m) + 1e-9), f = 256 / 2 ** e;
          ch[0][x] = Math.min(255, Math.floor(r * f)); ch[1][x] = Math.min(255, Math.floor(g * f)); ch[2][x] = Math.min(255, Math.floor(bl * f)); ch[3][x] = e + 128;
        }
        if (width < 8 || width >= 32768) { const row = new Uint8Array(width * 4); for (let x = 0; x < width; x++) for (let c = 0; c < 4; c++) row[x * 4 + c] = ch[c][x]; parts.push(row); continue; }
        const bytes = [2, 2, width >> 8, width & 255];
        for (const c of ch) for (let x = 0; x < width;) {
          let run = 1; while (x + run < width && c[x + run] === c[x] && run < 127) run++;
          if (run >= 3) { bytes.push(128 + run, c[x]); x += run; continue; }
          let n = 1; while (x + n < width && n < 128 && !(x + n + 2 < width && c[x + n] === c[x + n + 1] && c[x + n] === c[x + n + 2])) n++;
          bytes.push(n, ...c.subarray(x, x + n)); x += n;
        }
        parts.push(Uint8Array.from(bytes));
      }
      const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0;
      for (const p of parts) { out.set(p, o); o += p.length; }
      return { bytes: out };
    },
  },
};
