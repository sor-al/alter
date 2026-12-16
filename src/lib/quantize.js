// Median-cut colour reduction, used for GIF, XPM and for finding the main colours of a picture.
// Pixels that are mostly transparent get their own slot (index `transparent`).
export function quantize(data, maxColors, alphaCutoff = 128) {
  const n = data.length >> 2, counts = new Map();
  let hasAlpha = false;
  for (let i = 0; i < n; i++) {
    if (data[i * 4 + 3] < alphaCutoff) { hasAlpha = true; continue; }
    const k = (data[i * 4] << 16) | (data[i * 4 + 1] << 8) | data[i * 4 + 2];
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  const limit = maxColors - (hasAlpha ? 1 : 0);
  let boxes = [{ colors: [...counts].map(([k, c]) => ({ r: k >> 16, g: (k >> 8) & 255, b: k & 255, c })) }];
  if (!boxes[0].colors.length) boxes = [];
  const range = (box) => {
    let rl = 255, rh = 0, gl = 255, gh = 0, bl = 255, bh = 0;
    for (const c of box.colors) { rl = Math.min(rl, c.r); rh = Math.max(rh, c.r); gl = Math.min(gl, c.g); gh = Math.max(gh, c.g); bl = Math.min(bl, c.b); bh = Math.max(bh, c.b); }
    return [rh - rl, gh - gl, bh - bl];
  };
  while (boxes.length < limit) {
    let best = -1, bestSpan = 0, bestAxis = 0;
    boxes.forEach((box, i) => { if (box.colors.length < 2) return; const r = range(box), a = r.indexOf(Math.max(...r)); if (r[a] > bestSpan) { bestSpan = r[a]; best = i; bestAxis = a; } });
    if (best < 0) break;
    const box = boxes[best], key = ['r', 'g', 'b'][bestAxis];
    box.colors.sort((x, y) => x[key] - y[key]);
    const total = box.colors.reduce((s, c) => s + c.c, 0);
    let acc = 0, cut = 1;
    for (let i = 0; i < box.colors.length - 1; i++) { acc += box.colors[i].c; cut = i + 1; if (acc >= total / 2) break; }
    boxes.splice(best, 1, { colors: box.colors.slice(0, cut) }, { colors: box.colors.slice(cut) });
  }
  const palette = boxes.map((box) => {
    const total = box.colors.reduce((s, c) => s + c.c, 0);
    return [Math.round(box.colors.reduce((s, c) => s + c.r * c.c, 0) / total), Math.round(box.colors.reduce((s, c) => s + c.g * c.c, 0) / total), Math.round(box.colors.reduce((s, c) => s + c.b * c.c, 0) / total), total];
  });
  const transparent = hasAlpha ? palette.length : -1;
  if (hasAlpha) palette.push([0, 0, 0, 0]);
  const cache = new Map(), index = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (data[i * 4 + 3] < alphaCutoff) { index[i] = transparent; continue; }
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2], k = (r << 16) | (g << 8) | b;
    let idx = cache.get(k);
    if (idx === undefined) {
      let bd = Infinity; idx = 0;
      for (let p = 0; p < limit && p < palette.length; p++) { if (p === transparent) continue; const d = (palette[p][0] - r) ** 2 + (palette[p][1] - g) ** 2 + (palette[p][2] - b) ** 2; if (d < bd) { bd = d; idx = p; } }
      cache.set(k, idx);
    }
    index[i] = idx;
  }
  return { palette, index, transparent };
}
