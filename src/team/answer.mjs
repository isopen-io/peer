// WHAT THIS PEER ANSWERS to another agent, in A2A, whatever the road: a link, or the address that listens. An offer, an award, an
// answer to our question, a question about a project. The caller is known already, with what it may do and for which projects.
//
// A program answers all of it. What a neighbour cannot do is not refused here: there is no word for it. Nothing in this file
// approves, merges, changes a setting, gives a right or runs a command.

import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';
import { resolveAgent } from '../agents.mjs';
import { hold } from '../change.mjs';
import { HOME, machine, policyFor, Stop, stop } from '../config.mjs';
import { paused } from '../hindrance.mjs';
import { PATH, sleep } from '../host.mjs';
import { OS } from '../platform.mjs';
import { which } from '../platform/common.mjs';
import { cancel, requests } from '../requests.mjs';
import { memoryHere } from '../tiers.mjs';
import * as a2a from './a2a.mjs';
import { bidFor, readAward, readOffer, told } from './contract.mjs';
import { allTaken, answerTaken, askHere, cancelTaken, giveUpQuestion, handIn, keepParcel, machineId, myId, noteOffer, parcelOf, question, questions, taken, takeWork } from './desk.mjs';
import { cloneOf, examine, knows, placeOf, receiveStart, tipOf, wrap } from './parcel.mjs';

const VERSION = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;
const fault = (name, words) => { throw new a2a.Fault(name, words); }; const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const clean = (text) => told(text, [HOME, homedir()]);

// --- what this machine is --------------------------------------------------------------------------------
// The models that the flow of a project works with, and whether they answer on this machine.
export const modelsOf = (project) => {
  const all = policyFor(project); const seen = new Map();
  for (const s of all.flow.filter((x) => Object.hasOwn(all.agents, x.agent ?? 'builder'))) { const a = resolveAgent(s.agent ?? 'builder', s.model === undefined ? all : { ...all, agents: { ...all.agents, [s.agent ?? 'builder']: { ...all.agents[s.agent ?? 'builder'], model: s.model } } }); seen.set(`${a.model} ${a.url}`, { name: a.model, where: /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:|\/|$)/.test(a.url) ? 'here' : 'elsewhere' }); }
  return [...seen.values()];
};
// The works that are accepted here and not delivered yet, in every project: a new one waits behind them. What is stopped, or with another
// Peer, keeps nobody waiting.
const taskIn = (project, id) => { try { return JSON.parse(readFileSync(join(HOME, 'projects', project, 'state', id, 'task.json'), 'utf8')); } catch { return {}; } };
const waitsHere = (task) => !['open', 'closed'].includes(task.stage) && !task.stopped && !(task.given && !task.given.state);
export const aheadHere = () => Object.entries(machine().projects).filter(([, p]) => p.enabled !== false).reduce((n, [name]) => n + requests(name).filter((r) => r.status === 'accepted' && !r.kind && !r.proposal?.goal && waitsHere(taskIn(name, r.number))).length, 0);
const covers = (caller, repo) => caller.projects === null || caller.projects.some((p) => same(p, repo));
const projectsFor = (caller) => Object.entries(machine().projects).filter(([name, p]) => p.enabled !== false && covers(caller, p.repo) && existsSync(cloneOf(name))).map(([name, p]) => ({ name, repo: p.repo, base: p.base ?? 'main' }));
export const hereFor = (caller, offer = null) => {
  const { team } = machine(); const mine = projectsFor(caller); const it = offer && mine.find((p) => same(p.repo, offer.repo)); const at = it && { clone: cloneOf(it.name) };
  return { id: myId(), name: caller.me, os: OS, memory_gb: memoryHere(), machine: machineId(), has: (program) => which(program, PATH.split(delimiter)) !== null, take: team.take, paused: Boolean(paused()), ahead: aheadHere(), models: it ? modelsOf(it.name) : [{ name: 'unknown', where: 'here' }], projects: it ? [{ ...it, known: knows(offer.commit, at), base: tipOf(`refs/remotes/origin/${it.base}`, at) }] : [] };
};

