// The registry turns a list of format modules into the questions the UI asks:
// "what is this file?" and "what can it become?". It never loads any converter
// code beyond the (tiny) format modules themselves; libraries load on demand
// inside each module's decode()/encode().
//
// A format module looks like this (see CONTRIBUTING.md):
//   { id, name, group, exts: ['stl'], mime,
//     decode?: { kind, status, note?, run(bytes, ctx) -> data,  mainThread?, family?, options? },
//     encode?: { kind, status, note?, run(data, ctx)  -> {bytes, mime?}, needs?, options? },
//     impossible?: { note, workaround } }
// status is 'local' (faithful) or 'lossy' (something is dropped or approximated).
// A format with `impossible` can be recognised but never converted.

export const STATUS = {
  local: 'works locally',
  lossy: 'lossy',
  impossible: 'not possible',
};

export function createRegistry(formats) {
  const byId = new Map();
  const byExt = new Map();
  for (const f of formats) {
    if (byId.has(f.id)) throw new Error(`Duplicate format id: ${f.id}`);
    byId.set(f.id, f);
    for (const ext of f.exts) {
      if (byExt.has(ext)) throw new Error(`Extension .${ext} is claimed by both ${byExt.get(ext).id} and ${f.id}`);
      byExt.set(ext, f);
    }
  }
  const maxParts = Math.max(...[...byExt.keys()].map((e) => e.split('.').length));

  // "scan.final.tar.gz" -> the format for "tar.gz"; unknown -> null.
  function detect(filename) {
    const parts = String(filename).toLowerCase().split('.');
    for (let n = Math.min(maxParts, parts.length - 1); n >= 1; n--) {
      const ext = parts.slice(-n).join('.');
      if (byExt.has(ext)) return { format: byExt.get(ext), ext, base: parts.slice(0, -n).join('.') };
    }
    return null;
  }

  function pair(from, to) {
    if (!from.decode || !to.encode || from.id === to.id) return null;
    if (from.decode.kind !== to.encode.kind) return null;
    if (from.decode.family && to.encode.needs && from.decode.family !== to.encode.needs) return null;
    const status = from.decode.status === 'lossy' || to.encode.status === 'lossy' ? 'lossy' : 'local';
    const notes = [from.decode.note, to.encode.note].filter(Boolean);
    const options = [...(from.decode.options || []), ...(to.encode.options || [])];
    return { from, to, status, notes, options };
  }

  function targetsFor(fromId) {
    const from = byId.get(fromId);
    if (!from || from.impossible) return [];
    return formats.map((to) => pair(from, to)).filter(Boolean);
  }

  return {
    formats,
    get: (id) => byId.get(id),
    detect,
    pair: (fromId, toId) => pair(byId.get(fromId), byId.get(toId)),
    targetsFor,
  };
}
