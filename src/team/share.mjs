// WHAT A NEIGHBOUR MAKES FOR A WORK OF THIS PEER: a piece of a goal, a whole request, or one step of a work under way.
//
// The task says it, in `given`, and the desk (desk.mjs) what was agreed and said about it:
//
//   { to, step, part, zones, whole }   somebody chose it: the mind of the work, the one of its goal, a person, or the program below
//   + commit, at, id, number           it was offered and awarded. Nothing of it is done here meanwhile, and the loop goes on with the rest
//   + came                             what it delivered was examined, and is here: src/pipeline.mjs proves it again, as the work of a hand
//   + kept                             a judge refused what was adopted, and it went back once: { adopted, feedback }, to go on here without it
//
// `share` brings one to the other once a turn of the loop and between two steps, without a model: cut anywhere, it finds the same thing to
// do. What does not come back is made here, or offered to somebody else.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dropNote, giveTo, isSteered, noteLeft } from '../change.mjs';
import { machine, Stop, stop } from '../config.mjs';
import { baseRef, cloneGit, gitList, P, policy, readTask, say, taskFolder, underContract, writeTask } from '../host.mjs';
import { heldElsewhere } from '../lanes.mjs';
import { criteriaIn } from '../mind/work.mjs';
import { inStudio, mayStart } from '../pieces.mjs';
import { noteOnce } from '../pipeline.mjs';
import { flowFor } from '../proven.mjs';
import { mayGoOn, piecesOf, requestIssue, requestOf, requests, wake } from '../requests.mjs';
import { isRequest, kindOf, MAKERS, nameOf, nextStep, stripJournalSection, writerOf } from '../rules.mjs';
import { isAway, readZones, spread, waitsForMine, withoutCriteria } from './contract.mjs';
import { allGiven, given, machineId, workOf } from './desk.mjs';
import { award, bestFor, close, hearAll, helpers, idle, judge, offerTo, raise, takeBack } from './give.mjs';
import { neighbours } from './neighbours.mjs';
import { cloneOf, forget } from './parcel.mjs';
import { termsOf } from './taken.mjs';

const LIVE = ['given', 'asks']; const first = (text) => String(text ?? '').split('\n').find((l) => l.trim() !== '')?.slice(0, 300) ?? ''; const both = (why) => [why ?? 'it did not say why'].flat().join('\n');
const numbers = () => (existsSync(P.state) ? readdirSync(P.state) : []).filter((n) => /^r?[1-9]\d*$/.test(n)).map((n) => (isRequest(n) ? n : Number(n)));
// What is made here: by another slot, or by this one, whose task may say nothing of it yet.
let here = null; export const inHand = (number) => number === here || Boolean(heldElsewhere(number));
const marked = () => numbers().filter((n) => readTask(n).given); const mine = () => allGiven().filter((g) => g.project === P.name && g.serves);

