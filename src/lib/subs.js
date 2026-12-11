// Subtitles share one shape: { cues: [ { start, end, text } ] } with times in milliseconds.
import { ConvertError } from '../core/errors.js';

export const fmtTime = (ms, sep) => {
  ms = Math.max(0, Math.round(ms));
  const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, f = ms % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${sep}${String(f).padStart(3, '0')}`;
};
export function parseTime(s) {
  const m = /^(?:(\d+):)?(\d+):(\d+)(?:[.,](\d{1,3}))?$/.exec(s.trim());
  if (!m) return null;
  return ((+(m[1] || 0) * 60 + +m[2]) * 60 + +m[3]) * 1000 + (m[4] ? Math.round(+('0.' + m[4]) * 1000) : 0);
}
const strip = (t) => t.replace(/<\/?(?:i|b|u|s|font|c|v|ruby|rt|lang)[^>]*>/gi, '').replace(/\{\\[^}]*\}/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');

export function parseCueBlocks(text, what) {
  const cues = [];
  const blocks = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/);
  for (const b of blocks) {
    const lines = b.split('\n'), at = lines.findIndex((l) => l.includes('-->'));
    if (at < 0) continue;
    const m = /^\s*([\d:.,]+)\s*-->\s*([\d:.,]+)/.exec(lines[at]);
    const start = m && parseTime(m[1]), end = m && parseTime(m[2]);
    if (start === null || end === null || !m) continue;
    const t = strip(lines.slice(at + 1).join('\n')).trim();
    if (t) cues.push({ start, end, text: t });
  }
  if (!cues.length) throw new ConvertError(`No subtitles were found in this ${what} file.`);
  return cues;
}
export const writeSrt = (cues) => cues.map((c, i) => `${i + 1}\n${fmtTime(c.start, ',')} --> ${fmtTime(c.end, ',')}\n${c.text}\n`).join('\n');
export const writeVtt = (cues) => 'WEBVTT\n\n' + cues.map((c) => `${fmtTime(c.start, '.')} --> ${fmtTime(c.end, '.')}\n${c.text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}\n`).join('\n');
