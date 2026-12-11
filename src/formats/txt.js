import { decodeText } from '../lib/text.js';
import { checkDocument, parseText, writeText } from '../lib/doc.js';

export default {
  id: 'txt', name: 'Plain text', group: 'Documents', exts: ['txt', 'text'], mime: 'text/plain',
  decode: { kind: 'document', status: 'local', run: async (bytes) => checkDocument(parseText(decodeText(bytes)), 'text') },
  encode: { kind: 'document', status: 'lossy', note: 'Text only: bold, italic and headings are written as plain lines.', run: async (doc) => ({ bytes: new TextEncoder().encode(writeText(doc)) }) },
};
