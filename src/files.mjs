// THE FILES THAT PEOPLE SEND, for Peer to start from: a Word file, a presentation, a workbook, a PDF, a text, a picture, a film, a sound.
//
//   projects/<project>/files/f1/file.json   what it is, who sent it
//                              /content     its bytes, as they came
//                              /words.json  what was read in it, once somebody needed it
//
// It comes from outside, so it is hostile until proven otherwise: nothing in it is started, nothing it points at is fetched,
// and the libraries that read it do so in the sandbox. A model gets its words, in a file beside its notes, never the file.

import { createHash } from 'node:crypto';
import { stop } from './config.mjs';
import { onDisk } from './kept.mjs';
import { inspect } from './office/inspect.mjs';
import { wordsIn } from './office/read.mjs';
import { isProgram } from './observe/binary.mjs';
import { observed } from './observe/observe.mjs';
import { isCapture, readCapture } from './observe/traffic.mjs';
import { cleaned } from './papers.mjs';
import { formatOf, isMedia } from './rules.mjs';
import { outlineOf } from './scripts.mjs';
import { FILMS, senseOf, SOUNDS } from './senses.mjs';

const MB = 1024 ** 2; export const FILE_MAX = 20 * MB; const ALL_MAX = 1024 * MB; const UNPACKED = 100 * MB; const WORDS = 400_000; const ROWS = 400;
const OFFICE = { docx: 'document', pptx: 'slides', xlsx: 'sheet' }; const TABLES = ['csv', 'tsv'];
const TYPES = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', csv: 'text/csv', md: 'text/markdown', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', flac: 'audio/flac', ogg: 'audio/ogg',
};
export const typeOf = (format) => TYPES[format] ?? 'text/plain';
const TAKEN = 'a Word (.docx), PowerPoint (.pptx) or Excel (.xlsx) file, a PDF, a text such as .csv, .md or .txt, a PNG, JPEG or WebP picture, a film (.mp4, .mov, .webm), a sound (.mp3, .wav, .m4a, .flac, .ogg), a program, a capture of an exchange (.har, .pcap, .pcapng)';
// What an older Office, or one with macros, writes: the same document is one command away in it.
const NEAR = { doc: 'docx', dot: 'docx', dotx: 'docx', docm: 'docx', dotm: 'docx', odt: 'docx', rtf: 'docx', ppt: 'pptx', pps: 'pptx', ppsx: 'pptx', potx: 'pptx', pptm: 'pptx', odp: 'pptx', xls: 'xlsx', xlsm: 'xlsx', xlsb: 'xlsx', xltx: 'xlsx', ods: 'xlsx' };

const nameOf = (name) => { const plain = typeof name === 'string' ? cleaned(name).split(/[\\/]/).at(-1).replace(/\s+/g, ' ').trim() : ''; const at = plain.lastIndexOf('.'); return plain === '' || plain === '.' || plain === '..' ? 'file' : plain.length <= 120 ? plain : at > plain.length - 12 && at > 0 ? `${plain.slice(0, 100)}…${plain.slice(at)}` : `${plain.slice(0, 119)}…`; };
// Excel still writes a CSV in the letters of its country: what is not UTF-8 is read as Windows writes in western Europe.
export const textOf = (bytes) => {
  const as = (code, fatal = false) => { try { return new TextDecoder(code, { fatal }).decode(bytes); } catch { return null; } };
  const text = bytes[0] === 0xff && bytes[1] === 0xfe ? as('utf-16le') : bytes[0] === 0xfe && bytes[1] === 0xff ? as('utf-16be') : as('utf-8', true) ?? as('windows-1252');
  return text === null || /[\u0000-\u0008\u000e-\u001a\u001c-\u001f]/.test(text) ? null : cleaned(text);
};
// → { format, kind, notes: what to know before opening it } or a stop that says what to send instead
export const readable = (name, bytes) => {
  if (bytes.length === 0) stop(`${name} is empty`); if (bytes.length > FILE_MAX) stop(`${name} weighs ${(bytes.length / MB).toFixed(1)} MB, ${FILE_MAX / MB} at most`);
  const end = /\.([a-z0-9]{1,8})$/i.exec(name)?.[1].toLowerCase() ?? '';
  if (isMedia('image', bytes)) return { format: formatOf(bytes), kind: 'image', notes: [] };
  // A film or a sound is known by what it holds; its name tells apart those that are written alike.
  const played = textOf(bytes.subarray(0, 4096)) === null ? formatOf(bytes) : null; if (senseOf(played) === 'film' && end !== 'm4a') return { format: end === 'mov' && played === 'mp4' ? 'mov' : played, kind: 'video', notes: [] };
  if (played === 'mp4' || senseOf(played) === 'sound') return { format: played === 'mp4' ? 'm4a' : played, kind: 'sound', notes: [] };
  if (Object.hasOwn(OFFICE, end)) { const { parts, problems } = inspect(bytes, end, { most: UNPACKED }); const wrong = problems.find((p) => !parts || /^it is not a /.test(p)); return wrong ? stop(`${name} cannot be read: ${wrong}`) : { format: end, kind: OFFICE[end], notes: problems.slice(0, 5) }; }
  if (bytes.subarray(0, 1024).includes('%PDF-')) return { format: 'pdf', kind: 'document', notes: [] };
  if (isCapture(bytes)) return { format: readCapture(bytes)?.format.toLowerCase() ?? stop(`${name} cannot be read: this capture is broken`), kind: 'capture', notes: ['what goes through it may hold keys and the words of people: a session only gets its names and its shapes'] };
  if (isProgram(bytes)) return { format: end || 'bin', kind: 'program', notes: [] };
  if (Object.hasOwn(NEAR, end)) stop(`${name}: save it as .${NEAR[end]} first, which Peer reads`);
  const text = textOf(bytes); if (text === null || ['docx', 'pdf', 'png', 'jpg', 'jpeg', 'webp', ...FILMS, ...SOUNDS].includes(end)) stop(`${name} is none of what Peer reads: ${TAKEN}`);
  return { format: end || 'txt', kind: TABLES.includes(end) ? 'sheet' : 'text', notes: [] };
};

