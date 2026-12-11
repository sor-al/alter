import { ConvertError } from '../core/errors.js';
import { decodeText } from '../lib/text.js';

const ACI = { 1: '#d00000', 2: '#c8a800', 3: '#008a00', 4: '#00a0a0', 5: '#0000d0', 6: '#b000b0' };
const rgb = (n) => '#' + (n & 0xffffff).toString(16).padStart(6, '0');

// Expand a polyline's bulges (arc segments) into short straight pieces.
function bulgePoints(vs, closed) {
  const pts = [];
  const n = vs.length;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = vs[i], b = vs[(i + 1) % n];
    pts.push([a.x, a.y]);
    const bulge = a.bulge || 0;
    if (bulge) {
      const theta = 4 * Math.atan(bulge), chord = Math.hypot(b.x - a.x, b.y - a.y);
      const r = chord / (2 * Math.sin(Math.abs(theta) / 2));
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const d = (chord / 2) / Math.tan(theta / 2); // signed distance from the chord's middle to the arc's centre
      const cx = mx - d * (b.y - a.y) / chord, cy = my + d * (b.x - a.x) / chord;
      const a0 = Math.atan2(a.y - cy, a.x - cx);
      const steps = Math.max(4, Math.ceil(Math.abs(theta) / (Math.PI / 24)));
      for (let k = 1; k < steps; k++) { const t = a0 + theta * k / steps; pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); }
    }
  }
  if (!closed) pts.push([vs[n - 1].x, vs[n - 1].y]);
  return pts;
}

// B-spline by de Boor's algorithm (weights are ignored).
function splinePoints(e) {
  const p = e.degreeOfSplineCurve || 3, cps = e.controlPoints || [], knots = e.knotValues || [];
  if (cps.length > p && knots.length === cps.length + p + 1) {
    const pts = [], t0 = knots[p], t1 = knots[cps.length], steps = Math.max(24, cps.length * 8);
    for (let s = 0; s <= steps; s++) {
      const t = Math.min(t0 + (t1 - t0) * s / steps, t1 - 1e-9);
      let k = p; while (k < cps.length - 1 && t >= knots[k + 1]) k++;
      const d = []; for (let j = 0; j <= p; j++) d.push({ x: cps[j + k - p].x, y: cps[j + k - p].y });
      for (let r = 1; r <= p; r++) for (let j = p; j >= r; j--) {
        const den = knots[j + 1 + k - r] - knots[j + k - p]; const al = den ? (t - knots[j + k - p]) / den : 0;
        d[j] = { x: (1 - al) * d[j - 1].x + al * d[j].x, y: (1 - al) * d[j - 1].y + al * d[j].y };
      }
      pts.push([d[p].x, d[p].y]);
    }
    return pts;
  }
  return (e.fitPoints && e.fitPoints.length ? e.fitPoints : cps).map((q) => [q.x, q.y]);
}

