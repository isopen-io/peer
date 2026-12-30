// A WORD DOCUMENT from its text. Real styles, lists and headings: whoever receives it can change it as one of theirs.

import { HEAD, NS, office, pictureXml, relations, sizeOf, within, xml } from './package.mjs';
import { address, inline, plainOf } from './markdown.mjs';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'; const CM = 360_000; const TWIP = 635;
const PAGES = { a4: [11906, 16838], letter: [12240, 15840] }; const MARGIN = 1247;
const TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml';

export const docx = ({ settings: s, blocks, picture, ai }) => {
  const accent = s.accent.slice(1).toUpperCase(); const [width, height] = PAGES[s.page]; const inner = width - 2 * MARGIN;
  const rels = [['rId1', 'styles', 'styles.xml'], ['rId2', 'numbering', 'numbering.xml'], ['rId3', 'footer', 'footer1.xml'], ['rId4', 'settings', 'settings.xml']]; const media = {}; let ids = 0; let lists = 0; const marks = [];
  const related = (type, target, mode) => { const found = rels.find((r) => r[1] === type && r[2] === target); if (found) return found[0]; rels.push([`rId${rels.length + 1}`, type, target, mode].filter(Boolean)); return `rId${rels.length}`; };
  const run = (r, more = '') => `<w:r><w:rPr>${r.code ? '<w:rStyle w:val="Code"/>' : r.link && address(r.link) ? '<w:rStyle w:val="Hyperlink"/>' : ''}${r.bold ? '<w:b/>' : ''}${r.italic ? '<w:i/>' : ''}${r.strike ? '<w:strike/>' : ''}${more}</w:rPr><w:t xml:space="preserve">${xml(r.text)}</w:t></w:r>`;
  const runs = (text, more) => inline(text).map((r) => (address(r.link) ? `<w:hyperlink r:id="${related('hyperlink', r.link, 'External')}">${run(r, more)}</w:hyperlink>` : run(r, more))).join('');
  const p = (style, inside, more = '') => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${more}</w:pPr>${inside}</w:p>`;
  const line = (text) => text.split('\n').map((l) => `<w:t xml:space="preserve">${xml(l)}</w:t>`).join('<w:br/>');
  const tableOf = (t) => {
    // A column is as wide as what it holds, within reason.
    const long = t.head.map((h, i) => Math.min(40, Math.max(6, ...[h, ...t.rows.map((r) => r[i] ?? '')].map((c) => plainOf(c).length)))); const all = long.reduce((a, b) => a + b, 0); const wide = long.map((n) => Math.floor((n / all) * inner));
    const cell = (text, i, head) => `<w:tc><w:tcPr><w:tcW w:w="${wide[i]}" w:type="dxa"/>${head ? `<w:shd w:val="clear" w:color="auto" w:fill="${accent}"/>` : ''}</w:tcPr>${p('TableText', runs(text, head ? '<w:b/><w:color w:val="FFFFFF"/>' : ''), t.align[i] && t.align[i] !== 'left' ? `<w:jc w:val="${t.align[i]}"/>` : '')}</w:tc>`;
    const row = (r, head) => `<w:tr><w:trPr><w:cantSplit/>${head ? '<w:tblHeader/>' : ''}</w:trPr>${t.head.map((_, i) => cell(r[i] ?? '', i, head)).join('')}</w:tr>`;
    return `<w:tbl><w:tblPr><w:tblStyle w:val="Grid"/><w:tblW w:w="${wide.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${wide.map((n) => `<w:gridCol w:w="${n}"/>`).join('')}</w:tblGrid>${row(t.head, true)}${t.rows.map((r) => row(r)).join('')}</w:tbl>${p('', '')}`;
  };
  const picturesOf = ({ path, alt }) => {
    const bytes = picture(path); const size = sizeOf(bytes); const name = `picture${Object.keys(media).length + 1}.${size.type}`; media[`word/media/${name}`] = bytes; ids += 1;
    // At the size of the screen, unless the page is smaller.
    const box = within(size, { width: Math.min(size.width * 9525, inner * TWIP), height: 15 * CM });
    return `${p('', `<w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${box.width}" cy="${box.height}"/><wp:docPr id="${ids}" name="Picture ${ids}" descr="${xml(alt)}"/><a:graphic xmlns:a="${NS.a}"><a:graphicData uri="${NS.pic}">${pictureXml(ids, related('image', `media/${name}`), alt, box)}</a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`, '<w:keepNext/><w:jc w:val="center"/>')}${p('Caption', run({ text: alt }))}`;
  };
  const one = (b) => ({
    heading: () => { const level = Math.min(b.level, 4); marks.push({ level, text: plainOf(b.text), name: `_h${marks.length + 1}` }); const { name } = marks.at(-1); return p(`Heading${level}`, `<w:bookmarkStart w:id="${marks.length}" w:name="${name}"/>${runs(b.text)}<w:bookmarkEnd w:id="${marks.length}"/>`); },
    text: () => p('', runs(b.text)), quote: () => b.text.split(/\n\s*\n/).map((q) => p('Quote', runs(q.replace(/\n/g, ' ')))).join(''),
    code: () => p('CodeBlock', `<w:r>${line(b.text)}</w:r>`), rule: () => p('', '<w:r><w:br w:type="page"/></w:r>'), table: () => tableOf(b), picture: () => picturesOf(b),
    // Each list counts from one again.
    list: () => { lists += 1; const n = lists; return b.items.map((it) => p('ListText', runs(it.text), `<w:numPr><w:ilvl w:val="${it.level}"/><w:numId w:val="${it.ordered ? n + 1 : 1}"/></w:numPr>`)).join(''); },
  })[b.type]();
  const body = blocks.map(one).join('');
  const contents = s.contents ? [p('ContentsTitle', run({ text: s.contents })), ...marks.filter((m) => m.level <= 2).map((m) => p(`Contents${m.level}`, `<w:hyperlink w:anchor="${m.name}">${run({ text: m.text })}</w:hyperlink>`)), p('', '<w:r><w:br w:type="page"/></w:r>')].join('') : '';
  const about = [s.author, s.date].filter(Boolean).join(' · ');
  const top = s.title ? `${p('Title', run({ text: s.title }))}${s.subtitle ? p('Subtitle', run({ text: s.subtitle })) : ''}${about ? p('About', run({ text: about })) : ''}` : '';
  const heading = (n, size, before) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${before}" w:after="80"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:color w:val="${accent}"/><w:sz w:val="${size}"/></w:rPr></w:style>`;
  const style = (id, name, pPr, rPr) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr>${pPr}</w:pPr><w:rPr>${rPr}</w:rPr></w:style>`;
  const levels = (ordered) => [0, 1, 2, 3].map((n) => `<w:lvl w:ilvl="${n}"><w:start w:val="1"/><w:numFmt w:val="${ordered ? ['decimal', 'lowerLetter', 'lowerRoman', 'decimal'][n] : 'bullet'}"/><w:lvlText w:val="${ordered ? `%${n + 1}.` : ['•', '–', '•', '–'][n]}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${425 * (n + 1)}" w:hanging="${425 - 85}"/></w:pPr></w:lvl>`).join('');
  return office({
    main: 'word/document.xml', type: `${TYPE}.document.main+xml`, title: s.title, author: s.author, language: s.language, ai,
    types: [['word/styles.xml', `${TYPE}.styles+xml`], ['word/numbering.xml', `${TYPE}.numbering+xml`], ['word/footer1.xml', `${TYPE}.footer+xml`], ['word/settings.xml', `${TYPE}.settings+xml`]],
    parts: {
      'word/document.xml': `${HEAD}<w:document xmlns:w="${W}" xmlns:r="${NS.r}"><w:body>${top}${contents}${body}<w:sectPr><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="${width}" w:h="${height}"/><w:pgMar w:top="${MARGIN}" w:right="${MARGIN}" w:bottom="${MARGIN}" w:left="${MARGIN}" w:header="624" w:footer="624" w:gutter="0"/></w:sectPr></w:body></w:document>`,
      'word/_rels/document.xml.rels': relations(rels), ...media,
      'word/settings.xml': `${HEAD}<w:settings xmlns:w="${W}"><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
      'word/footer1.xml': `${HEAD}<w:ftr xmlns:w="${W}">${p('Footer', `${s.footer ? `${run({ text: `${s.footer} · ` })}` : ''}<w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple>`)}</w:ftr>`,
      'word/numbering.xml': `${HEAD}<w:numbering xmlns:w="${W}"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${levels(false)}</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${levels(true)}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>${Array.from({ length: lists }, (_, i) => `<w:num w:numId="${i + 2}"><w:abstractNumId w:val="1"/>${[0, 1, 2, 3].map((n) => `<w:lvlOverride w:ilvl="${n}"><w:startOverride w:val="1"/></w:lvlOverride>`).join('')}</w:num>`).join('')}</w:numbering>`,
      'word/styles.xml': `${HEAD}<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${xml(s.font)}" w:hAnsi="${xml(s.font)}" w:cs="${xml(s.font)}" w:eastAsia="${xml(s.font)}"/><w:sz w:val="22"/><w:lang w:val="${xml(s.language)}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${heading(1, 32, 360)}${heading(2, 26, 280)}${heading(3, 23, 220)}${heading(4, 22, 180)}${[
        style('Title', 'Title', '<w:spacing w:before="0" w:after="60" w:line="240" w:lineRule="auto"/>', `<w:b/><w:color w:val="${accent}"/><w:sz w:val="52"/>`), style('Subtitle', 'Subtitle', '<w:spacing w:after="80"/>', '<w:color w:val="595959"/><w:sz w:val="28"/>'),
        style('About', 'About', `<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="8" w:color="${accent}"/></w:pBdr><w:spacing w:after="360"/>`, '<w:color w:val="595959"/><w:sz w:val="20"/>'),
        style('Quote', 'Quote', `<w:pBdr><w:left w:val="single" w:sz="18" w:space="10" w:color="${accent}"/></w:pBdr><w:ind w:left="340"/>`, '<w:i/><w:color w:val="404040"/>'), style('ListText', 'List Paragraph', '<w:spacing w:after="60"/>', ''), style('TableText', 'Table Text', '<w:spacing w:before="50" w:after="50" w:line="240" w:lineRule="auto"/>', '<w:sz w:val="20"/>'),
        style('CodeBlock', 'Code Block', '<w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/><w:spacing w:line="240" w:lineRule="auto"/>', '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="18"/>'), style('Caption', 'caption', '<w:jc w:val="center"/>', '<w:color w:val="595959"/><w:sz w:val="18"/>'),
        style('Footer', 'footer', '<w:jc w:val="right"/>', '<w:color w:val="595959"/><w:sz w:val="18"/>'), style('ContentsTitle', 'Contents Title', '<w:spacing w:after="160"/>', `<w:b/><w:color w:val="${accent}"/><w:sz w:val="32"/>`), style('Contents1', 'Contents 1', '<w:spacing w:after="40"/>', ''), style('Contents2', 'Contents 2', '<w:spacing w:after="40"/><w:ind w:left="400"/>', '<w:color w:val="404040"/>'),
      ].join('')}<w:style w:type="character" w:styleId="Code"><w:name w:val="Code"/><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/></w:rPr></w:style><w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style><w:style w:type="table" w:styleId="Grid"><w:name w:val="Table Grid"/><w:tblPr><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((e) => `<w:${e} w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/>`).join('')}</w:tblBorders><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>`,
    },
  });
};
