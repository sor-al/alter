// Shared by the STEP, IGES and BREP readers (OpenCascade compiled to wasm, loaded on demand).
import { ConvertError } from '../core/errors.js';

const QUALITY = {
  draft: { linearDeflection: 0.01, angularDeflection: 0.8 },
  normal: { linearDeflection: 0.002, angularDeflection: 0.5 },
  fine: { linearDeflection: 0.0005, angularDeflection: 0.3 },
};

export const meshOptions = [
  { id: 'detail', label: 'Mesh detail', type: 'select', value: 'normal', choices: [['draft', 'Draft (smaller)'], ['normal', 'Normal'], ['fine', 'Fine (larger)']] },
];

async function wasmBytes(ctx, name) {
  if (ctx.readAsset) return ctx.readAsset(name);
  const res = await fetch(ctx.asset(name));
  if (!res.ok) throw new ConvertError('Could not load the STEP reader.');
  return new Uint8Array(await res.arrayBuffer());
}

let engine = null;
export async function readCad(kind, bytes, ctx) {
  ctx.stage('Loading the STEP and IGES engine (about 8 MB, once)');
  ctx.progress(null);
  if (!engine) {
    const [mod, wasmBinary] = await Promise.all([ctx.vendor('occt-import-js.js'), wasmBytes(ctx, 'occt-import-js.wasm')]);
    engine = (mod.default || mod)({ wasmBinary });
  }
  const occt = await engine;
  ctx.stage('Reading and meshing the solid');
  const q = QUALITY[ctx.options.detail] || QUALITY.normal;
  const params = { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', ...q };
  const read = { step: 'ReadStepFile', iges: 'ReadIgesFile', brep: 'ReadBrepFile' }[kind];
  const result = occt[read](bytes, params);
  if (!result || !result.success) throw new ConvertError(`Could not read this ${kind.toUpperCase()} file. It may be damaged, empty or use features the reader does not support.`);
  const meshes = (result.meshes || []).filter((m) => m.index && m.index.array.length).map((m, i) => ({
    name: m.name || `part ${i + 1}`,
    positions: Float32Array.from(m.attributes.position.array),
    indices: Uint32Array.from(m.index.array),
  }));
  if (!meshes.length) throw new ConvertError(`This ${kind.toUpperCase()} file contains no solids or surfaces to mesh (only curves or points).`);
  return { meshes };
}
