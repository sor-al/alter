import { ConvertError } from '../core/errors.js';
import { checkDocument } from '../lib/doc.js';

// PDF is read as text (pdf.js, loaded only when needed) and written either from a document or from one picture.
export default {
  id: 'pdf', name: 'PDF', group: 'Documents', exts: ['pdf'], mime: 'application/pdf',
  decode: {
    kind: 'document', status: 'lossy',
    note: 'Only the text is taken, in reading order. Page layout, columns, tables, fonts and pictures are not kept. Scanned PDFs have no text to take.',
    run: async (bytes, ctx) => {
      const { readPdf } = await import('../lib/pdf-read.js');
      ctx.stage('Reading the PDF text');
      return checkDocument(await readPdf(bytes, ctx), 'PDF');
    },
  },
  encode: {
    kind: 'document', status: 'lossy',
    note: 'Plain pages in a standard font. Only Western European characters are supported; others become "?". No pictures or tables.',
    run: async (doc, ctx) => {
      const { documentToPdf } = await import('../lib/pdf-write.js');
      return { bytes: await documentToPdf(doc, ctx.filename.replace(/\.[^.]*$/, '')) };
    },
  },
  encodeAlt: [{
    kind: 'image', status: 'local', note: 'One page the size of the picture; transparency is kept.',
    run: async (img, ctx) => {
      const { imageToPdf } = await import('../lib/pdf-write.js');
      if (!img.width || !img.height) throw new ConvertError('This picture is empty.');
      return { bytes: await imageToPdf(img, ctx.filename.replace(/\.[^.]*$/, '')) };
    },
  }],
};
