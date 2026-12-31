// THE DOCUMENTS THAT PEOPLE WRITE HERE: a text, a presentation or a workbook of a project, changed on the page of the console,
// with every version it had. What is kept is the text that `documents.mjs` turns into a file: the page, a model and a person
// with an editor all write the same one.
//
//   projects/<project>/papers/d1/paper.json   what it is, who made it
//                               /shared.json  it is open to everybody of this instance; without it, it is private
//                               /3.json       a version: { key, revision, since, at, by, why, ai, text }
//                               /2.joined     whose version 2 was, before it was joined to version 3
//
// A version is never rewritten. Its number is taken by creating its file, so two people who save at once cannot both succeed.

import { randomBytes } from 'node:crypto';
import { Document, parse, stringify, visit } from 'yaml';
import { Stop, stop } from './config.mjs';
import { documentProblems, DOCUMENTS, makeDocument, titleOf } from './documents.mjs';
import { onDisk } from './kept.mjs';
import { valuesOf } from './office/cells.mjs';
import { settingsOf } from './office/markdown.mjs';
import { csv } from './office/xlsx.mjs';
import { which } from './platform/common.mjs';
import { OFFICE, seen } from './scripts.mjs';

export const PAPERS = ['document', 'slides', 'sheet'];
const MOST = 400_000; const RUN = 10 * 60_000; const KEPT = 200;
// Somebody else saved first: what they wrote is not lost, and what this one wrote is not either, it is only not saved yet.
export class Changed extends Stop {}

const isId = (id) => typeof id === 'string' && /^d[1-9]\d{0,8}$/.test(id);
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

const byName = (by) => JSON.stringify([by?.owner ?? null, by?.person ?? null, by?.hub ?? null]);
const titled = (kind, text) => (titleOf(kind, text) || 'Without a title').replace(/\s+/g, ' ').slice(0, 200);

// --- a text in the pieces that a page can change ------------------------------------------------------
const isMap = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
// → { settings, body } for words, { book } for a workbook, { problem } when it is read by nobody: only the text itself is left.
export const opened = (kind, text) => {
  if (kind !== 'sheet') return settingsOf(text);
  try { const book = parse(text, { maxAliasCount: 0 }); return isMap(book) ? { book } : { problem: 'it needs "sheets", a list of at least one sheet' }; } catch (e) { return { problem: `it is not YAML: ${e.message.split('\n')[0]}` }; }
};
const without = (map) => Object.fromEntries(Object.entries(map).filter(([, v]) => v !== undefined && v !== ''));
// A line for each column and each row, as a person would write it.
const yaml = (value) => { const doc = new Document(value); visit(doc, { Seq: (key, node, path) => { const name = path.at(-1)?.key?.value; if (name === 'rows' || name === 'columns') node.items.forEach((x) => { x.flow = true; }); if (name === 'total') node.flow = true; } }); return doc.toString({ lineWidth: 0, flowCollectionPadding: false }); };
export const composed = (kind, { settings, body, book }) => {
  if (kind === 'sheet') return isMap(book) ? yaml(without(book)) : stop('give the "book"');
  if (!isMap(settings) || typeof body !== 'string') stop('give the "settings" and the "body"'); const kept = without(settings);
  return `${Object.keys(kept).length > 0 ? `---\n${stringify(kept, { lineWidth: 0 })}---\n\n` : ''}${body.replace(/^\n+/, '')}`;
};

const TYPES = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv', pdf: 'application/pdf', md: 'text/markdown', yaml: 'application/yaml',
};
const fileName = (title) => title.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+|\.+$/g, '').slice(0, 80).trim() || 'document';

