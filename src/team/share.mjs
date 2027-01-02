// WHAT A NEIGHBOUR MAKES FOR A WORK OF THIS PEER: a piece of a goal, a whole request, or one step of a work under way.
//
// The task says it, in `given`, and the desk (desk.mjs) what was agreed and said about it:
//
//   { to, step, part, zones, whole }   somebody chose it: the mind of the work, the one of its goal, a person, or the program below
//   + commit, at, id, number           it was offered and awarded. Nothing of it is done here meanwhile, and the loop goes on with the rest
//   + came                             what it delivered was examined, and is here: src/pipeline.mjs proves it again, as the work of a hand
//   + kept                             a judge refused what was adopted, and it went back once: { adopted, feedback }, to go on here without it
//
// `share` brings one to the other once a turn of the loop, and without a model: cut anywhere, it finds the same thing to do. What does
// not come back is made here, or offered to somebody else.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dropNote, isSteered, noteLeft } from '../change.mjs';
import { machine, Stop, stop } from '../config.mjs';
import { baseRef, cloneGit, gitList, P, policy, readTask, say, taskFolder, underContract, writeTask } from '../host.mjs';
import { heldElsewhere } from '../lanes.mjs';
import { criteriaOf, inStudio, mayStart } from '../pieces.mjs';
import { appendJournal } from '../pipeline.mjs';
import { flowFor } from '../proven.mjs';
import { mayGoOn, piecesOf, requestIssue, requestOf, requests } from '../requests.mjs';
import { isRequest, kindOf, MAKERS, nameOf, nextStep, stripJournalSection, writerOf } from '../rules.mjs';
import { isAway, spread, waitsForMine, withoutCriteria } from './contract.mjs';
import { allGiven, given, machineId, workOf } from './desk.mjs';
import { award, bestFor, close, covers, hearAll, judge, offerTo, takeBack } from './give.mjs';
import { neighbours, reach } from './neighbours.mjs';
import { cloneOf, forget } from './parcel.mjs';
import { termsOf } from './taken.mjs';

const LIVE = ['given', 'asks']; const first = (text) => String(text ?? '').split('\n').find((l) => l.trim() !== '')?.slice(0, 300) ?? ''; const both = (why) => [why ?? 'it did not say why'].flat().join('\n');
const numbers = () => (existsSync(P.state) ? readdirSync(P.state) : []).filter((n) => /^r?[1-9]\d*$/.test(n)).map((n) => (isRequest(n) ? n : Number(n)));
const marked = () => numbers().filter((n) => readTask(n).given); const mine = () => allGiven().filter((g) => g.project === P.name && g.serves);

// --- who may be given work -------------------------------------------------------------------------------------
// The neighbours that the settings name and whose link opens this repository. → [{ name, team, why }]: `team`, what its card says of it, or why not.
export const helpers = async (options = {}) => {
  if (machine().team.give.length === 0) return []; const { repo } = policy(); const all = (await neighbours(options)).filter((n) => n.give && n.may.includes('work') && covers(n.projects, repo));
  return Promise.all(all.map(async ({ name }) => {
    try { const { team } = await (await reach(name, options)).card(); const why = !team?.id ? 'it is not a Peer' : team.take === 'never' ? 'it takes no work' : team.paused ? 'it is paused' : null; return { name, team: why ? null : team, ...(why && { why }) }; } catch (e) { if (!(e instanceof Stop)) throw e; return { name, team: null, why: first(e.message) }; }
  }));
};
// One work at a time each: a second one would only wait there behind the first.
const isFree = (h) => h.team !== null && Number(h.team.ahead) === 0 && !allGiven().some((g) => LIVE.includes(g.state) && g.award.to === h.name);

