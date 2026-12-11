// Rich Text Format: a small reader and writer for text, bold, italic, paragraphs and Unicode.
import { clean } from './doc.js';

const CP1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
const SKIP = new Set(['fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'object', 'header', 'footer', 'footnote', 'listtable', 'listoverridetable', 'generator', 'filetbl', 'revtbl', 'themedata', 'datastore']);

export function readRtf(text) {
  if (!text.trimStart().startsWith('{\\rtf')) return null;
  const blocks = [];
  let runs = [], buf = '', state = { b: false, i: false, skip: false, uc: 1 };
  const stack = [];
  let skipChars = 0, level = 0, headingFs = 0, bodyFs = 0;
  const flushText = () => { if (buf) { runs.push({ t: buf, ...(state.b && { b: true }), ...(state.i && { i: true }) }); buf = ''; } };
  const endPara = () => { flushText(); const r = clean(runs); if (r.length) blocks.push({ type: 'p', runs: r }); runs = []; };
  const re = /\\([a-zA-Z]+)(-?\d+)? ?|\\'([0-9a-fA-F]{2})|\\([\\{}~_\-*\n\r])|([{}])|([^\\{}]+)/g;
  let m, ignoreNext = false;
  while ((m = re.exec(text))) {
    if (m[5] === '{') { stack.push({ ...state }); level++; }
    else if (m[5] === '}') { flushText(); state = stack.pop() || state; level--; }
    else if (m[4] !== undefined) {
      if (m[4] === '*') state.skip = true;
      else if (!state.skip) { if (m[4] === '~') buf += ' '; else if (m[4] === '_') buf += '‑'; else if (m[4] === '\\' || m[4] === '{' || m[4] === '}') buf += m[4]; }
    } else if (m[3] !== undefined) {
      if (skipChars > 0) { skipChars--; continue; }
      if (!state.skip) { const c = parseInt(m[3], 16); buf += c >= 0x80 && c < 0xa0 ? CP1252[c - 0x80] : String.fromCharCode(c); }
    } else if (m[1] !== undefined) {
      const w = m[1], n = m[2] === undefined ? null : Number(m[2]);
      if (SKIP.has(w)) state.skip = true;
      else if (state.skip) continue;
      else if (w === 'par' || w === 'sect') endPara();
      else if (w === 'line') buf += '\n';
      else if (w === 'tab') buf += '\t';
      else if (w === 'page') { endPara(); blocks.push({ type: 'pb' }); }
      else if (w === 'b') { flushText(); state.b = n !== 0; }
      else if (w === 'i') { flushText(); state.i = n !== 0; }
      else if (w === 'pard') { flushText(); state.b = false; state.i = false; }
      else if (w === 'uc') state.uc = n ?? 1;
      else if (w === 'u') { buf += String.fromCharCode(n < 0 ? n + 65536 : n); skipChars = state.uc; }
      else if (w === 'bullet') buf += '•';
      else if (w === 'emdash') buf += '—'; else if (w === 'endash') buf += '–';
      else if (w === 'lquote') buf += '‘'; else if (w === 'rquote') buf += '’'; else if (w === 'ldblquote') buf += '“'; else if (w === 'rdblquote') buf += '”';
    } else if (m[6] !== undefined && !state.skip) {
      let t = m[6].replace(/[\r\n]/g, '');
      while (skipChars > 0 && t) { t = t.slice(1); skipChars--; }
      buf += t;
    }
  }
  endPara();
  return { blocks };
}

const rtfText = (s) => [...s].map((c) => {
  const n = c.codePointAt(0);
  if (c === '\\' || c === '{' || c === '}') return '\\' + c;
  if (c === '\n') return '\\line ';
  if (c === '\t') return '\\tab ';
  if (n < 128) return c;
  if (n > 0xffff) { const h = n - 0x10000; return `\\u${((h >> 10) + 0xd800) - 65536}?\\u${((h & 1023) + 0xdc00) - 65536}?`; }
  return `\\u${n > 32767 ? n - 65536 : n}?`;
}).join('');
export function writeRtf({ blocks }) {
  const body = [];
  let n = 0;
  for (const b of blocks) {
    if (b.type === 'pb') { body.push('\\page'); n = 0; continue; }
    const text = b.runs.map((r) => `${r.b ? '\\b ' : ''}${r.i ? '\\i ' : ''}${rtfText(r.t)}${r.i ? '\\i0 ' : ''}${r.b ? '\\b0 ' : ''}`).join('');
    if (b.type === 'h') { n = 0; body.push(`\\pard\\sb240\\sa80\\b\\fs${[40, 32, 28, 26, 24, 22][Math.min(b.level || 1, 6) - 1]} ${text}\\b0\\fs22\\par`); }
    else if (b.type === 'li') body.push(`\\pard\\li720\\fi-360\\sa60 ${b.ordered ? ++n + '.' : '\\u8226?'}\\tab ${text}\\par`);
    else { n = 0; body.push(`\\pard\\sa160 ${text}\\par`); }
  }
  return `{\\rtf1\\ansi\\ansicpg1252\\deff0{\\fonttbl{\\f0\\fswiss Calibri;}}\\f0\\fs22\n${body.join('\n')}\n}`;
}
