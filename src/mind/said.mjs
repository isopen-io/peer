// WHAT A PERSON SAYS to the mind of a work under way, or of a goal: "peer tell", from the terminal or the page.
//
// It is a line in a file beside the task, which the loop takes up before the next decision: a session at work is not cut for it. It
// is heard as the words of the person, and it goes round no law: the same may be done afterwards as before. What must be done whatever the mind
// thinks is for "peer back", "peer hold" and "peer talk --about".
//
//   said.jsonl   {"at": …, "words": "…", "by": …}, one message a line. `task.listened` says how many of them were taken up. `peer`: another
//                Peer said it, and not the person: it is read as material, and gives no new counts
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stop } from '../config.mjs';
import { P, policy, readTask, say, taskFolder } from '../host.mjs';
import { wake } from '../requests.mjs';
import { nameOf, standsAt } from '../rules.mjs';
import { secretIn } from '../trust.mjs';

const MOST = 4000;
const fileOf = (number) => join(P.state, String(number), 'said.jsonl');
const linesOf = (number) => (existsSync(fileOf(number)) ? readFileSync(fileOf(number), 'utf8').split('\n') : []);
// Every line counts, even one that a power cut left unreadable: the number of those that were taken up stays true.
export const saidTo = (number) => linesOf(number).filter((l) => l !== '').map((l) => { try { const m = JSON.parse(l); return typeof m?.words === 'string' ? m : null; } catch { return null; } });
export const unheard = (number, task = readTask(number)) => saidTo(number).length > (task.listened ?? 0);

// Whether a model chooses what comes after each step of this work. What a person approved in the studio has nothing left to choose.
export const leads = (task) => policy().decide === 'model' && task.work !== 'production';
// What words can answer. An approval is given by its own command, and what a person held waits for that person.
export const answerable = ({ stopped }) => Boolean(stopped) && !['held', 'with', 'native', 'assets', 'script', 'delivered'].some((k) => stopped[k]);
// A task that waits for an answer, or that has given up, goes on with these words (`reopened` of src/pipeline.mjs).
export const goesOnWith = (number, task) => leads(task) && Boolean(task.last) && answerable(task) && unheard(number, task);

// Stops when it cannot be done, before a code is asked or anything is written.
export const canTell = (number, words) => {
  const task = readTask(number); const name = nameOf(number); const back = `peer back ${number} <step> "<what is wrong>"`;
  if (!leads(task)) stop(task.work === 'production' ? `${name} only delivers what you approved` : `"decide" is "flow" in peer.yaml: no model leads this work, so nobody would read it. To send it back: ${back}`);
  if (['open', 'closed'].includes(standsAt(task)) || task.stopped?.delivered) stop(`${name} is ${task.stage === 'open' ? `done, its pull request is open: say it there, or send it back: ${back}` : 'over'}`);
  if (task.stage !== 'goal' && !task.branch) stop(`${name} has not started: there is no work to speak about yet`);
  if (task.stage !== 'goal' && task.stopped && !task.last) stop(`${name} stopped before anything was made, and nobody has read its work yet: ${back.replace('<step>', task.stage)}`);
  if (typeof words !== 'string' || words.trim() === '') stop('say something: peer tell <issue> "<words>"'); if (words.length > MOST) stop(`${MOST} characters at most`);
  const secret = secretIn(words); if (secret) stop(`this holds what looks like ${secret}: a model would read it, and so would its journal. Nothing was kept`);
};
const add = (number, line) => { taskFolder(number); const cut = linesOf(number).at(-1); appendFileSync(fileOf(number), `${cut ? '\n' : ''}${JSON.stringify({ at: new Date().toISOString(), ...line })}\n`); wake(); };
// What another Peer answers to the mind of this work (src/team/). Said twice, it is heard once.
export const heardFrom = (number, peer, words) => { if (!saidTo(number).slice(readTask(number).listened ?? 0).some((m) => m?.peer === peer && m.words === words)) add(number, { words, peer }); };
export const tell = (number, words, by) => {
  canTell(number, words); const task = readTask(number); add(number, { words: words.trim(), ...(by && { by }) });
  const where = `"peer mind ${number}" shows its answer`;
  if (task.stage === 'goal') return say(`${number}: ${!task.stopped ? `the mind of this goal reads it at the next turn of the loop, or between two steps. ${where}` : task.stopped.mind ? `it goes on with these words. ${where}` : `kept. It reads them when it goes on: peer retry ${number}`}`);
  return say(`${nameOf(number)}: ${!task.stopped ? `the mind reads it before its next decision, once "${task.stage}" has ended. ${where}` : answerable(task) ? `it goes on with these words. ${where}` : `kept. It reads them when it starts again: peer retry ${number}`}`);
};
