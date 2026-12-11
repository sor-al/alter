// Browser image helpers (workers use OffscreenCanvas, the page uses a normal canvas).
import { ConvertError } from '../core/errors.js';

const MAX_PIXELS = 268_000_000; // what browsers can generally draw before giving up

function surface(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}

export async function bytesToImage(bytes, mime, label) {
  let bmp;
  try { bmp = await createImageBitmap(new Blob([bytes], { type: mime })); }
  catch { throw new ConvertError(`Your browser could not open this ${label} file. It may be damaged, or your browser may not support ${label}.`, 'unsupported'); }
  const { width, height } = bmp;
  if (width * height > MAX_PIXELS) { bmp.close(); throw new ConvertError(`This image is ${width}×${height} pixels, which is more than your browser can process.`, 'too-big'); }
  const g = surface(width, height).getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0);
  bmp.close();
  const { data } = g.getImageData(0, 0, width, height);
  return { width, height, data };
}

export async function imageToBlob(img, type, quality, flatten) {
  if (img.width * img.height > MAX_PIXELS) throw new ConvertError('This image is too large for your browser to encode.', 'too-big');
  const canvas = surface(img.width, img.height);
  const g = canvas.getContext('2d');
  if (flatten) { g.fillStyle = '#fff'; g.fillRect(0, 0, img.width, img.height); }
  const bmp = await createImageBitmap(new ImageData(img.data, img.width, img.height));
  g.drawImage(bmp, 0, 0);
  bmp.close();
  const blob = canvas.convertToBlob
    ? await canvas.convertToBlob({ type, quality })
    : await new Promise((res) => canvas.toBlob(res, type, quality));
  if (!blob || blob.type !== type) throw new ConvertError(`Your browser can't write ${type.split('/')[1].toUpperCase()} files.`, 'unsupported');
  return new Uint8Array(await blob.arrayBuffer());
}

// Resample to a new size (used for icons).
export async function resizeImage(img, w, h) {
  const src = await createImageBitmap(new ImageData(img.data, img.width, img.height));
  const g = surface(w, h).getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  const s = Math.min(w / img.width, h / img.height);
  const dw = Math.max(1, Math.round(img.width * s)), dh = Math.max(1, Math.round(img.height * s));
  g.drawImage(src, (w - dw) >> 1, (h - dh) >> 1, dw, dh);
  src.close();
  return { width: w, height: h, data: g.getImageData(0, 0, w, h).data };
}