// --- what is offered ---------------------------------------------------------------------------------------------
const tip = () => cloneGit('rev-parse', baseRef());
const textOf = (number) => (isRequest(number) ? requestIssue(P.name, number) : JSON.parse(readFileSync(join(taskFolder(number), 'issue.json'), 'utf8')));
const wholeOf = (number, { zones }) => { const { title, body } = textOf(number); return { title, goal: withoutCriteria(body) || title, criteria: criteriaIn({ body }).slice(0, 40), zones, build: false, commit: termsOf(number)?.start ?? tip() }; };
const stepOf = (number, { zones, part, step }, { branch, tests = [], provenAt, feedback }) => {
  const { title, body } = textOf(number); const known = provenAt ? tests.slice(0, 20) : []; const file = join(taskFolder(number), 'plan.md'); const plan = existsSync(file) ? stripJournalSection(readFileSync(file, 'utf8')) : '';
  return { title: `${title}: ${step}`.slice(0, 200), goal: [part, `## The work that it is a part of\n\n${title}\n\n${withoutCriteria(body).replace(/^#/gm, '##')}`, plan && `## Its plan\n\n${plan.replace(/^#/gm, '##')}`, feedback && `## What was found of it so far\n\n${feedback.replace(/^#/gm, '##')}`].filter(Boolean).join('\n\n').slice(0, 20_000),
    criteria: [...criteriaIn({ body }).slice(0, 30), ...(known.length > 0 ? [`${known.join(', ')} pass, as they are: they fail today`] : [])], ...(known.length > 0 && { tests: known }), zones, build: false, commit: cloneGit('rev-parse', `refs/heads/${branch}`) };
};
// The offer that this work came from itself, or the goal that it is a piece of: who gave it is never asked.
const cameFrom = (number) => (workOf(P.name, number) ?? (isRequest(number) && requestOf(P.name, number).of ? workOf(P.name, requestOf(P.name, number).of.goal) : null))?.offer ?? null;
const sameTerms = (offer, work, now = Date.now()) => offer.commit === work.commit && offer.until - now > 3_600_000 && ['zones', 'goal', 'title', 'criteria'].every((k) => JSON.stringify(offer[k]) === JSON.stringify(work[k]));
// Offers it to these, and gives it to the one that fits best. `free`: only to one that begins at once and does not wait for the model of this
// machine. → { to } or { why }. The task is marked before the award leaves, so it is never done on both sides.
const handOut = async (number, names, mark, { free = false, ...options } = {}) => {
  const task = readTask(number); const work = mark.step ? stepOf(number, mark, task) : wholeOf(number, mark); let id = null;
  for (const g of mine().filter((x) => x.serves === number && ['offered', 'back', 'refused'].includes(x.state))) { if (id === null && sameTerms(g.offer, work)) ({ id } = g); else close(g.id, 'another offer takes its place'); }
  const g = await offerTo(names, id ? null : work, { project: P.name, serves: number, from: cameFrom(number), id, ...options }); const late = (b) => free && (b.ahead > 0 || waitsForMine(b, machineId()));
  const bids = Object.fromEntries(names.map((n) => [n, g.bids[n]]).filter(([, b]) => b?.able && !late(b))); const best = bestFor({ ...g, bids });
  if (!best) return { why: names.map((n) => `${n}: ${g.bids[n]?.able ? 'it is busy, or waits for the same model' : first(g.bids[n]?.why?.join('; ')) || 'no answer'}`).join('; ') };
  writeTask(number, { ...readTask(number), given: { ...mark, to: best.to, commit: g.offer.commit, base: mark.step ? task.base : g.offer.commit, zones: g.offer.zones, at: Date.now() } });
  // Another task slot may have taken it at this very moment: one of the two sees the other.
  if (heldElsewhere(number)) { const { given: _, ...rest } = readTask(number); writeTask(number, rest); return { why: 'it has just begun here' }; }
  await award(g.id, best.to, options); await settle(number, options); return { to: best.to };
};