// --- the card --------------------------------------------------------------------------------------------
const CONSULT = { id: 'consult', name: 'Consult', description: 'Answers a question about a project that this Peer develops, from its repository. It reads, and changes nothing.', tags: ['question', 'code'], examples: ['Where is the price of an order computed?'] };
const WORK = { id: 'work', name: 'Work', description: 'Takes a part of a work offered by another Peer, within a contract: a goal, criteria, files, a commit. It delivers commits and what it proved.', tags: ['work', 'peer'] };
// `caller`: a linked Peer, which learns which one this is, whether it takes work, whether it is free, and with what it works.
const ofTeam = (caller) => { const here = hereFor(caller); const models = new Map(projectsFor(caller).flatMap((p) => modelsOf(p.name)).map((m) => [`${m.name} ${m.where}`, m])); return { id: here.id, take: here.take, paused: here.paused, ahead: here.ahead, os: here.os, memory_gb: here.memory_gb, machine: here.machine, models: [...models.values()].slice(0, 10) }; };
export const cardFor = ({ url, name = 'Peer', caller = null }) => a2a.card({ name, words: 'An autonomous agent that turns what people ask for into proven changes of their projects.', url, version: VERSION, key: caller === null, skills: machine().team.take === 'never' ? [CONSULT] : [CONSULT, WORK], team: caller ? ofTeam(caller) : {} });

// --- a task, as the one who gave it reads it ------------------------------------------------------------------
const WIRE = { offered: 'submitted', working: 'working', asks: 'input-required', delivered: 'completed', failed: 'failed', canceled: 'canceled' };
const workTask = (t, bid = null) => {
  const terms = { offer: t.offer.id, award: t.number }; const open = t.asked.find((q) => q.answer === null); const at = t.last; const base = { id: t.id, state: WIRE[t.state], at };
  if (bid || t.state === 'offered') return a2a.task({ ...base, said: bid, words: 'This Peer is able to do it.' }); if (t.state === 'asks') return a2a.task({ ...base, words: clean(open.words), said: { kind: 'question', ...terms, number: open.number, words: clean(open.words) } });
  if (t.state !== 'delivered') return a2a.task({ ...base, words: clean(t.why ?? t.news ?? (t.request ? 'The work is accepted here, and goes its way.' : '')), said: { kind: 'news', ...terms, words: clean(t.news ?? ''), at } });
  const { how, ref, commit, words, proven, not_proven } = t.delivery; const bytes = how === 'bundle' ? parcelOf(`${t.id}-${t.number}`) : null;
  return a2a.task({ ...base, words: 'Delivered.', result: { name: 'delivery', words: clean(words), said: { kind: 'delivery', offer: t.offer.id, number: t.number, commit, how, ...(ref && { ref }), words: clean(words), proven: proven.map((p) => ({ what: clean(p.what), result: clean(p.result) })), not_proven: not_proven.map(clean) }, files: bytes ? [a2a.filePart('delivery.bundle', 'application/x-git-bundle', bytes)] : [] } });
};
const questionTask = (q) => a2a.task({ id: q.id, at: q.last, ...(q.state === 'waits' ? { state: 'submitted', words: 'Your question waits for its turn.' } : q.state === 'answered' ? { state: 'completed', result: { name: 'answer', words: clean(q.answer) } } : { state: q.state === 'canceled' ? 'canceled' : 'failed', words: clean(q.why) }) });
// What another caller gave does not exist for this one.
const mineOnly = (caller, work) => { let t; try { t = work(); } catch (e) { if (!(e instanceof Stop)) throw e; } return t && t.key === caller.key ? t : fault('no-task', 'there is no such task'); };
const taskOf = (caller, id) => (/^q-/.test(id) ? questionTask(mineOnly(caller, () => question(id))) : workTask(mineOnly(caller, () => taken(id))));

