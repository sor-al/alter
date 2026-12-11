// Runs real conversions through the real worker, in a real browser. Serve the repo root, open /test/browser/.
import { createClient, registry } from '../../dist/alter.js';

const out = document.getElementById('out');
const results = [];
const client = createClient({ workerUrl: new URL('../../dist/worker.js', import.meta.url).href });
const sample = async (name) => new File([await (await fetch(`../samples/${name}`)).arrayBuffer()], name);
const run = async (name, to, options = {}, onProgress) => {
  const file = await sample(name);
  const found = registry.detect(name);
  const res = await client.convert({ file, fromId: found.format.id, toId: to, options, onProgress });
  return res.bytes;
};
const toImage = async (bytes, mime) => {
  const bmp = await createImageBitmap(new Blob([bytes], { type: mime }));
  const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d');
  g.drawImage(bmp, 0, 0);
  return { w: bmp.width, h: bmp.height, px: (x, y) => [...g.getImageData(x, y, 1, 1).data] };
};
const near = (a, b, tol = 30) => a.slice(0, 3).every((v, i) => Math.abs(v - b[i]) <= tol);
const test = async (name, fn) => {
  const t0 = performance.now();
  try { await fn(); results.push({ name, ok: true, ms: Math.round(performance.now() - t0) }); }
  catch (e) { results.push({ name, ok: false, error: String(e && e.message || e) }); }
  out.textContent = results.map((r) => `${r.ok ? 'PASS' : 'FAIL'} ${r.name}${r.ok ? ` (${r.ms} ms)` : ' — ' + r.error}`).join('\n');
};
const assert = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };

const MIME = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', bmp: 'image/bmp' };
// the sample picture: red square at (10,10), green circle at (47,33)
for (const src of ['picture.png', 'picture.jpg', 'picture.webp', 'picture.bmp', 'picture.gif', 'picture.avif', 'picture.heic', 'picture.psd']) {
  for (const to of ['png', 'jpg', 'webp', 'bmp']) {
    if (src.endsWith(to)) continue;
    await test(`${src} -> ${to}`, async () => {
      const bytes = await run(src, to);
      const img = await toImage(bytes, MIME[to]);
      assert(img.w === 64 && img.h === 48, `size ${img.w}x${img.h}`);
      assert(near(img.px(10, 10), [255, 0, 0]), 'red square: ' + img.px(10, 10));
      assert(near(img.px(47, 33), [0, 200, 0]), 'green circle: ' + img.px(47, 33));
    });
  }
}
await test('png -> ico has six PNG images in an ICO container', async () => {
  const b = await run('picture.png', 'ico');
  const v = new DataView(b.buffer, b.byteOffset);
  assert(v.getUint16(2, true) === 1 && v.getUint16(4, true) === 6, 'header');
  const first = v.getUint32(18, true);
  assert(b[first] === 137 && b[first + 1] === 80, 'PNG inside');
});
await test('svg -> png runs on the page and honours the size option', async () => {
  const b = await run('drawing.svg', 'png', { size: 400 });
  const img = await toImage(b, 'image/png');
  assert(img.w === 400 && img.h === 200, `size ${img.w}x${img.h}`);
  assert(near(img.px(60, 100), [238, 0, 0], 40) && near(img.px(280, 100), [0, 170, 0], 40), 'colours ' + img.px(60, 100) + img.px(280, 100));
});
await test('jpg quality option changes the file size', async () => {
  const hi = (await run('picture.png', 'jpg', { quality: 100 })).length, lo = (await run('picture.png', 'jpg', { quality: 40 })).length;
  assert(hi > lo, `${hi} vs ${lo}`);
});
await test('png with transparency -> jpg flattens onto white (no black)', async () => {
  const c = new OffscreenCanvas(8, 8); // fully transparent
  c.getContext('2d');
  const png = new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
  const file = new File([png], 'clear.png');
  const res = await client.convert({ file, fromId: 'png', toId: 'jpg' });
  const img = await toImage(res.bytes, 'image/jpeg');
  assert(near(img.px(3, 3), [255, 255, 255], 6), 'got ' + img.px(3, 3));
});

// 3D engineering formats through the worker with the wasm engine
await test('step -> stl loads the CAD engine from /dist/vendor and meshes', async () => {
  const stages = [];
  const b = await run('part.step', 'stl', {}, (v, s) => s && stages.push(s));
  const n = new DataView(b.buffer, b.byteOffset).getUint32(80, true);
  assert(b.length === 84 + n * 50 && n >= 100, `${n} triangles`);
  assert(stages.some((s) => /STEP and IGES engine/.test(s)), 'stage text reported: ' + stages.join('|'));
});
await test('step -> glb, iges -> obj, brep -> 3mf', async () => {
  assert((await run('part.step', 'glb')).length > 1000);
  assert(new TextDecoder().decode(await run('part.igs', 'obj')).includes('\nf '));
  assert((await run('part.brep', '3mf'))[0] === 0x50);
});
await test('stl -> glb -> stl keeps 12 triangles', async () => {
  const glb = await run('box.stl', 'glb');
  const res = await client.convert({ file: new File([glb], 'x.glb'), fromId: 'glb', toId: 'stl' });
  assert(new DataView(res.bytes.buffer, res.bytes.byteOffset).getUint32(80, true) === 12);
});
await test('dxf -> svg', async () => assert(new TextDecoder().decode(await run('plan.dxf', 'svg')).includes('<circle')));

