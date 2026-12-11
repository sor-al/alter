// Builds the release bundle into dist/.
//   dist/alter.js, alter.css, worker.js   stable names (you cache-bust them with ?v=)
//   dist/c-*.js                           lazy chunks, content-hashed
//   dist/vendor/*                         LGPL libraries as separate unminified files + wasm, content-hashed
//   dist/index.html, standalone.css       the plain standalone page (not part of the bundle)
//   dist/bundle.json                      which files make up the embeddable bundle
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { join, relative, resolve, basename } from 'node:path';
import { exportWawoff2, stubNode } from './plugins.mjs';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, 'vendor'), { recursive: true });

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const hash = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 10);

const assets = {};

// 1. LGPL libraries: unminified, one file each, hashed.
const vend = await build({
  entryPoints: { 'occt-import-js': 'src/vendor/occt-import-js.js', libheif: 'src/vendor/libheif.js', lamejs: 'src/vendor/lamejs.js' },
  outdir: join(dist, 'vendor'), entryNames: '[name].[hash]', bundle: true, format: 'esm', platform: 'browser',
  minify: false, legalComments: 'inline', plugins: [stubNode], metafile: true, logLevel: 'warning', absWorkingDir: root,
});
for (const out of Object.keys(vend.metafile.outputs)) {
  const rel = relative(dist, resolve(root, out)).replaceAll('\\', '/');
  assets[basename(out).replace(/\.[A-Z0-9]+\.js$/, '.js')] = rel;
}
// ...and their wasm.
for (const [name, from] of [['occt-import-js.wasm', 'node_modules/occt-import-js/dist/occt-import-js.wasm'], ['libheif.wasm', 'node_modules/libheif-js/libheif-wasm/libheif.wasm']]) {
  const buf = readFileSync(join(root, from));
  const file = `vendor/${name.replace(/\.wasm$/, '')}.${hash(buf)}.wasm`;
  writeFileSync(join(dist, file), buf);
  assets[name] = file;
}

// 2. The app: main script and worker share chunks; heavy libraries split off and load on demand.
await build({
  entryPoints: { alter: 'src/ui/alter.js', worker: 'src/core/worker.js' },
  outdir: dist, entryNames: '[name]', chunkNames: 'c-[name]-[hash]', bundle: true, splitting: true, format: 'esm', platform: 'browser',
  minify: true, target: ['es2022'], plugins: [exportWawoff2, stubNode], legalComments: 'none', logLevel: 'warning', absWorkingDir: root,
  define: { __ALTER_ASSETS__: JSON.stringify(assets), __ALTER_VERSION__: JSON.stringify(pkg.version) },
});
await build({ entryPoints: { alter: 'src/ui/alter.css' }, outdir: dist, minify: true, logLevel: 'warning', absWorkingDir: root });

// 3. The standalone page.
cpSync(join(root, 'public'), dist, { recursive: true });

// Licence texts travel with the bundle: the LGPL libraries are shipped as separate, unmodified files.
mkdirSync(join(dist, 'licenses'), { recursive: true });
const licenses = {
  'occt-import-js-LGPL-2.1.txt': 'node_modules/occt-import-js/dist/license.occt-import-js.txt',
  'opencascade-LGPL-2.1.txt': 'node_modules/occt-import-js/dist/license.occt.txt',
  'libheif-LGPL-3.0.txt': 'node_modules/libheif-js/libheif-wasm/LICENSE',
  'lamejs-LGPL-3.0.txt': 'node_modules/@breezystack/lamejs/LICENSE',
  'wawoff2-MIT.txt': 'node_modules/wawoff2/LICENSE',
  'ag-psd-MIT.txt': 'node_modules/ag-psd/LICENSE',
  'fflate-MIT.txt': 'node_modules/fflate/LICENSE',
  'utif-MIT.txt': 'node_modules/utif/LICENSE',
  'pako-MIT.txt': 'node_modules/pako/LICENSE',
  'pdfjs-Apache-2.0.txt': 'node_modules/pdfjs-dist/LICENSE',
  'dxf-parser-MIT.txt': 'node_modules/dxf-parser/LICENSE',
  'yaml-ISC.txt': 'node_modules/yaml/LICENSE',
  'smol-toml-BSD-3-Clause.txt': 'node_modules/smol-toml/LICENSE',
  'THIRD_PARTY_LICENSES.md': 'THIRD_PARTY_LICENSES.md',
  'ALTER-LICENSE-MIT.txt': 'LICENSE',
};
for (const [name, from] of Object.entries(licenses)) cpSync(join(root, from), join(dist, 'licenses', name));

// 4. What a host site copies.
const all = [];
const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? walk(p) : all.push(relative(dist, p).replaceAll('\\', '/')); } };
walk(dist);
const standalone = new Set(readdirSync(join(root, 'public')));
const files = all.filter((f) => !standalone.has(f)).sort();
const sizes = Object.fromEntries(files.map((f) => [f, statSync(join(dist, f)).size]));
writeFileSync(join(dist, 'bundle.json'), JSON.stringify({ name: 'alter', version: pkg.version, entry: 'alter.js', style: 'alter.css', files, sizes }, null, 2) + '\n');

const big = Object.entries(sizes).filter(([, s]) => s > 25 * 2 ** 20);
const mb = (n) => (n / 2 ** 20).toFixed(2) + ' MB';
console.log(`Built ${files.length} files, ${mb(Object.values(sizes).reduce((a, b) => a + b, 0))}`);
console.log('First load:', ['alter.js', 'alter.css', 'worker.js'].map((f) => `${f} ${(sizes[f] / 1024).toFixed(1)} KB`).join(', '));
if (big.length) { console.error('Files over 25 MiB (Cloudflare Pages limit):', big); process.exit(1); }
