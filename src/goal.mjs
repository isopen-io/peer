// THE GOAL of a request with the effort "sama" (docs/efforts/sama.md): its pieces become requests that the loop takes in their turn;
// once they are all settled, a fresh session compares the result with what the person asked for. What is missing becomes other
// pieces, for the criteria the person accepted and nothing else, by another way than the one that was not enough.
//
// No number ends it. It stops when the goal is reached, when a person says so, or when its course is no longer forward: the
// session that looks says it goes round, is about to, or drifts, and a program says it too, without asking the session.
//
// Where a goal stands is read from its pieces. Its own task.json only says that it is under way, from which look on a person
// last spoke, and how it ended. The loop alone writes it.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { baseRef, freshNotes, gh, giveAgent, now, P, project, readFromAgent, readTask, say, tryGit, usePart, writeTask } from './host.mjs';
import { fromBase, reader } from './beside.mjs';
import { dropNote, noteLeft, withoutAbout } from './change.mjs';
import { HostFailure, machine, Stop, stop } from './config.mjs';
import { knownWork } from './lead.mjs';
import { renewed } from './mind/ledger.mjs';
import { allSettled, answersText, BOUNDS, COURSES, criteriaOf, goalText, hasFailed, historyText, inStudio, isLost, KINDS, pieceFile, readGoal, readPieces, roundIn, standWords, stillDue } from './pieces.mjs';
import { ask } from './pipeline.mjs';
import { productionOf } from './productions.mjs';
import { note, openPieces, piecesOf, requestOf, requests } from './requests.mjs';

const TRIES = 3; const SPARE = 6;
// Every piece the session wrote, up to a few more than it may: one too many is refused, not left unread.
export const piecesWritten = (most) => Array.from({ length: most + SPARE }, (_, i) => ({ n: i + 1, text: readFromAgent(pieceFile(i + 1)) })).filter((p) => p.text !== null).map((p) => ({ ...p, text: withoutAbout(p.text) }));
// Only said to who has somebody to give a piece to.
const ZONES = ' Under its title, `Zones: src/import/**, test/import/**` names the files that a piece has for itself, its tests included: a neighbour may then make it while this machine makes another one. Cut so that pieces that wait for nobody share no file, when the subject allows it. Leave the line out when you cannot say: the piece is then made here.';
export const formOf = (rules) => `Kinds: ${Object.entries(KINDS).map(([k, what]) => `\`${k}\`, ${what}`).join('; ')}. Required sections of each piece, in this order: ${rules.required_sections.map(([n]) => `"## ${n}"`).join(', ')}.${machine().team.give.length > 0 ? ZONES : ''}`;
// What a new piece must not do again. `but`: the request that is being cut.
export const takenNow = (but) => {
  const { live, asked, issues } = knownWork();
  return [...live.map((t) => ({ name: t.name, title: t.title, why: 'already under way' })), ...asked.filter((r) => r.name !== but).map((r) => ({ ...r, why: 'already asked for' })), ...issues.map((i) => ({ ...i, why: 'an open issue' }))];
};
const LISTED = 60;
export const takenText = (taken) => (taken.length === 0 ? '' : `## Already known\n\nNo piece does this again:\n${taken.slice(0, LISTED).map((t) => `- ${t.name} "${String(t.title).replace(/\s+/g, ' ').slice(0, 160)}", ${t.why}`).join('\n')}`);