// --- what became of it ---------------------------------------------------------------------------------------------
// Nobody makes it there any more: it goes on here, from where it was. What was refused says why, so that nobody does it again.
const comesBack = (number, to, why, more = {}) => {
  const { given: mark, ...known } = readTask(number); const task = { ...known, ...more }; const { kept, step } = mark; const begun = task.stage !== 'ready'; const words = `${to} had this work, and it is made here: ${why}`;
  const next = kept ? { ...task, stage: writerOf(flowFor(task))?.step ?? task.stage, adopted: { ...kept.adopted, again: true }, feedback: kept.feedback, told: undefined } : step || !begun ? task : { ...task, stage: nextStep(flowFor(task), 'ready'), lesson: words };
  noteOnce(number, 'taken-back', { from: to, why: why.slice(0, 1000) });
  writeTask(number, { ...next, ...(step && task.mind ? { talk: [...(task.talk ?? []), { by: to, text: `The step "${step}" comes back: ${why}` }].slice(-20) } : {}) });
  say(`${nameOf(number)} comes back from ${to}: ${first(why)}`);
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
  if (LIVE.includes(g.state)) { if (mark.id === g.id && mark.number === g.number) return; noteOnce(number, 'given', { to, offer: g.id, number: g.number, ...(mark.step && { step: mark.step }), zones: g.offer.zones }); write({}); say(`${nameOf(number)}${mark.step ? `: "${mark.step}"` : ''} is with ${to}`); return; }
  if (g.state === 'delivered') { noteOnce(number, 'delivered', { by: to, offer: g.id, number: g.number, files: g.delivery.files.length }); write({ came: true }); say(`${nameOf(number)}: ${to} delivers ${g.delivery.files.length} file(s), to be proven here`); return; }
  if (g.state === 'refused' && !g.award.refused) {
    let went = false; try { went = await sendAgain(number, g, options); } catch (e) { if (!(e instanceof Stop)) throw e; say(`${nameOf(number)}: ${first(e.message)}`); }
    if (went) { noteOnce(number, 'given', { to, offer: g.id, number: given(g.id).number, again: true, why: both(g.why).slice(0, 1000) }); write({ number: given(g.id).number }); say(`${nameOf(number)}: what ${to} delivered is refused, and goes back to it once: ${first(both(g.why))}`); return; }
  }
  if (!['closed', 'accepted'].includes(g.state)) close(g.id, 'it is made by its owner'); comesBack(number, to, both(given(g.id).tried.at(-1)?.why ?? g.why));
};
// Whether the person wants it otherwise now: stopped, given up, sent back or in other words.
const unwanted = (number, all) => {
  const task = readTask(number); if (task.stopped || noteLeft(P.state, number, 'hold')) return 'its owner stopped it'; if (existsSync(join(taskFolder(number), 'sent-back.json')) || (isSteered(P.state, number) && noteLeft(P.state, number, 'change'))) return 'its owner wants it otherwise';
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
  const task = readTask(number); if (isAway(task)) stop(`${nameOf(number)} is with ${task.given.to} already`); if (task.stopped) stop(`${nameOf(number)} is stopped: peer retry ${number}`);
  if (task.stage === 'ready') return isRequest(number) ? { whole: true } : stop(`${nameOf(number)} has not begun: an issue is given once it is under way here, a request at any time`);
  const row = flowFor(task); const at = row.findIndex((s) => s.step === task.stage); const to = at < 0 ? undefined : row.slice(at).find((s) => MAKERS.includes(kindOf(s)));
  return to ? { step: to.step, later: to.step !== task.stage || Boolean(task.undecided) } : stop(`${nameOf(number)} is at "${task.stage}": nothing of it is left to be made`);
};
// The mark of a note, when its turn has come: now for a work that has not begun, at a step that makes something for the others.
export const wantedBy = (number) => {
  const note = noteLeft(P.state, number, 'give'); if (!note) return null; let at; try { at = givable(number); } catch (e) { if (!(e instanceof Stop)) throw e; dropNote(P.state, number, 'give'); say(`${nameOf(number)} is not given to ${note.to}: ${first(e.message)}`); return null; }
  return at.later ? null : { to: note.to, zones: note.zones, by: 'person', ...(at.whole ? { whole: true } : { step: at.step, part: note.words || AS_PLANNED(at.step) }) };
};
// What a person asks for with `peer give`: looked at whole before anything is written, and done by the loop. Nothing is offered here.
export const giveByHand = async (number, to, { zones = null, words = '' } = {}) => {
  const name = nameOf(number); const r = isRequest(number) ? requestOf(P.name, number) : null; if (r?.proposal?.goal && r.status === 'accepted') stop(`${number} is a goal: give one of its pieces, "peer talk ${number}" names them`); if (r && r.status !== 'accepted') stop(`${number} is not accepted: peer talk ${number}`); if (r?.kind) stop(`${number} is made in the studio, here`);
  const at = givable(number); const piece = r?.of ? piecesOf(P.name, r.of.goal).find((p) => p.id === number) : null; if (piece?.waits.length > 0) stop(`${number} waits for ${piece.waits.join(', ')}`);
  const read = zones === null && piece?.zones ? { zones: piece.zones } : zones === null ? { problem: `say which files it may change: peer give ${number} ${to} --zones "src/import/**,test/import/**"` } : readZones(zones); if (read.problem) stop(read.problem); if (at.whole && words) stop('a whole work is given as it is written: words go with one step of it');
  const found = (await helpers(policy().repo)).find((h) => h.name === to); if (!found) { const n = (await neighbours()).find((x) => x.name === to); stop(!n ? `no neighbour is called "${to}": peer team` : !n.give ? `${to} is not one of those that may be given work: peer config set team.give '[${[...machine().team.give, to].join(', ')}]'` : `the link with ${to} does not open work for ${policy().repo}`); } if (!found.team) stop(`${to}: ${found.why}`);
  giveTo(P.state, number, { to, zones: read.zones, words }); wake(); const ahead = Number(found.team.ahead); say(`${name}${at.whole ? '' : `, "${at.step}",`} is offered to ${to} ${at.later ? 'when that step comes' : 'within a minute'}${ahead > 0 ? `, where ${ahead} work(s) wait before it` : ''}. What it delivers is proven again here: "peer team" shows it, "peer hold ${number}" takes it back`);
};
const byHand = (number) => { const mark = heldElsewhere(number) ? null : wantedBy(number); if (!mark) return; writeTask(number, { ...readTask(number), given: mark }); dropNote(P.state, number, 'give'); };

