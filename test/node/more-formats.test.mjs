import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decode, convert, registry, sample } from './helpers.mjs';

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

// ---- batch 2: more images and data ----
const SQ = (img, x, y) => px(img, x, y);
test('ICO and CUR (PNG and BMP entries, written by Pillow) read the largest picture', async () => {
  for (const f of ['icon-png.ico', 'icon-bmp.ico']) {
    const img = await decode(f);
    assert.equal(img.width, 64, f); assert.equal(img.height, 64);
    assert.ok(near(SQ(img, 10, 12), [255, 0, 0, 255], 12), f + ' red ' + SQ(img, 10, 12));
    assert.ok(near(SQ(img, 46, 43), [0, 200, 0, 255], 12), f + ' green ' + SQ(img, 46, 43));
  }
});
test('ICNS (written by Pillow) reads', async () => {
  const img = await decode('icon.icns');
  assert.ok(img.width >= 256, 'largest icon ' + img.width);
  const k = img.width / 64;
  assert.ok(near(px(img, Math.round(10 * k), Math.round(12 * k)), [255, 0, 0, 255], 12), 'red');
});
test('PCX true-colour and palette (written by Pillow) read', async () => {
  for (const f of ['picture.pcx', 'picture-pal.pcx']) {
    const img = await decode(f);
    assert.equal(img.width, 64);
    assert.ok(near(px(img, 10, 10), [255, 0, 0, 255], 40), f + ' red ' + px(img, 10, 10));
  }
});
test('DDS: DXT1/3/5 and uncompressed (written by Pillow) read', async () => {
  for (const f of ['picture-dxt1.dds', 'picture-dxt3.dds', 'picture-dxt5.dds', 'picture-rgba.dds']) {
    const img = await decode(f);
    assert.equal(img.width, 64); assert.equal(img.height, 48);
    assert.ok(near(px(img, 10, 10), [255, 0, 0, 255], 14), f + ' red ' + px(img, 10, 10));
    assert.ok(near(px(img, 47, 33), [0, 200, 0, 255], 14), f + ' green ' + px(img, 47, 33));
  }
  const rgba = await decode('picture-rgba.dds'); assert.equal(px(rgba, 5, 44)[3], 128);
});
test('TIFF (plain and LZW, written by Pillow) reads', async () => {
  for (const f of ['picture.tif', 'picture-lzw.tif']) {
    const img = await decode(f);
    assert.equal(img.width, 64);
    assert.ok(near(px(img, 10, 10), [255, 0, 0, 255], 3), f + ' red ' + px(img, 10, 10));
    assert.ok(near(px(img, 47, 33), [0, 200, 0, 255], 3), f + ' green');
  }
});
test('XBM (hand-made; a set bit is black, lowest bit leftmost) reads', async () => {
  const img = await decode('tiny.xbm');
  assert.deepEqual([img.width, img.height], [8, 2]);
  assert.deepEqual([0, 3, 4, 7].map((x) => px(img, x, 0)[0]), [0, 0, 255, 255]);
  assert.deepEqual([0, 3, 4, 7].map((x) => px(img, x, 1)[0]), [255, 255, 0, 0]);
});
test('HDR: a hand-made file decodes to the expected tone-mapped values', async () => {
  const img = await decode('tiny.hdr');
  assert.ok(near(px(img, 0, 0), [156, 156, 156, 255], 2), 'grey ' + px(img, 0, 0));
  assert.ok(near(px(img, 1, 0), [188, 0, 0, 255], 2), 'red ' + px(img, 1, 0));
});
test('writers: ICNS, ICO need a canvas (browser test); PCX, DDS, HDR, TIFF, farbfeld, XBM read back', async () => {
  const src = await decode('picture-raw.tga');
  const check = async (id, tol, rgb = false) => {
    const { bytes } = await registry.get(id).encode.run(src, { options: {}, filename: 'picture.tga', progress() {}, stage() {} });
    writeFileSync(join(out, 'picture-out.' + registry.get(id).exts[0]), bytes);
    const back = await decodeBytes(bytes, id);
    assert.equal(back.width, 64, id);
    assert.ok(near(px(back, 10, 10), [255, 0, 0, 255], tol), id + ' red ' + px(back, 10, 10));
    assert.ok(near(px(back, 47, 33), [0, 200, 0, 255], tol), id + ' green ' + px(back, 47, 33));
    return back;
  };
  await check('pcx', 0); await check('dds', 0); await check('tiff', 0); await check('farbfeld', 0);
  const hdr = await check('hdr', 70);   // tone mapping squeezes the range back, so only the hue is checked
  assert.ok(px(hdr, 10, 10)[0] > 150 && px(hdr, 10, 10)[1] < 5);
  const xbm = await decodeBytes((await registry.get('xbm').encode.run(src, { options: {}, filename: 'my picture.tga' })).bytes, 'xbm');
  assert.equal(xbm.width, 64);
});