const goals = () => requests(P.name).filter((r) => r.proposal?.goal);
export const halted = (number, stopped) => { writeTask(number, { ...readTask(number), stopped: { ...stopped, when: new Date().toISOString() } }); say(`${number} stopped: ${stopped.reason}`); };
// What the studio finished counts as delivered: a person still watches it, or listens to it, whenever they like.
const madeIn = (piece, all) => {
  if (!inStudio(piece.kind) || piece.status !== 'accepted' || piece.task?.made || piece.task?.stopped) return;
  const at = productionOf(P.name, all.find((r) => r.number === piece.id)); if (!['finished', 'approved'].includes(at?.step)) return;
  writeTask(piece.id, { ...readTask(piece.id), stage: 'studio', made: at.file }); say(`${piece.id}: made, ${at.file}`);
};
// Once a turn, and without a model: the pieces that are missing are opened, and what is over is closed.
export const tendGoals = () => goals().forEach((r) => {
  const task = readTask(r.number); const held = noteLeft(P.state, r.number, 'hold');
  if (r.status === 'cancelled' && task.stage === 'goal') { const { stopped, ...rest } = task; writeTask(r.number, { ...rest, stage: 'closed', refused: true }); return; }
  if (r.status !== 'accepted' || task.stage === 'closed') return;
  if (task.stage !== 'goal') writeTask(r.number, { stage: 'goal', goal: true });
  if (held) { dropNote(P.state, r.number, 'hold'); if (!task.stopped) halted(r.number, { reason: `you stopped it${held.words ? `: ${held.words}` : ''}`, held: true }); return; }
  if (task.stopped) return;
  const opened = openPieces(P.name, r.number); if (opened.length > 0) say(`${r.number}: ${opened.length} piece(s) opened, ${opened.join(', ')}`);
  const all = requests(P.name); const pieces = piecesOf(P.name, r.number, all);
  // Another piece did it on its way, and tests that a program played again say so: nobody has to be asked.
  pieces.filter((p) => p.task?.stopped?.delivered).forEach((p) => { const { stopped, ...rest } = p.task; writeTask(p.id, { ...rest, stage: 'closed', there: stopped.delivered }); say(`${p.id}: already there, ${stopped.delivered.reason}`); });
  pieces.forEach((p) => madeIn(p, all));
});
// The goal whose pieces are all settled, oldest first.
export const goalToRead = () => goals().find((r) => { if (r.status !== 'accepted') return false; const { stage, stopped } = readTask(r.number); return stage === 'goal' && !stopped && allSettled(piecesOf(P.name, r.number)); })?.number;

// A piece that is badly cut, says the mind of its goal: it ends here without a result, and what it was for is cut again at the next look.
export const cutAgain = (number, why) => {
  const { stopped, ...task } = readTask(number); if (task.stage === 'closed') return; if (stopped) dropNote(P.state, number, 'hold');
  writeTask(number, { ...task, stage: 'closed', failed: `badly cut, says the mind of its goal: ${why}` }); say(`${number} is set aside, and cut again at the next look: ${why.split('\n')[0].slice(0, 300)}`);
};

// A person lets it go on: what stopped it is answered, and the looks before this one no longer count against it.
export const goOn = (number) => {
  const { stopped, ...task } = readTask(number); dropNote(P.state, number, 'hold');
  writeTask(number, { ...task, ...(task.mind && { mind: renewed(task.mind, { person: true }) }), ...(stopped && !stopped.held ? { from: (requestOf(P.name, number).looks ?? []).length } : {}) });
  piecesOf(P.name, number).filter((p) => p.task?.stopped?.with === number || noteLeft(P.state, p.id, 'hold')?.with === number).forEach((p) => { dropNote(P.state, p.id, 'hold'); const { stopped: _, ...rest } = readTask(p.id); writeTask(p.id, { ...rest, retries: 0 }); });
  say(stopped ? `${number} goes on` : `${number} was not stopped`);
};

