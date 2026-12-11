import { checkDocument } from '../lib/doc.js';
import { readDocx, writeDocx } from '../lib/docx.js';

export default {
  id: 'docx', name: 'Word document', group: 'Documents', exts: ['docx'], mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  decode: { kind: 'document', status: 'lossy', note: 'Text, headings, bold, italic and lists are kept. Tables become lines of text. Pictures, page layout, fonts, comments and tracked changes are dropped.', run: async (bytes) => checkDocument(await readDocx(bytes), 'Word') },
  encode: { kind: 'document', status: 'local', note: 'A clean, plain Word document with real headings and lists.', run: async (doc) => ({ bytes: await writeDocx(doc) }) },
};