// --- one place where they are kept ------------------------------------------------------------------
// `office`: whether LibreOffice is here, which alone makes a .pdf.
export const papersWith = (kept, { office = () => OFFICE.some((n) => which(n) !== null), clock = Date.now } = {}) => {
  const versions = (project, id) => kept.names(project, id).map((f) => Number(/^([1-9]\d*)\.json$/.exec(f)?.[1])).filter(Boolean).sort((a, b) => a - b);
  const version = (project, id, n) => kept.read(project, id, `${n}.json`);
  const known = (project, id) => (isId(id) && kept.names(project, id).includes('paper.json') && versions(project, id).length > 0 ? kept.read(project, id, 'paper.json') : stop(`no document "${id}" in ${project}`));
  const isGone = (project, id) => kept.names(project, id).includes('gone.json');
  // Read again when it was joined to the next one meanwhile.
  const latest = (project, id) => { for (let turn = 0; ; turn += 1) { try { return version(project, id, versions(project, id).at(-1)); } catch (e) { if (e.code !== 'ENOENT' || turn > 4) throw e; } } };
  // `by`: who wrote last; `owner`: whose it is, who made it.
  const said = (project, id, { kind, by }, v) => ({ id, project, kind, title: titled(kind, v.text), at: v.at, by: v.by, owner: by ?? null, revision: v.revision, ai: v.ai, gone: isGone(project, id), shared: kept.names(project, id).includes('shared.json') });
  const brief = (project, id) => said(project, id, known(project, id), latest(project, id));
  const papersOf = (project) => kept.ids(project).filter(isId).flatMap((id) => { try { return [brief(project, id)]; } catch { return []; } }).sort((a, b) => b.at - a.at);

  // The files it can be had as. The text itself always; a .pdf where LibreOffice is.
  const filesOf = (kind) => [...DOCUMENTS[kind].files, ...(office() ? ['pdf'] : []), DOCUMENTS[kind].source].filter((f, i, all) => all.indexOf(f) === i);
  const paper = (project, id, { revision } = {}) => {
    const it = known(project, id); const { kind } = it; const all = versions(project, id); if (revision !== undefined && !all.includes(revision)) stop(`${id} has no version ${revision}`);
    const v = revision === undefined ? latest(project, id) : version(project, id, revision);
    return { ...said(project, id, it, v), last: Math.max(v.revision, all.at(-1)), text: v.text, open: opened(kind, v.text), problems: documentProblems(kind, DOCUMENTS[kind].files[0], v.text).slice(0, 20), files: filesOf(kind) };
  };
  const historyOf = (project, id) => { known(project, id); return versions(project, id).reverse().slice(0, KEPT).flatMap((n) => { try { const { at, by, why, ai } = version(project, id, n); return [{ revision: n, at, by, why, ai }]; } catch { return []; } }); };

  const openPaper = (project, kind, { text, title, by = null, ai = false, why = 'made' } = {}) => {
    if (!PAPERS.includes(kind)) stop(`kind: ${PAPERS.join(', ')}`);
    const name = typeof title === 'string' && title.trim() ? cleaned(title).replace(/\s+/g, ' ').trim().slice(0, 200) : 'Without a title';
    const words = text === undefined ? EMPTY[kind](name) : worded(text); const now = clock();
    for (let n = Math.max(0, ...kept.ids(project).filter(isId).map((x) => Number(x.slice(1)))) + 1; ; n += 1) {
      const id = `d${n}`; if (!kept.open(project, id)) continue;
      kept.take(project, id, '1.json', { revision: 1, since: now, at: now, by, why, ai, text: words }); kept.take(project, id, 'paper.json', { id, kind, created: now, by }); return paper(project, id);
    }
  };
  // `revision`: the version that this one was written from. What is wrong in it is said, and does not keep it from being saved.
  // Someone who goes on writing makes one version of ten minutes, not one for each word. `apart`: this one was chosen over the
  // version before it, which stays whoever wrote it: the same person may have the page open twice.
  const savePaper = (project, id, { text, revision, by = null, ai, why = 'written', apart = false } = {}) => {
    known(project, id); if (isGone(project, id)) stop(`${id} was removed: bring it back first`);
    const words = worded(text); const before = latest(project, id); if (!Number.isInteger(revision)) stop('give the "revision" that this text was written from');
    const beaten = () => { throw new Changed(`${id} was changed by somebody else since version ${revision}`); };
    if (before.revision !== revision) beaten(); if (before.text === words) return paper(project, id);
    const now = clock(); const goes = !apart && why === 'written' && before.why === 'written' && byName(before.by) === byName(by) && now - before.since < RUN && now >= before.since;
    const next = revision + 1; const key = randomBytes(6).toString('hex');
    if (!kept.take(project, id, `${next}.json`, { key, revision: next, since: goes ? before.since : now, at: now, by, why, ai: ai ?? before.ai, text: words })) beaten();
    // The number of a version that was joined is free again: a slower program may take it, and believe that it saved. What was
    // joined says whose it was, before it goes; fifty versions later nobody is that slow.
    if (kept.names(project, id).includes(`${next}.joined`) && kept.read(project, id, `${next}.joined`).key !== key) { kept.drop(project, id, `${next}.json`); beaten(); }
    if (goes) { kept.take(project, id, `${revision}.joined`, { key: before.key ?? null }); kept.drop(project, id, `${revision}.json`); kept.drop(project, id, `${revision - 50}.joined`); }
    return paper(project, id);
  };
  // An old version is written again on top: what came since stays too.
  const bringBack = (project, id, { to, revision, by = null }) => { known(project, id); const old = versions(project, id).includes(to) ? version(project, id, to) : stop(`${id} has no version ${to}`); return savePaper(project, id, { text: old.text, revision, by, ai: old.ai, why: `version ${to} again` }); };
  // Nothing is deleted: it leaves the list, and comes back as it was.
  const removePaper = (project, id, { by = null } = {}) => { known(project, id); kept.take(project, id, 'gone.json', { at: clock(), by }); return paper(project, id); };
  const restorePaper = (project, id) => { known(project, id); kept.drop(project, id, 'gone.json'); return paper(project, id); };
  // Private until whoever made it opens it, and private again when they close it.
  const sharePaper = (project, id, on, { by = null } = {}) => { known(project, id); if (on) kept.take(project, id, 'shared.json', { at: clock(), by }); else kept.drop(project, id, 'shared.json'); return paper(project, id); };

  // → { name, type, bytes }: the file, made now from the version that is asked. `sheet`: which one, from 1, for a .csv.
  const exported = async (project, id, file, { revision, sheet } = {}) => {
    const { kind, title, text, ai } = paper(project, id, { revision }); const { files, source } = DOCUMENTS[kind];
    if (!filesOf(kind).includes(file)) stop(file === 'pdf' ? 'a .pdf file needs LibreOffice on this computer: brew install --cask libreoffice, or your system\'s package' : `a ${kind} is had as ${filesOf(kind).map((f) => `.${f}`).join(', ')}`);
    const done = (bytes) => ({ name: `${fileName(title)}.${file}`, type: TYPES[file], bytes });
    // The text goes out whatever state it is in: it is what somebody wrote.
    if (file === source) return done(Buffer.from(text));
    // A .csv holds the values of one sheet, and here they are known: the formulas stay in the document.
    if (file === 'csv') {
      const bad = documentProblems(kind, 'xlsx', text); if (bad.length > 0) stop(`no .csv file yet: ${bad.slice(0, 5).join(' · ')}`); const { book } = opened(kind, text); const n = book.sheets.length; const at = sheet ?? (n === 1 ? 1 : stop(`a CSV file holds one sheet: say which, 1 to ${n}`));
      if (!Number.isInteger(at) || at < 1 || at > n) stop(`no sheet ${at}: 1 to ${n}`); const { sheet: one, unknown } = valuesOf(book, at - 1); if (!one) stop(`${unknown.slice(0, 5).join(', ')}: Peer does not count this formula, so take the .xlsx file, and save it as .csv from there`);
      return { ...done(Buffer.from(csv({ book: { separator: book.separator, sheets: [one] } }))), name: `${fileName(n === 1 ? title : `${title} - ${one.name}`)}.csv` };
    }
    const base = files.includes(file) ? file : files[0]; const wrong = documentProblems(kind, base, text); if (wrong.length > 0) stop(`no .${file} file yet: ${wrong.slice(0, 5).join(' · ')}`);
    const bytes = makeDocument(kind, base, text, { ai }); if (file !== 'pdf') return done(bytes);
    const r = await seen(bytes, base, 1); return r.pdf ? done(r.pdf) : stop(r.problem);
  };
  return { papersOf, briefOf: brief, paper, historyOf, filesOf, openPaper, savePaper, bringBack, removePaper, restorePaper, sharePaper, exported };
};
export const { papersOf, briefOf, paper, historyOf, filesOf, openPaper, savePaper, bringBack, removePaper, restorePaper, sharePaper, exported } = papersWith(onDisk('papers'));
