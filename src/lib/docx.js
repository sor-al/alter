// Word (.docx) is a zip of XML files. This reads the text, headings, bold/italic, lists and tables-as-rows,
// and writes a clean, plain document. Pictures, layout, comments and tracked changes are not carried over.
import { ConvertError } from '../core/errors.js';
import { decodeEntities, clean, textOf } from './doc.js';

const attr = (s, name) => { const m = new RegExp(`${name}="([^"]*)"`).exec(s); return m ? decodeEntities(m[1]) : null; };
const on = (tag) => { const v = attr(tag, 'w:val'); return v === null || !['0', 'false', 'off', 'none'].includes(v); };

function numberingMap(xml) {
  const abstract = {}, nums = {};
  if (!xml) return () => false;
  for (const a of xml.matchAll(/<w:abstractNum\b[^>]*w:abstractNumId="(\d+)"[^>]*>([\s\S]*?)<\/w:abstractNum>/g)) {
    abstract[a[1]] = {};
    for (const l of a[2].matchAll(/<w:lvl\b[^>]*w:ilvl="(\d+)"[^>]*>([\s\S]*?)<\/w:lvl>/g)) abstract[a[1]][l[1]] = attr(/<w:numFmt\b[^>]*>/.exec(l[2])?.[0] || '', 'w:val');
  }
  for (const n of xml.matchAll(/<w:num\b[^>]*w:numId="(\d+)"[^>]*>([\s\S]*?)<\/w:num>/g)) nums[n[1]] = attr(/<w:abstractNumId\b[^>]*>/.exec(n[2])?.[0] || '', 'w:val');
  return (numId, ilvl) => { const f = abstract[nums[numId]]?.[ilvl ?? '0']; return !!f && f !== 'bullet' && f !== 'none'; };
}

export async function readDocx(bytes) {
  const { unzipSync } = await import('fflate');
  let files;
  try { files = unzipSync(bytes, { filter: (f) => /^word\/(document|styles|numbering)\.xml$/.test(f.name) }); }
  catch { throw new ConvertError('This is not a valid Word (.docx) file. Old .doc files are not supported; save as .docx first.'); }
  if (!files['word/document.xml']) throw new ConvertError('This is not a Word document (no word/document.xml). Old .doc files are not supported; save as .docx first.');
  const dec = new TextDecoder();
  const doc = dec.decode(files['word/document.xml']);
  const styles = {};
  if (files['word/styles.xml']) for (const m of dec.decode(files['word/styles.xml']).matchAll(/<w:style\b[^>]*w:styleId="([^"]*)"[^>]*>([\s\S]*?)<\/w:style>/g)) styles[m[1]] = (attr(/<w:name\b[^>]*>/.exec(m[2])?.[0] || '', 'w:val') || '').toLowerCase();
  const isOrdered = numberingMap(files['word/numbering.xml'] && dec.decode(files['word/numbering.xml']));

  const blocks = [];
  let p = null, r = null, inTable = 0, rowCells = null, cell = null, skip = 0, inText = false, inInstr = 0;
  const tokenRe = /<(\/?)(w:[A-Za-z]+)((?:\s[^>]*?)?)(\/?)>|([^<]+)/g;
  const endPara = () => {
    const runs = clean(p.runs);
    if (cell) { if (runs.length) cell.push(textOf(runs).trim()); }
    else {
      if (p.pageBreakBefore) blocks.push({ type: 'pb' });
      const name = styles[p.style] || p.style || '';
      let h = /^heading\s*(\d)/.exec(name) || (/^title$/.test(name) ? [0, 1] : null);
      if (h && runs.length) blocks.push({ type: 'h', level: Math.min(+h[1] || 1, 6), runs });
      else if (runs.length && (p.num !== null || /list bullet/.test(name) || /list number/.test(name))) blocks.push({ type: 'li', ordered: /list number/.test(name) || (p.num !== null && isOrdered(p.num, p.ilvl)), runs });
      else if (runs.length) blocks.push({ type: 'p', runs });
      if (p.pageBreakAfter) blocks.push({ type: 'pb' });
    }
    p = null;
  };
  for (const m of doc.matchAll(tokenRe)) {
    if (m[5] !== undefined) { if (inText && p && !skip && !inInstr) p.runs.push({ t: decodeEntities(m[5]), ...(r?.b && { b: true }), ...(r?.i && { i: true }) }); continue; }
    const close = !!m[1], tag = m[2], attrs = m[3] || '', self = !!m[4];
    if (tag === 'w:del' || tag === 'w:delText') { if (tag === 'w:del') skip += close ? -1 : 1; continue; }
    if (tag === 'w:instrText') { inInstr += close ? -1 : 1; continue; }
    if (tag === 'w:p' && !close) { p = { runs: [], style: null, num: null, ilvl: '0' }; if (self) endPara(); }
    else if (tag === 'w:p' && close && p) endPara();
    else if (tag === 'w:pStyle' && p) p.style = attr(attrs, 'w:val');
    else if (tag === 'w:numId' && p) { const v = attr(attrs, 'w:val'); p.num = v === '0' ? null : v; }
    else if (tag === 'w:ilvl' && p) p.ilvl = attr(attrs, 'w:val') || '0';
    else if (tag === 'w:pageBreakBefore' && p) p.pageBreakBefore = true;
    else if (tag === 'w:r' && !close) r = { b: false, i: false };
    else if (tag === 'w:r' && close) r = null;
    else if (tag === 'w:b' && r) r.b = on(attrs);
    else if (tag === 'w:i' && r) r.i = on(attrs);
    else if (tag === 'w:t') inText = !close && !self;
    else if (tag === 'w:tab' && p && r && !close) p.runs.push({ t: '\t' });
    else if ((tag === 'w:br' || tag === 'w:cr') && p && !close) { if (attr(attrs, 'w:type') === 'page') { if (p.runs.length) p.pageBreakAfter = true; else p.pageBreakBefore = true; } else p.runs.push({ t: '\n' }); }
    else if (tag === 'w:tbl') inTable += close ? -1 : 1;
    else if (tag === 'w:tr' && !close) rowCells = [];
    else if (tag === 'w:tc' && !close) cell = [];
    else if (tag === 'w:tc' && close) { rowCells?.push(cell.join(' ')); cell = null; }
    else if (tag === 'w:tr' && close) { const t = rowCells.join(' | ').trim(); if (t.replace(/\|/g, '').trim()) blocks.push({ type: 'p', runs: [{ t }] }); rowCells = null; }
  }
  return { blocks };
}

