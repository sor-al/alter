import { ConvertError } from '../core/errors.js';
import { IDENTITY, multiply, transformPositions, welded } from '../lib/mesh.js';
import { xmlEscape, xmlUnescape } from '../lib/text.js';

const UNIT_MM = { micron: 0.001, millimeter: 1, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000 };

// 3MF stores a 3x4 matrix as 12 numbers (row vectors); turn it into our column-major 4x4.
function toMatrix(t) {
  if (!t) return IDENTITY;
  const n = t.trim().split(/\s+/).map(Number);
  if (n.length !== 12 || n.some((x) => !isFinite(x))) return IDENTITY;
  return [n[0], n[1], n[2], 0, n[3], n[4], n[5], 0, n[6], n[7], n[8], 0, n[9], n[10], n[11], 1];
}
const attr = (tag, name) => { const m = new RegExp(`\\b${name}="([^"]*)"`).exec(tag); return m ? xmlUnescape(m[1]) : undefined; };

export default {
  id: '3mf', name: '3MF', group: '3D models', exts: ['3mf'], mime: 'model/3mf',
  decode: {
    kind: 'mesh', status: 'lossy', note: 'Reads shapes and their placement, converted to millimetres; colours, materials and slicer settings are dropped.',
    run: async (bytes, ctx) => {
      const { unzipSync } = await import('fflate');
      let files;
      try { files = unzipSync(bytes, { filter: (f) => /\.model$/i.test(f.name) || /\.rels$/i.test(f.name) }); }
      catch { throw new ConvertError('This 3MF is not a valid zip package.'); }
      let rootPath = '3D/3dmodel.model';
      const rels = files['_rels/.rels'] && new TextDecoder().decode(files['_rels/.rels']);
      const target = rels && /Type="[^"]*3dmodel"[^>]*Target="([^"]+)"|Target="([^"]+)"[^>]*Type="[^"]*3dmodel"/.exec(rels);
      if (target) rootPath = (target[1] || target[2]).replace(/^\//, '');
      if (!files[rootPath]) throw new ConvertError('This 3MF has no 3D model inside it.');
      const xml = new TextDecoder().decode(files[rootPath]);
      const scale = UNIT_MM[(attr(/<model\b[^>]*>/.exec(xml)[0], 'unit') || 'millimeter')] ?? 1;

      const objects = new Map();
      for (const m of xml.matchAll(/<object\b([^>]*)>([\s\S]*?)<\/object>/g)) {
        const id = attr(m[1], 'id'), body = m[2];
        const mesh = /<mesh>([\s\S]*?)<\/mesh>/.exec(body);
        const o = { name: attr(m[1], 'name') || `object ${id}`, comps: [] };
        if (mesh) {
          const pos = [], idx = [];
          for (const v of mesh[1].matchAll(/<vertex\b([^>]*)\/?>/g)) pos.push(+attr(v[1], 'x'), +attr(v[1], 'y'), +attr(v[1], 'z'));
          for (const t of mesh[1].matchAll(/<triangle\b([^>]*)\/?>/g)) idx.push(+attr(t[1], 'v1'), +attr(t[1], 'v2'), +attr(t[1], 'v3'));
          o.mesh = { positions: Float32Array.from(pos), indices: Uint32Array.from(idx) };
        }
        for (const c of body.matchAll(/<component\b([^>]*)\/?>/g)) o.comps.push({ id: attr(c[1], 'objectid'), m: toMatrix(attr(c[1], 'transform')) });
        objects.set(id, o);
      }
      const meshes = [];
      const place = (id, m, depth) => {
        const o = objects.get(id);
        if (!o || depth > 16) return;
        if (o.mesh) meshes.push({ name: o.name, positions: transformPositions(o.mesh.positions, m), indices: o.mesh.indices });
        o.comps.forEach((c) => place(c.id, multiply(m, c.m), depth + 1));
      };
      const items = [...xml.matchAll(/<item\b([^>]*)\/?>/g)];
      if (items.length) items.forEach((i) => place(attr(i[1], 'objectid'), toMatrix(attr(i[1], 'transform')), 0));
      else objects.forEach((_, id) => place(id, IDENTITY, 0));
      if (!meshes.length) throw new ConvertError('No meshes were found in this 3MF file.');
      if (scale !== 1) meshes.forEach((m) => { for (let i = 0; i < m.positions.length; i++) m.positions[i] *= scale; });
      return { meshes };
    },
  },
  encode: {
    kind: 'mesh', status: 'local', note: 'Written in millimetres, shapes only.',
    run: async (model) => {
      const { zipSync } = await import('fflate');
      const enc = (s) => new TextEncoder().encode(s);
      const objs = [], items = [];
      model.meshes.forEach((m0, i) => {
        const m = welded(m0), id = i + 1;
        const v = [], t = [];
        for (let k = 0; k < m.positions.length; k += 3) v.push(`<vertex x="${+m.positions[k].toPrecision(9)}" y="${+m.positions[k + 1].toPrecision(9)}" z="${+m.positions[k + 2].toPrecision(9)}"/>`);
        for (let k = 0; k < m.indices.length; k += 3) t.push(`<triangle v1="${m.indices[k]}" v2="${m.indices[k + 1]}" v3="${m.indices[k + 2]}"/>`);
        objs.push(`<object id="${id}" name="${xmlEscape(m.name || 'mesh ' + id)}" type="model"><mesh><vertices>${v.join('')}</vertices><triangles>${t.join('')}</triangles></mesh></object>`);
        items.push(`<item objectid="${id}"/>`);
      });
      const model3d = `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Application">Alter</metadata><resources>${objs.join('')}</resources><build>${items.join('')}</build></model>`;
      const zipped = zipSync({
        '[Content_Types].xml': enc('<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'),
        '_rels/.rels': enc('<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'),
        '3D/3dmodel.model': enc(model3d),
      }, { level: 6 });
      return { bytes: zipped };
    },
  },
};
