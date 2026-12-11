import { ConvertError } from '../core/errors.js';
import { checkDocument, parseHtml } from '../lib/doc.js';
import { parseXml, find, first, local } from '../lib/xml.js';

// E-books: reads the text of every chapter in reading order. Pictures, styling and the cover are not kept. Read only.
export default {
  id: 'epub', name: 'EPUB e-book', group: 'Documents', exts: ['epub'], mime: 'application/epub+zip',
  decode: {
    kind: 'document', status: 'lossy', note: 'Chapter text in reading order, with headings, bold, italic and lists. Pictures, styling and the cover are dropped. DRM-protected books cannot be read.',
    run: async (bytes, ctx) => {
      const { unzipSync } = await import('fflate');
      let files; try { files = unzipSync(bytes); } catch { throw new ConvertError('This is not a valid EPUB file.'); }
      const dec = (n) => (files[n] ? new TextDecoder().decode(files[n]) : null);
      const container = dec('META-INF/container.xml'); if (!container) throw new ConvertError('This is not an EPUB book (no container.xml).');
      if (files['META-INF/encryption.xml'] && /EncryptedData/.test(dec('META-INF/encryption.xml')) && !/IDPF|font/i.test(dec('META-INF/encryption.xml'))) throw new ConvertError('This book is protected by DRM and cannot be converted.');
      const opfPath = find(parseXml(container, 'EPUB'), 'rootfile')[0]?.attrs['full-path'];
      const opf = opfPath && dec(opfPath); if (!opf) throw new ConvertError('This EPUB has no package file.');
      const pkg = parseXml(opf, 'EPUB'), dir = opfPath.includes('/') ? opfPath.replace(/[^/]*$/, '') : '';
      const manifest = Object.fromEntries(find(first(pkg, 'manifest') || pkg, 'item').map((i) => [i.attrs.id, i.attrs]));
      const order = find(first(pkg, 'spine') || pkg, 'itemref').map((r) => manifest[r.attrs.idref]).filter((m) => m && /html/.test(m['media-type'] || ''));
      const blocks = [];
      order.forEach((m, k) => {
        ctx.progress(k / order.length);
        const name = decodeURIComponent((dir + m.href).replace(/#.*/, '')), html = dec(name) ?? dec(m.href);
        if (!html) return;
        const part = parseHtml(html.replace(/<head[\s\S]*?<\/head>/i, '')).blocks;
        if (part.length) { if (blocks.length) blocks.push({ type: 'pb' }); blocks.push(...part); }
      });
      return checkDocument({ blocks }, 'EPUB');
    },
  },
};