// ---------- writing ----------
const xml = (s) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

function runXml(r) {
  const pr = (r.b ? '<w:b/>' : '') + (r.i ? '<w:i/>' : '');
  return r.t.split(/(\n|\t)/).filter((x) => x !== '').map((part) => {
    const body = part === '\n' ? '<w:br/>' : part === '\t' ? '<w:tab/>' : `<w:t xml:space="preserve">${xml(part)}</w:t>`;
    return `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}${body}</w:r>`;
  }).join('');
}

export async function writeDocx({ blocks }) {
  const { zipSync, strToU8 } = await import('fflate');
  const body = [], nums = [];
  let currentNum = 0, prevOrdered = null;
  for (const b of blocks) {
    if (b.type === 'li') {
      if (b.ordered && prevOrdered !== true) { nums.push(nums.length + 3); }
      const numId = b.ordered ? nums.at(-1) : 1;
      prevOrdered = !!b.ordered;
      body.push(`<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="${numId}"/></w:numPr></w:pPr>${b.runs.map(runXml).join('')}</w:p>`);
      continue;
    }
    prevOrdered = null;
    if (b.type === 'pb') body.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
    else if (b.type === 'h') body.push(`<w:p><w:pPr><w:pStyle w:val="Heading${Math.min(b.level || 1, 6)}"/></w:pPr>${b.runs.map(runXml).join('')}</w:p>`);
    else body.push(`<w:p>${b.runs.map(runXml).join('')}</w:p>`);
  }
  if (!body.length) body.push('<w:p/>');
  const sizes = [40, 32, 28, 26, 24, 22];
  const styles = `${HEAD}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`
    + `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>`
    + sizes.map((sz, i) => `<w:style w:type="paragraph" w:styleId="Heading${i + 1}"><w:name w:val="heading ${i + 1}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${i ? 200 : 360}" w:after="80"/><w:outlineLvl w:val="${i}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr></w:style>`).join('')
    + `<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="60"/><w:ind w:left="720"/></w:pPr></w:style></w:styles>`;
  const lvl = (fmt, text) => `<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl>`;
  const numbering = `${HEAD}<w:numbering ${NS}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/>${lvl('bullet', '•')}</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="singleLevel"/>${lvl('decimal', '%1.')}</w:abstractNum>`
    + `<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>`
    + nums.map((id) => `<w:num w:numId="${id}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`).join('') + '</w:numbering>';
  const document = `${HEAD}<w:document ${NS}><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const files = {
    '[Content_Types].xml': `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>`,
    '_rels/.rels': `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/_rels/document.xml.rels': `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${R}/numbering" Target="numbering.xml"/></Relationships>`,
    'word/document.xml': document, 'word/styles.xml': styles, 'word/numbering.xml': numbering,
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])), { level: 6 });
}
