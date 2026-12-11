// Runs real conversions in Node, with the same pipeline the browser worker uses.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRegistry } from '../../src/core/registry.js';
import { runPipeline } from '../../src/core/pipeline.js';
import formats from '../../src/formats/index.js';

export const registry = createRegistry(formats);
const root = join(import.meta.dirname, '..', '..');
export const sample = (name) => new Uint8Array(readFileSync(join(root, 'test', 'samples', name)));

const WASM = { 'occt-import-js.wasm': 'node_modules/occt-import-js/dist/occt-import-js.wasm', 'libheif.wasm': 'node_modules/libheif-js/libheif-wasm/libheif.wasm' };
const VENDOR = {
  'occt-import-js.js': () => import('occt-import-js'),
  'libheif.js': () => import('libheif-js/libheif-wasm/libheif.js'),
  'lamejs.js': () => import('@breezystack/lamejs'),
};
const makeCtx = (base) => ({ ...base, vendor: (n) => VENDOR[n](), readAsset: (n) => new Uint8Array(readFileSync(join(root, WASM[n]))) });

export async function decode(file, options = {}) {
  const found = registry.detect(file);
  const from = found.format;
  return from.decode.run(sample(file), makeCtx({ options, filename: file, progress() {}, stage() {} }));
}

export async function convert(file, toId, options = {}) {
  const found = registry.detect(file).format;
  const path = registry.pair(found.id, toId);
  if (!path) throw new Error(`no path ${found.id} -> ${toId}`);
  const from = { ...found, decode: path.decode }, to = { ...path.to, encode: path.encode };
  const progress = [];
  const out = await runPipeline({ from, to, bytes: sample(file), options, filename: file, makeCtx, onProgress: (v) => progress.push(v) });
  out.progress = progress;
  return out;
}

// Run a conversion from bytes we already produced (for round trips).
export async function convertBytes(bytes, name, toId, options = {}) {
  const found = registry.detect(name).format, path = registry.pair(found.id, toId);
  const from = { ...found, decode: path.decode }, to = { ...path.to, encode: path.encode };
  return runPipeline({ from, to, bytes, options, filename: name, makeCtx, onProgress() {} });
}

export function bounds(model) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const m of model.meshes) for (let i = 0; i < m.positions.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], m.positions[i + a]); hi[a] = Math.max(hi[a], m.positions[i + a]); }
  return { lo, hi, size: hi.map((h, i) => +(h - lo[i]).toFixed(4)) };
}
export function volume(model) {
  let v = 0;
  for (const m of model.meshes) {
    const p = m.positions, ix = m.indices || Uint32Array.from({ length: p.length / 3 }, (_, i) => i);
    for (let t = 0; t < ix.length; t += 3) {
      const [a, b, c] = [ix[t], ix[t + 1], ix[t + 2]].map((i) => [p[3 * i], p[3 * i + 1], p[3 * i + 2]]);
      v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    }
  }
  return Math.abs(v);
}