// --- what is offered ---------------------------------------------------------------------------------------------
const tip = () => cloneGit('rev-parse', baseRef());
const textOf = (number) => (isRequest(number) ? requestIssue(P.name, number) : JSON.parse(readFileSync(join(taskFolder(number), 'issue.json'), 'utf8')));
const wholeOf = (number, { zones }) => { const { title, body } = textOf(number); return { title, goal: withoutCriteria(body) || title, criteria: criteriaOf(body), zones, build: false, commit: termsOf(number)?.start ?? tip() }; };
const stepOf = (number, { zones, part, step }, { branch, tests = [], provenAt }) => {
  const { title, body } = textOf(number); const file = join(taskFolder(number), 'plan.md'); const plan = existsSync(file) ? stripJournalSection(readFileSync(file, 'utf8')) : '';
  return { title: `${title}: ${step}`.slice(0, 200), goal: [part, `## The work that it is a part of\n\n${title}\n\n${withoutCriteria(body).replace(/^#/gm, '##')}`, plan && `## Its plan\n\n${plan.replace(/^#/gm, '##')}`].filter(Boolean).join('\n\n').slice(0, 20_000),
    criteria: [...criteriaOf(body).slice(0, 30), ...(provenAt && tests.length > 0 ? [`${tests.slice(0, 20).join(', ')} pass, as they are: they fail today`] : [])], zones, build: false, commit: cloneGit('rev-parse', `refs/heads/${branch}`) };
};
const sameTerms = (offer, work, now = Date.now()) => offer.commit === work.commit && offer.until - now > 3_600_000 && ['zones', 'goal', 'title', 'criteria'].every((k) => JSON.stringify(offer[k]) === JSON.stringify(work[k]));
// Offers it to these, and gives it to the one that fits best. `free`: only to one that begins at once and does not wait for the model of this
// machine. → { to } or { why }. The task is marked before the award leaves, so it is never done on both sides.
const handOut = async (number, names, mark, { free = false, ...options } = {}) => {
  const task = readTask(number); const work = mark.step ? stepOf(number, mark, task) : wholeOf(number, mark); let id = null;
  for (const g of mine().filter((x) => x.serves === number && ['offered', 'back', 'refused'].includes(x.state))) { if (id === null && sameTerms(g.offer, work)) ({ id } = g); else close(g.id, 'another offer takes its place'); }
  const g = await offerTo(names, id ? null : work, { project: P.name, serves: number, from: workOf(P.name, number)?.offer ?? null, id, ...options }); const late = (b) => free && (b.ahead > 0 || waitsForMine(b, machineId()));
  const bids = Object.fromEntries(names.map((n) => [n, g.bids[n]]).filter(([, b]) => b?.able && !late(b))); const best = bestFor({ ...g, bids });
  if (!best) return { why: names.map((n) => `${n}: ${g.bids[n]?.able ? 'it is busy, or waits for the same model' : first(g.bids[n]?.why?.join('; ')) || 'no answer'}`).join('; ') };
  writeTask(number, { ...readTask(number), given: { ...mark, to: best.to, commit: g.offer.commit, base: mark.step ? task.base : g.offer.commit, zones: g.offer.zones, at: Date.now() } }); await award(g.id, best.to, options); await settle(number, options); return { to: best.to };
};

