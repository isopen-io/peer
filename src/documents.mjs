// THE DOCUMENTS: a Word file, a presentation, a workbook, a diagram, a design. A model writes a text that a person can
// read and correct; Peer checks it, then makes the file from it, always the same one. No model ever writes the file itself.

import { parse } from 'yaml';
import { blockProblems, blocksOf, plainOf, settingsOf } from './office/markdown.mjs';
import { docx } from './office/docx.mjs';
import { pptx, slideProblems } from './office/pptx.mjs';
import { csv, sheetProblems, xlsx } from './office/xlsx.mjs';
import { endingProblem, fileProblems } from './office/any.mjs';
import { sizeOf } from './office/package.mjs';

// `files`: what each kind is written as, the first one unless a name says otherwise. `source`: the text it is made from; none
// when the file is that text. `also`: what another program of this computer makes of it, for `peer make` only.
export const DOCUMENTS = {
  document: { files: ['docx', 'md'], source: 'md', also: ['pdf'], says: 'a Word document: report, offer, letter, specification, minutes' },
  slides: { files: ['pptx'], source: 'md', also: ['pdf'], says: 'a PowerPoint presentation' },
  sheet: { files: ['xlsx', 'csv'], source: 'yaml', also: ['pdf'], says: 'an Excel workbook with live formulas, or a CSV file' },
  diagram: { files: ['mmd', 'puml'], also: ['svg', 'png'], says: 'a diagram: Mermaid (.mmd) or PlantUML for UML (.puml)' },
  design: { files: ['html', 'svg'], says: 'a design: a screen, a page, a poster or a set of components as one HTML file, a logo or an icon as SVG' },
  // No list of files says what else people need: a script writes it, and src/office/any.mjs reads it before anybody opens it.
  file: { files: [], says: 'any other file that a script can write, whatever its name ends with: a PDF laid out by hand, a picture drawn from figures (.png), an OpenDocument, an e-book, a calendar' },
};
export const DOCUMENT_KINDS = Object.keys(DOCUMENTS);
// What the name of a file that is asked for may end with, said otherwise when it may not. → null, or why
const KIND_OF = Object.fromEntries(Object.entries(DOCUMENTS).flatMap(([kind, { files }]) => files.map((f) => [f, kind])));
export const otherEnding = (end) => (Object.hasOwn(KIND_OF, end) ? `a .${end} file is of the kind "${KIND_OF[end]}"` : endingProblem(end));
export const isDocument = (kind) => Object.hasOwn(DOCUMENTS, kind);
// The words people use.
const NAMES = { word: ['document', 'docx'], doc: ['document', 'docx'], docx: ['document', 'docx'], pdf: ['document', 'pdf'], powerpoint: ['slides', 'pptx'], ppt: ['slides', 'pptx'], pptx: ['slides', 'pptx'], presentation: ['slides', 'pptx'], excel: ['sheet', 'xlsx'], xlsx: ['sheet', 'xlsx'], spreadsheet: ['sheet', 'xlsx'], tableur: ['sheet', 'xlsx'], csv: ['sheet', 'csv'], mermaid: ['diagram', 'mmd'], uml: ['diagram', 'puml'], plantuml: ['diagram', 'puml'], mockup: ['design', 'html'], svg: ['design', 'svg'], odt: ['file', 'odt'], ods: ['file', 'ods'], odp: ['file', 'odp'], epub: ['file', 'epub'], ebook: ['file', 'epub'], ics: ['file', 'ics'], calendar: ['file', 'ics'] };
export const documentNamed = (word) => { const low = String(word).toLowerCase(); const [kind, file] = Object.hasOwn(NAMES, low) ? NAMES[low] : []; return kind ? { kind, file } : isDocument(word) ? { kind: word } : null; };
// Beside the file, for whoever corrects it next: "offer.docx" is made from "offer.docx.md".
export const sourceOf = (path, kind) => { const { source } = DOCUMENTS[kind]; return !source || path.endsWith(`.${source}`) ? null : `${path}.${source}`; };

