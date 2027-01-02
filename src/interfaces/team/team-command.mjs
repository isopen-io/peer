// `peer team`: who can be reached, free or not, with what; what was given, taken, asked and delivered.

import { isForeign, machine, removeValue, setValue, stop } from '../../config.mjs';
import { visible } from '../../rules.mjs';
import { allGiven, allTaken, given, questions } from '../../team/desk.mjs';
import { answerNeighbour } from '../../team/give.mjs';
import { askNeighbour, myName, neighbours, reach } from '../../team/neighbours.mjs';
import { outsider } from '../../team/outside.mjs';
import { readCard } from '../../team/a2a.mjs';
import { giveKey, keysNow, takeKey } from './team.mjs';

const USAGE = 'peer team [add <address> [--as <name>] [--may consult,work] [--projects <owner/name>,…] | remove <name> | key <name> [--may consult,work] --projects <repository>,…|all | ask <name> [-p <project>] <question> | answer <offer> [<number>] <words>]';
const options = (args, names) => { const rest = [...args]; const found = {}; for (const n of names) { const i = rest.indexOf(`--${n}`); if (i >= 0) { const [, v] = rest.splice(i, 2); found[n] = v ?? stop(`--${n} needs a value`); } } return { rest, found }; };
const split = (v) => v?.split(',').map((x) => x.trim()).filter(Boolean); const some = (l, none = 'nothing') => l.join(', ') || none; const one = (text, most = 160) => visible(text ?? '').replace(/\s+/g, ' ').trim().slice(0, most);
const ago = (at, now = Date.now()) => { const m = Math.round((now - at) / 60_000); return m < 1 ? 'just now' : m < 90 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };

// --- one line for each ---------------------------------------------------------------------------------------
const withWhat = ({ os, memory_gb: gb, models }) => [os && `${one(os, 20)}${Number.isFinite(gb) ? `, ${gb} GB` : ''}`, ...(Array.isArray(models) ? models.slice(0, 3).map((m) => `${one(m?.name, 60)} ${m?.where === 'elsewhere' ? 'elsewhere' : 'on that machine'}`) : [])].filter(Boolean).join(', ');
const stands = async (n) => {
  const gives = `${n.may.includes('work') ? (n.give ? 'may be given work' : 'is given nothing (team.give)') : 'answers questions'}, for ${n.projects.includes('all') ? 'every repository' : some(n.projects, n.may.includes('work') ? 'no repository' : 'any project you ask about')}`;
  try { const c = await (await reach(n.name)).card(); const t = c.team && c.team.id ? c.team : null; const free = !t ? `${one(c.name, 60)}${c.version ? ` ${one(c.version, 20)}` : ''}${c.needsKey ? ', asks for a key' : ''}` : t.take === 'never' ? 'takes no work' : t.paused ? 'paused' : t.ahead > 0 ? `${Number(t.ahead)} work(s) wait there` : 'free'; return `${[free, t && withWhat(t)].filter(Boolean).join('; ')}; ${gives}`; } catch (e) { return `${one(e.message)}; ${gives}`; }
};
const GIVEN = { offered: 'offered, not given yet', given: 'at work', asks: 'asks something', delivered: 'delivered, to be proven here', refused: 'refused', accepted: 'accepted', back: 'taken back', closed: 'closed' };
const givenLine = (g) => `  ${g.id}  ${g.project} ${g.serves ? `${g.serves} ` : ''}"${one(g.offer.title, 60)}", in ${one(g.offer.zones.join(', '), 120)}: ${g.state === 'offered' && !Object.values(g.bids).some((b) => b.able) ? 'nobody takes it' : GIVEN[g.state]}${g.award ? `, ${g.award.to}, award ${g.number}, heard ${ago(g.heard)}` : `, asked ${some(Object.keys(g.bids), 'nobody')}`}${g.why ? `: ${one([g.why].flat().join('; '), 300)}` : g.news && g.state === 'given' ? `: ${one(g.news)}` : ''}`;
// What was said of it: each question, and who answered it.
const saidLines = (g) => g.asked.map((q) => `      ${q.number}. ${one(q.words, 300)}${q.answer === null ? (q.up ? `\n         it waits for you: peer team answer ${g.id} ${q.number} "…"${q.as ? `\n         the mind that leads asks it so: ${one(q.as, 300)}` : ''}` : '\n         the mind that leads reads it first') : `\n         ${q.by === 'mind' ? 'the mind that leads' : 'you'} answered: ${one(q.answer, 300)}`}`);
const TAKEN = { offered: 'able, waits for its award', working: 'at work', asks: 'waits for an answer', delivered: 'delivered', failed: 'failed', canceled: 'over' };
const takenLine = (t) => `  ${t.id}  from ${t.by}, ${t.project}${t.request ? ` ${t.request}` : ''} "${one(t.offer.title, 60)}": ${TAKEN[t.state]}${t.why ? `, ${one(t.why)}` : t.news ? `: ${one(t.news)}` : ''}`;
const askedLine = (q) => `  ${q.id}  ${q.by}, about ${q.project}: "${one(q.words, 80)}", ${{ waits: 'waits', answered: 'answered', failed: `not answered, ${one(q.why)}`, canceled: 'given up' }[q.state]}`;
const block = (title, lines) => (lines.length > 0 ? ['', title, ...lines] : []);
const show = async () => {
  const { team } = machine(); const all = await neighbours(); const seen = await Promise.all(all.map(stands)); const keys = Object.entries(keysNow()); const taken = allTaken().filter((t) => t.number > 0);
  console.log([`This Peer is ${await myName()}. ${team.take === 'linked' ? 'It takes work from linked Peers.' : 'It takes no work from others: peer config set team.take linked'}`,
    ...(all.length === 0 ? ['', 'It has no neighbour. Another Peer of yours on this machine: peer link here <its folder>. One elsewhere: there, peer link invite <this one> --may read,work --projects …'] : block('Neighbours', all.map((n, i) => `  ${n.name.padEnd(14)} ${n.circle.padEnd(8)} ${seen[i]}`))),
    ...block('Keys given to other agents', keys.map(([n, k]) => `  ${n.padEnd(14)} may ${some(k.may)}, for ${k.projects.includes('all') ? 'every repository' : some(k.projects)}; since ${new Date(k.since).toISOString().slice(0, 10)}`)),
    ...block('Given', allGiven().slice(-20).flatMap((g) => [givenLine(g), ...saidLines(g), ...g.tried.map((t) => `      ${t.to} had it: ${one(t.why, 200)}`)])), ...block('Taken', taken.slice(-20).map(takenLine)), ...block('Asked here', questions().slice(-10).map(askedLine))].join('\n'));
};

