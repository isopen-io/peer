// WHAT A PERSON SAYS OF A TASK UNDER WAY: stop it, or give it another text. Read here, decided by a person, done by the loop.
//
// As for a task sent back (src/steer.mjs), whoever asks leaves a note beside the task, and the loop alone writes where it
// stands. This note is also looked for while a session is at work: what it does would be for nobody, so it is cut.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stop } from './config.mjs';
import { ordersKey } from './orders.mjs';
import { conversationOf, isRequest, nameOf } from './rules.mjs';
import { askedIn, loopsOf } from './shape.mjs';

export const hashOf = (issue) => createHash('sha256').update(askedIn(issue)).digest('hex');
// Another limit on Peer's own loops, or another order, is another text too, but no work was made for the former one.
const limitsOf = ({ body }) => JSON.stringify([Object.entries(loopsOf(body).limits).sort(), ordersKey(body)]);
export const sameText = (a, b) => hashOf(a) === hashOf(b) && limitsOf(a) === limitsOf(b);
const read = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
const FILES = { hold: 'hold.json', change: 'change.json', give: 'give.json' };
const at = (state, number, what) => join(state, String(number), FILES[what]);
export const noteLeft = (state, number, what) => read(at(state, number, what));
export const dropNote = (state, number, what) => rmSync(at(state, number, what), { force: true });
const leave = (state, number, what, words) => { const f = at(state, number, what); mkdirSync(join(state, String(number)), { recursive: true }); writeFileSync(`${f}.new`, JSON.stringify({ ...words, at: Date.now() })); renameSync(`${f}.new`, f); };
// Whether what a session does now is for nobody. New limits alone wait for its end.
export const isSteered = (state, number) => existsSync(at(state, number, 'hold')) || (existsSync(at(state, number, 'change')) && !noteLeft(state, number, 'change')?.limits);

// --- what may be changed ----------------------------------------------------------------------------
const requestIn = (state, number) => { try { return conversationOf(readFileSync(join(state, number, 'talk.jsonl'), 'utf8').split('\n').flatMap((l) => { try { return l ? [JSON.parse(l)] : []; } catch { return []; } })); } catch { return null; } };
// → { number, title, body, hash, stage, stopped }, or null when it is not a task of this machine that still goes on. Its text is
// the one it is made for, or the one just accepted for it; `hash` is always that of the former, which nobody else may have changed.
export const taskAt = (state, number) => {
  // It comes from an address too: only a number names a folder.
  if (!/^r?[1-9]\d{0,8}$/.test(String(number))) return null;
  const task = read(join(state, String(number), 'task.json')) ?? { stage: 'ready' };
  if (task.merged || task.stopped?.delivered || ['closed', 'studio', 'goal'].includes(task.stage)) return null;
  const r = isRequest(number) ? requestIn(state, number) : null;
  if (isRequest(number) ? r?.status !== 'accepted' || r.kind || r.proposal.about || r.proposal.goal : !task.branch) return null;
  const text = r ? r.proposal : read(join(state, String(number), 'issue.json'));
  if (typeof text?.title !== 'string') return null;
  const waiting = noteLeft(state, number, 'change');
  const { title, body } = waiting ?? text;
  return { number, title, body: body ?? '', hash: waiting?.hash ?? hashOf(text), stage: task.stage, stopped: Boolean(task.stopped) };
};
export const underWay = (state) => (existsSync(state) ? readdirSync(state) : []).filter((n) => /^[1-9]\d*$/.test(n) || isRequest(n)).map((n) => taskAt(state, isRequest(n) ? n : Number(n))).filter(Boolean)
  // The one at work first: a message is most often about it.
  .sort((a, b) => Number(a.stopped) - Number(b.stopped) || Number(a.stage === 'open') - Number(b.stage === 'open'));