// --- the settings -----------------------------------------------------------------------------------
const PLAIN = /^[^\u0000-\u001f\u007f]*$/;
const SETTINGS = { title: 200, subtitle: 300, author: 200, date: 60, footer: 200, contents: 60 };
const known = { document: [...Object.keys(SETTINGS), 'language', 'accent', 'font', 'page'], slides: ['title', 'author', 'date', 'language', 'accent', 'font'], sheet: ['title', 'author', 'language', 'accent', 'font', 'separator', 'sheets'] };
const light = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const settingProblems = (s, kind) => [
  ...Object.keys(s).filter((k) => !known[kind].includes(k)).map((k) => `"${k}" is not a setting: ${known[kind].join(', ')}`),
  ...Object.entries(SETTINGS).filter(([k, most]) => s[k] !== undefined && (typeof s[k] !== 'string' || s[k].length > most || !PLAIN.test(s[k]))).map(([k, most]) => `"${k}" is one line of ${most} characters at most, between quotes`),
  ...(s.language === undefined || /^[a-z]{2,3}(-[A-Z]{2})?$/.test(s.language) ? [] : ['"language" is a code, such as en or fr-FR']), ...(s.font === undefined || /^[\p{L}\p{N} -]{1,40}$/u.test(s.font) ? [] : ['"font" is the name of a font']), ...(s.page === undefined || ['a4', 'letter'].includes(s.page) ? [] : ['"page" is a4 or letter']),
  // White words stand on this colour.
  ...(s.accent === undefined ? [] : !/^#[0-9a-f]{6}$/i.test(s.accent) ? ['"accent" is a colour such as "#1F4E79", between quotes'] : contrast(s.accent, '#ffffff') < 4.5 ? [`"accent" ${s.accent} is too light for the white words on it (${contrast(s.accent, '#ffffff').toFixed(1)}, 4.5 at least): take a darker one`] : []),
  ...(s.separator === undefined || [',', ';', '\t'].includes(s.separator) ? [] : ['"separator" is "," or ";" or a tab']),
];
const filled = ({ sheets, ...s }) => ({ accent: '#1F4E79', font: 'Calibri', language: 'en', page: 'a4', ...s });

// --- a diagram --------------------------------------------------------------------------------------
const MERMAID = /^(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(-v2)?|erDiagram|gantt|journey|mindmap|timeline|gitGraph|pie|quadrantChart|requirementDiagram|C4\w+|architecture(-beta)?|block-beta|sankey-beta|xychart-beta)\b/;
const pairs = (text) => { const closes = { ')': '(', ']': '[', '}': '{' }; const open = []; for (const c of text) { if ('([{'.includes(c)) open.push(c); else if (closes[c] && open.pop() !== closes[c]) return false; } return open.length === 0; };
export const diagramProblems = (text, file) => {
  if (file === 'puml') {
    const said = text.trim(); const [, kind] = said.match(/^@start(\w+)/) ?? [];
    return [...(kind && new RegExp(`@end${kind}\\s*$`).test(said) ? [] : ['it begins with @startuml and ends with @enduml']), ...(/^\s*!(include|import|theme\s+\S+\s+from)|%(getenv|load_json|loadJSON|readLines)\s*\(/im.test(said) ? ['it reads another file or an address: a diagram stands alone'] : []), ...(said.split('\n').length < 3 ? ['it shows nothing'] : [])];
  }
  const body = text.replace(/^---\n[\s\S]*?\n---\n/, '').split('\n').filter((l) => l.trim() !== '' && !/^\s*%%/.test(l)); const [first = ''] = body;
  return [...(MERMAID.test(first.trim()) ? [] : ['its first line says which diagram it is: flowchart TD, sequenceDiagram, classDiagram, stateDiagram-v2, erDiagram, gantt…']), ...(body.length < 2 ? ['it shows nothing'] : []),
    ...(/^\s*(flowchart|graph)\b/.test(first) && !pairs(body.join('\n').replace(/"[^"\n]*"/g, '')) ? ['a bracket is not closed: put a text that holds one between "double quotes"'] : []), ...(/^\s*click\s|%%\s*\{\s*(init|initialize|config)|javascript:/im.test(text) ? ['no "click" and no "%%{init": a diagram shows, and starts nothing'] : [])];
};

// --- a design ---------------------------------------------------------------------------------------
// One file that shows the same thing on any computer: it loads nothing, and runs nothing.
const OUT = /\b(?:src|href|xlink:href|poster|srcset|data|action|formaction)\s*=\s*["']?\s*(?!#|data:image\/(?:png|jpe?g|webp|gif)|mailto:)[^"'\s>]/i;
export const designProblems = (text, file) => {
  const seen = text.replace(/<!--[\s\S]*?-->/g, ''); const has = (re) => re.test(seen);
  const alone = [...(has(/<(script|iframe|object|embed|base|foreignObject)\b/i) ? ['it holds no script, no iframe and no other page'] : []), ...(has(/\son[a-z]+\s*=/i) || has(/javascript:/i) ? ['nothing in it starts a program: no onclick, no javascript:'] : []), ...(has(OUT) || has(/@import|url\(\s*["']?(?!["']?(?:#|data:image\/))/i) ? ['it loads nothing: no address, no other file. Draw with CSS and inline SVG, and use the fonts of the system'] : [])];
  if (file === 'svg') return [...(has(/^\s*(<\?xml[^>]*>\s*)?<svg\b[^>]*\bxmlns="http:\/\/www\.w3\.org\/2000\/svg"/) && has(/<\/svg>\s*$/) ? [] : ['it is one <svg xmlns="http://www.w3.org/2000/svg"> and nothing else']), ...(has(/<svg\b[^>]*\bviewBox=/) ? [] : ['"viewBox" is missing: without it, it cannot change size']), ...(has(/<title>[^<]+<\/title>/) ? [] : ['a <title> says what it shows, for whoever does not see it']), ...alone];
  return [...(has(/^\s*<!doctype html>/i) ? [] : ['it begins with <!DOCTYPE html>']), ...(has(/<html\b[^>]*\blang="[a-z]/i) ? [] : ['<html lang="…"> says its language']), ...(has(/<title>[^<]+<\/title>/i) ? [] : ['it needs a <title>']), ...(has(/<meta\b[^>]*name="viewport"/i) ? [] : ['the viewport is missing: it must be seen on a phone too']),
    ...(has(/<main\b/i) && has(/<h1\b/i) ? [] : ['it needs one <main> and one <h1>']), ...(has(/:root\s*\{[^}]*--[\w-]+\s*:/) ? [] : ['its colours, sizes and spaces are named once, as CSS variables in :root']), ...([...seen.matchAll(/<img\b[^>]*>/gi)].some(([t]) => !/\balt=/.test(t)) ? ['each <img> has an "alt"'] : []), ...alone];
};

// --- reading and making -----------------------------------------------------------------------------
const MOST = 400_000;
const bookOf = (text) => { try { return { book: parse(text, { maxAliasCount: 0 }) }; } catch (e) { return { problem: `it is not YAML: ${e.message.split('\n')[0]}` }; } };
// `picture`: gives the bytes of a picture that the text names, or null.
export const documentProblems = (kind, file, text, { picture = () => null } = {}) => {
  if (typeof text !== 'string' || text.trim() === '') return ['it is empty'];
  if (text.length > MOST) return [`${text.length} characters, ${MOST} at most`];
  const see = (path) => { const b = picture(path); return b && sizeOf(b) ? b : null; };
  if (kind === 'file') return fileProblems(Buffer.from(text), file);
  if (kind === 'diagram') return diagramProblems(text, file);
  if (kind === 'design') return designProblems(text, file);
  if (kind === 'sheet') {
    const { book, problem } = bookOf(text); if (problem) return [problem]; if (typeof book !== 'object' || book === null || Array.isArray(book)) return ['it needs "sheets", a list of at least one sheet'];
    return [...settingProblems(book, 'sheet'), ...sheetProblems(book, { csv: file === 'csv' })];
  }
  const { settings, body, problem } = settingsOf(text); if (problem) return [problem];
  if (kind === 'slides') return [...settingProblems(settings, 'slides'), ...slideProblems(body, { picture: see })];
  const blocks = blocksOf(body); const heads = blocks.filter((b) => b.type === 'heading').map((b) => b.level); const jump = heads.findIndex((l, i) => l > (heads[i - 1] ?? 0) + 1);
  return [...settingProblems(settings, 'document'), ...(blocks.length === 0 ? ['it holds no text'] : []), ...blockProblems(blocks, { picture: see }), ...(jump >= 0 ? [`the heading "${plainOf(blocks.filter((b) => b.type === 'heading')[jump].text)}" skips a level: # then ## then ###`] : [])];
};
// Only what has no problem comes here. `ai`: a model wrote the text, and the file says so.
export const makeDocument = (kind, file, text, { picture = () => null, ai = true } = {}) => {
  if (['diagram', 'design', 'file'].includes(kind) || file === 'md') return Buffer.from(`${text.trim()}\n`);
  if (kind === 'sheet') { const { book } = bookOf(text); return file === 'csv' ? Buffer.from(csv({ book })) : xlsx({ book, settings: filled(book), ai }); }
  const { settings, body } = settingsOf(text); const s = filled(settings);
  return kind === 'slides' ? pptx({ settings: s, body, picture, ai }) : docx({ settings: s, blocks: blocksOf(body), picture, ai });
};
export const titleOf = (kind, text) => { try { return (kind === 'sheet' ? bookOf(text).book?.title : ['document', 'slides'].includes(kind) ? settingsOf(text).settings?.title ?? plainOf(blocksOf(settingsOf(text).body).find((b) => b.type === 'heading')?.text ?? '') : text.match(/<title>([^<]+)<\/title>/i)?.[1]) || null; } catch { return null; } };

// A model wraps its answer in a block of code, whatever it is told.
export const answerOf = (answer) => { const m = answer.trim().match(/^[^\n]{0,200}\n*?(`{3,}|~{3,})[\w-]*\n([\s\S]*?)\n\1[^\n]*$/); return `${(m ? m[2] : answer).trim()}\n`; };
