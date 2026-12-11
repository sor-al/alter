import { ConvertError } from '../core/errors.js';
import { encodeSvg } from '../lib/svg-drawing.js';

// Drawing -> SVG text (from DXF), and SVG -> picture (rasterised by your browser, so it runs on the page).
export default {
  id: 'svg', name: 'SVG', group: 'Images', exts: ['svg'], mime: 'image/svg+xml',
  decode: {
    kind: 'image', status: 'local', mainThread: true, share: 0.5,
    note: 'Drawn by your browser; external images and fonts inside the SVG are not fetched.',
    options: [{ id: 'size', label: 'Longest side (px)', type: 'number', min: 16, max: 8192, value: 1600 }],
    run: async (bytes, ctx) => {
      const blob = new Blob([bytes], { type: 'image/svg+xml' });
      const url = URL.createObjectURL(blob);
      try {
        const img = new Image();
        img.src = url;
        try { await img.decode(); } catch { throw new ConvertError('Your browser could not draw this SVG. It may be damaged.'); }
        const nw = img.naturalWidth || 300, nh = img.naturalHeight || 150;
        const longest = Math.min(Math.max(Number(ctx.options.size) || 1600, 16), 8192);
        const scale = longest / Math.max(nw, nh);
        const w = Math.max(1, Math.round(nw * scale)), h = Math.max(1, Math.round(nh * scale));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, w, h);
        return { width: w, height: h, data: g.getImageData(0, 0, w, h).data };
      } finally { URL.revokeObjectURL(url); }
    },
  },
  encode: {
    kind: 'drawing', status: 'local',
    run: async (drawing) => ({ bytes: new TextEncoder().encode(encodeSvg(drawing)) }),
  },
};
