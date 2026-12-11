// Minimal tar reader/writer (ustar, plus GNU long names and pax paths on read).
import { ConvertError } from '../core/errors.js';

const dec = new TextDecoder(), enc = new TextEncoder();
const str = (b) => { const z = b.indexOf(0); return dec.decode(z < 0 ? b : b.subarray(0, z)); };
const oct = (b) => parseInt(str(b).trim() || '0', 8);

export function readTar(bytes) {
  const entries = [];
  let o = 0, longName = null, paxPath = null;
  while (o + 512 <= bytes.length) {
    const h = bytes.subarray(o, o + 512);
    if (h.every((x) => x === 0)) break;
    const size = oct(h.subarray(124, 136)), type = String.fromCharCode(h[156] || 48);
    let name = str(h.subarray(0, 100));
    const prefix = str(h.subarray(345, 500));
    if (prefix && str(h.subarray(257, 262)) === 'ustar') name = prefix + '/' + name;
    const body = bytes.subarray(o + 512, o + 512 + size);
    o += 512 + Math.ceil(size / 512) * 512;
    if (o > bytes.length + 511) throw new ConvertError('This tar file is cut short.');
    if (type === 'L') { longName = str(body); continue; }
    if (type === 'x') { const m = /\d+ path=([^\n]*)\n/.exec(dec.decode(body)); if (m) paxPath = m[1]; continue; }
    if (type === 'g') continue;
    name = paxPath || longName || name; longName = paxPath = null;
    if (type === '0' || type === '\0') entries.push({ path: name, data: body.slice(), mtime: new Date(oct(h.subarray(136, 148)) * 1000) });
    else if (type === '5') entries.push({ path: name.replace(/\/?$/, '/'), data: new Uint8Array(0), dir: true });
  }
  return entries;
}

function header(name, size, type, mtime) {
  const h = new Uint8Array(512);
  const put = (s, at, len) => h.set(enc.encode(s).subarray(0, len), at);
  put(name, 0, 100);
  put((type === '5' ? '0000755' : '0000644') + '\0', 100, 8);
  put('0000000\0', 108, 8); put('0000000\0', 116, 8);
  put(size.toString(8).padStart(11, '0') + '\0', 124, 12);
  put(Math.floor((mtime ? mtime.getTime() : Date.now()) / 1000).toString(8).padStart(11, '0') + '\0', 136, 12);
  h.fill(32, 148, 156);
  h[156] = type.charCodeAt(0);
  put('ustar\0', 257, 6); put('00', 263, 2);
  let sum = 0; for (const x of h) sum += x;
  put(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8);
  return h;
}

export function writeTar(entries) {
  const parts = [];
  const add = (name, data, type, mtime) => {
    if (enc.encode(name).length > 100) { // GNU long name record
      const n = enc.encode(name + '\0');
      parts.push(header('././@LongLink', n.length, 'L'), n, new Uint8Array((512 - (n.length % 512)) % 512));
    }
    parts.push(header(name, data.length, type, mtime), data, new Uint8Array((512 - (data.length % 512)) % 512));
  };
  for (const e of entries) e.dir ? add(e.path.replace(/\/?$/, '/'), new Uint8Array(0), '5', e.mtime) : add(e.path, e.data, '0', e.mtime);
  parts.push(new Uint8Array(1024));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

// Never let an archive write outside its own folder.
export function safePath(p) {
  return p.replace(/\\/g, '/').split('/').filter((s) => s && s !== '.' && s !== '..').join('/') + (p.endsWith('/') ? '/' : '');
}