// --- what is said to it ----------------------------------------------------------------------------------
const needs = (caller, right) => { if (!caller.may.includes(right)) fault('unsupported', right === 'work' ? 'you may not give work to this Peer' : 'you may not ask questions of this Peer'); };
const offered = (caller, said) => {
  const { offer, why } = readOffer(said.offer); if (!offer) fault('params', `this offer is refused: ${why.join('; ')}`); const here = hereFor(caller, offer); const bid = bidFor(offer, here);
  // A refusal is an answer, and nothing of it is kept.
  if (!bid.able) return a2a.task({ id: `t-${offer.id.slice(2)}`, state: 'rejected', words: `This Peer does not take it: ${bid.why.join('; ')}.`, said: bid });
  return workTask(noteOffer(offer, caller, here.projects[0].name), bid);
};
const awarded = (caller, t, { said, files }) => {
  const award = readAward(said, t.offer.id) ?? fault('params', 'this award is not one of this offer'); if (machine().team.take === 'never') fault('unsupported', 'this Peer takes no work any more (team.take: never)');
  const place = { clone: cloneOf(t.project) }; let start = null;
  if (t.number === 0 && !knows(t.offer.commit, place)) { const r = files[0] ? receiveStart(t.id, { bytes: files[0].bytes, commit: t.offer.commit }, place) : { why: [`the commit ${t.offer.commit.slice(0, 10)} is not here: send it with the award`] }; if (r.why) fault('params', r.why.join('; ')); start = r.ref; }
  const { work, why } = takeWork(t.id, award.number, { start, refused: award.refused ?? null }); return work ? workTask(work) : fault('params', why);
};
// The project that a question is about: named beside it, the only one that this caller may ask about, or the only one that its words name.
const aboutWhich = (caller, m) => {
  const all = projectsFor(caller); const named = typeof m.more.project === 'string' ? all.find((p) => same(p.repo, m.more.project) || p.name === m.more.project) ?? fault('params', 'you may not ask about that project, or it is not here') : null; if (named) return named; if (all.length === 1) return all[0];
  const said = all.filter((p) => [p.repo, p.name].some((n) => new RegExp(`(^|[^\\w/.-])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\w/-])`, 'i').test(m.words))); return said.length === 1 ? said[0] : null;
};
const consulted = async (caller, m, { now, waitUntil }) => {
  needs(caller, 'consult'); if (m.words.trim() === '') fault('type', 'ask in words'); if (m.words.length > 20_000) fault('params', 'the question is longer than 20000 characters'); const project = aboutWhich(caller, m);
  if (!project) { const all = projectsFor(caller); return { message: a2a.message({ words: all.length === 0 ? 'There is no project here that you may ask about.' : `Which project is it about? Name it in your question, or as "project" in the metadata of the message: ${all.map((p) => p.repo).join(', ')}.` }) }; }
  const q = askHere(project.name, m.words.trim(), caller, m.id, { now: now() }); for (; question(q.id).state === 'waits' && now() < waitUntil;) await sleep(300); return { task: questionTask(question(q.id)) };
};
const sent = async (caller, params, { now, wait }) => {
  const m = a2a.readMessage(params.message); const configuration = a2a.plainData(params.configuration) ?? {};
  if (m.task === null) { if (m.said?.kind === 'offer') { needs(caller, 'work'); return { task: offered(caller, m.said) }; } return consulted(caller, m, { now, waitUntil: now() + (configuration.returnImmediately === true ? 0 : wait) }); }
  const t = mineOnly(caller, () => (/^q-/.test(m.task) ? question(m.task) : taken(m.task))); if (/^q-/.test(m.task)) fault('unsupported', 'this question has its answer, or will have it: ask another one in a message of its own'); needs(caller, 'work');
  if (m.said?.kind === 'award') return { task: awarded(caller, t, m) };
  // An agent that does not speak the extension answers in words: they are for the question that waits.
  const open = t.asked.find((q) => q.answer === null); const answer = m.said?.kind === 'answer' ? { question: m.said.question, words: a2a.wordsOf(m.said.words, 10_000) } : open && m.words.trim() !== '' ? { question: open.number, words: m.words.slice(0, 10_000) } : fault('params', 'this task waits for no words');
  if (answer.words.trim() === '') fault('params', 'the answer is empty'); const { work, why } = answerTaken(t.id, answer.question, answer.words, { at: now() }); return work ? { task: workTask(work) } : fault('params', why);
};
// Taken back by the one who gave it. Its request stops with it: not begun, it is given up; under way, it is held for its person.
export const stopTaken = (id, why) => {
  const t = cancelTaken(id, why); if (t.state !== 'canceled' || !t.request) return t;
  try { cancel(t.project, t.request); } catch (e) { if (!(e instanceof Stop)) throw e; try { hold(join(HOME, 'projects', t.project, 'state'), t.request, `${t.by} took this work back: ${why}`); } catch (x) { if (!(x instanceof Stop)) throw x; } } return t;
};
const canceled = (caller, id) => {
  if (/^q-/.test(id)) { const q = mineOnly(caller, () => question(id)); return q.state === 'waits' ? questionTask(giveUpQuestion(id)) : fault('not-cancelable', `this question is over: ${q.state}`); }
  const t = mineOnly(caller, () => taken(id)); return ['delivered', 'failed', 'canceled'].includes(t.state) ? fault('not-cancelable', `this work is over: ${t.state}`) : workTask(stopTaken(id, 'the one who gave it took it back'));
};
const idIn = (params) => (a2a.isId(params.id) ? params.id : fault('params', 'name the task: "id"'));
const METHODS = {
  SendMessage: sent, GetTask: async (caller, params) => taskOf(caller, idIn(params)), CancelTask: async (caller, params) => canceled(caller, idIn(params)),
  ListTasks: async (caller) => { const tasks = [...questions().filter((q) => q.key === caller.key).map(questionTask), ...allTaken().filter((t) => t.key === caller.key).map((t) => workTask(t))].map(({ artifacts, ...t }) => t).reverse().slice(0, 100); return { tasks, nextPageToken: '', pageSize: tasks.length, totalSize: tasks.length }; },
  GetExtendedAgentCard: async () => fault('no-card', 'this agent has one card'), SendStreamingMessage: async () => fault('unsupported', 'this agent does not stream: ask for the task again'), SubscribeToTask: async () => fault('unsupported', 'this agent does not stream: ask for the task again'),
  ...Object.fromEntries(['CreateTaskPushNotificationConfig', 'GetTaskPushNotificationConfig', 'ListTaskPushNotificationConfigs', 'DeleteTaskPushNotificationConfig'].map((m) => [m, async () => fault('push', 'this agent calls nobody back: ask for the task again')])),
};
// One call, and its answer, both envelopes of JSON-RPC. `caller`: { name, key, circle, may, projects: null for all or a list, me: the
// name of this Peer }. What breaks here is said in the log, and not to the caller.
export const answerTo = async (body, caller, { now = Date.now, wait = 8000 } = {}) => {
  let id = null;
  try { const c = a2a.readCall(body); id = c.id; const method = Object.hasOwn(METHODS, c.method) ? METHODS[c.method] : fault('method', `this agent does not know "${a2a.wordsOf(c.method, 60)}"`); return a2a.answered(id, await method(caller, c.params, { now, wait })); } catch (e) {
    if (e instanceof a2a.Fault) return a2a.faulted(e.id ?? id, e); if (e instanceof Stop) return a2a.faulted(id, new a2a.Fault('unsupported', clean(e.message).split('\n')[0].slice(0, 300))); console.error(e); return a2a.faulted(id, e);
  }
};

// --- the one who works delivers ------------------------------------------------------------------------------
// What the other side would refuse is known here first: a file outside the zones, a secret, a link, another history.
// `ref`: the branch of Peer that holds the commit on the remote that both share; without it, the commits travel with the answer.
export const deliver = (id, { commit, words = '', proven = [], not_proven = [], ref = null }) => {
  const t = taken(id); const at = placeOf(t.project); const { offer } = t; const why = examine(commit, { from: offer.commit, zones: offer.zones, build: offer.build }, at); if (why.length > 0) stop(`this is not what was agreed, and would be refused: ${why.join('; ')}`);
  if (!ref) keepParcel(`${id}-${t.number}`, wrap(commit, { from: offer.commit, clone: at.clone })); return handIn(id, { commit, how: ref ? 'remote' : 'bundle', ref, words: String(words), proven, not_proven });
};