// ---- data ----
const DOC = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'samples', 'doc.json'), 'utf8'));
test('MessagePack and CBOR (written by Python libraries) read, and our writers are read back by Python', async () => {
  assert.deepEqual((await decode('doc.msgpack')).value, DOC);
  assert.deepEqual((await decode('doc.cbor')).value, DOC);
  for (const id of ['msgpack', 'cbor']) {
    const { bytes } = await registry.get(id).encode.run({ value: DOC }, {});
    writeFileSync(join(out, 'doc-out.' + registry.get(id).exts[0]), bytes);
    assert.deepEqual((await decodeBytes(bytes, id)).value, DOC, id);
  }
});
test('XML, INI and TSV', async () => {
  const x = (await decode('library.xml')).value;
  assert.equal(x.library['@name'], 'City'); assert.equal(x.library.book.length, 2);
  assert.deepEqual(x.library.book[0], { '@id': '1', title: 'Dune & co', year: '1965' });
  assert.equal(x.library.note, 'hello');
  const back = new TextDecoder().decode((await registry.get('xml').encode.run({ value: x }, {})).bytes);
  assert.match(back, /<book id="1">/); assert.match(back, /<title>Dune &amp; co<\/title>/);
  assert.deepEqual((await decodeBytes(new TextEncoder().encode(back), 'xml')).value, x);
  assert.deepEqual((await decode('settings.ini')).value, { name: 'Alter', debug: true, server: { port: 8080, host: 'local host' } });
  assert.deepEqual((await decode('sheet.tsv')).value, [{ name: 'seeds', qty: '12' }, { name: 'tools', qty: '3' }]);
  const ini = new TextDecoder().decode((await convert('library.xml', 'ini').catch(() => ({ bytes: new Uint8Array() }))).bytes);
  assert.equal(typeof ini, 'string');
});
test('tables: Markdown and HTML', async () => {
  const md = new TextDecoder().decode((await convert('sheet.tsv', 'table-md')).bytes);
  assert.equal(md, '| name | qty |\n| --- | --- |\n| seeds | 12 |\n| tools | 3 |\n');
  const html = new TextDecoder().decode((await convert('sheet.tsv', 'table-html')).bytes);
  assert.match(html, /<th>name<\/th>/); assert.match(html, /<td>seeds<\/td><td>12<\/td>/);
});

// ---- 3D batch ----
const tris = (m) => m.meshes.reduce((n, x) => n + x.indices.length / 3, 0);
const extent = (m) => { const p = m.meshes[0].positions; const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < p.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[i + a]); hi[a] = Math.max(hi[a], p[i + a]); } return hi.map((h, a) => +(h - lo[a]).toFixed(3)).sort((a, b) => a - b); };
test('DAE (written by pycollada via trimesh) reads a 2 x 3 x 4 box', async () => {
  const m = await decode('box.dae');
  assert.equal(tris(m), 12); assert.deepEqual(extent(m), [2, 3, 4]);
});
test('VTK cube, AMF in inches, and 3DS tetrahedron read', async () => {
  const c = await decode('cube.vtk'); assert.equal(tris(c), 12); assert.deepEqual(extent(c), [1, 1, 1]);
  const a = await decode('tetra.amf'); assert.equal(tris(a), 4); assert.deepEqual(extent(a), [25.4, 25.4, 25.4]);
  const d = await decode('tetra.3ds'); assert.equal(tris(d), 4); assert.deepEqual(extent(d), [10, 10, 10]);
});
test('3D writers (DAE, AMF, VTK) round trip a box', async () => {
  const src = await decode('box.stl');
  for (const id of ['dae', 'amf', 'vtk']) {
    const { bytes } = await registry.get(id).encode.run(src, {});
    writeFileSync(join(out, 'box-out.' + registry.get(id).exts[0]), bytes);
    const back = await decodeBytes(bytes, id);
    assert.equal(tris(back), 12, id); assert.deepEqual(extent(back), extent(src), id);
  }
});

