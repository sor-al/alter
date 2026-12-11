import { decodeText } from '../lib/text.js';
import { checkDocument, parseHtml, writeHtml } from '../lib/doc.js';

export default {
  id: 'html', name: 'HTML', group: 'Documents', exts: ['html', 'htm', 'xhtml'], mime: 'text/html',
  decode: { kind: 'document', status: 'lossy', note: 'Text, headings, bold, italic and lists are kept. Styling, tables, links and pictures are dropped. Scripts are never run.', run: async (bytes) => checkDocument(parseHtml(decodeText(bytes)), 'HTML') },
  encode: { kind: 'document', status: 'local', note: 'A single plain page with no scripts.', run: async (doc, ctx) => ({ bytes: new TextEncoder().encode(writeHtml(doc, ctx.filename.replace(/\.[^.]*$/, '') || 'Document')) }) },
};