// --- the verbs --------------------------------------------------------------------------------------------------
const VERBS = {
  // Its card is read first: what does not speak A2A is not written down.
  add: async (args) => {
    const { rest: [address, ...more], found } = options(args, ['as', 'may', 'projects']); if (!address || more.length > 0) stop(`usage: ${USAGE}`); const at = address.replace(/\/$/, ''); const c = readCard(await outsider(at).card());
    const name = found.as ?? (c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'agent'); const { agents } = machine(); if (Object.hasOwn(agents, name)) stop(`an agent is called ${name} already: give this one another name, with --as`); if ((await neighbours()).some((n) => n.name === name)) stop(`a neighbour is called ${name} already: give this one another name, with --as`);
    setValue(`agents.${name}`, JSON.stringify({ a2a: at, may: split(found.may) ?? ['consult'], ...(found.projects ? { projects: split(found.projects) } : {}) }));
    console.log(`${name} is ${one(c.name, 80)}${c.version ? `, ${one(c.version, 30)}` : ''}: ${one(c.words, 300)}\n${c.skills.slice(0, 8).map((s) => `  ${one(s.name, 60)}: ${one(s.words, 120)}`).join('\n')}\nWhat you ask it leaves this machine. ${c.needsKey ? 'It asks for a key. ' : ''}peer team ask ${name} "<question>"`);
  },
  remove: async (args) => {
    const [name, ...more] = args; if (!name || more.length > 0) stop(`usage: ${USAGE}`); const { agents } = machine(); const foreign = Object.hasOwn(agents, name) && isForeign(agents[name]); if (foreign) removeValue(`agents.${name}`); const key = takeKey(name);
    if (!foreign && !key) stop(`no agent and no key is called "${name}"${(await neighbours()).some((n) => n.name === name) ? `: it is a link, peer link remove ${name}` : ''}`); console.log([...(foreign ? [`${name} is not asked anything any more.`] : []), ...(key ? [`The key of ${name} opens nothing any more.`] : [])].join('\n'));
  },
  key: async (args) => {
    const { rest: [name, ...more], found } = options(args, ['may', 'projects']); if (!name || more.length > 0) stop(`usage: ${USAGE}`); const may = split(found.may) ?? ['consult']; const key = giveKey(name, { may, projects: found.projects?.trim() === 'all' ? 'all' : split(found.projects) ?? [] }); const { team, dashboard } = machine();
    console.log([`${name} may ${may.join(' and ')}, for ${found.projects}. Its answers come from the code of these projects: they leave this machine.`, '', key, '', `It is shown once. In each request: authorization: Bearer <key>. The card: ${dashboard.hosts.length > 0 ? `https://${dashboard.hosts[0]}` : `http://127.0.0.1:${dashboard.port || '<port>'}`}/.well-known/agent-card.json`, ...(dashboard.port ? [] : ['Nobody can reach it until the page has a port: peer config set dashboard.port 8012']), ...(may.includes('work') && team.take === 'never' ? ['No work is taken here until: peer config set team.take linked'] : []), `peer team remove ${name} ends it.`].join('\n'));
  },
  ask: async ([name, ...words], { project }) => { if (!name || words.length === 0) stop(`usage: ${USAGE}`); const { words: said, state } = await askNeighbour(name, words.join(' '), { project: project ?? null }); console.log(`${state === 'input-required' ? `${name} asks:\n` : ''}${visible(said)}`); },
  // The question of a neighbour at work, answered by the person. Without a number, the one that waits.
  answer: async ([id, ...words]) => {
    if (!id || words.length === 0) stop(`usage: ${USAGE}`); const open = given(id).asked.filter((q) => q.answer === null); const named = /^[1-9]\d{0,3}$/.test(words[0]) && words.length > 1 ? Number(words.shift()) : null; const q = named ?? open[0]?.number ?? stop(`${id} asks nothing`);
    const g = await answerNeighbour(id, q, words.join(' '), { by: 'owner' }); console.log(`${g.award.to} has your answer to question ${q}.`);
  },
};
export const teamCommand = async ([verb, ...args] = [], more = {}) => (verb === undefined ? show() : (Object.hasOwn(VERBS, verb) ? VERBS[verb] : stop(`usage: ${USAGE}`))(args, more));