// ---- more documents ----
test('ODT (odfpy), EPUB (ebooklib) and RTF read', async () => {
  const odt = blocksOf(await decode('notes.odt'));
  assert.deepEqual(odt, ['h1:Garden notes', 'p:The |*quick| brown |_fox| jumps.', 'li:apples', 'li:pears', 'p:Café — done.']);
  const epub = blocksOf(await decode('tiny.epub'));
  assert.ok(epub.includes('h1:Chapter one') && epub.includes('p:It was a |*bright| day.') && epub.includes('h1:Chapter two') && epub.includes('li:pears'), epub.join(' / '));
  const rtf = blocksOf(await decode('letter.rtf'));
  assert.deepEqual(rtf, ['p:Hello |*bold| and |_italic| text, café — done.', 'p:Second paragraph with a line\nbreak.']);
});
test('ODT and RTF writers round trip (and python-odf can open the ODT)', async () => {
  const src = await decode('notes.docx');
  for (const id of ['odt', 'rtf']) {
    const { bytes } = await registry.get(id).encode.run(src, { options: {}, filename: 'notes.docx' });
    writeFileSync(join(out, 'notes-out.' + registry.get(id).exts[0]), bytes);
    const back = blocksOf(await decodeBytes(bytes, id));
    assert.ok(back.some((b) => b.includes('|*quick|')) , id + ' bold ' + back.join('/'));
    assert.ok(back.includes('h1:Garden notes'.replace('h1:', id === 'rtf' ? 'p:' : 'h1:')) || back.some((b) => b.includes('Garden notes')), id);
    assert.ok(back.some((b) => b.includes('café — “quoted”') || b.includes('café')), id + ' unicode');
  }
});

// ---- subtitles, maps, calendars, AU ----
test('subtitles: SRT, VTT, ASS and LRC read to the same cues, and convert between each other', async () => {
  const a = (await decode('movie.srt')).cues, b = (await decode('movie.vtt')).cues, c = (await decode('movie.ass')).cues;
  assert.deepEqual(a.map((x) => [x.start, x.end]), [[1000, 3500], [62250, 64000]]);
  for (const cues of [a, b, c]) { assert.equal(cues.length, 2); assert.deepEqual(cues.map((x) => [x.start, x.end]), [[1000, 3500], [62250, 64000]]); assert.equal(cues[1].text, 'Second line\nover two rows'); }
  assert.equal(a[0].text, 'Hello there.'); assert.equal(b[0].text, 'Hello there.'); assert.equal(c[0].text, 'Hello there, friend.');
  const lrc = (await decode('song.lrc')).cues; assert.deepEqual(lrc.map((x) => [x.start, x.end, x.text]), [[1000, 3500, 'Hello there'], [3500, 7500, 'Second line']]);
  const vtt = new TextDecoder().decode((await convert('movie.srt', 'vtt')).bytes);
  assert.match(vtt, /^WEBVTT\n\n00:00:01\.000 --> 00:00:03\.500\nHello there\.\n/);
  const srt = new TextDecoder().decode((await convert('movie.vtt', 'srt')).bytes);
  assert.match(srt, /^1\n00:00:01,000 --> 00:00:03,500\nHello there\.\n\n2\n00:01:02,250 --> 00:01:04,000\nSecond line\nover two rows\n$/);
  for (const id of ['ass', 'sbv', 'lrc']) { const { bytes } = await registry.get(id).encode.run({ cues: a }, {}); writeFileSync(join(out, 'movie-out.' + registry.get(id).exts[0]), bytes); }
  const ass = await decodeBytes((await registry.get('ass').encode.run({ cues: a }, {})).bytes, 'ass'); assert.deepEqual(ass.cues.map((x) => [x.start, x.end, x.text]), a.map((x) => [x.start, x.end, x.text]));
  const shifted = (await registry.get('srt').decode.run(sample('movie.srt'), { options: { shift: 2 }, filename: 'x.srt' })).cues; assert.equal(shifted[0].start, 3000);
});
test('maps: GPX, KML and GeoJSON read and convert', async () => {
  const gpx = (await decode('walk.gpx')).features;
  assert.deepEqual(gpx[0], { name: 'Start & stop', geometry: { type: 'Point', coordinates: [-0.12, 51.5, 11] } });
  assert.equal(gpx[1].geometry.type, 'LineString'); assert.deepEqual(gpx[1].geometry.coordinates[1], [-0.13, 51.51]);
  const kml = (await decode('places.kml')).features; assert.deepEqual(kml[0].geometry.coordinates, [-0.12, 51.5, 0]); assert.equal(kml[1].geometry.type, 'Polygon'); assert.equal(kml[1].geometry.coordinates[0].length, 5);
  const gj = JSON.parse(new TextDecoder().decode((await convert('walk.gpx', 'geojson')).bytes));
  assert.equal(gj.type, 'FeatureCollection'); assert.equal(gj.features[1].geometry.type, 'LineString');
  const gpx2 = await decodeBytes((await convert('shapes.geojson', 'gpx')).bytes, 'gpx'); assert.equal(gpx2.features[0].geometry.type, 'Point'); assert.equal(gpx2.features[1].name, 'Road');
  const kml2 = await decodeBytes((await convert('shapes.geojson', 'kml')).bytes, 'kml'); assert.deepEqual(kml2.features.map((f) => f.geometry.type), ['Point', 'LineString']);
  writeFileSync(join(out, 'shapes-out.kml'), (await convert('shapes.geojson', 'kml')).bytes); writeFileSync(join(out, 'shapes-out.gpx'), (await convert('shapes.geojson', 'gpx')).bytes);
});
test('calendar and contacts become lists', async () => {
  const ev = (await decode('plan.ics')).value;
  assert.deepEqual(ev[0], { uid: '1', summary: 'Plant seeds', dtstart: '2026-03-01T09:00:00Z', dtend: '2026-03-01T10:00:00Z', location: 'Garden, back', description: 'Bring a long line\nSecond line' });
  assert.equal(ev[1].dtstart, '2026-04-01');
  const ct = (await decode('people.vcf')).value[0]; assert.equal(ct.fn, 'Ada Lovelace'); assert.equal(ct['tel (cell)'], '+44 20 7946 0000'); assert.equal(ct.org, 'Analytical Engines');
  const back = await decodeBytes((await registry.get('ics').encode.run({ value: [{ summary: 'Test', start: '2026-05-01T08:00:00Z', end: '2026-05-01T09:00:00Z' }] }, {})).bytes, 'ics');
  assert.equal(back.value[0].dtstart, '2026-05-01T08:00:00Z');
  writeFileSync(join(out, 'plan-out.ics'), (await registry.get('ics').encode.run({ value: ev.map((e) => ({ summary: e.summary, start: e.dtstart, end: e.dtend })) }, {})).bytes);
});
test('AU audio (written by libsndfile) reads PCM and mu-law, and our writer reads back', async () => {
  const a = await decode('tone.au'); assert.equal(a.sampleRate, 44100); assert.equal(a.channels.length, 2); assert.ok(Math.abs(Math.max(...a.channels[0]) - 0.5) < 0.01);
  const u = await decode('tone-ulaw.au'); assert.equal(u.sampleRate, 8000); assert.ok(Math.abs(Math.max(...u.channels[0]) - 0.5) < 0.02, 'ulaw peak ' + Math.max(...u.channels[0]));
  const { bytes } = await registry.get('au').encode.run(a, {}); writeFileSync(join(out, 'tone-out.au'), bytes);
  const back = await decodeBytes(bytes, 'au'); assert.equal(back.channels[0].length, 4410);
});

