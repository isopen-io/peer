// THE GOAL of a request in pieces (docs/efforts/sama.md): its pieces become requests that the loop takes in their turn; once they are
// all settled, a fresh session compares the product with what the person asked for. What is missing becomes other pieces, for
// the criteria the person accepted and nothing else, a bounded number of times (src/pieces.mjs). Then a person decides.
//
// Where a goal stands is read from its pieces. Its own task.json only says that it is under way, how many looks it had since a
// person last spoke, and how it ended. The loop alone writes it.

import { baseRef, freshNotes, now, P, project, readFromAgent, readTask, say, tryGit, usePart, writeTask } from './host.mjs';
import { fromBase, reader } from './beside.mjs';
import { withoutAbout } from './change.mjs';
import { HostFailure, Stop, stop } from './config.mjs';
import { knownWork } from './lead.mjs';
import { allSettled, answersText, BOUNDS, criteriaOf, goalText, isLost, KINDS, pieceFile, readGoal, readPieces, standWords, stillDue } from './pieces.mjs';
import { ask } from './pipeline.mjs';
import { note, openPieces, piecesOf, requestOf, requests } from './requests.mjs';

const TRIES = 3; const SPARE = 6;
// Every piece the session wrote, up to a few more than it may: one too many is refused, not left unread.
export const piecesWritten = (most) => Array.from({ length: most + SPARE }, (_, i) => ({ n: i + 1, text: readFromAgent(pieceFile(i + 1)) })).filter((p) => p.text !== null).map((p) => ({ ...p, text: withoutAbout(p.text) }));
export const formOf = (rules) => `Kinds: ${Object.entries(KINDS).map(([k, what]) => `\`${k}\`, ${what}`).join('; ')}. Required sections of each piece, in this order: ${rules.required_sections.map(([n]) => `"## ${n}"`).join(', ')}.`;
// What a new piece must not do again. `but`: the request that is being cut.
export const takenNow = (but) => {
  const { live, asked, issues } = knownWork();
  return [...live.map((t) => ({ name: t.name, title: t.title, why: 'already under way' })), ...asked.filter((r) => r.name !== but).map((r) => ({ ...r, why: 'already asked for' })), ...issues.map((i) => ({ ...i, why: 'an open issue' }))];
};
const LISTED = 60;
export const takenText = (taken) => (taken.length === 0 ? '' : `## Already known\n\nNo piece does this again:\n${taken.slice(0, LISTED).map((t) => `- ${t.name} "${String(t.title).replace(/\s+/g, ' ').slice(0, 160)}", ${t.why}`).join('\n')}`);

const goals = () => requests(P.name).filter((r) => r.proposal?.goal);
// Once a turn, and without a model: the pieces that are missing are opened, and what is over is closed.
export const tendGoals = () => goals().forEach((r) => {
  const task = readTask(r.number);
  if (r.status === 'cancelled' && task.stage === 'goal') { const { stopped, ...rest } = task; writeTask(r.number, { ...rest, stage: 'closed', refused: true }); return; }
  if (r.status !== 'accepted' || task.stage === 'closed') return;
  if (task.stage !== 'goal') writeTask(r.number, { stage: 'goal', looks: 0 });
  const opened = openPieces(P.name, r.number); if (opened.length > 0) say(`${r.number}: ${opened.length} piece(s) opened, ${opened.join(', ')}`);
  // Another piece did it on its way, and tests that a program played again say so: nobody has to be asked.
  piecesOf(P.name, r.number).filter((p) => p.task?.stopped?.delivered).forEach((p) => { const { stopped, ...rest } = p.task; writeTask(p.id, { ...rest, stage: 'closed', there: stopped.delivered }); say(`${p.id}: already in the product, ${stopped.delivered.reason}`); });
});
// The goal whose pieces are all settled, oldest first.
export const goalToRead = () => goals().find((r) => { if (r.status !== 'accepted') return false; const { stage, stopped } = readTask(r.number); return stage === 'goal' && !stopped && allSettled(piecesOf(P.name, r.number)); })?.number;

