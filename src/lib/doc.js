// The neutral shape for documents:
//   { blocks: [ { type: 'h', level: 1..6, runs }, { type: 'p', runs }, { type: 'li', ordered: bool, runs }, { type: 'pb' } ] }
// where runs = [ { t: 'text', b?: true, i?: true } ]. "\n" inside text is a line break, "\t" a tab.
// Text, Markdown, HTML, Word and PDF all convert through this, so only these things survive between them:
// headings, paragraphs, bold, italic, simple lists and page breaks.
import { ConvertError } from '../core/errors.js';

export const run = (t, extra) => ({ t, ...extra });
export const para = (text) => ({ type: 'p', runs: text ? [run(text)] : [] });
export const textOf = (runs) => runs.map((r) => r.t).join('');

function mergeRuns(runs) {
  const out = [];
  for (const r of runs) {
    if (!r.t) continue;
    const last = out.at(-1);
    if (last && !!last.b === !!r.b && !!last.i === !!r.i) last.t += r.t; else out.push({ ...r });
  }
  return out;
}
export const clean = mergeRuns;

export function checkDocument(doc, name) {
  const real = doc.blocks.filter((b) => b.type !== 'pb' && textOf(b.runs || []).trim());
  if (!real.length) throw new ConvertError(`This ${name} file has no text in it.`);
  return doc;
}

// ---------- plain text ----------
export function parseText(text) {
  const blocks = [];
  for (const chunk of text.replace(/\r\n?/g, '\n').replace(/\f/g, '\n\f\n').split(/\n{2,}/)) {
    if (chunk.trim() === '\f') { blocks.push({ type: 'pb' }); continue; }
    const t = chunk.replace(/^\n+|\n+$/g, '');
    if (t.trim()) blocks.push({ type: 'p', runs: [run(t)] });
  }
  return { blocks };
}
export function writeText({ blocks }) {
  const out = [];
  let n = 0;
  for (const b of blocks) {
    if (b.type === 'pb') { out.push('\f'); n = 0; continue; }
    const t = textOf(b.runs);
    if (b.type === 'li') out.push((b.ordered ? `${++n}. ` : '- ') + t.replace(/\n/g, '\n   '));
    else { n = 0; out.push(t); }
  }
  // list items sit tightly together; everything else is separated by a blank line
  let s = '';
  blocks.forEach((b, i) => { s += out[i] + (blocks[i + 1] && b.type === 'li' && blocks[i + 1].type === 'li' ? '\n' : '\n\n'); });
  return s.replace(/\n+$/, '\n');
}

