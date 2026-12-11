// A small PDF writer: documents become pages of text in the standard Helvetica fonts, and pictures become
// one full-page picture. No libraries. Characters outside Western European text are replaced with "?",
// because the standard fonts have no glyphs for them.
import { textOf } from './doc.js';

const WIDTH = { r: [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 761, 556, 0, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0, 0, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333, 944, 0, 500, 667, 278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611, 667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278, 556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500], b: [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 761, 556, 0, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0, 0, 278, 278, 500, 500, 350, 556, 1000, 333, 1000, 556, 333, 944, 0, 500, 667, 278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 611, 556, 278, 333, 333, 365, 556, 834, 834, 834, 611, 722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278, 611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556] };
const CP1252 = { 0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f };

function winAnsi(ch) {
  const c = ch.codePointAt(0);
  if (c === 9) return 32;
  if (c >= 32 && c < 127) return c;
  if (c >= 160 && c < 256) return c;
  if (CP1252[c]) return CP1252[c];
  if (c === 0x2212) return 0x2d;
  if (c === 0xa0 || c === 0x2009 || c === 0x202f || c === 0x2002 || c === 0x2003) return 32;
  return 63;
}
const encoder = new TextEncoder();
const FONT = (b, i) => (b ? (i ? 'F4' : 'F2') : (i ? 'F3' : 'F1'));

