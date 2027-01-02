// WHAT IS ASKED OF A DOCUMENT IN WORDS: "shorter", "add a line for the delivery". Whoever asks finds the result among their own
// documents. The model writes it when it is free (draft.mjs); here is only what was asked, and what came of it.
//
//   projects/<project>/asks/a1/ask.json      { id, of, words, by, at, revision, copy, first }
//                             /answer.json   { at, text }, { at, made, note } or { at, problem }
//                             /closed.json   nobody waits for it any more
//
// `of`: the document (d1), the file (f3) or what a session made (r12.1). A document that is one's own keeps its text until the
// person takes the new one; from anything else, a new one is made, and what it comes from stays as it is.

import { stop } from './config.mjs';
import { onDisk } from './kept.mjs';
import { unanswered, wake, worded } from './requests.mjs';
import { waitingQuestions } from './team/desk.mjs';

const isId = (id) => typeof id === 'string' && /^a[1-9]\d{0,8}$/.test(id);
const number = (id) => Number(id.slice(1));
const WAITING = 4;
export const sameBy = (a, b) => JSON.stringify([a?.owner ?? null, a?.person ?? null, a?.hub ?? null]) === JSON.stringify([b?.owner ?? null, b?.person ?? null, b?.hub ?? null]);
export const asksWith = (kept, { clock = Date.now, woken = () => {} } = {}) => {
  // `state`: waits, ready (a text to look at), done (it is made), failed, over (nobody waits for it).
  const askOf = (project, id) => {
    const names = isId(id) ? kept.names(project, id) : []; if (!names.includes('ask.json')) stop(`nothing was asked as "${id}" in ${project}`);
    const { text = null, made = null, note = null, problem = null, at: since = null } = names.includes('answer.json') ? kept.read(project, id, 'answer.json') : {};
    return { ...kept.read(project, id, 'ask.json'), project, since, text, made, note, problem, state: names.includes('closed.json') ? 'over' : problem ? 'failed' : made ? 'done' : text !== null ? 'ready' : 'waits' };
  };
  const asksOf = (project) => kept.ids(project).filter(isId).sort((a, b) => number(a) - number(b)).flatMap((id) => { if (kept.names(project, id).includes('closed.json')) return []; try { return [askOf(project, id)]; } catch { return []; } });
  const waitingAsks = (project) => asksOf(project).filter((a) => a.state === 'waits');
  const closeAsk = (project, id) => { askOf(project, id); kept.take(project, id, 'closed.json', { at: clock() }); return askOf(project, id); };
  // `copy`: the result is a new document. `first`: nobody has written in it yet, so the first text goes straight into it.
  const openAsk = (project, { of, words, by = null, revision = null, copy = false, first = false }) => {
    const said = worded(words); const mine = asksOf(project).filter((a) => sameBy(a.by, by));
    if (mine.some((a) => a.of === of && a.state === 'waits')) stop(`you already asked for a change to ${of}: wait for it, or give it up`);
    if (mine.filter((a) => a.state === 'waits').length >= WAITING) stop(`${WAITING} changes wait already: Peer writes one at a time`);
    // What came of the one before was not taken: the new one takes its place.
    mine.filter((a) => a.of === of).forEach((a) => closeAsk(project, a.id));
    for (let n = Math.max(0, ...kept.ids(project).filter(isId).map(number)) + 1; ; n += 1) {
      const id = `a${n}`; if (!kept.open(project, id)) continue;
      kept.take(project, id, 'ask.json', { id, of, words: said, by, at: clock(), revision, copy, first }); woken(); return askOf(project, id);
    }
  };
  // The first answer stands.
  const answerAsk = (project, id, answer) => { kept.take(project, id, 'answer.json', { at: clock(), ...answer }); return askOf(project, id); };
  return { askOf, asksOf, waitingAsks, openAsk, answerAsk, closeAsk };
};
export const { askOf, asksOf, waitingAsks, openAsk, answerAsk, closeAsk } = asksWith(onDisk('asks'), { woken: wake });
// Whoever waits for words of the model: a conversation, a document, or the question of another agent.
export const someoneWaits = (project) => unanswered(project).length > 0 || waitingAsks(project).length > 0 || waitingQuestions(project).length > 0;
