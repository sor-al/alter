import { ConvertError } from '../core/errors.js';
import { decodeText } from '../lib/text.js';
import { checkDocument } from '../lib/doc.js';
import { readRtf, writeRtf } from '../lib/rtf.js';

export default {
  id: 'rtf', name: 'Rich Text (RTF)', group: 'Documents', exts: ['rtf'], mime: 'application/rtf',
  decode: { kind: 'document', status: 'lossy', note: 'Text, bold, italic and paragraphs are kept. Fonts, sizes, colours, tables, lists and pictures are dropped.', run: async (bytes) => { const d = readRtf(new TextDecoder('latin1').decode(bytes)); if (!d) throw new ConvertError('This is not an RTF file.'); return checkDocument(d, 'RTF'); } },
  encode: { kind: 'document', status: 'local', note: 'Headings, bold, italic, lists and page breaks.', run: async (doc) => ({ bytes: new TextEncoder().encode(writeRtf(doc)) }) },
};
