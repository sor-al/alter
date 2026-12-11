// Reads the text out of a PDF with pdf.js (Apache-2.0), then rebuilds headings, paragraphs and lists
// from where each line sits on the page and how big it is. A PDF stores positioned text, not paragraphs,
// so this is a good guess, not the original layout. Pictures are not read, and scanned pages have no text.
import { ConvertError } from '../core/errors.js';
import { clean } from './doc.js';

const BULLET = /^[•◦▪▫·‣∙●○■□–—*-]\s+/;
const NUMBERED = /^\d{1,3}[.)]\s+/;

export async function readPdf(bytes, ctx) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  // pdf.js normally starts its own worker; here it runs inside Alter's worker, from the same bundle.
  globalThis.pdfjsWorker ||= await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
  let pdf, task;
  try {
    task = pdfjs.getDocument({
      data: bytes.slice(), isEvalSupported: false, useWorkerFetch: false, disableFontFace: true, useSystemFonts: false,
      isOffscreenCanvasSupported: false, isImageDecoderSupported: false, disableWorkerRendering: true, verbosity: 0,
    });
    pdf = await task.promise;
  } catch (e) {
    if (e && e.name === 'PasswordException') throw new ConvertError('This PDF is protected with a password. Remove the password in the program that made it, then try again.');
    throw new ConvertError('This PDF cannot be read. It may be damaged.');
  }
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    ctx.progress((n - 1) / pdf.numPages);
    const page = await pdf.getPage(n);
    pages.push(linesOf((await page.getTextContent()).items));
    page.cleanup();
  }
  await task.destroy();
  const all = pages.flat();
  if (!all.some((l) => l.text.trim())) throw new ConvertError('This PDF has no text Alter can read. It is probably scanned pictures of pages, and Alter cannot recognise text in pictures.');

  // The usual text size is the one most characters use.
  const tally = new Map();
  for (const l of all) tally.set(l.size, (tally.get(l.size) || 0) + l.text.length);
  const body = [...tally].sort((a, b) => b[1] - a[1])[0][0] || 10;

  const blocks = [];
  pages.forEach((lines, pi) => {
    if (!lines.length) return;
    if (pi > 0 && blocks.length) blocks.push({ type: 'pb' });
    let cur = null, prev = null;
    const end = () => { if (cur) { cur.runs = clean(cur.runs); if (cur.runs.length) blocks.push(cur); } cur = null; };
    for (const l of lines) {
      const ratio = l.size / body, text = l.text.trim();
      if (!text) { end(); prev = null; continue; }
      const gap = prev ? prev.y - l.y : 0;
      if (ratio >= 1.15 && text.length < 120) {
        end(); blocks.push({ type: 'h', level: ratio >= 1.7 ? 1 : ratio >= 1.35 ? 2 : 3, runs: [{ t: text }] });
        prev = null; continue;
      }
      const li = BULLET.test(text) ? { ordered: false, t: text.replace(BULLET, '') } : NUMBERED.test(text) ? { ordered: true, t: text.replace(NUMBERED, '') } : null;
      const joins = cur && !li && gap > 0 && gap < body * 1.9 && (cur.type !== 'li' || l.x > cur.x - 1);
      if (li) { end(); cur = { type: 'li', ordered: li.ordered, runs: [{ t: li.t }], x: l.x }; }
      else if (joins) {
        const last = cur.runs.at(-1);
        if (/[a-zà-ÿ]-$/.test(last.t) && /^[a-zà-ÿ]/.test(text)) last.t = last.t.slice(0, -1) + text; else last.t += ' ' + text;
      } else { end(); cur = { type: 'p', runs: [{ t: text }], x: l.x }; }
      prev = l;
    }
    end();
  });
  for (const b of blocks) delete b.x;
  return { blocks };
}

function linesOf(items) {
  const lines = [];
  let line = null, last = null;
  const flush = () => { if (line) lines.push(line); line = null; last = null; };
  for (const it of items) {
    if (!('str' in it)) continue;
    const size = Math.round((it.height || Math.abs(it.transform[3]) || 10) * 2) / 2, x = it.transform[4], y = it.transform[5];
    if (!it.str && !it.hasEOL) continue;
    if (line && Math.abs(y - line.y) > Math.max(2, line.size * 0.5)) flush();
    if (!line) line = { text: '', y, x, size };
    if (it.str) {
      if (last && line.text && !/\s$/.test(line.text) && !/^\s/.test(it.str) && x - (last.x + last.width) > size * 0.12) line.text += ' ';
      line.text += it.str;
      if (size > line.size) line.size = size;
      last = { x, width: it.width || 0 };
    }
    if (it.hasEOL) flush();
  }
  flush();
  return lines.filter((l) => l.text.trim() || true);
}
