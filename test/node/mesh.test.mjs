import test from 'node:test';
import assert from 'node:assert/strict';
import { convert, convertBytes, decode, bounds, volume } from './helpers.mjs';

// box.* were written by trimesh (an independent library): a 2 x 3 x 4 box, volume 24.
const BOXES = ['box.stl', 'box-ascii.stl', 'box.obj', 'box.ply', 'box-ascii.ply', 'box.glb', 'box.3mf'];
for (const file of BOXES) {
  test(`reads ${file} (made by another program)`, async () => {
    const model = await decode(file);
    assert.deepEqual(bounds(model).size.slice().sort(), [2, 3, 4]);
    assert.ok(Math.abs(volume(model) - 24) < 1e-4, `volume ${volume(model)}`);
  });
}

for (const to of ['stl', 'obj', 'ply', 'glb', '3mf']) {
  test(`writes ${to} that Alter can read back, from every box format`, async () => {
    for (const file of BOXES) {
      if (file.split('.').pop() === to) continue; // same format: Alter doesn't offer it
      const out = await convert(file, to);
      const again = await convertBytes(out.bytes, `out.${to}`, to === 'stl' ? 'obj' : 'stl');
      const model = await modelOf(again.bytes, to === 'stl' ? 'obj' : 'stl');
      assert.ok(Math.abs(volume(model) - 24) < 1e-3, `${file} -> ${to} -> volume ${volume(model)}`);
    }
  });
}
async function modelOf(bytes, ext) {
  const { registry } = await import('./helpers.mjs');
  const f = registry.get(ext);
  return f.decode.run(bytes, { options: {}, filename: `a.${ext}`, progress() {}, stage() {} });
}

test('GLB written by Alter has valid structure', async () => {
  const { bytes } = await convert('box.stl', 'glb');
  const v = new DataView(bytes.buffer, bytes.byteOffset);
  assert.equal(v.getUint32(0, true), 0x46546c67);
  assert.equal(v.getUint32(8, true), bytes.length);
  assert.equal(bytes.length % 4, 0);
});

test('truncated binary STL gives a clear error', async () => {
  const { registry } = await import('./helpers.mjs');
  const { sample } = await import('./helpers.mjs');
  const bad = sample('box.stl').slice(0, 200);
  await assert.rejects(registry.get('stl').decode.run(bad, { options: {}, progress() {}, stage() {} }), /cut short/);
});