// --- what became of it ---------------------------------------------------------------------------------------------
// Nobody makes it there any more: it goes on here, from where it was. What was refused says why, so that nobody does it again.
const comesBack = (number, to, why) => {
  const { given: mark, ...task } = readTask(number); const { kept, step } = mark; const begun = task.stage !== 'ready'; const words = `${to} had this work, and it is made here: ${why}`;
  const next = kept ? { ...task, stage: writerOf(flowFor(task))?.step ?? task.stage, adopted: { ...kept.adopted, again: true }, feedback: kept.feedback, told: undefined } : step || !begun ? task : { ...task, stage: nextStep(flowFor(task), 'ready'), lesson: words };
  writeTask(number, { ...next, ...(step && task.mind ? { talk: [...(task.talk ?? []), { by: to, text: `The step "${step}" comes back: ${why}` }].slice(-20) } : {}) });
  appendJournal(number, 'taken-back', { from: to, why: why.slice(0, 1000) }); say(`${nameOf(number)} comes back from ${to}: ${first(why)}`);
};
// Refused once, its reason goes back to who made it. → whether it went.
const sendAgain = async (number, g, options) => {
  const { to } = g.award; const after = await offerTo([to], null, { id: g.id, ...options }); if (!after.bids[to].able) return false;
  const again = await award(g.id, to, { refused: { words: both(g.why), tests: g.tests === true }, ...options }); return LIVE.includes(again.state);
};
// Brings what the desk says to the task. What came is left alone: whoever plays this task answers for it.
const settle = async (number, options) => {
  const { given: mark } = readTask(number); if (!mark || mark.came) return;
  const g = mark.id ? given(mark.id) : mine().findLast((x) => x.serves === number && x.number > 0 && x.award.at >= (mark.at ?? Infinity)); if (!g) return; const { to } = g.award; const write = (more) => writeTask(number, { ...readTask(number), given: { ...mark, to, id: g.id, number: g.number, ...more } });
  if (LIVE.includes(g.state)) { if (mark.id === g.id && mark.number === g.number) return; write({}); appendJournal(number, 'given', { to, offer: g.id, number: g.number, ...(mark.step && { step: mark.step }), zones: g.offer.zones }); say(`${nameOf(number)}${mark.step ? `: "${mark.step}"` : ''} is with ${to}`); return; }
  if (g.state === 'delivered') { write({ came: true }); appendJournal(number, 'delivered', { by: to, offer: g.id, number: g.number, files: g.delivery.files.length }); say(`${nameOf(number)}: ${to} delivers ${g.delivery.files.length} file(s), to be proven here`); return; }
  if (g.state === 'refused' && !g.award.refused) {
    let went = false; try { went = await sendAgain(number, g, options); } catch (e) { if (!(e instanceof Stop)) throw e; say(`${nameOf(number)}: ${first(e.message)}`); }
    if (went) { write({ number: given(g.id).number }); appendJournal(number, 'given', { to, offer: g.id, number: given(g.id).number, again: true, why: both(g.why).slice(0, 1000) }); say(`${nameOf(number)}: what ${to} delivered is refused, and goes back to it once: ${first(both(g.why))}`); return; }
  }
  if (!['closed', 'accepted'].includes(g.state)) close(g.id, 'it is made by its owner'); comesBack(number, to, both(given(g.id).tried.at(-1)?.why ?? g.why));
};
// Whether the person wants it otherwise now: stopped, given up, sent back or in other words.
const unwanted = (number, all) => {
  const task = readTask(number); if (task.stopped) return 'its owner stopped it'; if (existsSync(join(taskFolder(number), 'sent-back.json')) || (isSteered(P.state, number) && noteLeft(P.state, number, 'change'))) return 'its owner wants it otherwise';
  const r = isRequest(number) ? all.find((x) => x.number === number) : null; return !r ? null : r.status !== 'accepted' ? 'its owner gave it up' : mayGoOn(P.name, r, all) ? null : `${r.of?.goal ?? number} is stopped`;
};
const reclaim = async (number, all, options) => {
  const { given: mark } = readTask(number); const why = !mark || mark.came ? null : unwanted(number, all); if (!why) return; const g = mark.id ? given(mark.id) : null;
  if (g && LIVE.includes(g.state)) await takeBack(g.id, why, options); if (g && !['closed', 'accepted'].includes(given(g.id).state)) close(g.id, why); comesBack(number, mark.to, why);
};
// What the desk holds and no task speaks of any more: work that goes on here, and deliveries that were delivered or dropped.
const strays = async (options) => {
  for (const g of mine()) {
    const { given: mark, adopted, stage, branch } = readTask(g.serves); if (mark?.id === g.id || (mark && !mark.id)) continue; const own = adopted?.offer === g.id; const done = ['open', 'closed'].includes(stage);
    if (LIVE.includes(g.state)) { await takeBack(g.id, 'this work goes on here', options); close(g.id, 'this work goes on here'); } else if (g.state === 'delivered' && own && done) { judge(g.id, true); for (let n = 1; n <= g.number; n += 1) forget(`${g.id}-${n}`, { clone: cloneOf(P.name) }); } else if ((g.state === 'delivered' && !own) || (['offered', 'back', 'refused'].includes(g.state) && (stage !== 'ready' || branch))) close(g.id, 'it is made by its owner');
  }
};

// --- what a person asks (peer give) ------------------------------------------------------------------------------------
const AS_PLANNED = (step) => `Make the step "${step}" of this work, as its plan says.`;
// Where a work can be given: whole before it has begun, then one step that makes something. → { whole } or { step }, or stops and says why.
export const givable = (number) => {
  const task = readTask(number); const step = flowFor(task).find((s) => s.step === task.stage); if (isAway(task)) stop(`${nameOf(number)} is with ${task.given.to} already`); if (task.stopped) stop(`${nameOf(number)} is stopped: peer retry ${number}`);
  if (task.stage === 'ready') return isRequest(number) ? { whole: true } : stop(`${nameOf(number)} has not begun: an issue is given once it is under way here, a request at any time`);
  const row = flowFor(task); const at = row.findIndex((s) => s.step === task.stage); const to = at < 0 ? undefined : row.slice(at).find((s) => MAKERS.includes(kindOf(s)));
  return to ? { step: to.step, later: to !== step || Boolean(task.undecided) } : stop(`${nameOf(number)} is at "${task.stage}": nothing of it is left to be made`);
};
// The mark of a note, when its turn has come: now for a work that has not begun, at a step that makes something for the others.
export const wantedBy = (number) => {
  const note = noteLeft(P.state, number, 'give'); if (!note) return null; let at; try { at = givable(number); } catch (e) { if (!(e instanceof Stop)) throw e; dropNote(P.state, number, 'give'); say(`${nameOf(number)} is not given to ${note.to}: ${first(e.message)}`); return null; }
  return at.later ? null : { to: note.to, zones: note.zones, by: 'person', ...(at.whole ? { whole: true } : { step: at.step, part: note.words || AS_PLANNED(at.step) }) };
};
const byHand = (number) => { const mark = heldElsewhere(number) ? null : wantedBy(number); if (!mark) return; writeTask(number, { ...readTask(number), given: mark }); dropNote(P.state, number, 'give'); };