// The report of a film or a track: the session cannot watch it, so it reads what Peer checked and measured.
const reportOf = (piece) => { const f = join(piece.task.made, '..', 'report.md'); return existsSync(f) ? readFileSync(f, 'utf8').slice(0, 20_000) : 'no report'; };
// One look, in a tree on the base branch, by whoever reviews: not by the agent that wrote the pieces.
const compare = async ({ number, proposal: { title, goal }, looks = [], pictures, given }, { criteria, states }) => {
  const { step: _, when, prompt, tries, ...as } = reader('review'); const { issues } = project(); let refused = '';
  const lost = states.filter(isLost).map((p) => p.id); const failed = states.filter(hasFailed); const made = states.filter((p) => p.task?.made);
  const why = (p) => (isLost(p) ? 'which the person did not want' : p.state === 'failed' ? 'tried, and it failed: take another way and name that one' : 'already delivered: if it was not enough, take another way and name that one');
  // One that never began may be asked for again as it was.
  const taken = [...states.filter((p) => p.state !== 'left behind').map((p) => ({ name: p.id, title: p.title, why: why(p) })), ...takenNow(number).filter((t) => !states.some((p) => p.id === t.name))];
  const exists = (path) => made.some((p) => p.id === path) || (path !== '' && tryGit('cat-file', '-e', `${baseRef()}:${path}`).code === 0);
  const facts = [
    `## The criteria, and the pieces that served each of them\n\n${goalText(criteria, states)}`, historyText(looks, criteria),
    lost.length > 0 && `The person refused or gave up ${lost.join(', ')}. Do not bring that back: for a criterion that is missing because of it, add "left" with the name of the piece, such as "left": "${lost[0]}", and write no piece for it.`,
    failed.length > 0 && `${failed.map((p) => p.id).join(', ')} ended without a result, by themselves or behind one that did: nobody refused them. What they were for is still to be done, by another way than theirs.`,
    made.length > 0 && `${made.map((p) => p.id).join(', ')} ${made.length > 1 ? 'are files' : 'is a file'} outside the repository. "where" may name ${made.length > 1 ? 'them' : 'it'}, such as "${made[0].id}", and what Peer checked and measured is in ${made.map((p) => `\`.peer-task/${p.id}.md\``).join(', ')}.`,
    `For what is missing, ${BOUNDS.more} pieces at most this time; what does not fit comes at the next look. ${formOf(issues)}`, takenText(taken),
  ].filter(Boolean).join('\n\n');
  freshNotes();
  for (let attempt = 1; attempt <= TRIES; attempt += 1) {
    made.forEach((p) => giveAgent(`${p.id}.md`, reportOf(p)));
    await ask({ issue: { number, title, body: goal.body, pictures, given } }, { ...as, step: 'goal', kind: 'goal' }, [facts, refused].filter(Boolean).join('\n\n'));
    const read = readGoal(readFromAgent('goal.json'), { criteria, lost, exists, first: looks.length === 0 }); const due = read.answers ? stillDue(read.answers) : [];
    if (!read.problem && (due.length === 0 || read.course.state !== 'forward')) return { ...read, pieces: [] };
    const cut = read.problem ? read : readPieces(piecesWritten(BOUNDS.more), { rules: issues, count: criteria.length, due, most: BOUNDS.more, taken });
    if (!cut.problem) return { ...read, pieces: cut.pieces };
    refused = `What you wrote is still in \`.peer-task/\`, and it is refused. Correct it in place:\n${cut.problem}`; say(`${number}: ${cut.problem.split('\n').slice(0, 2).join(' ')}`);
  }
  return stop(`the model could not say what is reached after ${TRIES} tries. "peer retry ${number}" has it looked at again`);
};
// Another way is taken: what had failed is closed, so that nobody is asked about it any more. Its branch and its notes stay.
const putAside = (number, states) => states.filter(hasFailed).forEach((p) => {
  const { stopped, ...task } = readTask(p.id); if (task.stage === 'closed') return;
  if (task.stage === 'open' && task.url) { try { gh('pr', 'close', task.url, '--comment', `Peer could not have this accepted, and takes another way for ${number}. The branch stays.`); } catch (e) { if (!(e instanceof Stop)) throw e; say(`${p.id}: its pull request stays open, ${e.message.split('\n')[0]}`); } }
  writeTask(p.id, { ...task, stage: 'closed', failed: p.why || `it waited for ${p.waits.join(', ')}` });
});
// → what to tell the person when it is over, or undefined while it goes on.
export const lookAtGoal = async (number) => {
  const request = requestOf(P.name, number); const { goal, title } = request.proposal; const criteria = criteriaOf(goal.body); const states = piecesOf(P.name, number); const looks = request.looks ?? [];
  const task = readTask(number); const before = P.part;
  now({ project: P.name, number, title, stage: 'goal', doing: 'comparing the result with what was asked' }); say(`${number}: ${standWords(states)}. Look ${looks.length + 1} at its goal`);
  let found; usePart(request.part);
  try { found = await fromBase(() => compare(request, { criteria, states }), 'goal'); } catch (e) { if (!(e instanceof Stop) || e instanceof HostFailure) throw e; return halted(number, { reason: e.message }); } finally { usePart(before); }
  const { answers, pieces } = found; const due = stillDue(answers); const reached = answers.filter((a) => a.reached).length; const count = `${reached} of ${criteria.length} criteria reached`;
  // The program does not ask the session: its own count speaks first. Nothing stops a goal that is reached.
  const course = due.length === 0 ? { state: 'forward' } : roundIn([...looks.slice(task.from ?? 0), { answers, pieces }]) ?? found.course; const goes = course.state === 'forward';
  note(P.name, number, { type: 'looked', answers, pieces: goes ? pieces : [], course });
  if (!goes) return halted(number, { reason: `${COURSES[course.state]}: ${course.why}\n${count}\n${answersText(criteria, answers)}\n"peer retry ${number}" goes on, by other ways; "peer talk" asks for something else` });
  putAside(number, states);
  if (due.length > 0) { writeTask(number, { ...readTask(number), stage: 'goal' }); say(`${number}: ${count}, ${pieces.length} more piece(s) to come`); tendGoals(); return undefined; }
  writeTask(number, { ...readTask(number), stage: 'closed' }); const left = answers.filter((a) => a.left); const words = `${number} "${title}": ${left.length > 0 ? `${count}, the rest is what you left out (${[...new Set(left.map((a) => a.left))].join(', ')})` : `reached, ${criteria.length} criteria in ${states.length} pieces`}`;
  say(words); return words;
};
