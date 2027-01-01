// WHAT A PERSON GIVES WITH A MESSAGE, for Peer to start from: files they sent (files.mjs) and documents written here
// (papers.mjs). The conversation says which, so it is what leads from a session to its documents and back.

import { stop } from './config.mjs';
import { file, pathOf, wordsOf } from './files.mjs';
import { paper } from './papers.mjs';

export const GIVEN = 8;
const isPaper = (id) => /^d\d/.test(id);
// → [{ id, name, format }], with the "revision" of a document: what is given is what it says now, whatever it becomes.
export const givingWith = ({ paper, file }) => (project, ids = []) => {
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) stop('"given" is a list of names such as "f3" or "d1"'); const once = [...new Set(ids)]; if (once.length > GIVEN) stop(`${GIVEN} documents at most with a message`);
  return once.map((id) => {
    const it = isPaper(id) ? paper(project, id) : file(project, id); if (it.gone) stop(`${id} was removed: bring it back first`);
    return isPaper(id) ? { id, name: it.title, format: it.kind, revision: it.revision } : { id, name: it.name, format: it.format, ...(['program', 'capture'].includes(it.kind) && { kind: it.kind }) };
  });
};
export const giving = givingWith({ paper, file });
const PICTURES = ['png', 'jpg', 'webp'];
export const isPicture = ({ format }) => PICTURES.includes(format);
export const picturesIn = (project, given) => given.filter(isPicture).map((g) => pathOf(project, g.id));
// What was given all along a conversation, once each, as it was the last time.
export const given = (events) => [...new Map(events.flatMap((e) => (Array.isArray(e.given) ? e.given : [])).map((g) => [g.id, g])).values()];

// → [{ id, name, format, text } or { id, name, format, problem }]
export const wordsGiven = (project, list = []) => Promise.all(list.filter((g) => !isPicture(g)).map(async ({ id, name, format, revision, kind }) => {
  const as = { id, name, format, ...(kind && { kind }) };
  try { return { ...as, ...(isPaper(id) ? { text: paper(project, id, { revision }).text } : await wordsOf(project, id)) }; } catch (e) { return { ...as, problem: e.message }; }
}));