// --- what the program gives ------------------------------------------------------------------------------------------------
// What a piece under way may touch: what it named, or what its branch changes once it is done. Null: nobody knows.
const filesOf = (p) => p.zones ?? (p.state === 'open' && p.task.branch ? gitList('diff', '--name-only', '-z', '--no-renames', `${baseRef()}...refs/heads/${p.task.branch}`) : null);
// The pieces of this goal that may go to a neighbour now, in their order. → [{ id, zones, title }]
export const toShare = (goal, { busy, all = requests(P.name) }) => {
  const pieces = piecesOf(P.name, goal, all); const live = pieces.filter((p) => ['at work', 'given', 'open', 'stopped'].includes(p.state)).map(filesOf);
  const due = pieces.filter((p) => mayStart(p) && !inStudio(p.kind) && mayGoOn(P.name, all.find((r) => r.number === p.id), all)); const ids = spread(due, { live, busy }); return due.filter((p) => ids.includes(p.id));
};
// One piece to one of these, by its name: for the mind of a goal and for the program. → { to } or { why }
export const givePiece = (number, names, options) => handOut(number, names, { whole: true, zones: requestOf(P.name, number).of?.zones ?? stop(`${number} names no files of its own`) }, options);
export const takeBackPiece = async (number, why, options) => { const { given: mark } = readTask(number); if (!isAway(readTask(number))) stop(`${number} is with nobody`); if (mark.id && LIVE.includes(given(mark.id).state)) await takeBack(mark.id, why, options); if (mark.id) close(mark.id, why); comesBack(number, mark.to, why); };
// Once a turn: what is with neighbours is heard, what came or is lost goes to its task, and what may be given is offered. `busy`: this
// machine has something else to do. `waits(goal)`: its mind has not said yet who does what. → whether some work is with a neighbour
export const share = async ({ busy = false, waits = () => false, offers = true, ...options } = {}) => {
  const before = mine().some((g) => LIVE.includes(g.state) || (g.award && !g.award.told)); if (before) (await hearAll(options)).forEach((g) => { if (g.state === 'given' && g.news) say(`${g.serves ? nameOf(g.serves) : g.id}, at ${g.award.to}: ${first(g.news)}`); });
  if (offers) numbers().filter((n) => noteLeft(P.state, n, 'give')).forEach(byHand);
  const all = requests(P.name); for (const n of marked()) { await reclaim(n, all, options); await settle(n, options); } await strays(options); if (!offers) return before;
  for (const n of marked()) {
    const { given: mark } = readTask(n); if (mark.id || mark.came) continue; let gave; try { gave = await handOut(n, [mark.to], mark, options); } catch (e) { if (!(e instanceof Stop)) throw e; gave = { why: first(e.message) }; } if (gave.why) comesBack(n, mark.to, `it does not take it: ${gave.why}`);
  }
  const goals = all.filter((r) => r.proposal?.goal && r.status === 'accepted' && readTask(r.number).stage === 'goal' && !readTask(r.number).stopped && !waits(r.number)); let free = null;
  for (const goal of goals) for (const piece of toShare(goal.number, { busy })) {
    free ??= (await helpers(options)).filter(isFree).map((h) => h.name); const left = mine().filter((g) => g.serves === piece.id).flatMap((g) => g.tried.map((t) => t.to)); const names = free.filter((n) => !left.includes(n)); if (names.length === 0) continue;
    try { const { to, why } = await givePiece(piece.id, names, { free: true, ...options }); if (to) free = free.filter((n) => n !== to); else if (why) say(`${piece.id} stays here: ${why}`); } catch (e) { if (!(e instanceof Stop)) throw e; say(`${piece.id} stays here: ${first(e.message)}`); }
  }
  return marked().some((n) => isAway(readTask(n)));
};