// ---------- Markdown ----------
function inline(text) {
  const runs = [];
  let b = false, i = false, buf = '';
  const flush = () => { if (buf) runs.push({ t: buf, ...(b && { b }), ...(i && { i }) }); buf = ''; };
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/`([^`]*)`/g, '$1').replace(/<\/?[a-z][^>]*>/gi, '');
  for (let k = 0; k < text.length; k++) {
    const c = text[k];
    if (c === '\\' && k + 1 < text.length) { buf += text[++k]; continue; }
    if ((c === '*' || c === '_') && text[k + 1] === c) { flush(); b = !b; k++; continue; }
    if (c === '*' || (c === '_' && !/\w/.test(text[k - 1] || ' ') !== !/\w/.test(text[k + 1] || ' '))) { flush(); i = !i; continue; }
    buf += c;
  }
  flush();
  return runs;
}
export function parseMarkdown(text) {
  const blocks = [];
  let para = [], fence = false;
  const endPara = () => { if (para.length) blocks.push({ type: 'p', runs: clean(inline(para.join(' ').replace(/\x00 ?/g, '\n'))) }); para = []; };
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^\s*(```|~~~)/.test(raw)) { endPara(); fence = !fence; continue; }
    if (fence) { blocks.push({ type: 'p', runs: [run(raw)] }); continue; }
    let m;
    if (!raw.trim()) { endPara(); continue; }
    if ((m = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(raw))) { endPara(); blocks.push({ type: 'h', level: m[1].length, runs: clean(inline(m[2])) }); continue; }
    if (/^ {0,3}([-*_])( ?\1){2,}\s*$/.test(raw)) { endPara(); continue; }
    if ((m = /^\s*(?:([-*+])|(\d+)[.)])\s+(.*)$/.exec(raw))) { endPara(); blocks.push({ type: 'li', ordered: !!m[2], runs: clean(inline(m[3])) }); continue; }
    if (/^\s*>/.test(raw)) { para.push(raw.replace(/^\s*>+\s?/, '')); continue; }
    para.push(/ {2}$/.test(raw) ? raw.trimEnd() + '\x00' : raw.trim());
  }
  endPara();
  return { blocks };
}
const mdEscape = (s) => s.replace(/([\\`*_[\]])/g, '\\$1').replace(/^(\s*)([#>+-]|\d+[.)])(\s)/, '$1\\$2$3');
function mdRuns(runs) {
  return runs.map((r) => {
    const m = r.t.match(/^(\s*)([\s\S]*?)(\s*)$/), core = mdEscape(m[2]).replace(/\n/g, '  \n');
    if (!core) return r.t;
    const mark = (r.b ? '**' : '') + (r.i ? '*' : '');
    return m[1] + mark + core + mark.split('').reverse().join('') + m[3];
  }).join('');
}
export function writeMarkdown({ blocks }) {
  let s = '', n = 0;
  blocks.forEach((b, i) => {
    const next = blocks[i + 1];
    if (b.type === 'pb') { s += '---\n\n'; n = 0; return; }
    const t = mdRuns(b.runs);
    if (b.type === 'h') { s += '#'.repeat(b.level || 1) + ' ' + t.replace(/\n/g, ' ') + '\n\n'; n = 0; }
    else if (b.type === 'li') { s += (b.ordered ? `${++n}. ` : '- ') + t.replace(/\n/g, ' ') + (next && next.type === 'li' ? '\n' : '\n\n'); }
    else { s += t + '\n\n'; n = 0; }
  });
  return s.replace(/\n+$/, '\n');
}

// ---------- HTML ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '©', reg: '®', hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bull: '•', euro: '€', pound: '£', yen: '¥', deg: '°', times: '×' };
export function decodeEntities(s) {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m; }
    return ENT[e.toLowerCase()] ?? m;
  });
}
export const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function parseHtml(text) {
  const blocks = [];
  let runs = [], b = 0, i = 0, skip = 0, pre = 0, kind = { type: 'p' };
  const lists = [];
  const flush = () => {
    const merged = mergeRuns(runs.map((r) => ({ ...r, t: r.t })));
    while (merged.length && !pre) { const f = merged[0]; f.t = f.t.replace(/^\s+/, ''); if (f.t) break; merged.shift(); }
    while (merged.length && !pre) { const l = merged.at(-1); l.t = l.t.replace(/\s+$/, ''); if (l.t) break; merged.pop(); }
    if (merged.length) blocks.push({ ...kind, runs: merged });
    runs = []; kind = { type: 'p' };
  };
  const re = /<!--[\s\S]*?-->|<[^>]*>|[^<]+/g;
  for (const tok of text.match(re) || []) {
    if (tok[0] !== '<') {
      if (skip) continue;
      let t = decodeEntities(tok);
      if (!pre) t = t.replace(/\s+/g, ' ');
      if (t) runs.push({ t, ...(b && { b: true }), ...(i && { i: true }) });
      continue;
    }
    const m = /^<(\/?)([a-z][a-z0-9]*)/i.exec(tok);
    if (!m) continue;
    const close = !!m[1], tag = m[2].toLowerCase();
    if (['script', 'style', 'head', 'title', 'svg', 'noscript'].includes(tag)) { skip = Math.max(0, skip + (close ? -1 : 1)); continue; }
    if (skip) continue;
    if (tag === 'b' || tag === 'strong') b += close ? -1 : 1;
    else if (tag === 'i' || tag === 'em' || tag === 'cite') i += close ? -1 : 1;
    else if (tag === 'br') runs.push({ t: '\n', ...(b && { b: true }) });
    else if (tag === 'hr') flush();
    else if (tag === 'ul' || tag === 'ol') { flush(); if (close) lists.pop(); else lists.push(tag === 'ol'); }
    else if (/^h[1-6]$/.test(tag)) { flush(); if (!close) kind = { type: 'h', level: +tag[1] }; }
    else if (tag === 'li') { flush(); if (!close) kind = { type: 'li', ordered: !!lists.at(-1) }; }
    else if (tag === 'pre') { flush(); pre += close ? -1 : 1; if (pre < 0) pre = 0; }
    else if (['p', 'div', 'tr', 'table', 'blockquote', 'section', 'article', 'header', 'footer', 'figure', 'dt', 'dd', 'main', 'nav', 'aside'].includes(tag)) flush();
    else if ((tag === 'td' || tag === 'th') && !close) runs.push({ t: ' ' });
  }
  flush();
  return { blocks };
}
export function writeHtml({ blocks }, title = 'Document') {
  const body = [];
  const inl = (runs) => runs.map((r) => {
    let s = escapeHtml(r.t).replace(/\n/g, '<br>\n').replace(/\t/g, '&emsp;');
    if (r.i) s = `<em>${s}</em>`;
    if (r.b) s = `<strong>${s}</strong>`;
    return s;
  }).join('');
  let open = null;
  const closeList = () => { if (open) { body.push(`</${open}>`); open = null; } };
  for (const bl of blocks) {
    if (bl.type === 'li') {
      const tag = bl.ordered ? 'ol' : 'ul';
      if (open !== tag) { closeList(); body.push(`<${tag}>`); open = tag; }
      body.push(`<li>${inl(bl.runs)}</li>`);
      continue;
    }
    closeList();
    if (bl.type === 'h') body.push(`<h${bl.level || 1}>${inl(bl.runs)}</h${bl.level || 1}>`);
    else if (bl.type === 'pb') body.push('<hr>');
    else body.push(`<p>${inl(bl.runs)}</p>`);
  }
  closeList();
  return `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${escapeHtml(title)}</title>\n<style>body{max-width:42rem;margin:2rem auto;padding:0 1rem;font:1rem/1.6 system-ui,sans-serif}</style>\n</head>\n<body>\n${body.join('\n')}\n</body>\n</html>\n`;
}
