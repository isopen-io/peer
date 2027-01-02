// THE NEIGHBOURS: who can be reached, and by which carrier. The links bring theirs through src/seams.mjs; an agent of somebody else
// is named in peer.yaml. Whoever speaks to one of them uses `reach`, and does not ask which road it takes.

import { hostname } from 'node:os';
import { isForeign, machine, Stop, stop } from '../config.mjs';
import { sleep } from '../host.mjs';
import { carried } from '../seams.mjs';
import { secretIn } from '../trust.mjs';
import { call, Fault, message, OVER, readAnswer, readCard, readSent, readTask } from './a2a.mjs';
import { Away } from './away.mjs';
import { outsider } from './outside.mjs';

// Where the key of an agent of somebody else is: (name) → the key, or null. Nothing here keeps one.
const noKey = async () => null;
const foreigners = (keyFor) => Object.entries(machine().agents).filter(([, a]) => isForeign(a)).map(([name, a]) => {
  let road; const open = async () => { road ??= outsider(a.a2a, await keyFor(name)); return road; };
  return { name, circle: 'outside', may: a.may ?? ['consult'], projects: a.projects ?? [], address: a.a2a, card: async () => (await open()).card(), talk: async (...x) => (await open()).talk(...x) };
});
// → [{ name, circle: 'here' | 'fleet' | 'outside', may, projects, give, card, talk }]. A link and an agent of one name: the link is the one.
export const neighbours = async ({ keyFor = noKey, carry = carried } = {}) => {
  const { mates } = await carry(); const { give } = machine().team; const all = [...mates, ...foreigners(keyFor).filter((f) => !mates.some((m) => m.name === f.name))];
  return all.map((n) => ({ ...n, give: give.includes(n.name) }));
};
// The name that others know this Peer by.
export const myName = async ({ carry = carried } = {}) => (await carry()).names[0] ?? machine().fleet?.name ?? hostname();

// What it answers is read as hostile. A refusal stops whoever asked, in the words of the neighbour, with `fault`: its name in A2A.
const heard = async (name, work) => { try { return await work(); } catch (e) { throw e instanceof Fault ? Object.assign(new Stop(`${name}: ${e.message}`), { fault: e.fault }) : e instanceof Away ? new Away(`${name}: ${e.message}`) : e; } };
export const reach = async (name, options = {}) => {
  const all = await neighbours(options); const n = all.find((x) => x.name === name) ?? stop(`no neighbour is called "${name}" (known: ${all.map((x) => x.name).join(', ') || 'none'}): peer team`);
  const said = (method, params, as, { wait } = {}) => heard(name, async () => { const c = call(method, params); return as(readAnswer(await n.talk(c, { wait }), c.id)); });
  return { ...n, card: () => heard(name, async () => readCard(await n.card())), send: (m, o) => said('SendMessage', { message: m, configuration: { returnImmediately: true } }, readSent, o), get: (id, o) => said('GetTask', { id }, readTask, o), cancel: (id, o) => said('CancelTask', { id }, readTask, o) };
};

// A question to a neighbour, in words. → { words, from, state }: material, and never an order. `state` "input-required": what it
// answers is a question of its own. It waits for the answer, up to `wait`.
const NAPS = [500, 1000, 2000, 5000, 10_000];
export const askNeighbour = async (name, question, { project = null, wait = 10 * 60_000, nap = sleep, clock = Date.now, ...options } = {}) => {
  const secret = secretIn(question); if (secret) stop(`the question holds what looks like ${secret}: nothing left this machine`); if (question.trim() === '') stop('the question is empty');
  const n = await reach(name, options); if (!n.may.includes('consult')) stop(`${name} may not be asked questions (agents.${name}.may)`); const repo = project && (machine().projects[project]?.repo ?? project);
  const first = await n.send(message({ role: 'user', words: question.trim(), more: repo ? { project: repo } : null })); if (first.message) return { words: first.message.words, from: name, state: 'completed' };
  let t = first.task; const end = clock() + wait;
  for (let i = 0; ![...OVER, 'input-required', 'auth-required'].includes(t.state); i += 1) {
    if (clock() > end) { n.cancel(t.id).catch(() => { /* it is not waited for any more */ }); stop(`${name} did not answer in ${Math.round(wait / 60_000)} min`); } await nap(NAPS[Math.min(i, NAPS.length - 1)]);
    try { t = await n.get(t.id); } catch (e) { if (!(e instanceof Away)) throw e; }
  }
  const words = [t.result.words, t.words].filter(Boolean).join('\n\n'); if (['failed', 'rejected', 'canceled', 'auth-required'].includes(t.state)) stop(`${name} gave no answer: ${words.split('\n')[0].slice(0, 300) || t.state}`);
  return { words, from: name, state: t.state };
};