function convert(dxf) {
  const shapes = [], skipped = new Map();
  const layerColour = (name) => {
    const l = dxf.tables && dxf.tables.layer && dxf.tables.layer.layers && dxf.tables.layer.layers[name];
    return l && l.colorIndex && ACI[Math.abs(l.colorIndex)] || undefined;
  };
  const colourOf = (e) => (e.colorIndex && e.colorIndex !== 256 && e.colorIndex !== 0 ? ACI[e.colorIndex] : e.color && e.colorIndex !== 256 ? rgb(e.color) : layerColour(e.layer));

  // m: [a, b, c, d, tx, ty] maps block coordinates into the page (INSERT placement)
  const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  function walk(entities, m, depth) {
    for (const e of entities || []) {
      const c = colourOf(e);
      const P = (v) => apply(m, v.x, v.y);
      const scale = Math.hypot(m[0], m[1]);
      switch (e.type) {
        case 'LINE': { const [x1, y1] = P(e.vertices[0]), [x2, y2] = P(e.vertices[1]); shapes.push({ t: 'line', x1, y1, x2, y2, c }); break; }
        case 'LWPOLYLINE': case 'POLYLINE': {
          if (!e.vertices || e.vertices.length < 2) break;
          shapes.push({ t: 'poly', pts: bulgePoints(e.vertices, e.shape).map(([x, y]) => apply(m, x, y)), closed: !!e.shape, c }); break;
        }
        case 'CIRCLE': { const [cx, cy] = P(e.center); shapes.push({ t: 'circle', cx, cy, r: e.radius * scale, c }); break; }
        case 'ARC': { const [cx, cy] = P(e.center); const rot = Math.atan2(m[1], m[0]); shapes.push({ t: 'arc', cx, cy, r: e.radius * scale, a0: e.startAngle + rot, a1: e.endAngle + rot, c }); break; }
        case 'ELLIPSE': {
          const [cx, cy] = [e.center.x, e.center.y], mx = e.majorAxisEndPoint.x, my = e.majorAxisEndPoint.y;
          const a = Math.hypot(mx, my), b = a * e.axisRatio, rot = Math.atan2(my, mx);
          const t0 = e.startAngle ?? 0; let t1 = e.endAngle ?? Math.PI * 2; if (t1 <= t0) t1 += Math.PI * 2;
          const steps = 64, pts = [];
          for (let k = 0; k <= steps; k++) { const t = t0 + (t1 - t0) * k / steps; pts.push(apply(m, cx + a * Math.cos(t) * Math.cos(rot) - b * Math.sin(t) * Math.sin(rot), cy + a * Math.cos(t) * Math.sin(rot) + b * Math.sin(t) * Math.cos(rot))); }
          shapes.push({ t: 'poly', pts, closed: false, c }); break;
        }
        case 'SPLINE': { const pts = splinePoints(e).map(([x, y]) => apply(m, x, y)); if (pts.length > 1) shapes.push({ t: 'poly', pts, closed: !!e.closed, c }); break; }
        case 'TEXT': case 'MTEXT': {
          const at = e.startPoint || e.position; if (!at) break;
          const [x, y] = P(at);
          const text = String(e.text || '').replace(/\\P/g, ' ').replace(/\\[A-Za-z][^;]*;/g, '').replace(/[{}]/g, '');
          if (text.trim()) shapes.push({ t: 'text', x, y, h: (e.textHeight || e.height || 1) * scale, rot: e.rotation || 0, text, c });
          break;
        }
        case 'INSERT': {
          const block = dxf.blocks && dxf.blocks[e.name];
          if (!block || depth > 8) break;
          const sx = e.xScale ?? 1, sy = e.yScale ?? 1, r = (e.rotation || 0) * Math.PI / 180;
          const cos = Math.cos(r), sin = Math.sin(r), p = e.position || { x: 0, y: 0 }, base = block.position || { x: 0, y: 0 };
          const local = [cos * sx, sin * sx, -sin * sy, cos * sy, p.x - (cos * sx * base.x - sin * sy * base.y), p.y - (sin * sx * base.x + cos * sy * base.y)];
          const comp = [m[0] * local[0] + m[2] * local[1], m[1] * local[0] + m[3] * local[1], m[0] * local[2] + m[2] * local[3], m[1] * local[2] + m[3] * local[3],
            m[0] * local[4] + m[2] * local[5] + m[4], m[1] * local[4] + m[3] * local[5] + m[5]];
          walk(block.entities, comp, depth + 1);
          break;
        }
        default: skipped.set(e.type, (skipped.get(e.type) || 0) + 1);
      }
    }
  }
  walk(dxf.entities, [1, 0, 0, 1, 0, 0], 0);
  return { shapes, skipped };
}

export default {
  id: 'dxf', name: 'DXF', group: 'Engineering and drawings', exts: ['dxf'], mime: 'image/vnd.dxf',
  decode: {
    kind: 'drawing', status: 'lossy',
    note: '2D lines, polylines, arcs, circles, ellipses, splines, text and blocks are kept. Hatches, dimensions and 3D solids are skipped. Spline weights are ignored.',
    run: async (bytes, ctx) => {
      ctx.stage('Loading the DXF reader');
      const { default: DxfParser } = await import('dxf-parser');
      ctx.stage('Reading drawing');
      let dxf;
      try { dxf = new DxfParser().parseSync(decodeText(bytes)); }
      catch (e) { throw new ConvertError('This does not look like a text DXF file (binary DXF is not supported). ' + (e.message || '')); }
      if (!dxf) throw new ConvertError('Could not read this DXF file.');
      const { shapes, skipped } = convert(dxf);
      if (!shapes.length) throw new ConvertError('No drawable lines, arcs or text were found in this DXF.' + (skipped.size ? ` Skipped: ${[...skipped].map(([k, v]) => `${v} ${k}`).join(', ')}.` : ''));
      return { shapes };
    },
  },
};
