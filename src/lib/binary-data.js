// MessagePack and CBOR: compact binary forms of JSON. Written from the specifications.
import { ConvertError } from '../core/errors.js';

const td = new TextDecoder(), te = new TextEncoder();
const big = (n) => (Number.isSafeInteger(Number(n)) ? Number(n) : n.toString());

export function readMsgpack(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let p = 0;
  const need = (n) => { if (p + n > b.length) throw new ConvertError('This MessagePack file is cut short.'); };
  const str = (n) => { need(n); const s = td.decode(b.subarray(p, p + n)); p += n; return s; };
  const arr = (n) => Array.from({ length: n }, one);
  const map = (n) => { const o = {}; for (let i = 0; i < n; i++) { const k = one(); o[typeof k === 'object' ? JSON.stringify(k) : String(k)] = one(); } return o; };
  const bin = (n) => { need(n); const a = Array.from(b.subarray(p, p + n)); p += n; return a; };
  function one() {
    need(1);
    const t = b[p++];
    if (t < 0x80) return t;
    if (t >= 0xe0) return t - 256;
    if (t >= 0xa0 && t < 0xc0) return str(t & 31);
    if (t >= 0x90 && t < 0xa0) return arr(t & 15);
    if (t >= 0x80 && t < 0x90) return map(t & 15);
    const take = (n, f) => { need(n); const r = f(p); p += n; return r; };
    switch (t) {
      case 0xc0: return null; case 0xc2: return false; case 0xc3: return true;
      case 0xc4: return bin(take(1, (o) => v.getUint8(o))); case 0xc5: return bin(take(2, (o) => v.getUint16(o)));  case 0xc6: return bin(take(4, (o) => v.getUint32(o)));
      case 0xca: return take(4, (o) => v.getFloat32(o)); case 0xcb: return take(8, (o) => v.getFloat64(o));
      case 0xcc: return take(1, (o) => v.getUint8(o)); case 0xcd: return take(2, (o) => v.getUint16(o)); case 0xce: return take(4, (o) => v.getUint32(o)); case 0xcf: return take(8, (o) => big(v.getBigUint64(o)));
      case 0xd0: return take(1, (o) => v.getInt8(o)); case 0xd1: return take(2, (o) => v.getInt16(o)); case 0xd2: return take(4, (o) => v.getInt32(o)); case 0xd3: return take(8, (o) => big(v.getBigInt64(o)));
      case 0xd9: return str(take(1, (o) => v.getUint8(o))); case 0xda: return str(take(2, (o) => v.getUint16(o))); case 0xdb: return str(take(4, (o) => v.getUint32(o)));
      case 0xdc: return arr(take(2, (o) => v.getUint16(o))); case 0xdd: return arr(take(4, (o) => v.getUint32(o)));
      case 0xde: return map(take(2, (o) => v.getUint16(o))); case 0xdf: return map(take(4, (o) => v.getUint32(o)));
      default: throw new ConvertError('This MessagePack file uses an extension type Alter does not read.');
    }
  }
  const value = one();
  return value;
}

