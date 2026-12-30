// THE WORDS OF AN OFFICE FILE, read here without any library: what is left when the ones of the trade cannot be had
// (scripts.mjs). It is what Peer knows of a file that somebody sent, not a way to change it.

import { attribute, tags } from './tags.mjs';

const text = (parts, name) => parts[name]?.toString('utf8') ?? '';
const numbered = (parts, re) => Object.keys(parts).flatMap((n) => { const m = re.exec(n); return m ? [[Number(m[1]), n]] : []; }).sort((a, b) => a[0] - b[0]);
const HEAD = /^(?:Heading|Titre|berschrift|Ttulo|Titolo|Kop)\s?([1-6])$/i;

// The paragraphs of a page or of a slide, a row of a table on one line. Word and PowerPoint name them the same way.
const paragraphs = (xml) => {
  const out = []; let line = ''; let head = 0; let cells = null; const end = () => { if (line.trim()) out.push(`${head ? `${'#'.repeat(head)} ` : ''}${line.trim()}`); line = ''; head = 0; };
  for (const tag of tags(xml, 'p', 't', 'tab', 'br', 'pStyle', 'tr', 'tc')) {
    const { name, closes, alone } = tag; const over = closes || alone;
    if (name === 't') line += closes ? '' : tag.text; else if (name === 'tab' || name === 'br') line += closes ? '' : name === 'tab' ? '\t' : ' ';
    else if (name === 'pStyle') { const style = attribute(tag, 'val') ?? ''; head = style === 'Title' ? 1 : Number(HEAD.exec(style)?.[1] ?? 0); }
    else if (name === 'tr') { if (over) { if (cells?.some(Boolean)) out.push(`| ${cells.join(' | ')} |`); cells = null; } else { end(); cells = []; } }
    else if (name === 'tc' && over && cells) { cells.push(line.trim()); line = ''; } else if (name === 'p' && over) { if (cells) line += ' '; else end(); }
  }
  end(); return out;
};
const cellsOf = (xml, shared) => {
  const out = []; let row = []; let cell = null; const end = () => { if (row.length > 0) out.push(`  ${row.join('  ')}`); row = []; };
  for (const tag of tags(xml, 'row', 'c', 'v', 'f', 't')) {
    if (tag.name === 'row') end(); else if (tag.name === 'c' && !tag.closes && !tag.alone) cell = { at: attribute(tag, 'r') ?? '?', shared: attribute(tag, 't') === 's', v: '', f: '' };
    else if (tag.name === 'c' && cell) { const v = cell.shared ? shared[Number(cell.v)] ?? '' : cell.v; if (cell.f || v) row.push(`${cell.at}: ${cell.f ? `=${cell.f}${v ? ` (${v})` : ''}` : v}`); cell = null; }
    else if (cell && !tag.closes) { if (tag.name === 'f') cell.f += tag.text; else cell.v += tag.text; }
  }
  end(); return out;
};
const sheets = (parts) => {
  const shared = []; for (const { name, closes, alone, text: said } of tags(text(parts, 'xl/sharedStrings.xml'), 'si', 't')) { if (name === 'si' && !closes) shared.push(''); if (name === 't' && !closes && !alone && shared.length > 0) shared[shared.length - 1] += said; }
  const names = [...tags(text(parts, 'xl/workbook.xml'), 'sheet')].map((t) => attribute(t, 'name'));
  return numbered(parts, /^xl\/worksheets\/sheet(\d+)\.xml$/).flatMap(([n, name], i) => [`sheet '${names[i] ?? n}'`, ...cellsOf(text(parts, name), shared)]);
};
const slides = (parts) => numbered(parts, /^ppt\/slides\/slide(\d+)\.xml$/).flatMap(([n, name]) => {
  const notes = [...tags(text(parts, `ppt/slides/_rels/slide${n}.xml.rels`), 'Relationship')].map((t) => /\/?(notesSlides\/[^/]+)$/.exec(attribute(t, 'Target') ?? '')?.[1]).find(Boolean); const said = notes ? paragraphs(text(parts, `ppt/${notes}`)).filter((l) => !/^\d+$/.test(l)) : [];
  return [`slide ${n}`, ...paragraphs(text(parts, name)).map((l) => `  ${l}`), ...(said.length > 0 ? [`  notes: ${said.join(' / ')}`] : [])];
});
// `parts`: what `inspect` gives. → its words, empty when it holds none.
export const wordsIn = (parts, format) => ({ docx: () => paragraphs(text(parts, 'word/document.xml')), pptx: () => slides(parts), xlsx: () => sheets(parts) })[format]().join('\n');
