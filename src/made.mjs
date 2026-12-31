// WHAT THE SESSIONS MADE: the documents, pictures, sounds and films that a task put in its branch, as the task itself remembers
// them (pipeline.mjs). Nothing is written here: a file belongs to its session, and to its pull request.

import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { HOME, stop } from './config.mjs';
import { readable, textOf } from './files.mjs';
import { onDisk } from './kept.mjs';
import { inspect } from './office/inspect.mjs';
import { wordsIn } from './office/read.mjs';
import { isRequest } from './rules.mjs';

// What was opened to everybody: one empty folder for each, beside the documents.
const opened = onDisk('made'); const isOpened = (project, id) => opened.names(project, id).includes('shared.json');
const folder = (project) => join(HOME, 'projects', project, 'state');
export const MADE_MAX = 40 * 1024 ** 2; // one above it is had from its pull request
const copyOf = (project, number, a) => { const f = typeof a.copy === 'string' && a.copy === basename(a.copy) ? join(folder(project), number, 'assets', a.copy) : null; const s = f && lstatSync(f, { throwIfNoEntry: false }); return s?.isFile() && s.size <= MADE_MAX ? { at: f, size: s.size } : null; };
// A page asks every few seconds: a task that did not move is not read again.
const seen = new Map();
const taskAt = (project, number) => {
  const f = join(folder(project), number, 'task.json'); const { mtimeMs, size } = statSync(f); const stamp = `${mtimeMs} ${size}`; const before = seen.get(f); if (before?.stamp === stamp) return before.task;
  const { assets, url } = JSON.parse(readFileSync(f, 'utf8')); const task = { at: mtimeMs, url: /^https:\/\//.test(url ?? '') ? url : null, assets: Array.isArray(assets) ? assets : [] }; seen.set(f, { stamp, task }); return task;
};
// → [{ id, number, session, path, name, kind, words, source, at, url, shared, size }], the last one first. `session` is null for
// the task of an issue; `source`, the text it was made from; `size` is null when it is had from the pull request alone.
export const madeOf = (project) => (existsSync(folder(project)) ? readdirSync(folder(project)) : []).flatMap((number) => {
  let task; try { task = taskAt(project, number); } catch { return []; }
  // The text that a document is made from goes with it: it is not one more.
  return task.assets.flatMap((a, i) => (a.of || typeof a.path !== 'string' ? [] : [{ id: `${number}.${i + 1}`, number, session: isRequest(number) ? number : null, path: a.path, name: basename(a.path), kind: String(a.kind), words: String(a.words ?? ''), source: a.source ?? null, at: task.at, url: task.url, shared: !isRequest(number) || isOpened(project, `${number}.${i + 1}`), size: copyOf(project, number, a)?.size ?? null }]));
}).sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1));
// What the task of an issue made is nobody's own: it is the repository's, as its issue is.
export const shareMade = (project, id, on, { by = null } = {}) => {
  const it = madeOf(project).find((m) => m.id === id) ?? stop(`no file "${id}" in ${project}`); if (!it.session) stop(`${id} was made for an issue: whoever reads this instance reads it`);
  if (on) { opened.open(project, id); opened.take(project, id, 'shared.json', { at: Date.now(), by }); } else opened.drop(project, id, 'shared.json');
};
export const madeBytes = (project, id) => {
  const it = madeOf(project).find((m) => m.id === id) ?? stop(`no file "${id}" in ${project}`); const copy = copyOf(project, it.number, taskAt(project, it.number).assets[Number(id.split('.').at(-1)) - 1]);
  return copy ? readFileSync(copy.at) : stop(`${it.name} is not on this machine any more, or is too large for a page: take it from its pull request`);
};
// What is written in it, to be looked at: → { text } or { problem }
export const madeWords = (project, id) => {
  const { name } = madeOf(project).find((m) => m.id === id) ?? {}; const bytes = madeBytes(project, id);
  try { const { format, kind } = readable(name, bytes); const text = ['docx', 'pptx', 'xlsx'].includes(format) ? wordsIn(inspect(bytes, format).parts, format) : kind === 'image' || format === 'pdf' ? null : textOf(bytes); return text ? { text: text.slice(0, 200_000) } : { problem: 'it holds no words to show here' }; } catch { return { problem: 'it holds no words to show here' }; }
};
