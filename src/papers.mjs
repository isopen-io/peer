// THE DOCUMENTS THAT PEOPLE WRITE HERE: a text, a presentation or a workbook of a project, changed on the page of the console,
// with every version it had. What is kept is the text that `documents.mjs` turns into a file: the page, a model and a person
// with an editor all write the same one.
//
//   projects/<project>/papers/d1/paper.json   what it is, who made it
//                               /3.json       a version: { revision, since, at, by, why, ai, text }
//
// A version is never rewritten. Its number is taken by creating its file, so two people who save at once cannot both succeed.

import { existsSync, linkSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { HOME, Stop, stop } from './config.mjs';
import { documentProblems, DOCUMENTS, makeDocument, titleOf } from './documents.mjs';
import { officeProgram, seen } from './scripts.mjs';

export const PAPERS = ['document', 'slides', 'sheet'];
const MOST = 400_000; const RUN = 10 * 60_000; const KEPT = 200;
// Somebody else saved first: what they wrote is not lost, and what this one wrote is not either, it is only not saved yet.
export class Changed extends Stop {}

const folder = (project) => join(HOME, 'projects', project, 'papers');
const isId = (id) => typeof id === 'string' && /^d[1-9]\d{0,8}$/.test(id);
const at = (project, id, ...rest) => join(folder(project), id, ...rest);
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const versions = (project, id) => readdirSync(at(project, id)).map((f) => Number(/^([1-9]\d*)\.json$/.exec(f)?.[1])).filter(Boolean).sort((a, b) => a - b);
const version = (project, id, n) => read(at(project, id, `${n}.json`));
// Never a character that a person does not see: what is shown is what is there. The joiners of an emoji or of Persian stay.
const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;
export const cleaned = (text) => text.replace(/\r\n?/g, '\n').replace(HIDDEN, '');
const worded = (text) => (typeof text !== 'string' ? stop('give the "text" of the document') : text.length > MOST ? stop(`${text.length} characters, ${MOST} at most`) : cleaned(text));

// What a new one starts from, when nobody gave a text.
const quoted = (title) => JSON.stringify(title);
export const EMPTY = {
  document: (title) => `---\ntitle: ${quoted(title)}\n---\n\n# ${title}\n\nWrite here.\n`,
  slides: (title) => `---\ntitle: ${quoted(title)}\n---\n\n# ${title}\n\n---\n\n# A first point\n\n- Say it in a few words\n`,
  sheet: (title) => `title: ${quoted(title)}\nsheets:\n  - name: Sheet 1\n    columns:\n      - { header: Item, type: text }\n      - { header: Quantity, type: integer }\n      - { header: Price, type: money, currency: EUR }\n      - { header: Total, type: money, currency: EUR, formula: "=B{row}*C{row}" }\n    rows:\n      - [First, 1, 10]\n    total: [Total, null, null, "=SUM(D2:D{last})"]\n`,
};

const written = (file, value) => {
  const part = `${file}.${randomBytes(4).toString('hex')}.new`; writeFileSync(part, `${JSON.stringify(value)}\n`);
  // The whole file or nothing, and never in place of another one.
  try { linkSync(part, file); return true; } catch (e) { if (e.code === 'EEXIST') return false; throw e; } finally { rmSync(part, { force: true }); }
};
const byName = (by) => JSON.stringify([by?.owner ?? null, by?.person ?? null, by?.hub ?? null]);

const known = (project, id) => { if (!isId(id) || !existsSync(at(project, id, 'paper.json')) || versions(project, id).length === 0) stop(`no document "${id}" in ${project}`); return read(at(project, id, 'paper.json')); };
const isGone = (project, id) => existsSync(at(project, id, 'gone.json'));
// Read again when one of them was joined to the next one meanwhile.
const latest = (project, id) => { for (let turn = 0; ; turn += 1) { const n = versions(project, id).at(-1); try { return version(project, id, n); } catch (e) { if (e.code !== 'ENOENT' || turn > 4) throw e; } } };
const brief = (project, id) => { const { kind } = known(project, id); const v = latest(project, id); return { id, project, kind, title: titled(kind, v.text), at: v.at, by: v.by, revision: v.revision, ai: v.ai, gone: isGone(project, id) }; };
const titled = (kind, text) => (titleOf(kind, text) || 'Without a title').replace(/\s+/g, ' ').slice(0, 200);
export const papersOf = (project) => (existsSync(folder(project)) ? readdirSync(folder(project)).filter(isId).flatMap((id) => { try { return [brief(project, id)]; } catch { return []; } }).sort((a, b) => b.at - a.at) : []);

// The files it can be had as. The text itself always; a .pdf where LibreOffice is.
export const filesOf = (kind) => [...DOCUMENTS[kind].files, ...(officeProgram() ? ['pdf'] : []), DOCUMENTS[kind].source].filter((f, i, all) => all.indexOf(f) === i);
export const paper = (project, id, { revision } = {}) => {
  const { kind } = known(project, id); const all = versions(project, id);
  if (revision !== undefined && !all.includes(revision)) stop(`${id} has no version ${revision}`);
  const v = revision === undefined ? latest(project, id) : version(project, id, revision);
  return { ...brief(project, id), title: titled(kind, v.text), at: v.at, by: v.by, ai: v.ai, revision: v.revision, last: all.at(-1), text: v.text, problems: documentProblems(kind, DOCUMENTS[kind].files[0], v.text).slice(0, 20), files: filesOf(kind) };
};
export const historyOf = (project, id) => { known(project, id); return versions(project, id).reverse().slice(0, KEPT).flatMap((n) => { try { const { at: when, by, why, ai } = version(project, id, n); return [{ revision: n, at: when, by, why, ai }]; } catch { return []; } }); };

export const openPaper = (project, kind, { text, title, by = null, ai = false, why = 'made' } = {}) => {
  if (!PAPERS.includes(kind)) stop(`kind: ${PAPERS.join(', ')}`);
  const name = typeof title === 'string' && title.trim() ? cleaned(title).replace(/\s+/g, ' ').trim().slice(0, 200) : 'Without a title';
  const words = text === undefined ? EMPTY[kind](name) : worded(text); const now = Date.now(); mkdirSync(folder(project), { recursive: true });
  // Creating the folder takes the name.
  for (let n = Math.max(0, ...readdirSync(folder(project)).filter(isId).map((x) => Number(x.slice(1)))) + 1; ; n += 1) {
    try { mkdirSync(at(project, `d${n}`)); } catch (e) { if (e.code === 'EEXIST') continue; throw e; }
    written(at(project, `d${n}`, '1.json'), { revision: 1, since: now, at: now, by, why, ai, text: words }); written(at(project, `d${n}`, 'paper.json'), { id: `d${n}`, kind, created: now, by });
    return paper(project, `d${n}`);
  }
};
// `revision`: the version that this one was written from. What is wrong in it is said, and does not keep it from being saved.
// Someone who goes on writing makes one version of ten minutes, not one for each word.
export const savePaper = (project, id, { text, revision, by = null, ai, why = 'written' } = {}, { clock = Date.now } = {}) => {
  const { kind } = known(project, id); if (isGone(project, id)) stop(`${id} was removed: bring it back first`);
  const words = worded(text); const before = latest(project, id); if (!Number.isInteger(revision)) stop('give the "revision" that this text was written from');
  const beaten = () => { throw new Changed(`${id} was changed by somebody else since version ${revision}`); };
  if (before.revision !== revision) beaten(); if (before.text === words) return paper(project, id);
  const now = clock(); const goes = why === 'written' && before.why === 'written' && byName(before.by) === byName(by) && now - before.since < RUN && now >= before.since;
  if (!written(at(project, id, `${revision + 1}.json`), { revision: revision + 1, since: goes ? before.since : now, at: now, by, why, ai: ai ?? before.ai, text: words })) beaten();
  if (goes) rmSync(at(project, id, `${revision}.json`), { force: true });
  return paper(project, id);
};
// An old version is written again on top: what came since stays too.
export const bringBack = (project, id, { to, revision, by = null }, more) => { const old = versions(project, id).includes(to) ? version(project, id, to) : stop(`${id} has no version ${to}`); return savePaper(project, id, { text: old.text, revision, by, ai: old.ai, why: `version ${to} again` }, more); };
// Nothing is deleted: it leaves the list, and comes back as it was.
export const removePaper = (project, id, { by = null } = {}) => { known(project, id); written(at(project, id, 'gone.json'), { at: Date.now(), by }); return brief(project, id); };
export const restorePaper = (project, id) => { known(project, id); rmSync(at(project, id, 'gone.json'), { force: true }); return brief(project, id); };

const TYPES = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv', pdf: 'application/pdf', md: 'text/markdown', yaml: 'application/yaml',
};
const fileName = (title) => title.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+|\.+$/g, '').slice(0, 80).trim() || 'document';
// → { name, type, bytes }: the file, made now from the version that is asked.
export const exported = async (project, id, file, { revision } = {}) => {
  const { kind, title, text, ai } = paper(project, id, { revision }); const { files, source } = DOCUMENTS[kind];
  if (!filesOf(kind).includes(file)) stop(file === 'pdf' ? 'a .pdf file needs LibreOffice on this computer: brew install --cask libreoffice, or your system\'s package' : `a ${kind} is had as ${filesOf(kind).map((f) => `.${f}`).join(', ')}`);
  const done = (bytes) => ({ name: `${fileName(title)}.${file}`, type: TYPES[file], bytes });
  // The text goes out whatever state it is in: it is what somebody wrote.
  if (file === source) return done(Buffer.from(text));
  const base = files.includes(file) ? file : files[0]; const wrong = documentProblems(kind, base, text); if (wrong.length > 0) stop(`no .${file} file yet: ${wrong.slice(0, 5).join(' · ')}`);
  const bytes = makeDocument(kind, base, text, { ai }); if (file !== 'pdf') return done(bytes);
  const r = await seen(bytes, base, 1); return r.pdf ? done(r.pdf) : stop(r.problem);
};
