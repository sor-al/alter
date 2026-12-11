import test from 'node:test';
import assert from 'node:assert/strict';
import { convert, decode, bounds, volume } from './helpers.mjs';

// part.* were written by OpenCascade: a 20 x 10 x 5 box with a 2 mm-radius hole through it.
// Exact volume = 1000 - pi * 4 * 5 = 937.17; a mesh of the round hole is a little larger than the true hole's inside.
for (const file of ['part.step', 'part.igs', 'part.brep']) {
  test(`${file} becomes a mesh with the right size and volume`, async () => {
    const model = await decode(file);
    assert.deepEqual(bounds(model).size, [20, 10, 5]);
    const v = volume(model);
    assert.ok(v > 930 && v < 945, `volume ${v}`);
  });
}

test('STEP -> STL and STEP -> GLB produce files', async () => {
  const stl = await convert('part.step', 'stl');
  const n = new DataView(stl.bytes.buffer, stl.bytes.byteOffset).getUint32(80, true);
  assert.equal(stl.bytes.length, 84 + n * 50);
  assert.ok(n > 12);
  const glb = await convert('part.step', 'glb');
  assert.equal(new DataView(glb.bytes.buffer, glb.bytes.byteOffset).getUint32(0, true), 0x46546c67);
});

test('mesh detail changes how many triangles come out', async () => {
  const coarse = (await decode('part.step', { detail: 'draft' })).meshes[0].indices.length;
  const fine = (await decode('part.step', { detail: 'fine' })).meshes[0].indices.length;
  assert.ok(fine > coarse, `${fine} vs ${coarse}`);
});

test('a text file that is not STEP fails with a readable message', async () => {
  const { registry } = await import('./helpers.mjs');
  const bad = new TextEncoder().encode('this is not a step file');
  await assert.rejects(registry.get('step').decode.run(bad, { options: {}, progress() {}, stage() {}, vendor: async () => (await import('occt-import-js')), readAsset: async () => (await import('node:fs')).readFileSync('node_modules/occt-import-js/dist/occt-import-js.wasm') }), /Could not read this STEP/);
});