function buildPdf(objects, title) {
  const chunks = [], offsets = [];
  let pos = 0;
  const push = (data) => { const u = typeof data === 'string' ? encoder.encode(data) : data; chunks.push(u); pos += u.length; };
  push('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  objects.forEach((o, i) => {
    offsets.push(pos);
    if (o.stream) { push(`${i + 1} 0 obj\n<< ${o.dict} /Length ${o.stream.length} >>\nstream\n`); push(o.stream); push('\nendstream\nendobj\n'); }
    else push(`${i + 1} 0 obj\n${o.dict}\nendobj\n`);
  });
  const info = objects.length + 1;
  offsets.push(pos);
  push(`${info} 0 obj\n<< /Title (${String(title || '').replace(/[^\x20-\x7e]/g, '').replace(/([()\\\\])/g, '\\$1')}) /Producer (Alter) >>\nendobj\n`);
  const xref = pos;
  let x = `xref\n0 ${info + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) x += String(o).padStart(10, '0') + ' 00000 n \n';
  push(x + `trailer\n<< /Size ${info + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(pos);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

export async function documentToPdf({ blocks }, title) {
  const { zlibSync } = await import('fflate');
  numberLists(blocks);
  const PW = 595, PH = 842, M = 72, MAXW = PW - 2 * M;
  const pages = [[]];
  let y = PH - M, prevAfter = 0;
  const newPage = () => { pages.push([]); y = PH - M; prevAfter = 0; };
  const widthOf = (code, b, size) => ((b ? WIDTH.b : WIDTH.r)[code - 32] || 556) * size / 1000;
  const sizeFor = (bl) => (bl.type === 'h' ? [22, 18, 15, 13, 12, 11][Math.min(bl.level || 1, 6) - 1] : 11);

  for (const bl of blocks) {
    if (bl.type === 'pb') { if (pages.at(-1).length) newPage(); continue; }
    const size = sizeFor(bl), lead = size * 1.35, before = bl.type === 'h' ? size * 0.8 : 0, after = bl.type === 'li' ? 3 : bl.type === 'h' ? 6 : 8;
    const indent = bl.type === 'li' ? 22 : 0;
    // split into words, each a list of [code, bold, italic]
    const words = [[]]; const lineBreaks = new Set();
    for (const r of bl.runs) for (const ch of r.t) {
      if (ch === '\n') { words.push([]); lineBreaks.add(words.length - 1); words.push([]); continue; }
      if (ch === ' ' || ch === '\t' || ch === '\u00a0') { if (words.at(-1).length) words.push([]); continue; }
      words.at(-1).push({ code: winAnsi(ch), b: bl.type === 'h' || !!r.b, i: !!r.i });
    }
    const lines = [[]]; let x = 0;
    const wordWidth = (w) => w.reduce((n, c) => n + widthOf(c.code, c.b, size), 0);
    const space = widthOf(32, false, size);
    for (let k = 0; k < words.length; k++) {
      if (lineBreaks.has(k)) { lines.push([]); x = 0; continue; }
      let w = words[k];
      if (!w.length) continue;
      while (wordWidth(w) > MAXW - indent) {      // a word longer than a line is cut
        let n = 0, acc = 0; while (n < w.length && acc + widthOf(w[n].code, w[n].b, size) <= MAXW - indent) acc += widthOf(w[n++].code, w[n - 1].b, size);
        n = Math.max(n, 1);
        if (lines.at(-1).length) { lines.push([]); x = 0; }
        lines.at(-1).push({ w: w.slice(0, n), x: 0 }); lines.push([]); x = 0; w = w.slice(n);
      }
      if (!w.length) continue;
      const ww = wordWidth(w);
      if (x && x + space + ww > MAXW - indent) { lines.push([]); x = 0; }
      if (x) x += space;
      lines.at(-1).push({ w, x }); x += ww;
    }
    if (lines.length === 1 && !lines[0].length) lines[0] = [];
    y -= Math.max(before - prevAfter, 0);
    lines.forEach((line, li) => {
      if (y - lead < M - 4) newPage();
      y -= lead;
      const ops = pages.at(-1);
      if (li === 0 && bl.type === 'li') {
        const label = bl.ordered ? ordinal.get(bl) + '.' : String.fromCharCode(92) + '225';
        ops.push(`BT /F1 ${size} Tf ${M + 4} ${y.toFixed(2)} Td (${label}) Tj ET`);
      }
      for (const seg of line) {
        // consecutive characters with the same style share one text operation
        let cx = M + indent + seg.x, i = 0;
        while (i < seg.w.length) {
          let j = i; const s = seg.w[i];
          while (j < seg.w.length && seg.w[j].b === s.b && seg.w[j].i === s.i) j++;
          const part = seg.w.slice(i, j);
          const text = part.map((c) => (c.code === 40 || c.code === 41 || c.code === 92 ? '\\' + String.fromCharCode(c.code) : c.code < 32 ? ' ' : c.code > 126 ? '\\' + c.code.toString(8).padStart(3, '0') : String.fromCharCode(c.code))).join('');
          ops.push(`BT /${FONT(s.b, s.i)} ${size} Tf ${cx.toFixed(2)} ${y.toFixed(2)} Td (${text}) Tj ET`);
          cx += part.reduce((n, c) => n + widthOf(c.code, c.b, size), 0);
          i = j;
        }
      }
    });
    y -= after; prevAfter = after;
  }

  const objs = [{ dict: '<< /Type /Catalog /Pages 2 0 R >>' }, null];
  for (const [n, name] of [[3, 'Helvetica'], [4, 'Helvetica-Bold'], [5, 'Helvetica-Oblique'], [6, 'Helvetica-BoldOblique']]) objs[n - 1] = { dict: `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>` };
  const kids = [];
  pages.forEach((ops, i) => {
    const pageNo = 7 + i * 2;
    kids.push(`${pageNo} 0 R`);
    objs[pageNo - 1] = { dict: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >> >> /Contents ${pageNo + 1} 0 R >>` };
    objs[pageNo] = { dict: '/Filter /FlateDecode', stream: zlibSync(encoder.encode(ops.join('\n'))) };
  });
  objs[1] = { dict: `<< /Type /Pages /Count ${pages.length} /Kids [${kids.join(' ')}] >>` };
  return buildPdf(objs, title);
}
// numbering for ordered list items (restarts after anything that is not a list item)
const ordinal = new WeakMap();
export function numberLists(blocks) {
  let n = 0;
  for (const b of blocks) { if (b.type === 'li' && b.ordered) ordinal.set(b, ++n); else n = b.type === 'li' ? n : 0; }
}

export async function imageToPdf({ width, height, data }, title) {
  const { zlibSync } = await import('fflate');
  const n = width * height, rgb = new Uint8Array(n * 3);
  let alpha = null;
  for (let i = 0; i < n; i++) { rgb[i * 3] = data[i * 4]; rgb[i * 3 + 1] = data[i * 4 + 1]; rgb[i * 3 + 2] = data[i * 4 + 2]; if (data[i * 4 + 3] !== 255) { alpha ||= new Uint8Array(n).fill(255); } }
  if (alpha) for (let i = 0; i < n; i++) alpha[i] = data[i * 4 + 3];
  const scale = Math.min(0.75, 14400 / Math.max(width, height)), pw = Math.max(1, Math.round(width * scale * 100) / 100), ph = Math.max(1, Math.round(height * scale * 100) / 100);
  const objs = [
    { dict: '<< /Type /Catalog /Pages 2 0 R >>' },
    { dict: '<< /Type /Pages /Count 1 /Kids [3 0 R] >>' },
    { dict: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>` },
    { dict: '/Filter /FlateDecode', stream: zlibSync(encoder.encode(`q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`)) },
    { dict: `/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode${alpha ? ' /SMask 6 0 R' : ''}`, stream: zlibSync(rgb, { level: 6 }) },
  ];
  if (alpha) objs.push({ dict: `/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode`, stream: zlibSync(alpha, { level: 6 }) });
  return buildPdf(objs, title);
}
