// The neutral 2D drawing: { shapes: [...], layers } -> SVG text.
// shapes: {t:'line',x1,y1,x2,y2} {t:'poly',pts:[[x,y]],closed} {t:'circle',cx,cy,r}
//         {t:'arc',cx,cy,r,a0,a1} (radians, counter-clockwise) {t:'text',x,y,h,rot,text}
// each shape also has colour (css) in `c`.
import { xmlEscape } from './text.js';

const f = (n) => +n.toFixed(4);

export function boundsOf(shapes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y) => { if (!isFinite(x) || !isFinite(y)) return; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  for (const s of shapes) {
    if (s.t === 'line') { add(s.x1, s.y1); add(s.x2, s.y2); }
    else if (s.t === 'poly') s.pts.forEach((p) => add(p[0], p[1]));
    else if (s.t === 'circle') { add(s.cx - s.r, s.cy - s.r); add(s.cx + s.r, s.cy + s.r); }
    else if (s.t === 'arc') {
      add(s.cx + s.r * Math.cos(s.a0), s.cy + s.r * Math.sin(s.a0));
      add(s.cx + s.r * Math.cos(s.a1), s.cy + s.r * Math.sin(s.a1));
      for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2; if (inArc(a, s.a0, s.a1)) add(s.cx + s.r * Math.cos(a), s.cy + s.r * Math.sin(a)); }
    } else if (s.t === 'text') { add(s.x, s.y); add(s.x + s.h * s.text.length * 0.55, s.y + s.h); }
  }
  return x0 === Infinity ? null : { x0, y0, x1, y1 };
}

function inArc(a, a0, a1) {
  const tau = Math.PI * 2, n = (v) => ((v % tau) + tau) % tau;
  return n(a - a0) <= n(a1 - a0);
}

export function encodeSvg({ shapes }) {
  const b = boundsOf(shapes) || { x0: 0, y0: 0, x1: 100, y1: 100 };
  const w = Math.max(b.x1 - b.x0, 1e-6), h = Math.max(b.y1 - b.y0, 1e-6);
  const pad = Math.max(w, h) * 0.02;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(b.x0 - pad)} ${f(-b.y1 - pad)} ${f(w + 2 * pad)} ${f(h + 2 * pad)}" width="${f(Math.min(1600, 1600 * w / Math.max(w, h)))}" fill="none" stroke="#000" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">`];
  // DXF's y axis points up; SVG's points down. Flip once, here.
  out.push('<g transform="scale(1,-1)">');
  const stroke = (s) => (s.c ? ` stroke="${s.c}"` : '');
  for (const s of shapes) {
    if (s.t === 'line') out.push(`<line x1="${f(s.x1)}" y1="${f(s.y1)}" x2="${f(s.x2)}" y2="${f(s.y2)}"${stroke(s)} vector-effect="non-scaling-stroke"/>`);
    else if (s.t === 'poly') out.push(`<${s.closed ? 'polygon' : 'polyline'} points="${s.pts.map((p) => f(p[0]) + ',' + f(p[1])).join(' ')}"${stroke(s)} vector-effect="non-scaling-stroke"/>`);
    else if (s.t === 'circle') out.push(`<circle cx="${f(s.cx)}" cy="${f(s.cy)}" r="${f(s.r)}"${stroke(s)} vector-effect="non-scaling-stroke"/>`);
    else if (s.t === 'arc') {
      const sweepAngle = ((s.a1 - s.a0) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      const x0 = s.cx + s.r * Math.cos(s.a0), y0 = s.cy + s.r * Math.sin(s.a0);
      const x1 = s.cx + s.r * Math.cos(s.a1), y1 = s.cy + s.r * Math.sin(s.a1);
      out.push(`<path d="M${f(x0)} ${f(y0)}A${f(s.r)} ${f(s.r)} 0 ${sweepAngle > Math.PI ? 1 : 0} 1 ${f(x1)} ${f(y1)}"${stroke(s)} vector-effect="non-scaling-stroke"/>`);
    } else if (s.t === 'text') {
      // text sits in the flipped world, so flip it back around its own anchor
      out.push(`<text transform="translate(${f(s.x)} ${f(s.y)}) rotate(${f(-(s.rot || 0))}) scale(1,-1)" font-size="${f(s.h)}" font-family="sans-serif" fill="${s.c || '#000'}" stroke="none">${xmlEscape(s.text)}</text>`);
    }
  }
  out.push('</g></svg>');
  return out.join('\n');
}
