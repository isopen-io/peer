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
const PAGES = 'htm xhtml xht shtml mht mhtml svgz'.split(' ');
const CODE = 'js mjs cjs jsx ts tsx py rb pl php lua go rs c h cc cpp cs java kt swift scala sql'.split(' ');
// → why a file of this name is not asked for, or null
export const endingProblem = (end) => {
  if (!/^[a-z0-9]{1,8}$/.test(end)) return 'its name ends with a dot and what it is, in small letters: agenda.ics';
  if (PROGRAMS.includes(end)) return `a .${end} file starts a program, or is one`; if (Object.hasOwn(MACROS, end)) return `a .${end} file may hold macros: .${MACROS[end]} holds the same without them`;
  if (PACKS.includes(end)) return `a .${end} file hides what it holds: ask for the files themselves`;
  if (PAGES.includes(end)) return `a .${end} file is a page that a browser opens: ask for a design, .html or .svg`;
  return CODE.includes(end) ? `a .${end} file is code: a step writes it, and its tests hold it` : null;
};

const PICTURES = { png: 'png', jpg: 'jpg', jpeg: 'jpg', webp: 'webp' };
const OPEN = { odt: 'text', ods: 'spreadsheet', odp: 'presentation', odg: 'graphics' };
const isProgram = (b) => b.toString('latin1', 0, 2) === 'MZ' || b.toString('latin1', 0, 4) === '\x7fELF' || b.toString('latin1', 0, 2) === '#!' || (b.length > 4 && [0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe, 0xcafebabe].includes(b.readUInt32BE(0)));
const wordsOf = (b) => { try { const t = new TextDecoder('utf-8', { fatal: true }).decode(b); return /[\u0000-\u0008\u000e-\u001f]/.test(t) ? null : t; } catch { return null; } };
// A text is read whatever it is written in, and with its codes undone: what opens it does the same.
const asRead = (b) => (wordsOf(b) ?? b.toString('latin1').replaceAll('\0', '').replace(/^(?:\xff\xfe|\xfe\xff|\xef\xbb\xbf)/, '')).replace(/&#(x[0-9a-f]{1,6}|\d{1,7});/gi, (all, n) => { const c = /^x/i.test(n) ? parseInt(n.slice(1), 16) : Number(n); return c < 0x110000 ? String.fromCodePoint(c) : all; });
// What a reader of pages would run or fetch. Each of these goes through a text once, whatever it holds: a file made to be slow is not.
const ACTS = /<(?:\w+:)?(?:script|iframe|object|embed|applet)\b|[\s/"']on[a-z]{3,}\s*=\s*["']|javascript:|<!ENTITY\b/i;
const AWAY = '(?:https?:|ftp:|file:|\\/\\/)'; const LOADS = new RegExp(`\\b(?:src|srcset|poster|background)\\s*=\\s*["']\\s*${AWAY}|@import\\s|url\\(\\s*["']?${AWAY}`, 'i'); const HREF = new RegExp(`\\bhref\\s*=\\s*["']\\s*${AWAY}`, 'i');
const tagged = (names) => new RegExp(`<(?:\\w+:)?(?:${names})\\b(?:[^<>"']+|"[^"<]*"|'[^'<]*')*`, 'gi'); const DRAWN = tagged('image|use|feImage|link');
// A link that is only followed by a person is none of these: a page has <a>, a track of a GPS has a <link> that says no "rel".
const fetches = (text) => LOADS.test(text) || (text.match(DRAWN) ?? []).some((t) => HREF.test(t) && (!/^<(?:\w+:)?link/i.test(t) || /\brel\s*=\s*["'][^"']*(?:stylesheet|icon|load|fetch|import)/i.test(t)));
// The words of a field may be cut by braces and written with codes.
const fields = (text) => text.replace(/\\'([0-9a-f]{2})/gi, (_, x) => String.fromCharCode(parseInt(x, 16))).replace(/\\[a-z]+-?\d* ?|[{}\\\r\n]/gi, '');
const textProblems = (text, end) => [
  ...(text.trim() === '' ? ['it holds nothing'] : []), ...(/^\s*</.test(text) && ACTS.test(text) ? ['it starts a program, or reads another file'] : []), ...(/^\s*</.test(text) && fetches(text) ? ['it fetches something: put the thing itself in the file'] : []),
  ...(/^\s*\{\\rtf/.test(text) && (/\\(?:object|objdata|objemb|objautlink|objlink|template)\b/i.test(text) || (/\\fldinst\b/i.test(text) && /INCLUDE(?:TEXT|PICTURE)|DDE/i.test(fields(text)))) ? ['it holds an object, or a field that reads another file'] : []),
  ...(end === 'rtf' && !/^\s*\{\\rtf/.test(text) ? ['it is not a .rtf file'] : []), ...(end === 'tsv' && /(?:^|\t)"?[=@]/m.test(text) ? ['a cell of it starts a formula'] : []), ...(/^ACTION:PROCEDURE/mi.test(text) ? ['an alarm of it starts a program'] : []),
];

// --- a PDF ------------------------------------------------------------------------------------------
// Its names may be written with codes, and its objects packed in a stream: both are undone before they are read.
const STARTS = { JavaScript: 'a script', JS: 'a script', Launch: 'what starts a program', EmbeddedFile: 'another file', EmbeddedFiles: 'another file', RichMedia: 'a film or a program', ImportData: 'what reads another file', SubmitForm: 'what sends its answers away', GoToR: 'a link to another file', GoToE: 'a link to another file', XFA: 'a form that runs', Encrypt: 'a lock: nobody can read what it holds' };
const uncoded = (text) => text.replace(/#([0-9a-f]{2})/gi, (_, x) => String.fromCharCode(parseInt(x, 16)));
const namesIn = (text) => [...uncoded(text).matchAll(/\/([A-Za-z]+)/g)].map((m) => m[1]).filter((n) => Object.hasOwn(STARTS, n));
// A page may say "/Launch" in its words. In what should be a page, a picture or a font, only an action written as one counts, or an
// object: a reader goes where the table of the file sends it, even to the middle of a picture.
const GAP = '[\\s\\0]*'; const ACTION = new RegExp(`/(?:S|Type|Subtype)${GAP}/(JavaScript|Launch|ImportData|SubmitForm|GoToR|GoToE|EmbeddedFile|RichMedia)\\b|/(EmbeddedFiles|XFA)${GAP}[\\[<\\d]`, 'g');
const hiddenIn = (text) => { const t = uncoded(text); return /\d[\s\0]+\d+[\s\0]+obj(?![a-z])/.test(t) ? namesIn(t) : [t, t.replace(/%[^\r\n]*/g, '')].flatMap((x) => [...x.matchAll(ACTION)].map((m) => m[1] ?? m[2])); };
// The title of a chapter may say "/JavaScript" too: a string starts nothing. It is left out only where nothing may take it for the rest:
// on one line, with no other string, comment or object in it, and before any code is undone.
const noStrings = (text) => text.replace(/\((?:[^()\\\r\n%<>]|\\[^\r\n]){0,2000}\)/g, (s) => (s.includes('obj') ? s : '()'));
const unpacked = (b) => { try { return inflateSync(b, { maxOutputLength: 100 * 1024 ** 2, finishFlush: 2 }).toString('latin1'); } catch { return null; } };
const pdfProblems = (b) => {
  const text = b.toString('latin1'); if (!text.startsWith('%PDF-') || !text.trimEnd().endsWith('%%EOF')) return ['it is not a whole .pdf file'];
  const unread = ['its objects are packed in a way that Peer does not read']; const found = new Set(); const note = (names) => names.forEach((n) => found.add(n)); let rest = ''; let at = 0; let packs = 0; const said = (t) => t.match(/\/ObjStm\b/g)?.length ?? 0;
  for (const m of text.matchAll(/>>[\s\0]*stream\r?\n/g)) {
    if (m.index < at) continue; const from = m.index + m[0].length; const to = text.indexOf('endstream', from); if (to < 0) return ['it is cut before its end'];
    // Everything since the stream before: a head cut at the wrong place would not say that it packs objects.
    const raw = text.slice(at, m.index); const head = uncoded(raw); rest += `${raw}\n`; at = to; note(hiddenIn(text.slice(from, to)));
    if (said(head) === 0) { if (/\/First\b/.test(head)) note(hiddenIn(unpacked(b.subarray(from, to)) ?? '')); continue; }
    packs += said(head); if (/\/Predictor\b/.test(head)) return unread;
    if (!/\/FlateDecode\b/.test(head)) { if (/\/Filter\b/.test(head)) return unread; note(namesIn(text.slice(from, to))); continue; }
    const objects = unpacked(b.subarray(from, to)); if (objects === null) return ['its objects do not unpack']; note(namesIn(objects));
  }
  rest += text.slice(at); if (said(uncoded(rest)) > packs) return unread;
  note(namesIn(noStrings(rest))); return [...found].map((n) => `it holds ${STARTS[n]} (/${n})`);
};

// --- a pack of files: OpenDocument, EPUB and their like ---------------------------------------------
const KEPT = tagged('image|object'); const OUT = /\bhref\s*=\s*["']\s*(?:https?:|ftp:|file:|\/|\.\.\/)/i;
const packProblems = (b, end) => {
  let parts; try { parts = unzip(b); } catch (e) { return [e.message.replace('an office file', `a .${end} file that can be read`)]; }
  const names = Object.keys(parts); const type = parts.mimetype?.toString('utf8').trim() ?? ''; const said = (n) => asRead(parts[n]);
  const odd = names.filter((n) => /vbaProject|vbaData|\/activeX\/|oleObject|^(Basic|Scripts)\/|\.(exe|dll|js|mjs|vbs|ps1|bat|cmd|scr|jar|sh|class|py)$/i.test(n)); const wrong = odd.length > 0 ? [`it holds what can start a program: ${odd.slice(0, 3).join(', ')}`] : [];
  if (/macroEnabled/i.test(parts['[Content_Types].xml']?.toString('utf8') ?? '')) wrong.push('it is made for macros');
  if (OPEN[end] && type !== `application/vnd.oasis.opendocument.${OPEN[end]}`) wrong.push(`it is not a .${end} file: its "mimetype" says ${type.slice(0, 80) || 'nothing'}`);
  if (end === 'epub' && (type !== 'application/epub+zip' || !parts['META-INF/container.xml'])) wrong.push('it is not a .epub file: "mimetype" and META-INF/container.xml say what it is');
  // Each one, whatever its ending: the list of the pack gives the real kind of its files.
  for (const n of names.filter((x) => formatOf(parts[x]) === null)) {
    const t = said(n); if (ACTS.test(t) || /<(?:script:event-listener|draw:applet|draw:plugin|draw:floating-frame|office:dde-source|table:dde-link)\b/.test(t)) wrong.push(`${n} starts a program, or reads another file`);
    if (fetches(t) || (OPEN[end] && (t.match(KEPT) ?? []).some((x) => OUT.test(x)))) wrong.push(`${n} fetches something: put the thing itself in the file`);
  }
  return wrong;
};

// → what forbids this file, in words that whoever made it can act on
const read = (bytes, end) => {
  const name = endingProblem(end); if (name) return [name]; if (bytes.length === 0) return ['it is empty']; if (isProgram(bytes)) return ['it is a program, whatever its name says'];
  if (Object.hasOwn(PICTURES, end)) return formatOf(bytes) === PICTURES[end] ? [] : [`it is no .${end} picture`];
  if (end === 'pdf' || bytes.subarray(0, 1024).includes('%PDF-')) return end === 'pdf' ? pdfProblems(bytes) : ['it is a PDF, and its name says something else'];
  if (bytes.toString('latin1', 0, 4) === 'PK\x03\x04') return packProblems(bytes, end); if (OPEN[end] || end === 'epub') return [`it is not a .${end} file`];
  return textProblems(asRead(bytes), end);
};
// A file that cannot be read to its end is refused: nobody knows what it holds.
export const fileProblems = (bytes, end) => { try { return read(bytes, end); } catch (e) { return [`Peer cannot read it to its end (${e.message})`]; } };
// Whether what is above could read it. Of another one, Peer knows its weight, and that it is no program.
export const isKnown = (bytes, end) => Object.hasOwn(PICTURES, end) || end === 'pdf' || bytes.toString('latin1', 0, 4) === 'PK\x03\x04' || wordsOf(bytes) !== null;