// One look, in a tree on the base branch, by whoever reviews: not by the agent that wrote the pieces.
const compare = async ({ number, proposal: { title, goal }, pictures, given }, { criteria, states, last }) => {
  const { step: _, when, prompt, tries, ...as } = reader('review'); const { issues } = project(); let refused = '';
  const lost = states.filter(isLost).map((p) => p.id); const taken = [...states.map((p) => ({ name: p.id, title: p.title, why: isLost(p) ? 'which the person did not want' : 'already merged: if it was not enough, take another way and name that one' })), ...takenNow(number)];
  const exists = (path) => path !== '' && tryGit('cat-file', '-e', `${baseRef()}:${path}`).code === 0;
  const facts = [
    `## The criteria, and the pieces that served each of them\n\n${goalText(criteria, states)}`,
    lost.length > 0 && `The person refused or gave up ${lost.join(', ')}. Do not bring that back: for a criterion that is missing because of it, add "left" with the name of the piece, such as "left": "${lost[0]}", and write no piece for it.`,
    last ? 'This is the last look: write `.peer-task/goal.json` alone, and no piece.' : `For what is missing, ${BOUNDS.more} pieces at most. ${formOf(issues)}`, !last && takenText(taken),
  ].filter(Boolean).join('\n\n');
  freshNotes();
  for (let attempt = 1; attempt <= TRIES; attempt += 1) {
    await ask({ issue: { number, title, body: goal.body, pictures, given } }, { ...as, step: 'goal', kind: 'goal' }, [facts, refused].filter(Boolean).join('\n\n'));
    const read = readGoal(readFromAgent('goal.json'), { criteria, lost, exists }); const due = read.answers ? stillDue(read.answers) : [];
    if (!read.problem && (due.length === 0 || last)) return { answers: read.answers, pieces: [] };
    const cut = read.problem ? read : readPieces(piecesWritten(BOUNDS.more), { rules: issues, count: criteria.length, due, most: BOUNDS.more, taken });
    if (!cut.problem) return { answers: read.answers, pieces: cut.pieces };
    refused = `What you wrote is still in \`.peer-task/\`, and it is refused. Correct it in place:\n${cut.problem}`; say(`${number}: ${cut.problem.split('\n').slice(0, 2).join(' ')}`);
  }
  return stop(`the model could not say what is reached after ${TRIES} tries. "peer retry ${number}" has it looked at again`);
};
// → what to tell the person when it is over, or undefined while it goes on.
export const lookAtGoal = async (number) => {
  const request = requestOf(P.name, number); const { goal, title } = request.proposal; const criteria = criteriaOf(goal.body); const states = piecesOf(P.name, number);
  const task = readTask(number); const look = (task.looks ?? 0) + 1; const last = look >= BOUNDS.looks; const before = P.part;
  now({ project: P.name, number, title, stage: 'goal', doing: 'comparing the product with what was asked' }); say(`${number}: ${standWords(states)}. Look ${look} of ${BOUNDS.looks} at its goal`);
  const halt = (reason) => { writeTask(number, { ...readTask(number), looks: 0, stopped: { reason, when: new Date().toISOString() } }); say(`${number} stopped: ${reason}`); };
  let found; usePart(request.part);
  try { found = await fromBase(() => compare(request, { criteria, states, last })); } catch (e) { if (!(e instanceof Stop) || e instanceof HostFailure) throw e; return halt(e.message); } finally { usePart(before); }
  const { answers, pieces } = found; const due = stillDue(answers); const reached = answers.filter((a) => a.reached).length; const count = `${reached} of ${criteria.length} criteria reached`;
  note(P.name, number, { type: 'looked', answers, pieces });
  if (pieces.length > 0) { writeTask(number, { ...task, looks: look }); say(`${number}: ${count}, ${pieces.length} more piece(s) to come`); tendGoals(); return undefined; }
  if (due.length > 0) return halt(`${count} after ${BOUNDS.looks} looks\n${answersText(criteria, answers)}\n"peer retry ${number}" goes on, for ${BOUNDS.looks} looks more; "peer talk" asks for something else`);
  writeTask(number, { ...task, looks: look, stage: 'closed' }); const left = answers.filter((a) => a.left); const words = `${number} "${title}": ${left.length > 0 ? `${count}, the rest is what you left out (${[...new Set(left.map((a) => a.left))].join(', ')})` : `reached, ${criteria.length} criteria in ${states.length} pieces`}`;
  say(words); return words;
};
