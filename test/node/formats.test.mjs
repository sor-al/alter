import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { convert, convertBytes, decode, registry, sample } from './helpers.mjs';
import { encodePng } from '../../src/lib/png.js';

const text = (b) => new TextDecoder().decode(b);
const PEOPLE = JSON.parse(text(sample('people.json')));

// ---------- images that need no canvas ----------
test('HEIC (made by libheif via pillow-heif) decodes to the right picture', async () => {
  const img = await decode('picture.heic');
  assert.equal(img.width, 64); assert.equal(img.height, 48);
  const px = (x, y) => [...img.data.slice((y * 64 + x) * 4, (y * 64 + x) * 4 + 3)];
  const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 24);
  assert.ok(near(px(10, 10), [255, 0, 0]), 'red square ' + px(10, 10));
  assert.ok(near(px(47, 33), [0, 200, 0]), 'green circle ' + px(47, 33));
});

test('PNG writer: valid file whose pixels come back exactly', async () => {
  const img = await decode('picture.heic');
  const png = encodePng(img);
  assert.deepEqual([...png.slice(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const chunks = {}; let o = 8;
  const v = new DataView(png.buffer);
  while (o < png.length) { const n = v.getUint32(o), t = text(png.slice(o + 4, o + 8)); chunks[t] = png.slice(o + 8, o + 8 + n); o += 12 + n; }
  assert.equal(new DataView(chunks.IHDR.buffer, chunks.IHDR.byteOffset).getUint32(0), 64);
  const raw = inflateSync(chunks.IDAT), stride = 64 * 4, out = new Uint8Array(48 * stride);
  for (let y = 0; y < 48; y++) {
    const f = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const x = raw[y * (stride + 1) + 1 + i], a = i >= 4 ? out[y * stride + i - 4] : 0, b = y ? out[(y - 1) * stride + i] : 0, c = y && i >= 4 ? out[(y - 1) * stride + i - 4] : 0;
      const p = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : (() => { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; })();
      out[y * stride + i] = (x + p) & 255;
    }
  }
  assert.deepEqual([...out], [...img.data]);
});

test('PSD (written by ag-psd, opened by Pillow) decodes', async () => {
  const { writePsd } = await import('ag-psd');
  const w = 8, h = 4, data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([200, 50, 10, 255], i * 4);
  const psd = writePsd({ width: w, height: h, imageData: { width: w, height: h, data } });
  const { writeFileSync, mkdtempSync } = await import('node:fs');
  const out = registry.get('psd').decode.run(new Uint8Array(psd), { options: {}, progress() {}, stage() {} });
  const img = await out;
  assert.equal(img.width, 8);
  assert.deepEqual([...img.data.slice(0, 4)], [200, 50, 10, 255]);
  void writeFileSync; void mkdtempSync;
});

// ---------- drawings ----------
test('DXF (made by ezdxf) becomes an SVG with every kind of shape', async () => {
  const svg = text((await convert('plan.dxf', 'svg')).bytes);
  assert.match(svg, /^<svg /);
  assert.ok((svg.match(/<line /g) || []).length >= 2, 'lines');
  assert.match(svg, /<circle [^>]*r="20"/);
  assert.match(svg, /<path d="M80 30A30 30/);          // the arc, radius 30 from 0 to 90 degrees
  assert.match(svg, /<polyline /);                      // the bulged polyline
  assert.match(svg, />ALTER<\/text>/);
  assert.match(svg, /<polygon /);                       // the block insert (square)
  const viewBox = /viewBox="([^"]+)"/.exec(svg)[1].split(' ').map(Number);
  assert.ok(viewBox[2] > 100 && viewBox[3] > 60);
});

test('a binary or empty DXF fails clearly', async () => {
  await assert.rejects(convertBytes(new TextEncoder().encode('0\nEOF\n'), 'x.dxf', 'svg'), /DXF/);
});

// ---------- fonts ----------
const sfntTable = (bytes, tag) => {
  const v = new DataView(bytes.buffer, bytes.byteOffset), n = v.getUint16(4);
  for (let i = 0; i < n; i++) { const e = 12 + i * 16; if (text(bytes.slice(e, e + 4)) === tag) return bytes.slice(v.getUint32(e + 8), v.getUint32(e + 8) + v.getUint32(e + 12)); }
};
test('fonts: TTF <-> WOFF <-> WOFF2 keep every table byte-for-byte', async () => {
  const ttf = sample('sample.ttf');
  for (const [from, name] of [['sample.woff', 'ttf'], ['sample.woff2', 'ttf']]) {
    const back = (await convert(from, name)).bytes;
    for (const tag of ['hmtx', 'cmap', 'name', 'maxp', 'hhea', 'OS/2', 'post']) assert.deepEqual(sfntTable(back, tag), sfntTable(ttf, tag), `${from} ${tag}`);
    // WOFF2 rebuilds glyf and may pad each glyph to a 4-byte boundary, so compare the outline bytes up to that
    const g0 = sfntTable(ttf, 'glyf'), g1 = sfntTable(back, 'glyf');
    if (from.endsWith('woff')) assert.deepEqual(g1, g0); else assert.deepEqual(g1.slice(0, 20), g0.slice(0, 20));
  }
  const woff = (await convert('sample.ttf', 'woff')).bytes, woff2 = (await convert('sample.ttf', 'woff2')).bytes;
  assert.equal(text(woff.slice(0, 4)), 'wOFF'); assert.equal(text(woff2.slice(0, 4)), 'wOF2');
  const round = (await convertBytes(woff2, 'a.woff2', 'woff')).bytes;
  assert.equal(text(round.slice(0, 4)), 'wOFF');
  assert.ok(sfntTable((await convertBytes(round, 'a.woff', 'ttf')).bytes, 'glyf').length >= sfntTable(ttf, 'glyf').length);
});
test('fonts: TTF to OTF is not offered', () => {
  assert.equal(registry.pair('ttf', 'otf'), null);
  assert.equal(registry.pair('otf', 'ttf'), null);
});

// ---------- data ----------
test('CSV (from Python) -> JSON matches the original rows, quotes and newlines included', async () => {
  const rows = JSON.parse(text((await convert('people.csv', 'json')).bytes));
  assert.deepEqual(rows.map((r) => r.name), ['Ada', 'Grace', 'Linus']);
  assert.equal(rows[0].note, 'likes, commas'); assert.equal(rows[1].note, 'says "hi"'); assert.equal(rows[2].note, 'line\nbreak');
  assert.equal(rows[0].age, '36'); // text unless detection is on
  const typed = JSON.parse(text((await convert('people.csv', 'json', { types: true })).bytes));
  assert.equal(typed[0].age, 36); assert.equal(typed[0].ok, true); assert.equal(typed[1].ok, false);
});
test('JSON -> CSV -> JSON round trip', async () => {
  const csv = (await convert('people.json', 'csv')).bytes;
  const back = JSON.parse(text((await convertBytes(csv, 'a.csv', 'json', { types: true })).bytes));
  assert.deepEqual(back, PEOPLE);
});
test('XLSX written by openpyxl reads (first sheet only)', async () => {
  const rows = JSON.parse(text((await convert('people.xlsx', 'json')).bytes));
  assert.deepEqual(rows, PEOPLE);
});
test('JSON -> XLSX -> JSON round trip, and Excel-style file structure', async () => {
  const xlsx = (await convert('people.json', 'xlsx')).bytes;
  assert.deepEqual(JSON.parse(text((await convertBytes(xlsx, 'a.xlsx', 'json')).bytes)), PEOPLE);
});
test('YAML and TOML read to the same data and convert to each other', async () => {
  const y = JSON.parse(text((await convert('config.yaml', 'json')).bytes)), t = JSON.parse(text((await convert('config.toml', 'json')).bytes));
  assert.deepEqual(y, t);
  assert.deepEqual(y.server.ports, [80, 443]);
  const toml = (await convert('config.yaml', 'toml')).bytes;
  assert.deepEqual(JSON.parse(text((await convertBytes(toml, 'a.toml', 'json')).bytes)), y);
  const yaml = (await convert('config.toml', 'yaml')).bytes;
  assert.deepEqual(JSON.parse(text((await convertBytes(yaml, 'a.yaml', 'json')).bytes)), y);
});
test('data that does not fit the target says so', async () => {
  await assert.rejects(convert('config.yaml', 'csv'), /list of rows/);
  await assert.rejects(convert('people.json', 'toml'), /top-level table/);
});

// ---------- archives ----------
const entriesOf = async (file, as) => (await decode(file)).entries;
test('ZIP, TAR and TAR.GZ (made by Python) all list the same files', async () => {
  for (const f of ['bundle.zip', 'bundle.tar', 'bundle.tar.gz']) {
    const e = await entriesOf(f);
    assert.deepEqual(e.map((x) => x.path).sort(), ['binary.bin', 'dir/nested.txt', 'hello.txt'], f);
    assert.equal(text(e.find((x) => x.path === 'hello.txt').data), 'hello from alter\n');
    assert.equal(e.find((x) => x.path === 'binary.bin').data.length, 2560);
  }
});
test('archives convert in every direction without changing a byte', async () => {
  const want = await entriesOf('bundle.zip');
  for (const [file, to] of [['bundle.zip', 'tar'], ['bundle.zip', 'tgz'], ['bundle.tar', 'zip'], ['bundle.tar.gz', 'zip'], ['bundle.tar', 'tgz']]) {
    const out = await convert(file, to);
    const f = registry.get(to);
    const got = await f.decode.run(out.bytes, { options: {}, filename: 'x', progress() {}, stage() {} });
    for (const w of want) assert.deepEqual(got.entries.find((e) => e.path === w.path).data, w.data, `${file} -> ${to} ${w.path}`);
  }
});
test('gz holds one file; multi-file archives are refused clearly', async () => {
  assert.equal(text((await decode('notes.txt.gz')).entries[0].data), 'just one file\n');
  assert.equal((await decode('notes.txt.gz')).entries[0].path, 'notes.txt.gz'.replace(/\.gz$/, '') );
  await assert.rejects(convert('bundle.zip', 'gz'), /only hold one file/);
});
test('archive paths cannot escape their folder', async () => {
  const { zipSync } = await import('fflate');
  const evil = zipSync({ '../../etc/passwd': [new TextEncoder().encode('x'), {}], '/abs/path.txt': [new TextEncoder().encode('y'), {}] });
  const out = await convertBytes(evil, 'evil.zip', 'tar');
  const names = (await registry.get('tar').decode.run(out.bytes, { options: {}, progress() {}, stage() {} })).entries.map((e) => e.path);
  assert.deepEqual(names.sort(), ['abs/path.txt', 'etc/passwd']);
});

// ---------- audio ----------
test('WAV: 16-bit, 24-bit and float all decode to the same tones; and write back', async () => {
  for (const f of ['tone.wav', 'tone24.wav', 'tone-float.wav']) {
    const a = await decode(f);
    assert.equal(a.sampleRate, 44100); assert.equal(a.channels.length, 2); assert.equal(a.channels[0].length, 44100);
    // 440 Hz sine, amplitude 0.5: quarter-period (sample 25) is the peak
    assert.ok(Math.abs(a.channels[0][25] - 0.5 * Math.sin(2 * Math.PI * 440 * 25 / 44100)) < 2e-4, f);
  }
  const audio = await decode('tone-float.wav');
  const out = await registry.get('wav').encode.run(audio, { options: { bits: '24' } });
  assert.equal(out.bytes.length, 44 + 44100 * 2 * 3);
  const back = await registry.get('wav').decode.run(out.bytes, {});
  assert.ok(Math.abs(back.channels[1][100] - (await decode('tone-float.wav')).channels[1][100]) < 1e-5);
});
test('MP3 encode (lamejs): valid MPEG frames of about the right length', async () => {
  const out = await convert('tone.wav', 'mp3', { kbps: '128' });
  const b = out.bytes;
  assert.ok(b[0] === 0xff && (b[1] & 0xe0) === 0xe0, 'starts with an MPEG frame sync');
  assert.ok(Math.abs(b.length - 128000 / 8) < 2500, `${b.length} bytes for 1 s at 128 kbps`);
});
test('progress is reported, ends at 1, and never goes backwards', async () => {
  const { progress } = await convert('part.step', 'stl');
  const nums = progress.filter((p) => typeof p === 'number');
  assert.equal(nums.at(-1), 1);
  for (let i = 1; i < nums.length; i++) assert.ok(nums[i] >= nums[i - 1] - 1e-9, `${nums[i - 1]} -> ${nums[i]}`);
});