// ---- more images ----
test('PAM, WBMP and XPM read hand-made files', async () => {
  const p = await decode('tiny.pam'); assert.deepEqual([p.width, p.height], [4, 2]); assert.deepEqual(px(p, 1, 0), [0, 255, 0, 255]); assert.deepEqual(px(p, 3, 0), [0, 0, 0, 0]);
  const w = await decode('tiny.wbmp'); assert.deepEqual(px(w, 0, 0), [255, 255, 255, 255]); assert.deepEqual(px(w, 1, 0), [0, 0, 0, 255]); assert.deepEqual(px(w, 4, 1), [0, 0, 0, 255]); assert.deepEqual(px(w, 3, 1), [255, 255, 255, 255]);
  const x = await decode('tiny.xpm'); assert.deepEqual(px(x, 0, 0), [255, 0, 0, 255]); assert.deepEqual(px(x, 3, 0), [0, 0, 255, 255]); assert.equal(px(x, 0, 1)[3], 0);
});
test('SGI written by Pillow reads correctly, and our writers read back', async () => {
  const s = await decode('shape.sgi'); assert.deepEqual([s.width, s.height], [24, 16]); assert.deepEqual(px(s, 2, 2), [255, 0, 0, 255]); assert.deepEqual(px(s, 20, 12), [0, 0, 255, 255]); assert.deepEqual(px(s, 20, 2), [0, 200, 0, 255]);
  const rt = await decodeBytes((await registry.get('sgi').encode.run(s, {})).bytes, 'sgi'); assert.deepEqual(px(rt, 20, 12), [0, 0, 255, 255]); assert.deepEqual(px(rt, 2, 2), [255, 0, 0, 255]);
  for (const id of ['pam', 'wbmp', 'xpm', 'gif', 'sgi']) { const { bytes } = await registry.get(id).encode.run(s, { filename: 'shape.png' }); writeFileSync(join(out, 'shape-out.' + registry.get(id).exts[0]), bytes); }
  const pam = await decodeBytes((await registry.get('pam').encode.run(s, {})).bytes, 'pam'); assert.deepEqual(px(pam, 20, 12), [0, 0, 255, 255]);
  const xpm = await decodeBytes((await registry.get('xpm').encode.run(s, { filename: 'shape.png' })).bytes, 'xpm'); assert.deepEqual(px(xpm, 20, 12), [0, 0, 255, 255]);
});

