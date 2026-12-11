// Browser environment for converters: where wasm and vendored libraries live.
// The build replaces __ALTER_ASSETS__ with { "occt-import-js.wasm": "vendor/occt-import-js.<hash>.wasm", ... }.
/* global __ALTER_ASSETS__ */
const ASSETS = typeof __ALTER_ASSETS__ !== 'undefined' ? __ALTER_ASSETS__ : {};
const BASE = new URL('./', import.meta.url).href;

export function assetUrl(name) {
  const path = ASSETS[name];
  if (!path) throw new Error(`Alter build is missing "${name}".`);
  return new URL(path, BASE).href;
}

// LGPL libraries are shipped as separate, unmodified files and loaded by URL.
export function vendor(name) {
  return import(/* @vite-ignore */ assetUrl(name));
}

export function makeBrowserCtx(base) {
  return { ...base, asset: assetUrl, vendor };
}
