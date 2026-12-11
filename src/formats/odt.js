import { ConvertError } from '../core/errors.js';
import { clean, checkDocument } from '../lib/doc.js';
import { parseXml, kids, local, esc } from '../lib/xml.js';

// OpenDocument text (.odt), the format of LibreOffice and Google Docs exports.
function readOdt(xml) {
  const root = parseXml(xml, 'ODT'), blocks = [], bold = new Set(), ital = new Set();
  const auto = kids(root, 'automatic-styles')[0];
  if (auto) for (const s of kids(auto, 'style')) { const tp = kids(s, 'text-properties')[0]; if (!tp) continue; if (/bold|[5-9]00/.test(tp.attrs['fo:font-weight'] || '')) bold.add(s.attrs['style:name']); if (/italic|oblique/.test(tp.attrs['fo:font-style'] || '')) ital.add(s.attrs['style:name']); }
  const inline = (n, b, i, runs) => {
    for (const c of n.children) {
      if (typeof c === 'string') { runs.push({ t: c.replace(/\s+/g, ' '), ...(b && { b: true }), ...(i && { i: true }) }); continue; }
      const tag = local(c.name);
      if (tag === 'span' || tag === 'a') inline(c, b || bold.has(c.attrs['text:style-name']), i || ital.has(c.attrs['text:style-name']), runs);
      else if (tag === 'line-break') runs.push({ t: '\n' }); else if (tag === 'tab') runs.push({ t: '\t' });
      else if (tag === 's') runs.push({ t: ' '.repeat(Number(c.attrs['text:c'] || 1)) });
    }
  };
  const walk = (n, list) => {
    for (const c of kids(n)) {
      const tag = local(c.name);
      if (tag === 'h' || tag === 'p') {
        const runs = []; inline(c, bold.has(c.attrs['text:style-name']), ital.has(c.attrs['text:style-name']), runs);
        const merged = clean(runs); if (merged.length) { merged[0].t = merged[0].t.replace(/^\s+/, ''); merged.at(-1).t = merged.at(-1).t.replace(/\s+$/, ''); }
        const final = merged.filter((r) => r.t);
        if (!final.length) continue;
        if (tag === 'h') blocks.push({ type: 'h', level: Math.min(Number(c.attrs['text:outline-level'] || 1), 6), runs: final });
        else if (list) blocks.push({ type: 'li', ordered: list.ordered, runs: final });
        else blocks.push({ type: 'p', runs: final });
        if (/break-before/.test('') ) blocks.push({ type: 'pb' });
      } else if (tag === 'list') walk(c, { ordered: /number|numbering/i.test(c.attrs['text:style-name'] || '') });
      else if (tag === 'list-item' || tag === 'section' || tag === 'table' || tag === 'table-row' || tag === 'table-cell' || tag === 'table-row-group') walk(c, list);
    }
  };
  const body = kids(root, 'body')[0]; walk(kids(body, 'text')[0] || body, null);
  return { blocks };
}
export default {
  id: 'odt', name: 'OpenDocument text (ODT)', group: 'Documents', exts: ['odt'], mime: 'application/vnd.oasis.opendocument.text',
  decode: {
    kind: 'document', status: 'lossy', note: 'Text, headings, bold, italic and lists are kept; table cells become paragraphs. Pictures, layout and fonts are dropped.',
    run: async (bytes) => {
      const { unzipSync } = await import('fflate');
      let files; try { files = unzipSync(bytes, { filter: (f) => f.name === 'content.xml' }); } catch { throw new ConvertError('This is not a valid ODT file.'); }
      if (!files['content.xml']) throw new ConvertError('This is not an OpenDocument text file (no content.xml).');
      return checkDocument(readOdt(new TextDecoder().decode(files['content.xml'])), 'ODT');
    },
  },
  encode: {
    kind: 'document', status: 'local', note: 'Headings, bold, italic, lists and page breaks.',
    run: async ({ blocks }) => {
      const { zipSync, strToU8 } = await import('fflate');
      const span = (r) => { const t = esc(r.t).replace(/\n/g, '<text:line-break/>').replace(/\t/g, '<text:tab/>'); return r.b || r.i ? `<text:span text:style-name="${r.b && r.i ? 'TBI' : r.b ? 'TB' : 'TI'}">${t}</text:span>` : t; };
      let body = '', open = null, n = 0;
      const closeList = () => { if (open) { body += '</text:list>'; open = null; } };
      for (const b of blocks) {
        if (b.type === 'li') { const kind = b.ordered ? 'LN' : 'LB'; if (open !== kind) { closeList(); body += `<text:list text:style-name="${kind}">`; open = kind; } body += `<text:list-item><text:p text:style-name="Standard">${b.runs.map(span).join('')}</text:p></text:list-item>`; continue; }
        closeList();
        if (b.type === 'pb') body += '<text:p text:style-name="PB"/>';
        else if (b.type === 'h') body += `<text:h text:style-name="Heading_20_${Math.min(b.level || 1, 6)}" text:outline-level="${Math.min(b.level || 1, 6)}">${b.runs.map(span).join('')}</text:h>`;
        else body += `<text:p text:style-name="Standard">${b.runs.map(span).join('')}</text:p>`;
      }
      closeList();
      const NS = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"';
      const hs = [18, 16, 14, 13, 12, 11].map((sz, i) => `<style:style style:name="Heading_20_${i + 1}" style:display-name="Heading ${i + 1}" style:family="paragraph" style:default-outline-level="${i + 1}"><style:paragraph-properties fo:margin-top="0.2cm" fo:margin-bottom="0.1cm" fo:keep-with-next="always"/><style:text-properties fo:font-size="${sz}pt" fo:font-weight="bold"/></style:style>`).join('');
      const styles = `<?xml version="1.0" encoding="UTF-8"?><office:document-styles ${NS} office:version="1.2"><office:styles><style:style style:name="Standard" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.25cm"/><style:text-properties fo:font-size="11pt"/></style:style>${hs}</office:styles></office:document-styles>`;
      const content = `<?xml version="1.0" encoding="UTF-8"?><office:document-content ${NS} office:version="1.2"><office:automatic-styles><style:style style:name="TB" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style><style:style style:name="TI" style:family="text"><style:text-properties fo:font-style="italic"/></style:style><style:style style:name="TBI" style:family="text"><style:text-properties fo:font-weight="bold" fo:font-style="italic"/></style:style><style:style style:name="PB" style:family="paragraph"><style:paragraph-properties fo:break-before="page"/></style:style></office:automatic-styles><office:body><office:text>${body}</office:text></office:body></office:document-content>`;
      const manifest = `<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/></manifest:manifest>`;
      return { bytes: zipSync({ mimetype: [strToU8('application/vnd.oasis.opendocument.text'), { level: 0 }], 'META-INF/manifest.xml': strToU8(manifest), 'content.xml': strToU8(content), 'styles.xml': strToU8(styles) }) };
    },
  },
};
