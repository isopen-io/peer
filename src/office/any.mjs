// ANY OTHER FILE, which a script wrote and no maker of Peer knows: a PDF, a picture drawn from figures, an e-book, a calendar, a format
// of some trade. Nobody can list them all, so nothing here says what a file must be. It says what it must not hold: a program, or what
// starts one, or what fetches something the moment a person opens it. What Peer cannot read at all is said to be so.

import { inflateSync } from 'node:zlib';
import { formatOf } from '../rules.mjs';
import { unzip } from './package.mjs';

// By its name, a computer starts these, or unpacks them without looking.
const PROGRAMS = 'exe dll com scr msi sys so dylib bin app apk ipa jar war class deb rpm dmg pkg iso img bat cmd ps1 psm1 vbs vbe jse wsf wsh hta reg inf lnk url webloc desktop command sh bash zsh fish csh pyc ps eps'.split(' ');
const MACROS = { docm: 'docx', dotm: 'docx', doc: 'docx', dot: 'docx', xlsm: 'xlsx', xltm: 'xlsx', xlam: 'xlsx', xlsb: 'xlsx', xls: 'xlsx', pptm: 'pptx', potm: 'pptx', ppam: 'pptx', ppsm: 'pptx', ppt: 'pptx' };
const PACKS = 'zip 7z rar tar gz tgz bz2 xz zst cab'.split(' ');
const CODE = 'js mjs cjs jsx ts tsx py rb pl php lua go rs c h cc cpp cs java kt swift scala sql'.split(' ');
// → why a file of this name is not asked for, or null
export const endingProblem = (end) => {
  if (!/^[a-z0-9]{1,8}$/.test(end)) return 'its name ends with a dot and what it is, in small letters: agenda.ics';
  if (PROGRAMS.includes(end)) return `a .${end} file starts a program, or is one`; if (Object.hasOwn(MACROS, end)) return `a .${end} file may hold macros: .${MACROS[end]} holds the same without them`;
  if (PACKS.includes(end)) return `a .${end} file hides what it holds: ask for the files themselves`; return CODE.includes(end) ? `a .${end} file is code: a step writes it, and its tests hold it` : null;
};

