// THE MIND OF A GOAL AT WORK: who makes which piece, and what a neighbour that asks is answered (docs/engine/mind.md).
//
// The same `decide` as for one work, with the acts and the laws of src/mind/goal-rules.mjs. It is asked when something has happened: pieces
// were opened and somebody could take one, a piece ended, failed or stopped, a neighbour asks, delivered what was refused or is gone, or the
// person spoke. It is asked again after each of its acts, until it lets the program go on.
//
// Without an answer, or with `decide: flow`, Peer does what it did before: the program shares the pieces that it can (src/team/share.mjs), and
// what a neighbour asks goes to the person.
//
// Kept in the task of the goal, which the loop alone writes: `met`, what it has read already; `mind`, its ledger; `talk`, what the person said;
// `question`, what it asked and nobody has answered; `undecided.entry`, its decision, written before it is played: cut there, it is played once more,
// and each act done twice is done once.

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isSteered } from '../change.mjs';
import { HostFailure, machine, Stop } from '../config.mjs';
import { cutAgain, goOn, halted } from '../goal.mjs';
import { APP, baseRef, ensureWorkTree, now as doing, P, policy, readTask, say, taskFolder, tryGit, usePart, writeTask } from '../host.mjs';
import { heldElsewhere } from '../lanes.mjs';
import { moneyText, spentOn } from '../models/spend.mjs';
import { WHOLE } from '../orders.mjs';
import { allSettled, criteriaOf, hasFailed, isLost, mayStart } from '../pieces.mjs';
import { appendJournal } from '../pipeline.mjs';
import { piecesOf, requestOf, requests } from '../requests.mjs';
import { journalHere } from '../steer.mjs';
import { allGiven, machineId } from '../team/desk.mjs';
import { waitsForMine } from '../team/contract.mjs';
import { answerNeighbour, idle, raise } from '../team/give.mjs';
import { asked, givePiece, mayGive, raiseAll, takeBackPiece, toShare } from '../team/share.mjs';
import * as rules from './goal-rules.mjs';
import { counted, leftOf, noted, reflexed, renewed } from './ledger.mjs';
import { factsOf, memoryOf, near } from './memory.mjs';
import { decide } from './mind.mjs';
import { leads, saidTo } from './said.mjs';
import { find, limitsFor, memoryFile, read, talkTo, thinkers } from './work.mjs';

const first = (text, most = 300) => String(text ?? '').split('\n').find((l) => l.trim() !== '')?.trim().slice(0, most) ?? ''; const list = (ids) => ids.join(', ');
const dealsOf = (id) => allGiven().filter((g) => g.project === P.name && g.serves === id);

// --- where the goal stands ------------------------------------------------------------------------------
// What a person has to do about it is not for a mind, and what is under way has one of its own.
const YOURS = ['held', 'with', 'native', 'assets', 'script', 'delivered', 'question'];
const whyNotCut = (p) => (p.state === 'given' ? 'a neighbour has it: take it back first' : p.state === 'at work' || heldElsewhere(p.id) ? 'it is under way here' : p.state === 'open' ? 'its pull request is open' : p.state === 'delivered' ? 'it is delivered' : isLost(p) ? 'the person did not want it, or what it needs' : hasFailed(p) ? 'it ended already, and the next look cuts again what it was for'
  : YOURS.some((k) => p.task?.stopped?.[k]) ? 'it waits for the person' : null);