export function writeMsgpack(value) {
  const out = [];
  const u = (...bytes) => out.push(...bytes);
  const n16 = (x) => [x >> 8, x & 255], n32 = (x) => [(x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255];
  function one(x) {
    if (x === null || x === undefined) return u(0xc0);
    if (x === true) return u(0xc3); if (x === false) return u(0xc2);
    if (typeof x === 'number') {
      if (Number.isInteger(x) && Math.abs(x) < 2 ** 31) {
        if (x >= 0 && x < 128) return u(x); if (x < 0 && x >= -32) return u(256 + x);
        if (x >= 0) return x < 256 ? u(0xcc, x) : x < 65536 ? u(0xcd, ...n16(x)) : u(0xce, ...n32(x));
        return x >= -128 ? u(0xd0, 256 + x) : x >= -32768 ? u(0xd1, ...n16(65536 + x)) : u(0xd2, ...n32(x >>> 0));
      }
      const f = new DataView(new ArrayBuffer(8)); f.setFloat64(0, x); return u(0xcb, ...new Uint8Array(f.buffer));
    }
    if (typeof x === 'string') {
      const s = te.encode(x), n = s.length;
      if (n < 32) u(0xa0 | n); else if (n < 256) u(0xd9, n); else if (n < 65536) u(0xda, ...n16(n)); else u(0xdb, ...n32(n));
      for (const c of s) out.push(c); return;
    }
    if (Array.isArray(x)) { const n = x.length; if (n < 16) u(0x90 | n); else if (n < 65536) u(0xdc, ...n16(n)); else u(0xdd, ...n32(n)); x.forEach(one); return; }
    const keys = Object.keys(x), n = keys.length;
    if (n < 16) u(0x80 | n); else if (n < 65536) u(0xde, ...n16(n)); else u(0xdf, ...n32(n));
    for (const k of keys) { one(k); one(x[k]); }
  }
  one(value);
  return Uint8Array.from(out);
}

export function readCbor(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let p = 0;
  const need = (n) => { if (p + n > b.length) throw new ConvertError('This CBOR file is cut short.'); };
  function head() {
    need(1);
    const t = b[p++], major = t >> 5, ai = t & 31;
    let n;
    if (ai < 24) n = ai;
    else if (ai === 24) { need(1); n = v.getUint8(p); p += 1; }
    else if (ai === 25) { need(2); n = v.getUint16(p); p += 2; }
    else if (ai === 26) { need(4); n = v.getUint32(p); p += 4; }
    else if (ai === 27) { need(8); n = big(v.getBigUint64(p)); p += 8; }
    else if (ai === 31) n = -1;
    else throw new ConvertError('This CBOR file is not valid.');
    return { major, n, ai };
  }
  function half(h) { const e = (h >> 10) & 31, f = h & 1023, s = h & 0x8000 ? -1 : 1; return e === 0 ? s * 2 ** -14 * (f / 1024) : e === 31 ? (f ? NaN : s * Infinity) : s * 2 ** (e - 15) * (1 + f / 1024); }
  function one() {
    const { major, n, ai } = head();
    switch (major) {
      case 0: return n;
      case 1: return typeof n === 'string' ? '-' + (BigInt(n) + 1n) : -1 - n;
      case 2: { need(n); const a = Array.from(b.subarray(p, p + n)); p += n; return a; }
      case 3: { if (n < 0) { let s = ''; while (b[p] !== 0xff) s += one(); p++; return s; } need(n); const s = td.decode(b.subarray(p, p + n)); p += n; return s; }
      case 4: { const a = []; if (n < 0) { while (b[p] !== 0xff) a.push(one()); p++; } else for (let i = 0; i < n; i++) a.push(one()); return a; }
      case 5: { const o = {}; const kv = () => { const k = one(); o[typeof k === 'object' ? JSON.stringify(k) : String(k)] = one(); }; if (n < 0) { while (b[p] !== 0xff) kv(); p++; } else for (let i = 0; i < n; i++) kv(); return o; }
      case 6: return one();
      default:
        if (ai === 20) return false; if (ai === 21) return true; if (ai === 22 || ai === 23) return null;
        if (ai === 25) return half(n);
        if (ai === 26) { const f = new DataView(new ArrayBuffer(4)); f.setUint32(0, n); return f.getFloat32(0); }
        if (ai === 27) { p -= 8; need(8); const r = v.getFloat64(p); p += 8; return r; }
        return null;
    }
  }
  return one();
}

export function writeCbor(value) {
  const out = [];
  const head = (major, n) => {
    const m = major << 5;
    if (n < 24) out.push(m | n);
    else if (n < 256) out.push(m | 24, n);
    else if (n < 65536) out.push(m | 25, n >> 8, n & 255);
    else if (n < 2 ** 32) out.push(m | 26, (n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
    else { out.push(m | 27); const d = new DataView(new ArrayBuffer(8)); d.setBigUint64(0, BigInt(n)); out.push(...new Uint8Array(d.buffer)); }
  };
  function one(x) {
    if (x === null || x === undefined) return out.push(0xf6);
    if (x === true) return out.push(0xf5); if (x === false) return out.push(0xf4);
    if (typeof x === 'number') {
      if (Number.isSafeInteger(x)) return x >= 0 ? head(0, x) : head(1, -1 - x);
      out.push(0xfb); const d = new DataView(new ArrayBuffer(8)); d.setFloat64(0, x); return out.push(...new Uint8Array(d.buffer));
    }
    if (typeof x === 'string') { const s = te.encode(x); head(3, s.length); for (const c of s) out.push(c); return; }
    if (Array.isArray(x)) { head(4, x.length); x.forEach(one); return; }
    const keys = Object.keys(x); head(5, keys.length);
    for (const k of keys) { one(k); one(x[k]); }
  }
  one(value);
  return Uint8Array.from(out);
}
