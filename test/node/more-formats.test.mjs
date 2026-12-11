import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decode, convert, registry } from './helpers.mjs';

const px = (img, x, y) => [...img.data.slice((y * img.width + x) * 4, (y * img.width + x) * 4 + 4)];
const near = (a, b, t = 3) => a.every((v, i) => Math.abs(v - b[i]) <= t);
const out = join(import.meta.dirname, '..', '..', 'node_modules', '.cache', 'alter-out');
mkdirSync(out, { recursive: true });

// ---- images: files written by Pillow, pixels checked against what was drawn ----
for (const file of ['picture-raw.tga', 'picture-rle.tga']) {
  test(`${file} (written by Pillow) decodes`, async () => {
    const img = await decode(file);
    assert.equal(img.width, 64); assert.equal(img.height, 48);
    assert.ok(near(px(img, 10, 10), [255, 0, 0, 255]), 'red ' + px(img, 10, 10));
    assert.ok(near(px(img, 47, 33), [0, 200, 0, 255]), 'green ' + px(img, 47, 33));
    assert.equal(px(img, 5, 44)[3], 128);
  });
}
test('PPM, PGM and PBM (written by Pillow) decode', async () => {
  const ppm = await decode('picture.ppm');
  assert.ok(near(px(ppm, 10, 10), [255, 0, 0, 255]) && near(px(ppm, 47, 33), [0, 200, 0, 255]));
  const pgm = await decode('picture-grey.pgm');
  assert.ok(px(pgm, 10, 10)[0] > 50 && px(pgm, 10, 10)[0] < 100, 'grey of red ' + px(pgm, 10, 10));
  const pbm = await decode('picture-bw.pbm');
  assert.equal(pbm.width, 64);
  assert.deepEqual(px(pbm, 60, 2).slice(0, 3), [255, 255, 255]);   // background is white
});
test('QOI and TGA and PPM writers: round trip keeps every pixel', async () => {
  const img = await decode('picture-raw.tga');
  for (const id of ['qoi', 'tga']) {
    const file = id === 'qoi' ? 'picture.qoi' : 'picture-out.tga';
    const { bytes } = await registry.get(id).encode.run(img, { options: {} });
    writeFileSync(join(out, file), bytes);
    const back = await decodeBytes(bytes, id);
    assert.deepEqual([...back.data], [...img.data], id);
  }
  const { bytes } = await convert('picture-rle.tga', 'pnm');
  writeFileSync(join(out, 'picture-out.ppm'), bytes);
  assert.equal(new TextDecoder().decode(bytes.slice(0, 2)), 'P6');
  assert.ok(near(px(await decodeBytes(bytes, 'pnm'), 5, 44).slice(0, 3), [127, 127, 255], 2)); // 50% blue over white
});
test('QOI handles a noisy picture too', async () => {
  const w = 37, h = 29, data = new Uint8ClampedArray(w * h * 4);
  let s = 12345; for (let i = 0; i < data.length; i++) { s = (s * 1103515245 + 12345) >>> 0; data[i] = s >> 24; }
  const enc = registry.get('qoi').encode.run({ width: w, height: h, data }, {});
  const { bytes } = await enc; const back = await decodeBytes(bytes, 'qoi');
  assert.deepEqual([...back.data], [...data]);
});

// ---- 3D ----
test('OFF cube: 8 vertices, squares become 12 triangles, STL has 12', async () => {
  const m = await decode('box.off');
  assert.equal(m.meshes[0].positions.length / 3, 8); assert.equal(m.meshes[0].indices.length / 3, 12);
  const { bytes } = await convert('box.off', 'stl');
  assert.equal(new DataView(bytes.buffer, bytes.byteOffset).getUint32(80, true), 12);
  const back = await convert('box.stl', 'off');
  assert.match(new TextDecoder().decode(back.bytes), /^OFF\n8 12 0\n/);
  writeFileSync(join(out, 'box-out.off'), back.bytes);
});

// ---- data ----
test('JSON Lines to JSON and back', async () => {
  const { bytes } = await convert('events.jsonl', 'json');
  const list = JSON.parse(new TextDecoder().decode(bytes));
  assert.equal(list.length, 2); assert.deepEqual(list[0].tags, ['a', 'b']);
  const back = await convert('people.json', 'ndjson');
  assert.equal(new TextDecoder().decode(back.bytes).trim().split(String.fromCharCode(10)).length, JSON.parse(readFileSync(join(import.meta.dirname, '..', 'samples', 'people.json'), 'utf8')).length);
});