const standOf = (p, questions) => ({
  ...p, ...(p.task?.given && !p.task.given.came ? { with: p.task.given.to } : {}), why: p.why || (p.task?.stopped ? first(p.task.stopped.reason, 600) : ''), had: dealsOf(p.id).flatMap((g) => g.tried), asks: questions.filter((q) => q.piece === p.id), cuts: whyNotCut(p),
});
// What has happened, read from where things stand: cut anywhere, the same events are found again. `met` of the task holds those that were read.
// `calm`: it is worth a question only when somebody could take something.
const ENDED = { delivered: 'is delivered', failed: 'did not work', stopped: 'is stopped', refused: 'was refused by the person', 'given up': 'was given up by the person', blocked: 'cannot start: what it needs will not come', 'left behind': 'cannot start: what it needs did not work' };
const eventsOf = ({ looks = [] }, task, pieces) => [
  ...(machine().team.give.length === 0 ? [] : [...new Set(pieces.map((p) => p.look))].map((look) => ({ key: `opened ${look}`, calm: true, text: `Pieces were opened${look > 0 ? ' after a look at the goal' : ''}: ${list(pieces.filter((p) => p.look === look).map((p) => p.id))}.` }))),
  ...looks.map((l, i) => ({ key: `look ${i + 1}`, calm: true, text: `Look ${i + 1} at the goal: ${l.answers.filter((a) => a.reached).length} of ${l.answers.length} criteria reached.` })),
  ...pieces.flatMap((p) => [
    ...(ENDED[p.state] ? [{ key: `${p.id} ${p.state} ${p.task?.stopped?.when ?? ''}`.trim(), calm: p.state === 'delivered', text: `${p.id} ${ENDED[p.state]}${p.why ? `: ${p.why}` : '.'}` }] : []),
    ...dealsOf(p.id).flatMap((g) => [
      ...(g.award?.refused ? [{ key: `${p.id} refused ${g.id} ${g.award.number}`, text: `What ${g.award.to} delivered for ${p.id} was refused here, and the reason went back to it once: ${first(g.award.refused.words)}` }] : []),
      ...g.tried.map((t, i) => ({ key: `${p.id} back ${g.id} ${i}`, text: `${t.to} has ${p.id} no more: ${first(t.why)}` })),
    ]),
    ...p.asks.filter((q) => !q.up).map((q) => ({ key: `${p.id} asks ${q.offer} ${q.number}`, by: q.to, about: `What is asked about ${p.id}`, text: q.words })),
  ]),
  ...(task.listened ? [{ key: `said ${task.listened}`, text: 'The person has spoken: it is under "What was said".' }] : []),
];
const proofsIn = (criteria, pieces) => [...pieces.filter((p) => p.state === 'delivered').map((p) => p.id), ...criteria.filter((c) => c.state === 'reached').map((c) => `criterion ${c.n}`)];
const versionOf = (pieces) => createHash('sha256').update(JSON.stringify(pieces.map((p) => [p.id, p.state, p.with ?? null]))).digest('hex').slice(0, 24);
const is = ({ team }) => [team.os, Number.isFinite(team.memory_gb) && `${team.memory_gb} GB`, waitsForMine({ machine: team.machine ?? null, models: team.models ?? [] }, machineId()) ? 'it waits for the same model as this machine: both at once go no faster' : 'it has a model of its own, and works while this machine does'].filter(Boolean).join(', ');
// What the program does by itself, so that the mind only changes what it has a reason to change.
const followsIn = (pieces, { out, who, questions }) => {
  const due = pieces.filter(mayStart).map((p) => p.id); const here = due.filter((id) => !out.includes(id)); const under = pieces.filter((p) => ['at work', 'given', 'open'].includes(p.state)).map((p) => p.id);
  return [under.length > 0 && `${list(under)} ${under.length > 1 ? 'go' : 'goes'} on`, here.length > 0 && `${list(here)} ${here.length > 1 ? 'are made here, one after the other' : 'is made here'}`, out.length > 0 && (who.length > 0 ? `${list(out)} ${out.length > 1 ? 'are' : 'is'} offered to ${who.length > 1 ? `whoever fits among ${list(who)}` : who[0]}` : `${list(out)} wait for a neighbour that is free, or for this machine`),
    questions.length > 0 && `what ${list([...new Set(questions.map((q) => q.to))])} asks goes to the person`].filter(Boolean).join('; ') || 'nothing is due, and nothing moves until somebody acts';
};
const standNow = async (number, { busy, ...options }, more) => {
  const request = requestOf(P.name, number); const task = readTask(number); const all = requests(P.name); const questions = asked(); const pieces = piecesOf(P.name, number, all).map((p) => standOf(p, questions)); const answers = request.looks?.at(-1)?.answers ?? [];
  const criteria = criteriaOf(request.proposal.goal.body).map((text, i) => { const a = answers.find((x) => x.criterion === i + 1); return { n: i + 1, text, state: !a ? 'unknown' : a.reached ? 'reached' : 'missing', ...(a && { where: a.where ?? a.missing }) }; });
  const events = eventsOf(request, task, pieces); const fresh = events.filter((e) => !(task.met ?? []).includes(e.key)); const open = fresh.length > 0 && !allSettled(pieces); const who = open ? await idle(policy().repo, options) : [];
  const out = open ? toShare(number, { busy: busy(), all }).map((p) => p.id) : []; const waiting = questions.filter((q) => !q.up && pieces.some((p) => p.id === q.piece)); const due = open ? mayGive(number, all).map((p) => p.id) : []; const most = machine().limits.spend?.work;
  return {
    request, task, pieces, events, fresh, criteria,
    asks: open && ((who.length > 0 && due.length > 0) || fresh.some((e) => !e.calm)),
    scene: () => ({
      goal: { name: number, title: request.proposal.title, text: request.proposal.goal.body }, criteria, pieces, events: [...fresh, ...more.map((text) => ({ text }))], due, who: who.map((h) => ({ name: h.name, does: ['give'], is: is(h) })), follows: followsIn(pieces, { out, who: who.map((h) => h.name), questions: waiting }),
      said: task.talk ?? [], question: task.question, mind: noted(task.mind, { step: 'goal', kind: 'goal', gave: 'done', version: versionOf(pieces), proven: proofsIn(criteria, pieces) }),
      decided: journalHere(number).filter((e) => e.type === 'decided' && !e.facts.reflex).map(({ facts: f }) => ({ act: [f.act, f.piece, f.who && `(${f.who})`].filter(Boolean).join(' '), why: f.why })),
      left: { acts: leftOf(task.mind, WHOLE, policy().mind.acts), ...(most ? { spend: `${moneyText(spentOn(`${P.name} ${number}`)?.counted ?? 0)} of ${most}` } : {}) }, facts: near(factsOf(memoryFile()), `${request.proposal.title} ${request.proposal.goal.body}`, { most: 12 }),
      holds: (path) => tryGit('cat-file', '-e', `${baseRef()}:${path.replace(/^(?:\.\/)+/, '')}`).code === 0, heard: [...fresh.map((e) => e.text), ...pieces.map((p) => p.why)].filter(Boolean),
    }),
  };
};

