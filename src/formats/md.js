import { decodeText } from '../lib/text.js';
import { checkDocument, parseMarkdown, writeMarkdown } from '../lib/doc.js';

export default {
  id: 'md', name: 'Markdown', group: 'Documents', exts: ['md', 'markdown'], mime: 'text/markdown',
  decode: { kind: 'document', status: 'lossy', note: 'Headings, paragraphs, bold, italic and lists are kept. Tables, code formatting, links and pictures are simplified to plain text.', run: async (bytes) => checkDocument(parseMarkdown(decodeText(bytes)), 'Markdown') },
  encode: { kind: 'document', status: 'local', run: async (doc) => ({ bytes: new TextEncoder().encode(writeMarkdown(doc)) }) },
};
