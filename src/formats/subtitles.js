import { ConvertError } from '../core/errors.js';
import { decodeText } from '../lib/text.js';
import { fmtTime, parseCueBlocks, parseTime, writeSrt, writeVtt } from '../lib/subs.js';

const enc = (s) => new TextEncoder().encode(s);
const NOTE = 'Text and timing are kept; styling, positions and colours are dropped.';
const opts = [{ id: 'shift', label: 'Shift all times by (seconds)', type: 'number', min: -3600, max: 3600, value: 0 }];
const shifted = (cues, o) => { const s = Math.round((Number(o.shift) || 0) * 1000); return s ? cues.map((c) => ({ ...c, start: Math.max(0, c.start + s), end: Math.max(0, c.end + s) })) : cues; };
const reader = (what) => async (bytes, ctx) => ({ cues: shifted(parseCueBlocks(decodeText(bytes), what), ctx.options) });

function readAss(text) {
  const cues = []; let fmt = null;
  for (const line of text.replace(/^\ufeff/, '').split(/\r?\n/)) {
    if (/^Format:/i.test(line) && !fmt && /Start/.test(line)) fmt = line.slice(7).split(',').map((s) => s.trim().toLowerCase());
    else if (/^Dialogue:/i.test(line) && fmt) {
      const parts = line.slice(9).split(','), i = (k) => fmt.indexOf(k), last = fmt.length - 1;
      const start = parseTime(parts[i('start')]), end = parseTime(parts[i('end')]);
      const t = parts.slice(last).join(',').replace(/\{[^}]*\}/g, '').replace(/\\N/gi, '\n').replace(/\\h/g, ' ').trim();
      if (start !== null && end !== null && t) cues.push({ start, end, text: t });
    }
  }
  if (!cues.length) throw new ConvertError('No subtitles were found in this ASS/SSA file.');
  return cues;
}
const assTime = (ms) => { const c = Math.round(ms / 10), h = Math.floor(c / 360000), m = Math.floor(c / 6000) % 60, s = Math.floor(c / 100) % 60; return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`; };

function readLrc(text) {
  const lines = [];
  for (const line of text.replace(/^\ufeff/, '').split(/\r?\n/)) {
    const times = [...line.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)], t = line.replace(/\[[^\]]*\]/g, '').trim();
    for (const m of times) lines.push({ start: Math.round((+m[1] * 60 + parseFloat(m[2].replace(':', '.'))) * 1000), text: t });
  }
  lines.sort((a, b) => a.start - b.start);
  const cues = lines.filter((l) => l.text).map((l, i, a) => ({ start: l.start, end: a[i + 1] ? a[i + 1].start : l.start + 4000, text: l.text }));
  if (!cues.length) throw new ConvertError('No timed lyrics were found in this LRC file.');
  return cues;
}

export default [
  { id: 'srt', name: 'SubRip (SRT)', group: 'Subtitles', exts: ['srt'], mime: 'application/x-subrip',
    decode: { kind: 'subtitles', status: 'lossy', note: NOTE, options: opts, run: reader('SRT') },
    encode: { kind: 'subtitles', status: 'local', run: async ({ cues }) => ({ bytes: enc(writeSrt(cues)) }) } },
  { id: 'vtt', name: 'WebVTT', group: 'Subtitles', exts: ['vtt'], mime: 'text/vtt',
    decode: { kind: 'subtitles', status: 'lossy', note: NOTE, options: opts, run: reader('WebVTT') },
    encode: { kind: 'subtitles', status: 'local', run: async ({ cues }) => ({ bytes: enc(writeVtt(cues)) }) } },
  { id: 'sbv', name: 'YouTube SBV', group: 'Subtitles', exts: ['sbv'], mime: 'text/plain',
    decode: { kind: 'subtitles', status: 'lossy', note: NOTE, options: opts, run: async (bytes, ctx) => ({ cues: shifted(parseCueBlocks(decodeText(bytes), 'SBV'), ctx.options) }) },
    encode: { kind: 'subtitles', status: 'local', run: async ({ cues }) => ({ bytes: enc(cues.map((c) => `${fmtTime(c.start, '.').replace(/^0(\d:)/, '$1')},${fmtTime(c.end, '.').replace(/^0(\d:)/, '$1')}\n${c.text}\n`).join('\n')) }) } },
  { id: 'ass', name: 'ASS / SSA', group: 'Subtitles', exts: ['ass', 'ssa'], mime: 'text/x-ssa',
    decode: { kind: 'subtitles', status: 'lossy', note: NOTE, options: opts, run: async (bytes, ctx) => ({ cues: shifted(readAss(decodeText(bytes)), ctx.options) }) },
    encode: { kind: 'subtitles', status: 'local', note: 'Plain default styling.', run: async ({ cues }) => ({ bytes: enc(`[Script Info]\nScriptType: v4.00+\nPlayResX: 1280\nPlayResY: 720\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,30,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n${cues.map((c) => `Dialogue: 0,${assTime(c.start)},${assTime(c.end)},Default,,0,0,0,,${c.text.replace(/\n/g, '\\N')}`).join('\n')}\n`) }) } },
  { id: 'lrc', name: 'LRC lyrics', group: 'Subtitles', exts: ['lrc'], mime: 'text/plain',
    decode: { kind: 'subtitles', status: 'lossy', note: 'Each line lasts until the next one starts.', options: opts, run: async (bytes, ctx) => ({ cues: shifted(readLrc(decodeText(bytes)), ctx.options) }) },
    encode: { kind: 'subtitles', status: 'lossy', note: 'Only start times are kept (end times and line breaks inside a cue are dropped).', run: async ({ cues }) => ({ bytes: enc(cues.map((c) => { const t = Math.round(c.start / 10), m = Math.floor(t / 6000), s = (t % 6000) / 100; return `[${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}]${c.text.replace(/\n/g, ' ')}`; }).join('\n') + '\n') }) } },
];