// --- one decision -----------------------------------------------------------------------------------------
const report = (pieces, id, most) => {
  const p = pieces.find((x) => x.id === id.trim()); if (!p) return { text: `no piece is called "${id}": ${list(pieces.map((x) => x.id))}`, bad: true }; const r = requestOf(P.name, p.id); const { last, url, branch } = p.task ?? {};
  return { text: [`${p.id} "${p.title}" is ${p.state}${p.with ? `, with ${p.with}` : ''}${p.waits.length > 0 ? `, after ${list(p.waits)}` : ''}`, r.proposal?.body, p.why && `Why it stands there:\n${p.why}`, ...p.had.map((h) => `${h.to} had it: ${h.why}`), last && `The last step that it played, "${last.step}": ${last.gave}\n${last.text.slice(0, Math.floor(most / 2))}`, branch && `Its branch: ${branch}`, url && `Its pull request: ${url}`].filter(Boolean).join('\n\n') };
};
const thought = async (number, { scene, pieces, events }) => {
  const began = Date.now(); const here = scene(); const keys = events.map((e) => e.key); const after = here.events.map((e) => (e.by ? `${e.about}, by ${e.by}` : first(e.text, 160)).replace(/[.:]$/, '')).join('; ').slice(0, 400);
  const written = ({ act, args = {}, why, reflex, seen = [], refused = [], spent = { calls: 0, in: 0, out: 0 } }, model = null) => ({
    at: Date.now(), keys, act: reflex ? 'next' : act, ...(reflex ? { reflex } : { args, why }), spent, mind: here.mind,
    facts: { goal: true, after, act: reflex ? 'next' : act, why: reflex ? null : why, piece: args.piece ?? null, who: args.to ?? null, to: null, steps: null, refused: refused.map((r) => ({ act: r.act, why: first(r.why), law: r.law ?? null })), seen: seen.map((s) => `${s.act} ${Object.values(s.args ?? {}).join(', ').replace(/\s+/g, ' ')}`.trim().slice(0, 160) + (s.bad ? ' (gave nothing)' : '')), reflex: reflex ?? null, model, tokens: { in: spent.in, out: spent.out }, seconds: Math.round((Date.now() - began) / 1000) },
  });
  let agents; try { agents = thinkers(); } catch (e) { if (!(e instanceof Stop)) throw e; return written({ reflex: `no model can decide: ${first(e.message)}` }); }
  let cut; const asks = () => { if (isSteered(P.state, number) || requestOf(P.name, number).status !== 'accepted') { cut = new Stop('a person spoke about this goal'); throw cut; } }; const named = (a) => a.entry ?? a.model; const thinker = talkTo(agents, number, asks); const limits = limitsFor(agents, policy().mind.looks);
  const tell = ({ words }) => { appendJournal(number, 'said', { by: 'mind', words }); say(`${number}: ${words}`); return { text: '' }; };
  const acts = { read: (a) => read(a, limits.result, baseRef()), find: (a) => find(a, baseRef()), report: (a) => report(pieces, a.piece, limits.result), tell };
  const play = async ({ name, args }) => { asks(); doing({ doing: `the mind looks: ${name}` }); try { return await acts[name](args); } catch (e) { if (!(e instanceof Stop) || e instanceof HostFailure) throw e; return { text: first(e.message, 400), bad: true }; } };
  say(`${number}: ${after}. What comes next is decided by ${agents.map(named).join(', or ')}`); doing({ doing: `the mind of this goal decides who does what, with ${named(agents[0])}` }); ensureWorkTree();
  let heard = true; const talk = (request) => { if (heard) { heard = false; writeFileSync(join(taskFolder(number), 'scene.md'), request.messages[0].text); } return thinker.talk(request); };
  // Its model fails, or its money is spent: the program goes on as without it, and its question to a neighbour waits for nobody.
  let found; try { found = await decide({ scene: here, prompt: readFileSync(join(APP, 'prompts/mind-goal.md'), 'utf8'), talk, play, memory: memoryOf(memoryFile()), acts: rules.GOAL_ACTS, laws: rules, write: rules.goalText, limits }); asks(); } catch (e) { if (cut || !(e instanceof Stop)) throw e; found = { reflex: first(e.message) }; }
  return written(found, thinker.by ? named(thinker.by) : null);
};
// --- what it moves ------------------------------------------------------------------------------------------
// Each one may be played twice. → { over } when the program goes on, or { told }, what the mind must know of what came of it.
const MOVES = {
  next: () => ({ over: true }),
  give: async (number, { piece, to }, options) => { if (readTask(piece).given) return {}; const { why } = await givePiece(piece, [to], options); return why ? { told: `${piece} was not given to ${to}. ${why}` } : {}; },
  take_back: async (number, { piece, why }, options) => { await takeBackPiece(piece, why, options); return { own: piece }; },
  answer: async (number, { piece, words }, options) => { const q = asked().find((x) => x.piece === piece && !x.up); if (q) { await answerNeighbour(q.offer, q.number, words, { by: 'mind', ...options }); say(`${piece}, at ${q.to}: its question is answered`); } return {}; },
  cut_again: (number, { piece, why }) => { cutAgain(piece, why); return { own: piece }; },
  ask: (number, { question, options = [], piece }) => {
    const q = piece && asked().find((x) => x.piece === piece && !x.up); if (q) { raise(q.offer, q.number, question); say(`${piece}, at ${q.to}, asks you: ${question}`); return { over: true }; }
    if (!piece) { writeTask(number, { ...readTask(number), question: { question, options, at: Date.now() } }); say(`${number} asks you: ${question}\nanswer with: peer tell ${number} "<your answer>"`); } return { over: true };
  },
  stop: (number, { why }) => { halted(number, { reason: `it cannot be reached, says the mind that leads it: ${why}`, mind: true }); return { over: true }; },
};
const moved = async (number, entry, options) => {
  const { act, args = {}, reflex, spent, facts, keys, at } = entry; const written = journalHere(number).some((e) => e.type === 'decided' && Date.parse(e.at) >= at);
  if (!written) {
    if (act === 'ask' && !reflex) appendJournal(number, 'said', { by: 'mind', words: args.question, asks: true, options: args.options ?? [] });
    appendJournal(number, 'decided', facts); say(`${number}: ${reflex ? `nobody decided (${first(reflex)}), the program goes on` : `its mind chose "${act}"${args.piece ? `, ${args.piece}` : ''}${args.to ? `, to ${args.to}` : ''}: ${entry.why}`}`);
  }
  let came; try { came = await MOVES[act](number, args, options); } catch (e) { if (!(e instanceof Stop)) throw e; came = { told: `"${act}" could not be done: ${first(e.message)}` }; }
  const task = readTask(number); const own = came.own ? eventsOf(requestOf(P.name, number), task, piecesOf(P.name, number).map((p) => standOf(p, asked()))).filter((e) => e.key.startsWith(`${came.own} `)).map((e) => e.key) : [];
  writeTask(number, { ...task, undecided: undefined, mind: reflex ? reflexed(entry.mind, spent) : counted(entry.mind, { act, args, spent }), talk: task.talk?.map((t) => ({ ...t, before: true })), met: [...new Set([...(came.over ? keys : task.met ?? []), ...own])] }); return came;
};
// The words of the person are read before anything else, and a question that waited has its answer.
const listened = (number) => {
  const task = readTask(number); const said = saidTo(number); const fresh = said.slice(task.listened ?? 0).filter(Boolean); if (fresh.length === 0) return;
  const { question, ...rest } = task; fresh.forEach((m) => appendJournal(number, 'said', { by: 'person', words: m.words }));
  writeTask(number, { ...rest, listened: said.length, mind: renewed(task.mind, { person: true }), talk: [...(task.talk ?? []), ...fresh.map((m, i) => ({ by: 'person', text: m.words, ...(i === 0 && question && { asked: question.question }) }))].slice(-20) });
};
const tend = async ({ number, part, proposal: { title } }, { busy, ...options }) => {
  // What its mind stopped goes on with the words of the person.
  const { stopped, listened: heard = 0 } = readTask(number); if (stopped?.mind && saidTo(number).length > heard) goOn(number); else if (stopped) return;
  const before = P.part; const more = [];
  try {
    usePart(part);
    for (;;) {
      if (isSteered(P.state, number)) return; listened(number); let { entry } = readTask(number).undecided ?? {};
      if (!entry) {
        const at = await standNow(number, { busy, ...options }, more); if (!at.asks) return; doing({ project: P.name, number, title, stage: 'goal', doing: 'reading what has happened' });
        try { entry = await thought(number, at); } catch (e) { if (e instanceof Stop && !(e instanceof HostFailure)) return; throw e; } writeTask(number, { ...readTask(number), undecided: { at: Date.now(), entry } });
      }
      const { over, told } = await moved(number, entry, options); if (told) { more.push(told); say(`${number}: ${told}`); } if (over) return;
    }
  } finally { usePart(before); }
};
// The goals under way, one after the other, between what was heard and what the program offers. What nobody answers goes to the person.
export const tendMinds = async ({ busy = () => false, ...options } = {}) => {
  const all = requests(P.name).filter((r) => r.proposal?.goal && r.status === 'accepted' && readTask(r.number).stage === 'goal' && leads(readTask(r.number)));
  for (const r of all) await tend(r, { busy, ...options }); raiseAll();
};