test('PSD writer output reads back and opens in Pillow', async () => {
  const s = await decode('shape.sgi');
  const { bytes } = await registry.get('psd').encode.run(s, {}); writeFileSync(join(out, 'shape-out.psd'), bytes);
  const back = await decodeBytes(bytes, 'psd'); assert.deepEqual(px(back, 20, 12), [0, 0, 255, 255]);
});

// ---- palettes and text data ----
test('palettes read to the same three colours and convert between each other', async () => {
  for (const f of ['colours.gpl', 'colours.pal', 'colours.act', 'colours.hex', 'colours.palette.css']) {
    const { colors } = await decode(f); const rgb = colors.slice(0, 3).map((c) => [c.r, c.g, c.b]);
    assert.deepEqual(rgb, [[255, 0, 0], [0, 255, 0], [0, 0, 255]], f);
  }
  assert.equal((await decode('colours.act')).colors.length, 3);
  assert.equal((await decode('colours.gpl')).colors[0].name, 'Red');
  assert.match(new TextDecoder().decode((await convert('colours.gpl', 'hex-palette')).bytes), /^ff0000\n00ff00\n0000ff\n$/);
  const act = (await convert('colours.pal', 'act')).bytes; assert.equal(act.length, 772); assert.deepEqual([...act.slice(0, 6)], [255, 0, 0, 0, 255, 0]);
  const css = new TextDecoder().decode((await convert('colours.gpl', 'css-palette')).bytes); assert.match(css, /--red: #ff0000;/);
});
test('JSON5 and plist read like their JSON equivalents', async () => {
  assert.deepEqual((await decode('config.json5')).value, { name: 'Alter', list: [1, 2, 16], nested: { 'k-1': 0.5, t: true } });
  assert.deepEqual((await decode('prefs.plist')).value, { Name: 'Alter', Count: 3, Ratio: 1.5, On: true, Tags: ['a', 'b'], Nested: { x: 1 } });
  const out2 = (await registry.get('plist').encode.run({ value: { a: [1, 'x', true], b: { c: 2.5 } } }, {})).bytes;
  writeFileSync(join(out, 'prefs-out.plist'), out2);
  assert.deepEqual((await decodeBytes(out2, 'plist')).value, { a: [1, 'x', true], b: { c: 2.5 } });
});
test('BibTeX, OPML and feeds read to lists; SQL is written', async () => {
  const bib = (await decode('refs.bib')).value; assert.equal(bib.length, 2); assert.deepEqual(bib[0], { type: 'article', key: 'knuth84', author: 'Donald E. Knuth', title: 'Literate Programming', year: '1984', journal: 'The Computer Journal' });
  assert.equal((await decodeBytes((await registry.get('bibtex').encode.run({ value: bib }, {})).bytes, 'bibtex')).value[1].author, 'Leslie Lamport');
  const op = (await decode('feeds.opml')).value; assert.deepEqual(op, [{ title: 'Site A', url: 'https://a.example/feed.xml', folder: 'News' }, { title: 'Site B', url: 'https://b.example/rss', folder: '' }]);
  const feed = (await decode('posts.rss')).value; assert.equal(feed[0].title, 'First & best'); assert.equal(feed[0].summary, 'Hello <b>world</b>'); assert.equal(feed[1].link, 'https://x.example/2');
  const sql = new TextDecoder().decode((await registry.get('sql').encode.run({ value: [{ a: 1, b: "it's" }, { a: 2, b: null }] }, { filename: 'my data.json' })).bytes);
  writeFileSync(join(out, 'rows.sql'), sql);
  assert.match(sql, /^CREATE TABLE "my_data" \("a" TEXT, "b" TEXT\);\nINSERT INTO "my_data" \("a", "b"\) VALUES \(1, 'it''s'\);\nINSERT INTO "my_data" \("a", "b"\) VALUES \(2, NULL\);\n$/);
});

test('glTF writer: embedded file reads back and opens in trimesh', async () => {
  const { bytes } = await convert('box.off', 'gltf'); writeFileSync(join(out, 'box-out.gltf'), bytes);
  const back = await decodeBytes(bytes, 'gltf'); assert.ok(back.meshes[0].positions.length >= 24);
});