const isId = (id) => typeof id === 'string' && /^f[1-9]\d{0,8}$/.test(id);
const same = (a, b) => JSON.stringify([a?.owner ?? null, a?.person ?? null, a?.hub ?? null]) === JSON.stringify([b?.owner ?? null, b?.person ?? null, b?.hub ?? null]);
// `outline(bytes, format, options)` → { text } or { problem }: what the libraries of the trade read.
export const filesWith = (kept, { clock = Date.now, outline = outlineOf } = {}) => {
  const known = (project, id) => (isId(id) && kept.names(project, id).includes('file.json') ? kept.read(project, id, 'file.json') : stop(`no file "${id}" in ${project}`));
  const file = (project, id) => ({ ...known(project, id), project, gone: kept.names(project, id).includes('gone.json'), shared: kept.names(project, id).includes('shared.json') });
  const filesOf = (project) => kept.ids(project).filter(isId).flatMap((id) => { try { return [file(project, id)]; } catch { return []; } }).sort((a, b) => b.at - a.at);
  const bytesOf = (project, id) => { known(project, id); return kept.bytes(project, id, 'content'); };

  const sendFile = (project, { name: given, bytes, by = null }) => {
    const name = nameOf(given); const read = readable(name, bytes); const sha256 = createHash('sha256').update(bytes).digest('hex'); const all = filesOf(project);
    // The same file sent twice by the same person is one file.
    const before = all.find((f) => !f.gone && f.sha256 === sha256 && f.name === name && same(f.by, by)); if (before) return before;
    if (all.reduce((n, f) => n + f.size, bytes.length) > ALL_MAX) stop(`the files sent to ${project} weigh 1 GB already: whoever has this machine deletes some in ${kept.where(project, '') ?? 'its folder'}`);
    for (let n = Math.max(0, ...kept.ids(project).filter(isId).map((x) => Number(x.slice(1)))) + 1; ; n += 1) {
      const id = `f${n}`; if (!kept.open(project, id)) continue;
      kept.put(project, id, 'content', bytes); kept.take(project, id, 'file.json', { id, name, ...read, size: bytes.length, sha256, at: clock(), by }); return file(project, id);
    }
  };
  // Nothing is deleted: it leaves the list, and a session that was given it still reads it.
  const removeFile = (project, id, { by = null } = {}) => { known(project, id); kept.take(project, id, 'gone.json', { at: clock(), by }); return file(project, id); };
  const restoreFile = (project, id) => { known(project, id); kept.drop(project, id, 'gone.json'); return file(project, id); };
  // Private until whoever sent it opens it.
  const shareFile = (project, id, on, { by = null } = {}) => { known(project, id); if (on) kept.take(project, id, 'shared.json', { at: clock(), by }); else kept.drop(project, id, 'shared.json'); return file(project, id); };

  const short = (text) => (text.length > WORDS ? `${text.slice(0, WORDS)}\n… the rest is not shown` : text);
  const readNow = async (project, id, fetch) => {
    const { format, kind } = known(project, id); const bytes = bytesOf(project, id); if (kind === 'image') return { problem: 'it is a picture: it holds no words' };
    if (['video', 'sound'].includes(kind)) return { problem: `it is a ${kind === 'video' ? 'film' : 'sound'}: a session that is given it has it ${kind === 'video' ? 'seen and ' : ''}heard by a model made for that` };
    if (['program', 'capture'].includes(kind)) { const r = observed(bytes, known(project, id).name); return r ? { text: short(r.words), whole: true } : { problem: 'it can no longer be read' }; }
    if (!Object.hasOwn(OFFICE, format) && format !== 'pdf') return { text: short(textOf(bytes)) };
    const r = await outline(bytes, format, { rows: ROWS, fetch }).catch((e) => ({ problem: e.message })); if (r.text !== undefined && !r.problem) return r.text.trim() ? { text: short(cleaned(r.text)), whole: true } : { problem: format === 'pdf' ? 'it holds no words: these may be scanned pages, for a model that sees' : 'it holds no words', whole: true };
    if (format === 'pdf') return { problem: `it cannot be read: ${r.problem}` };
    // Without the libraries, what Peer reads by itself: the words, less of what surrounds them.
    const text = wordsIn(inspect(bytes, format, { most: UNPACKED }).parts, format).trim(); return text ? { text: short(cleaned(text)) } : { problem: 'it holds no words' };
  };
  const now = new Map();
  // → { text } or { problem }. Read once, and kept when it was read whole. `fetch`: whether a library may be fetched for it,
  // which holds the program that asks for as long as it lasts.
  const wordsOf = async (project, id, { fetch = true } = {}) => {
    known(project, id); if (kept.names(project, id).includes('words.json')) return kept.read(project, id, 'words.json');
    const key = `${project}/${id}/${fetch}`; if (!now.has(key)) now.set(key, readNow(project, id, fetch).finally(() => now.delete(key)));
    const { whole, ...said } = await now.get(key); if (whole) kept.take(project, id, 'words.json', said); return said;
  };
  return { file, filesOf, bytesOf, sendFile, removeFile, restoreFile, shareFile, wordsOf, pathOf: (project, id) => kept.where(project, id, 'content') };
};
export const { file, filesOf, bytesOf, sendFile, removeFile, restoreFile, shareFile, wordsOf, pathOf } = filesWith(onDisk('files'));
