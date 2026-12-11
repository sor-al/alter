import { ConvertError } from '../core/errors.js';
import { decodeText } from '../lib/text.js';

// Calendars (.ics) and contact cards (.vcf) become a list of plain objects, so they can go to JSON, CSV, YAML, XLSX...
const unfold = (t) => t.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
const unesc = (s) => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
function parse(text, kind) {
  const items = []; let cur = null;
  for (const line of unfold(text.replace(/^\ufeff/, ''))) {
    const up = line.toUpperCase();
    if (up === `BEGIN:${kind}`) { cur = {}; continue; }
    if (up === `END:${kind}`) { if (cur) items.push(cur); cur = null; continue; }
    if (!cur) continue;
    const i = line.indexOf(':'); if (i < 1) continue;
    const [name, ...params] = line.slice(0, i).split(';'), key = name.replace(/^[^.]*\./, '').toLowerCase();
    let v = unesc(line.slice(i + 1));
    if (/^dt(start|end|stamp)$|^(due|created|last-modified)$/.test(key)) { const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z?))?$/.exec(v); if (m) v = m[4] ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${m[7]}` : `${m[1]}-${m[2]}-${m[3]}`; }
    if (key === 'n') v = v.split(';').filter(Boolean).reverse().join(' ');
    const type = params.map((p) => /^TYPE=(.*)/i.exec(p)?.[1]).filter(Boolean).join('/');
    const k = (key === 'tel' || key === 'email') && type ? `${key} (${type.toLowerCase()})` : key;
    cur[k] = k in cur ? `${cur[k]}; ${v}` : v;
  }
  if (!items.length) throw new ConvertError(`No ${kind === 'VEVENT' ? 'events' : 'contacts'} were found in this file.`);
  return { value: items };
}
const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const ics = (iso) => iso.replace(/[-:]/g, '').replace(/\.\d+/, '');
export default [
  { id: 'ics', name: 'Calendar (ICS)', group: 'Data', exts: ['ics', 'ical'], mime: 'text/calendar',
    decode: { kind: 'data', status: 'lossy', note: 'A list of events with their fields. Repeat rules and alarms are kept as text.', run: async (b) => parse(decodeText(b), 'VEVENT') },
    encode: { kind: 'data', status: 'lossy', note: 'Needs a list of events with summary, start and end (ISO dates). Other fields are dropped.', run: async ({ value }) => {
      if (!Array.isArray(value) || !value.every((e) => e && typeof e === 'object' && (e.summary || e.title || e.name))) throw new ConvertError('A calendar file needs a list of events that each have a "summary" (or title/name) and a "start".');
      const ev = value.map((e, i) => `BEGIN:VEVENT\r\nUID:alter-${i}@local\r\nDTSTAMP:19700101T000000Z\r\nSUMMARY:${esc(e.summary || e.title || e.name)}\r\n${e.start ? `DTSTART${/^\d{4}-\d\d-\d\d$/.test(e.start) ? ';VALUE=DATE' : ''}:${ics(String(e.start))}\r\n` : ''}${e.end ? `DTEND${/^\d{4}-\d\d-\d\d$/.test(e.end) ? ';VALUE=DATE' : ''}:${ics(String(e.end))}\r\n` : ''}${e.location ? `LOCATION:${esc(e.location)}\r\n` : ''}${e.description ? `DESCRIPTION:${esc(e.description)}\r\n` : ''}END:VEVENT\r\n`);
      return { bytes: new TextEncoder().encode(`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Alter//EN\r\n${ev.join('')}END:VCALENDAR\r\n`) };
    } } },
  { id: 'vcf', name: 'Contacts (vCard)', group: 'Data', exts: ['vcf', 'vcard'], mime: 'text/vcard',
    decode: { kind: 'data', status: 'lossy', note: 'A list of contacts with their fields. Photos are dropped.', run: async (b) => { const r = parse(decodeText(b), 'VCARD'); r.value = r.value.map(({ photo, ...x }) => x); return r; } },
    encode: { kind: 'data', status: 'lossy', note: 'Needs a list of contacts with fn (or name), tel, email, org. Other fields are dropped.', run: async ({ value }) => {
      if (!Array.isArray(value) || !value.every((c) => c && typeof c === 'object' && (c.fn || c.name))) throw new ConvertError('A contacts file needs a list of people that each have a "fn" (or name).');
      const cards = value.map((c) => `BEGIN:VCARD\r\nVERSION:3.0\r\nFN:${esc(c.fn || c.name)}\r\nN:;${esc(c.fn || c.name)};;;\r\n${Object.entries(c).filter(([k]) => /^(tel|email)/.test(k)).map(([k, v]) => `${k.startsWith('tel') ? 'TEL' : 'EMAIL'}:${esc(v)}\r\n`).join('')}${c.org ? `ORG:${esc(c.org)}\r\n` : ''}END:VCARD\r\n`);
      return { bytes: new TextEncoder().encode(cards.join('')) };
    } } },
];
