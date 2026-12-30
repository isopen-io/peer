// AN OFFICE FILE THAT A SCRIPT MADE, read before anybody opens it: it is what its name says, it holds nothing that starts
// by itself or that fetches something, and its formulas count. Then it is packed again, with who wrote it.

import { core, unzip, zip } from './package.mjs';
import { attribute, tags, unread, unxml } from './tags.mjs';
import { REACHES } from './xlsx.mjs';

const MAIN = { docx: 'wordprocessingml.document.main+xml', pptx: 'presentationml.presentation.main+xml', xlsx: 'spreadsheetml.sheet.main+xml' };
const letters = (parts, re) => Object.entries(parts).filter(([n]) => re.test(n)).map(([n, b]) => [n, b.toString('utf8')]);
// → { parts, problems }; no parts when it does not open. `most`: its size at most once unpacked, in bytes.
export const inspect = (bytes, file, { most } = {}) => {
  let parts; try { parts = unzip(bytes, most); } catch (e) { return { problems: [e.message] }; }
  const types = parts['[Content_Types].xml']?.toString('utf8') ?? ''; const problems = [];
  if (!types.includes(MAIN[file])) problems.push(`it is not a .${file} file`);
  const odd = Object.keys(parts).filter((n) => /vbaProject|vbaData|\/activeX\/|\/ctrlProps\/|oleObject|\.(exe|dll|js|vbs|ps1|bat|cmd|scr|jar|sh)$/i.test(n)); if (odd.length > 0) problems.push(`it holds what can start a program: ${odd.slice(0, 3).join(', ')}`);
  for (const [name, b] of Object.entries(parts)) { const why = /\.(xml|rels|vml)$/i.test(name) && unread(b); if (why) problems.push(`${name} ${why}`); }
  for (const [name, text] of letters(parts, /\.rels$/i)) for (const tag of tags(text, 'Relationship')) {
    if (!/^external$/i.test(attribute(tag, 'TargetMode')?.trim() ?? '')) continue; const target = attribute(tag, 'Target') ?? '';
    if (!/\/hyperlink$/.test(attribute(tag, 'Type') ?? '') || !/^(https?:\/\/|mailto:)/i.test(target)) problems.push(`${name} reaches ${target.slice(0, 100)}: put the thing itself in the file`);
  }
  const text = letters(parts, /^(word\/document|ppt\/slides\/slide\d+|xl\/(worksheets\/sheet\d+|sharedStrings))\.xml$/);
  // Word reads a field in pieces: DDE may be written as D, D and E.
  if (letters(parts, /^word\/.*\.xml$/).some(([, t]) => { const all = [...tags(t, 'instrText', 'fldSimple', 'fldChar')]; const simple = all.filter((x) => x.name === 'fldSimple').map((x) => attribute(x, 'instr') ?? '').join(' '); return /\b(DDEAUTO|DDE|INCLUDETEXT|INCLUDEPICTURE)\b/i.test(`${simple} ${all.map((x) => (x.name === 'instrText' && !x.closes ? x.text : x.name === 'fldChar' ? ' ' : '')).join('')}`); })) problems.push('a field of it reads another file or starts a program');
  for (const [name, t] of letters(parts, /^xl\/worksheets\/.*\.xml$/)) for (const { closes, text: said } of tags(t, 'f')) { if (closes || !said) continue; const plain = said.replace(/"(?:[^"]|"")*"/g, '""'); if (REACHES.test(plain) || /\||\[\d+\]/.test(plain)) problems.push(`${name}: the formula ${said.slice(0, 80)} reaches outside of the workbook`); }
  if (letters(parts, /^xl\/externalLinks\//).some(([, t]) => !tags(t, 'ddeLink', 'oleLink', 'externalBook').next().done)) problems.push('it is linked to another workbook');
  if (file !== 'xlsx' && !text.some(([, t]) => /<(w|a):t[ >][^<]*[^<\s]/.test(t))) problems.push('it holds no text');
  if (file === 'xlsx' && !letters(parts, /^xl\/worksheets\//).some(([, t]) => /<c\b/.test(t))) problems.push('it holds no cell');
  if (file === 'pptx' && !Object.keys(parts).some((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))) problems.push('it holds no slide');
  return { parts, problems: [...new Set(problems)].slice(0, 12) };
};
// The cells that show an error once everything is counted: "Costs" D4 #REF!
export const errorsIn = (parts) => {
  const names = [...(parts['xl/workbook.xml']?.toString('utf8') ?? '').matchAll(/<sheet\b[^>]*\bname="([^"]*)"/g)].map(([, n]) => unxml(n));
  return letters(parts, /^xl\/worksheets\/sheet\d+\.xml$/).flatMap(([name, t]) => [...t.matchAll(/<c\b([^>]*\bt="e"[^>]*)>[\s\S]*?<v>([^<]*)<\/v>/g)].map(([, tag, v]) => `"${names[Number(name.match(/(\d+)\.xml$/)[1]) - 1] ?? name}" ${tag.match(/\br="([A-Z]+\d+)"/)?.[1] ?? '?'} shows ${v}`));
};
// Who made it, in its own properties: a library writes its own name there, and an old date.
export const seal = (parts, { ai, title }) => {
  const at = 'docProps/core.xml'; const { '[Content_Types].xml': types, ...rest } = parts; const own = parts[at]?.toString('utf8') ?? ''; const said = (tag) => unxml(own.match(new RegExp(`<dc:${tag}\\b[^>]*>([^<]*)<`))?.[1] ?? '').trim();
  const author = said('creator'); const properties = core({ title: said('title') || title, author: /^(python-docx|openpyxl|XlsxWriter|Steve Canny)$/i.test(author) ? '' : author, language: said('language'), ai });
  // The directory of types comes first, as every reader expects.
  return zip({ '[Content_Types].xml': types, ...rest, ...(own ? { [at]: properties } : {}) });
};