// --- what the program gives ------------------------------------------------------------------------------------------------
// What a piece under way may touch: what it named, or what its branch changes once it is done. Null: nobody knows.
const filesOf = (p) => p.zones ?? (p.state === 'open' && p.task.branch ? gitList('diff', '--name-only', '-z', '--no-renames', `${baseRef()}...refs/heads/${p.task.branch}`) : null);
// The pieces of this goal that may go to a neighbour now, in their order. → [{ id, zones, title }]. `busy`: this machine keeps none for itself
const dueIn = (goal, all) => {
  const pieces = piecesOf(P.name, goal, all); const live = pieces.filter((p) => ['at work', 'given', 'open', 'stopped'].includes(p.state) || inHand(p.id)).map(filesOf);
  return { live, due: pieces.filter((p) => mayStart(p) && !inStudio(p.kind) && !inHand(p.id) && mayGoOn(P.name, all.find((r) => r.number === p.id), all)) };
};
export const toShare = (goal, { busy, all = requests(P.name) }) => { const { due, live } = dueIn(goal, all); const ids = spread(due, { live, busy }); return due.filter((p) => ids.includes(p.id) && !readTask(p.id).stays); };
// Those that somebody may choose to give, each taken alone.
export const mayGive = (goal, all = requests(P.name)) => { const { due, live } = dueIn(goal, all); return due.filter((p) => spread([p], { live, busy: true }).length > 0); };
// One piece to one of these, by its name: for the mind of a goal and for the program. → { to } or { why }
export const givePiece = (number, names, options) => handOut(number, names, { whole: true, zones: requestOf(P.name, number).of?.zones ?? stop(`${number} names no files of its own`) }, options);
// It stays here from now on, unless somebody gives it again by its name.
export const takeBackPiece = async (number, why, options) => { const { given: mark } = readTask(number); if (!isAway(readTask(number))) return; if (mark.id && LIVE.includes(given(mark.id).state)) await takeBack(mark.id, why, options); if (mark.id && !['closed', 'accepted'].includes(given(mark.id).state)) close(mark.id, why); comesBack(number, mark.to, why, { stays: true }); };
// What the neighbours that work for this project ask, and nobody has answered. → [{ piece, to, offer, number, words, up, as }]
export const asked = () => mine().filter((g) => g.state === 'asks').flatMap((g) => g.asked.filter((q) => q.answer === null).map((q) => ({ piece: g.serves, to: g.award.to, offer: g.id, number: q.number, words: q.words, up: Boolean(q.up), ...(q.as && { as: q.as }) })));
// No mind answers them: the person is told, once (src/notify.mjs).
export const raiseAll = (those = () => true) => asked().filter((q) => !q.up && those(q)).forEach((q) => { raise(q.offer, q.number); say(`${nameOf(q.piece)}, at ${q.to}, asks you: ${first(q.words)}`); });
// What is with neighbours is heard, what came or is lost goes to its task, then what may be given is offered. `lead`: the minds of the
// goals, which read what was heard before anything is offered. `busy`: this machine has something else to do. → whether some work is away
const shared = async ({ busy, lead, ...options }) => {
  if (mine().some((g) => LIVE.includes(g.state) || (g.award && !g.award.told))) (await hearAll(options)).forEach((g) => { if (g.state === 'given' && g.news) say(`${g.serves ? nameOf(g.serves) : g.id}, at ${g.award.to}: ${first(g.news)}`); });
  numbers().filter((n) => noteLeft(P.state, n, 'give')).forEach(byHand); let all = requests(P.name); for (const n of marked()) { await reclaim(n, all, options); await settle(n, options); } await strays(options); await lead(options);
  for (const n of marked()) {
    const { given: mark } = readTask(n); if (mark.id || mark.came) continue; let gave; try { gave = await handOut(n, [mark.to], mark, options); } catch (e) { if (!(e instanceof Stop)) throw e; gave = { why: first(e.message) }; } if (gave.why) comesBack(n, mark.to, `it does not take it: ${gave.why}`);
  }
  all = requests(P.name); const goals = all.filter((r) => r.proposal?.goal && r.status === 'accepted' && readTask(r.number).stage === 'goal' && !readTask(r.number).stopped); let free = null;
  for (const goal of goals) for (const piece of toShare(goal.number, { busy: busy(), all })) {
    free ??= (await idle(policy().repo, options)).map((h) => h.name); const left = mine().filter((g) => g.serves === piece.id).flatMap((g) => g.tried.map((t) => t.to)); const names = free.filter((n) => !left.includes(n)); if (names.length === 0) continue;
    try { const { to, why } = await givePiece(piece.id, names, { free: true, ...options }); if (to) free = free.filter((n) => n !== to); else if (why) say(`${piece.id} stays here: ${why}`); } catch (e) { if (!(e instanceof Stop)) throw e; say(`${piece.id} stays here: ${first(e.message)}`); }
  }
  return marked().some((n) => isAway(readTask(n)));
};
// Between two steps of a work that a neighbour gave, what governs that work has nothing to say about the others.
export const share = async ({ busy = () => false, lead = async () => raiseAll(), here: mine = null, ...options } = {}) => { const { contract } = P; underContract(null); here = mine; try { return await shared({ busy, lead, ...options }); } finally { here = null; underContract(contract); } };
