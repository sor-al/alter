// Writes test/samples/picture.psd: the same 64x48 picture as the other samples (read from picture.png's pixels is not
// possible without a PNG reader, so the pattern is redrawn here). Run: node tools/make-psd.mjs
import { writePsd } from 'ag-psd';
import { writeFileSync } from 'node:fs';
const w = 64, h = 48, data = new Uint8ClampedArray(w * h * 4);
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  let c = [Math.round(255 * x / (w - 1)), Math.round(255 * y / (h - 1)), 128];
  if (x >= 4 && x <= 19 && y >= 4 && y <= 19) c = [255, 0, 0];
  if ((x - 47) ** 2 + (y - 33) ** 2 <= 11 * 11) c = [0, 200, 0];
  data.set([...c, 255], (y * w + x) * 4);
}
writeFileSync(new URL('../test/samples/picture.psd', import.meta.url), Buffer.from(writePsd({ width: w, height: h, imageData: { width: w, height: h, data } })));