const PICTURES = { png: 'png', jpg: 'jpg', jpeg: 'jpg', webp: 'webp' };
const OPEN = { odt: 'text', ods: 'spreadsheet', odp: 'presentation', odg: 'graphics' };
const isProgram = (b) => b.toString('latin1', 0, 2) === 'MZ' || b.toString('latin1', 0, 4) === '\x7fELF' || b.toString('latin1', 0, 2) === '#!' || (b.length > 4 && [0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe, 0xcafebabe].includes(b.readUInt32BE(0)));
const wordsOf = (b) => { try { const t = new TextDecoder('utf-8', { fatal: true }).decode(b); return /[\u0000-\u0008\u000e-\u001f]/.test(t) ? null : t; } catch { return null; } };
// What a reader of pages would run or fetch.
const ACTS = /<(?:\w+:)?(?:script|iframe|object|embed|applet)\b|\son[a-z]{3,}\s*=\s*["']|javascript:|<!ENTITY[^>]*\b(?:SYSTEM|PUBLIC)\b/i;
const FETCHES = /<(?:img|image|link|audio|video|source)\b[^>]*\b(?:src|href|xlink:href)\s*=\s*["'](?:https?:|ftp:|file:|\/\/)|@import\s|url\(\s*["']?(?:https?:|\/\/)/i;
const textProblems = (text, end) => [
  ...(text.trim() === '' ? ['it holds nothing'] : []), ...(/^\s*</.test(text) && ACTS.test(text) ? ['it starts a program, or reads another file'] : []), ...(/^\s*</.test(text) && FETCHES.test(text) ? ['it fetches something: put the thing itself in the file'] : []),
  ...(/^\s*\{\\rtf/.test(text) && /\\(?:objdata|objemb|objautlink|objlink)\b|\\fldinst[^}]*\b(?:INCLUDE\w*|DDE\w*)\b/i.test(text) ? ['it holds an object, or a field that reads another file'] : []),
  ...(end === 'rtf' && !/^\s*\{\\rtf/.test(text) ? ['it is not a .rtf file'] : []), ...(end === 'tsv' && /(?:^|\t)"?[=@]/m.test(text) ? ['a cell of it starts a formula'] : []), ...(/^ACTION:PROCEDURE/mi.test(text) ? ['an alarm of it starts a program'] : []),
];

// --- a PDF ------------------------------------------------------------------------------------------
// Its names may be written with codes, and its objects packed in a stream: both are undone before they are read.
const STARTS = { JavaScript: 'a script', JS: 'a script', Launch: 'what starts a program', EmbeddedFile: 'another file', EmbeddedFiles: 'another file', RichMedia: 'a film or a program', ImportData: 'what reads another file', SubmitForm: 'what sends its answers away', GoToR: 'a link to another file', GoToE: 'a link to another file', XFA: 'a form that runs', Encrypt: 'a lock: nobody can read what it holds' };
const namesIn = (text) => [...text.replace(/#([0-9a-f]{2})/gi, (_, x) => String.fromCharCode(parseInt(x, 16))).matchAll(/\/([A-Za-z]+)/g)].map((m) => m[1]).filter((n) => Object.hasOwn(STARTS, n));
const pdfProblems = (b) => {
  const text = b.toString('latin1'); if (!text.startsWith('%PDF-') || !text.trimEnd().endsWith('%%EOF')) return ['it is not a whole .pdf file'];
  const found = []; let rest = ''; let at = 0;
  for (const m of text.matchAll(/>>\s*stream\r?\n/g)) {
    if (m.index < at) continue; const from = m.index + m[0].length; const to = text.indexOf('endstream', from); if (to < 0) return ['it is cut before its end'];
    const head = text.slice(Math.max(at, text.lastIndexOf(' obj', m.index)), m.index); rest += `${text.slice(at, m.index)}\n`; at = to;
    if (!/\/ObjStm\b/.test(head)) continue;
    if (!/\/FlateDecode\b/.test(head)) { found.push(...namesIn(text.slice(from, to))); if (/\/Filter\b/.test(head)) return ['its objects are packed in a way that Peer does not read']; continue; }
    try { found.push(...namesIn(inflateSync(b.subarray(from, to), { maxOutputLength: 100 * 1024 ** 2, finishFlush: 2 }).toString('latin1'))); } catch { return ['its objects do not unpack']; }
  }
  found.push(...namesIn(rest + text.slice(at))); return [...new Set(found.map((n) => `it holds ${STARTS[n]} (/${n})`))];
};

// --- a pack of files: OpenDocument, EPUB and their like ---------------------------------------------
const packProblems = (b, end) => {
  let parts; try { parts = unzip(b); } catch (e) { return [e.message.replace('an office file', `a .${end} file that can be read`)]; }
  const names = Object.keys(parts); const type = parts.mimetype?.toString('utf8').trim() ?? ''; const said = (n) => parts[n].toString('utf8');
  const odd = names.filter((n) => /vbaProject|vbaData|\/activeX\/|oleObject|^(Basic|Scripts)\/|\.(exe|dll|js|mjs|vbs|ps1|bat|cmd|scr|jar|sh|class|py)$/i.test(n)); const wrong = odd.length > 0 ? [`it holds what can start a program: ${odd.slice(0, 3).join(', ')}`] : [];
  if (/macroEnabled/i.test(parts['[Content_Types].xml']?.toString('utf8') ?? '')) wrong.push('it is made for macros');
  if (OPEN[end] && type !== `application/vnd.oasis.opendocument.${OPEN[end]}`) wrong.push(`it is not a .${end} file: its "mimetype" says ${type.slice(0, 80) || 'nothing'}`);
  if (end === 'epub' && (type !== 'application/epub+zip' || !parts['META-INF/container.xml'])) wrong.push('it is not a .epub file: "mimetype" and META-INF/container.xml say what it is');
  for (const n of names.filter((x) => /\.(x?html?|xml|svg|opf|ncx|css|rdf)$/i.test(x))) {
    const t = said(n); if (ACTS.test(t) || /<(?:script:event-listener|draw:applet|draw:plugin|draw:floating-frame|office:dde-source|table:dde-link)\b/.test(t)) wrong.push(`${n} starts a program, or reads another file`);
    if (FETCHES.test(t) || /<draw:(?:image|object)\b[^>]*\bxlink:href="(?:https?:|ftp:|file:|\/|\.\.\/(?:\.\.\/)?)/.test(t)) wrong.push(`${n} fetches something: put the thing itself in the file`);
  }
  return wrong;
};

// → what forbids this file, in words that whoever made it can act on
export const fileProblems = (bytes, end) => {
  const name = endingProblem(end); if (name) return [name]; if (bytes.length === 0) return ['it is empty']; if (isProgram(bytes)) return ['it is a program, whatever its name says'];
  if (Object.hasOwn(PICTURES, end)) return formatOf(bytes) === PICTURES[end] ? [] : [`it is no .${end} picture`];
  if (end === 'pdf' || bytes.subarray(0, 1024).includes('%PDF-')) return end === 'pdf' ? pdfProblems(bytes) : ['it is a PDF, and its name says something else'];
  if (bytes.toString('latin1', 0, 4) === 'PK\x03\x04') return packProblems(bytes, end); if (OPEN[end] || end === 'epub') return [`it is not a .${end} file`];
  const text = wordsOf(bytes); return text === null ? (end === 'rtf' ? ['it is not a .rtf file'] : []) : textProblems(text, end);
};
// Whether what is above could read it. Of another one, Peer knows its weight, and that it is no program.
export const isKnown = (bytes, end) => Object.hasOwn(PICTURES, end) || end === 'pdf' || bytes.toString('latin1', 0, 4) === 'PK\x03\x04' || wordsOf(bytes) !== null;
