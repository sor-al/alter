import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { registry } from './helpers.mjs';

test('every module in src/formats is listed in the index', () => {
  const files = readdirSync(join(import.meta.dirname, '..', '..', 'src', 'formats')).filter((f) => f.endsWith('.js') && f !== 'index.js');
  assert.ok(files.length > 20);
  const src = readFileSync(join(import.meta.dirname, '..', '..', 'src', 'formats', 'index.js'), 'utf8');
  for (const f of files) assert.ok(src.includes(`'./${f}'`), `${f} is not imported in src/formats/index.js`);
});

test('detects extensions, including double ones', () => {
  assert.equal(registry.detect('a.PNG').format.id, 'png');
  assert.equal(registry.detect('x.tar.gz').format.id, 'tgz');
  assert.equal(registry.detect('x.notes.gz').format.id, 'gz');
  assert.equal(registry.detect('part.SLDPRT').format.id, 'sldprt');
  assert.equal(registry.detect('mystery.xyz'), null);
});

test('SolidWorks files are recognised but never convertible', () => {
  for (const f of ['a.sldprt', 'b.sldasm', 'c.slddrw']) {
    const { format } = registry.detect(f);
    assert.ok(format.impossible.note.includes('closed'));
    assert.match(format.impossible.workaround, format.id === 'slddrw' ? /DXF/ : /STEP/);
    assert.deepEqual(registry.targetsFor(format.id), []);
  }
});

test('pairs are only offered between matching kinds', () => {
  const to = (id) => registry.targetsFor(id).map((t) => t.to.id);
  assert.ok(to('step').includes('stl') && to('step').includes('glb') && to('step').includes('3mf'));
  assert.ok(!to('step').includes('png'));
  assert.ok(to('dxf').includes('svg') && to('dxf').length === 1);
  assert.ok(to('csv').includes('xlsx') && to('csv').includes('json'));
  assert.ok(!to('ttf').includes('otf') && to('ttf').includes('woff2'));
  assert.ok(to('heic').includes('jpg') && !to('png').includes('heic'));
  assert.ok(!to('mp3').includes('mp3'));
});

test('status is lossy if either side is lossy', () => {
  assert.equal(registry.pair('png', 'jpg').status, 'lossy');
  assert.equal(registry.pair('png', 'bmp').status, 'local');
  assert.equal(registry.pair('stl', 'obj').status, 'local');
  assert.equal(registry.pair('obj', 'stl').status, 'lossy');
  assert.equal(registry.pair('step', 'stl').status, 'lossy');
  assert.equal(registry.pair('zip', 'tgz').status, 'local');
});