// Each stops, with its reason, when it cannot be done.
export const mayChange = (state, number) => taskAt(state, number) ?? stop(`${nameOf(number)} is not under way here: ask for something new instead`);
export const mayHold = (state, number) => {
  const t = mayChange(state, number);
  if (t.stopped) stop(`${nameOf(number)} is already stopped`);
  if (t.stage === 'open') stop(`${nameOf(number)} is done, its pull request waits for you: close it to refuse it`);
  return t;
};
const MOST = 4000;
const wordsOf = (words) => (typeof words !== 'string' || words.length > MOST ? stop(`${MOST} characters at most`) : words.trim());
export const hold = (state, number, words = '') => { mayHold(state, number); leave(state, number, 'hold', { words: wordsOf(words) }); };
// A goal (src/goal.mjs) stops with what it has under way: "with" says which of them go on again with it.
export const holdWhole = (state, goal, pieces, words = '') => {
  const said = wordsOf(words); if (read(join(state, goal, 'task.json'))?.stopped) stop(`${goal} is already stopped`);
  leave(state, goal, 'hold', { words: said });
  pieces.filter((n) => { const t = taskAt(state, n); return t && !t.stopped && t.stage !== 'open'; }).forEach((n) => leave(state, n, 'hold', { words: `with ${goal}`, with: goal }));
};
// `hash`: the text that the person had before their eyes. Another one since, and nothing is written over it.
export const change = (state, number, { title, body, hash, from }) => { const now = mayChange(state, number); leave(state, number, 'change', { title, body, hash, from, ...(!noteLeft(state, number, 'change') && hashOf(now) === hashOf({ title, body }) ? { limits: true } : {}) }); };

// To a neighbour (src/team/share.mjs): the whole of it, or the step that comes. `zones`: the files that it may change there.
export const giveTo = (state, number, { to, zones, words = '' }) => leave(state, number, 'give', { to, zones, words: wordsOf(words) });

// --- the line that says it --------------------------------------------------------------------------
// Peer writes it, above the text: the terminal, the page and a phone all show it, and it is what the person accepts.
export const aboutLine = ({ number, title }, what) => `**${what === 'stop' ? 'Stops' : 'Changes'} ${nameOf(number)}**, under way: "${title}". ${what === 'stop'
  ? `Accepting stops it, even in the middle of a session. Its work is kept: "peer retry ${number}" goes on.`
  : what === 'limits' ? 'Only how it is worked on changes (its limits, its effort, its merge): its work goes on.' : `Accepting stops the session at work. This text replaces ${isRequest(number) ? 'the one you accepted' : 'the one of the issue on GitHub'}, and the work starts again from it.`}`;
// The model may copy it from its last proposal.
export const withoutAbout = (body) => body.replace(/^(?:> )?\*\*(Stops|Changes) (#|r)\d+\*\*, under way: [^\n]*\n*/gm, '');

// What the model says a message is about. It names a task it was shown, or nothing is believed.
export const readAbout = (text, tasks) => {
  let said; try { said = JSON.parse(text); } catch { return { problem: '`.peer-task/about.json` is not JSON.' }; }
  const name = String(said?.task ?? '').replace(/^#/, ''); const found = tasks.find((t) => String(t.number) === name);
  if (!found) return { problem: `\`.peer-task/about.json\` names no task under way: ${tasks.map((t) => nameOf(t.number)).join(', ')}.` };
  if (!['change', 'stop'].includes(said.do)) return { problem: '`.peer-task/about.json`: "do" is "change" or "stop".' };
  if (said.do === 'stop' && (found.stopped || found.stage === 'open')) return { problem: `${nameOf(found.number)} does not work any more, it cannot be stopped.` };
  return { task: found, what: said.do, why: typeof said.why === 'string' ? said.why.trim().slice(0, 1000) : '' };
};
const STATE = (t) => (t.stopped ? `stopped at "${t.stage}"` : t.stage === 'open' ? 'its pull request is open' : t.stage === 'ready' ? 'accepted, not started' : `at work, at "${t.stage}"`);
export const TASKS = 12;
export const tasksWords = (tasks, forced) => (tasks.length === 0 ? '' : `${forced ? 'The person says that their message is about this task' : 'Work already under way'}. The whole text of each is in the file named:\n${tasks.map((t) => `- ${nameOf(t.number)} "${t.title}" (${STATE(t)}): \`.peer-task/${fileOf(t)}\``).join('\n')}`);
export const fileOf = (t) => `task-${t.number}.md`;