// Audio: decoding on the page, encoding in the worker
for (const src of ['tone.mp3', 'tone.ogg', 'tone.flac', 'tone.wav']) {
  if (src.endsWith('wav')) continue;
  await test(`${src} -> wav (browser decodes, keeps 44.1 kHz stereo)`, async () => {
    const b = await run(src, 'wav');
    const v = new DataView(b.buffer, b.byteOffset);
    assert(v.getUint32(24, true) === 44100, 'rate ' + v.getUint32(24, true));
    assert(v.getUint16(22, true) === 2, 'channels');
    const frames = v.getUint32(40, true) / 4;
    assert(frames > 43000 && frames < 47000, 'frames ' + frames); // decoders trim or pad a few codec frames
    // left channel should carry 440 Hz: count zero crossings
    let crossings = 0, prev = 0;
    for (let i = 0; i < Math.min(frames, 43000); i++) { const s = v.getInt16(44 + i * 4, true); if (prev < 0 && s >= 0) crossings++; prev = s; }
    assert(Math.abs(crossings - 440 * Math.min(frames, 43000) / 44100) <= 3, `440 Hz expected, saw ~${crossings} Hz`);
  });
}
await test('wav -> mp3 -> wav round trip (lamejs encoder from /dist/vendor)', async () => {
  const mp3 = await run('tone.wav', 'mp3', { kbps: '192' });
  const res = await client.convert({ file: new File([mp3], 'x.mp3'), fromId: 'mp3', toId: 'wav' });
  assert(res.bytes.length > 100000, 'wav size ' + res.bytes.length);
});

// Data, fonts and archives work the same in the browser
await test('csv -> xlsx -> json', async () => {
  const x = await run('people.csv', 'xlsx');
  const res = await client.convert({ file: new File([x], 'x.xlsx'), fromId: 'xlsx', toId: 'json' });
  assert(JSON.parse(new TextDecoder().decode(res.bytes))[1].name === 'Grace');
});
await test('woff2 -> ttf and ttf -> woff2 (wasm inside the worker)', async () => {
  const ttf = await run('sample.woff2', 'ttf');
  assert(ttf.length > 400 && ttf[1] === 1, 'ttf header');
  const w2 = await client.convert({ file: new File([ttf], 'x.ttf'), fromId: 'ttf', toId: 'woff2' });
  assert(String.fromCharCode(...w2.bytes.slice(0, 4)) === 'wOF2');
});
await test('zip -> tar.gz', async () => assert((await run('bundle.zip', 'tgz'))[0] === 0x1f));

// The things that go wrong
await test('a bad file gives a readable error, and the worker still works afterwards', async () => {
  let msg = '';
  try { await client.convert({ file: new File([new Uint8Array(64)], 'broken.png'), fromId: 'png', toId: 'jpg' }); } catch (e) { msg = e.message; }
  assert(/could not open this PNG/i.test(msg), 'message: ' + msg);
  assert((await run('picture.png', 'bmp')).length > 1000);
});
await test('cancel before the worker starts, and during a long job, then the next job works', async () => {
  const tryCancel = async (file, delay, to) => {
    const p = client.convert({ file, fromId: registry.detect(file.name).format.id, toId: to });
    setTimeout(() => client.cancel(), delay);
    try { await p; return 'finished'; } catch (e) { return e.code; }
  };
  assert(await tryCancel(await sample('part.step'), 0, 'stl') === 'cancelled', 'early cancel');
  // five minutes of stereo audio is a few seconds of MP3 encoding
  const frames = 44100 * 300, wav = new Uint8Array(44 + frames * 4), v = new DataView(wav.buffer);
  const put = (o, str) => [...str].forEach((c, i) => { wav[o + i] = c.charCodeAt(0); });
  put(0, 'RIFF'); v.setUint32(4, wav.length - 8, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, 44100, true); v.setUint32(28, 176400, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); put(36, 'data'); v.setUint32(40, frames * 4, true);
  for (let i = 0; i < frames; i++) { const s = Math.round(8000 * Math.sin(i * 0.05) + (Math.random() - 0.5) * 4000); v.setInt16(44 + i * 4, s, true); v.setInt16(46 + i * 4, s, true); }
  assert(await tryCancel(new File([wav], 'long.wav'), 400, 'mp3') === 'cancelled', 'mid-run cancel');
  assert((await run('box.stl', 'obj')).length > 100, 'next job');
});
await test('files over the limit are refused before reading', async () => {
  let msg = '';
  try { await client.convert({ file: { name: 'huge.png', size: 3 * 2 ** 30, arrayBuffer: () => { throw new Error('should not read'); } }, fromId: 'png', toId: 'jpg' }); } catch (e) { msg = e.message; }
  assert(/up to 1024 MB/.test(msg), msg);
});
await test('progress goes up and finishes', async () => {
  const seen = [];
  await run('part.step', 'glb', {}, (v) => typeof v === 'number' && seen.push(v));
  assert(seen.length >= 2 && seen.at(-1) === 1, 'saw ' + seen.join(','));
});

const failed = results.filter((r) => !r.ok);
out.textContent += `\n\n${results.length - failed.length}/${results.length} passed`;
window.__results = { total: results.length, failed: failed.length, results };
window.__done = true;