// ---- audio ----
test('AIFF (written by libsndfile) decodes; our AIFF writer reads back', async () => {
  const a = await decode('tone.aiff');
  assert.equal(a.sampleRate, 44100); assert.equal(a.channels.length, 2); assert.equal(a.channels[0].length, 4410);
  const peak = Math.max(...a.channels[0]); assert.ok(Math.abs(peak - 0.5) < 0.01, 'peak ' + peak);
  assert.ok(Math.abs(Math.max(...a.channels[1]) - 0.25) < 0.01);
  const { bytes } = await registry.get('aiff').encode.run(a, { options: { bits: '24' } });
  writeFileSync(join(out, 'tone-out.aiff'), bytes);
  const back = await decodeBytes(bytes, 'aiff');
  assert.equal(back.sampleRate, 44100); assert.ok(Math.abs(Math.max(...back.channels[0]) - peak) < 0.001);
  const wav = await convert('tone.aiff', 'wav');
  assert.equal(new TextDecoder().decode(wav.bytes.slice(0, 4)), 'RIFF');
});

async function decodeBytes(bytes, id) {
  return registry.get(id).decode.run(bytes, { options: {}, filename: 'x.' + registry.get(id).exts[0], progress() {}, stage() {} });
}

// ---- documents ----
const blocksOf = (doc) => doc.blocks.map((b) => `${b.type}${b.level ?? ''}${b.ordered ? '#' : ''}:${(b.runs || []).map((r) => (r.b ? '*' : '') + (r.i ? '_' : '') + r.t).join('|')}`);

test('DOCX (written by python-docx): headings, bold, italic, lists, table, page break', async () => {
  const d = blocksOf(await decode('notes.docx'));
  assert.deepEqual(d.slice(0, 2), ['h1:Garden notes', 'p:The |*quick| brown |_fox| jumps over the lazy dog.']);
  assert.ok(d.includes('h2:Shopping'));
  assert.ok(d.includes('li:apples') && d.includes('li:pears'));
  assert.ok(d.includes('li#:first') && d.includes('li#:second'));
  assert.ok(d.includes('p:Name | Qty') && d.includes('p:Seeds | 12'));
  assert.ok(d.includes('pb:'));
  assert.ok(d.at(-1).includes('café — “quoted”'));
});
test('PDF (written by reportlab): text, heading, bullets, page break', async () => {
  const d = blocksOf(await decode('report.pdf'));
  assert.equal(d[0], 'h1:Quarterly report');
  assert.equal(d[1], 'p:This is the first line of a paragraph about the garden, and it continues on a second line.');
  assert.deepEqual(d.slice(2, 5), ['li:apples', 'li:pears', 'pb:']);
  assert.equal(d[5], 'p:Page two text.');
});
test('Markdown and HTML and text read into the same document shape', async () => {
  const md = blocksOf(await decode('sample-readme.md'));
  assert.deepEqual(md.slice(0, 5), ['h1:Garden', 'p:The |*quick| brown |_fox| jumps. Second line of the same paragraph.', 'li:apples', 'li:pears', 'li#:first']);
  assert.ok(md.includes('p:A link and code.'));
  const html = blocksOf(await decode('page.html'));
  assert.deepEqual(html, ['h1:Garden', 'p:The |*quick| brown |_fox| & friends jump.\nNew line.', 'li:apples', 'li:pears', 'li#:first', 'li#:second']);
  const txt = blocksOf(await decode('letter.txt'));
  assert.deepEqual(txt, ['p:Dear gardener,', 'p:The seeds arrived.\nThey look fine.', 'p:Best wishes']);
});
test('document round trips: every writer output reads back to the same words', async () => {
  const src = await decode('notes.docx');
  const words = (doc) => doc.blocks.flatMap((b) => (b.runs || []).map((r) => r.t)).join(' ').replace(/\s+/g, ' ');
  for (const id of ['docx', 'md', 'html', 'txt', 'pdf']) {
    const { bytes } = await registry.get(id).encode.run(src, { options: {}, filename: 'notes.docx', progress() {}, stage() {} });
    writeFileSync(join(out, 'notes-out.' + registry.get(id).exts[0]), bytes);
    const back = await registry.get(id).decode.run(bytes, { options: {}, filename: 'x', progress() {}, stage() {} });
    const b = words(back).replace(/[|*_]/g, '').split(' ').filter(Boolean);
    for (const w of ['quick', 'brown', 'Shopping', 'apples', 'second', 'Seeds']) assert.ok(b.includes(w), `${id} lost "${w}"`);
    if (id !== 'txt') assert.ok(b.some((w) => w.includes('café')) || id === 'pdf', `${id} lost café`);
  }
});
test('image to PDF writes a PDF with the picture', async () => {
  const { bytes } = await convert('picture-raw.tga', 'pdf');
  writeFileSync(join(out, 'picture-out.pdf'), bytes);
  assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), '%PDF-');
});
test('a PDF that has no text says so', async () => {
  const { bytes } = await convert('picture-raw.tga', 'pdf');
  await assert.rejects(() => registry.get('pdf').decode.run(bytes, { options: {}, filename: 'x.pdf', progress() {}, stage() {} }), /no text/);
});
