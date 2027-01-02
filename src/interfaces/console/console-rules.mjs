// THE CONSOLE'S RULES: who may do what, what an instance says of itself, whose turn a session is, and where a new one goes
// (roadmap/23-console.md, points 3 to 5). Pure functions, no input or output.

import { outgoing } from '../remote/remote-rules.mjs';
import { IS_LOCAL } from '../../forge.mjs';
import { EFFORTS, givesIn } from '../../orders.mjs';
import { KIND_WORDS, shown } from '../../rules.mjs';
import { plain } from '../../status.mjs';
import { secretIn } from '../../trust.mjs';

export const RIGHTS = ['read', 'talk', 'control', 'admin', 'machine', 'terminal'];
// What is inside the machine and a shell on it are another matter than Peer's own work: whatever a caller may, they stay
// closed until the owner of that machine opens them there. A terminal changes things: it takes `write` too.
export const openHere = (right, { machine = false, terminal = false, write = false }) => (right === 'machine' ? machine === true : right === 'terminal' ? terminal === true && write === true : true);
export const rightsHere = (may, settings) => RIGHTS.filter((r) => may.includes(r) && openHere(r, settings));
const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const and = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);

// --- what is asked ----------------------------------------------------------------------------------
// The addresses of one instance, whether it answers itself or passes them on.
// → { what, project?, id?, number? }, { method } when only the method is wrong, null for any other address.
const READS = { 'state.json': 'state', 'doctor.json': 'doctor', 'summary.json': 'summary', 'sessions.json': 'sessions', 'repos.json': 'repos', 'models.json': 'models', 'team.json': 'team' };
// What is said to one task that is there.
export const TO_TASK = ['retry', 'back', 'hold', 'tell'];
export const asked = (method, [head, project, id, action, ...more]) => {
  const by = (wanted, found) => (method === wanted ? found : { method: wanted });
  if (more.length > 0 || head === undefined) return null;
  if (Object.hasOwn(READS, head)) return project === undefined ? by('GET', { what: READS[head] }) : null;
  if (['pause', 'resume'].includes(head)) return project === undefined ? by('POST', { what: head }) : null;
  if (TO_TASK.includes(head)) return id !== undefined && action === undefined ? by('POST', { what: head, project, number: id }) : null;
  if (head === 'forget') return id !== undefined && action === undefined ? by('POST', { what: 'forget', project, number: id }) : null;
  if (head === 'mind') return id === undefined || action !== undefined ? null : by('GET', { what: 'mind', project, number: id });
  if (head === 'memory') return !project || id !== undefined ? null : by('GET', { what: 'memory', project });
  if (head === 'graphs') return !project || action !== undefined ? null : by('GET', id === undefined ? { what: 'map', project } : { what: 'way', project, number: id });
  if (head === 'standing') return !project || id !== undefined ? null : by('GET', { what: 'standing', project });
  if (head !== 'requests' || !project) return null;
  if (id === undefined) return method === 'POST' ? { what: 'open', project } : by('GET', { what: 'list', project });
  if (action === undefined) return by('GET', { what: 'conversation', project, id });
  // `approve` is not here: what must be watched first is approved on the machine.
  const change = { messages: 'answer', accept: 'accept', cancel: 'cancel' }[action];
  return change ? by('POST', { what: change, project, id }) : null;
};

// --- who may ----------------------------------------------------------------------------------------
const RIGHT = { project: 'admin', task: 'talk', decide: 'control', open: 'talk', answer: 'talk', accept: 'talk', cancel: 'talk', pause: 'control', resume: 'control', retry: 'control', back: 'control', hold: 'control', tell: 'control', forget: 'control', terminal: 'terminal', change: 'control', settle: 'control', compose: 'talk', send: 'talk', save: 'talk', rewind: 'talk', remove: 'talk', recover: 'talk', share: 'talk', unshare: 'talk', ask: 'talk' };
// Two kinds of people. Who uses Peer to create has "talk": their own sessions and documents, and what is open to everyone. Who
// runs the platform has "read" or "admin": all of the instance and its fleet, documents of others included. A link is neither.
export const runsIt = (caller) => caller.kind !== 'link' && (caller.may.includes('read') || caller.may.includes('admin'));
// A document is private: whoever made it sees and changes it, and so does who runs the platform and may write. Opened, everybody
// of this instance reads it, and nobody else changes it.
const DOCUMENT = ['compose', 'send', 'save', 'rewind', 'remove', 'recover', 'share', 'unshare'];
const FRESH = ['project', 'decide', 'accept', 'cancel', 'pause', 'resume', 'retry', 'back', 'hold', 'tell', 'forget', 'terminal', 'change'];
export const isChange = (what) => Object.hasOwn(RIGHT, what);
export const rightFor = (what) => RIGHT[what] ?? (what === 'machine' ? 'machine' : 'read');
// Through a tunnel the owner's key only reads: each change takes a code. A person gave one to sign in, and gives another to
// start or stop work. A hub has asked for it on its own side.
// To "settle" is to answer "Keep it?", for whoever has just given a code for that very change.
export const asksCode = (caller, what) => isChange(what) && what !== 'settle' && (caller.kind === 'owner' ? caller.from === 'tunnel' : caller.kind === 'person' && FRESH.includes(what));

// Through a tunnel the key of the machine is not yet its owner: the code says who is there. What somebody else opened goes on
// with the code of a person who administers; what the key itself opened, with the code of anybody who has the right.
// `by`: who opened it, as the instance that holds it says; null, nobody it can name; undefined, no session is concerned.
// `me`: what that instance calls the hub whose key this is; null when it is the key of the instance itself, whose terminal
// names nobody.
export const codeRight = (caller, what, by, me = null) => {
  if (caller.kind !== 'owner' || by === undefined) return rightFor(what);
  return (by === null ? me === null : by.owner === true && by.hub === me) ? rightFor(what) : 'admin';
};

export const nameOfCaller = (caller) => caller.person ?? 'owner';
// What a body names is used as a key and written to disk: a list of one word reads as that word, and is not one.
export const isKind = (v) => typeof v === 'string' && (v === 'software' || Object.hasOwn(KIND_WORDS, v));
// `hub` is null at this instance's own page: no name given to a hub, or to this instance later, is ever that.
export const byOf = (caller) => ({ ...(caller.person ? { person: caller.person } : { owner: true }), hub: caller.hub ?? null });
// Before that, the instance wrote its own name there. What came through a link is marked by `openRequest` since.
export const openedBy = ({ by, link } = {}, self) => (!isMap(by) ? null : !link && by.hub === self ? { ...by, hub: null } : by);
// A person with the same name behind another hub is somebody else.
export const isTheirs = (caller, by) => {
  if (caller.kind === 'owner') return true;
  const mine = byOf(caller);
  return isMap(by) && by.hub === mine.hub && (mine.owner ? by.owner === true : by.person === mine.person);
};
export const names = (projects, repo) => projects === null || projects.some((p) => same(p, repo));

export const WHOLE = 'a pause stops the whole machine, and this link names only some of its repositories: invite this hub again there, with --projects all';
// → null when it is allowed, or { code, words }. `repo`: what the address is about; `theirs`: whether they opened the session;
// `write`: dashboard.write of the instance. 'papers' is their list, 'paper' one of them.
const REMEDY = { owner: () => '', person: (c, r) => `: the owner adds "${r}" to remote.people.${c.person}.may in peer.yaml`, link: (c, r) => `: "peer link invite ${c.hub} --may …,${r}" on this machine gives a link that does` };
const lacks = (caller, right) => ({ code: 403, words: `${caller.kind === 'link' ? 'this link' : 'your rights'} ${caller.kind === 'link' ? 'does' : 'do'} not allow this (${right})${REMEDY[caller.kind](caller, right)}` });
export const refusal = (caller, what, { repo, theirs = true, write = true } = {}) => {
  const may = (r) => caller.may.includes(r);
  if (caller.kind === 'link' && what === 'journal') return { code: 404, words: 'no such address' };
  if (what === 'journal') return may('admin') ? null : lacks(caller, 'admin');
  // A hub that may talk needs to know where a session would go: `bareSummary` is all it gets without "read".
  if (what === 'repos' || (what === 'summary' && caller.kind === 'link') || (what === 'sessions' && caller.kind !== 'link')) return may('talk') || may('read') ? null : lacks(caller, 'talk');
  if (repo !== undefined && !names(caller.projects, repo)) return { code: 403, words: 'this link does not name this repository: only the ones of its invitation can be asked about' };
  if (['list', 'conversation', 'sessions'].includes(what)) {
    // Sessions go through a link with `talk` alone: `read` gives the state of the machine.
    if (caller.kind === 'link' ? !may('talk') : !(may('read') || may('talk'))) return lacks(caller, 'talk');
    return what !== 'conversation' || may('read') && caller.kind !== 'link' || theirs ? null : { code: 403, words: 'this session is not one of yours' };
  }
  // What its mind decides: all of it for who sees the machine, and that of their own work for who only talks to it.
  if (what === 'mind' && !may('read')) return !may('talk') ? lacks(caller, 'read') : theirs ? null : { code: 403, words: 'this work is not one of yours' };
  if (what === 'papers') return may('read') || may('talk') || may('admin') ? null : lacks(caller, 'read');
  const notOne = { code: 403, words: 'this document is not one of yours' };
  if (what === 'paper') return !may('read') && !may('talk') && !may('admin') ? lacks(caller, 'read') : theirs || runsIt(caller) ? null : notOne;
  const right = rightFor(what);
  if (!may(right)) return lacks(caller, right);
  if (caller.kind === 'link' && caller.projects !== null && ['pause', 'resume'].includes(what)) return { code: 403, words: WHOLE };
  if (!isChange(what)) return null;
  if (!write) return { code: 403, words: 'nothing can be changed from here: on this machine, "peer config set dashboard.write true" allows it' };
  if (DOCUMENT.includes(what)) return theirs || runsIt(caller) ? null : notOne;
  return theirs ? null : { code: 403, words: 'this session is not one of yours: only who opened it, or the owner, goes on with it' };
};
// Why a conversation cannot take this change as it stands, null when it can: said before a code is asked, which serves once.
// `told`: the conversation, of this instance or of another one.
export const notNow = (what, id, { status, kind, proposal, task, goal }, { revision, issue = null } = {}) => {
  const no = (words) => ({ code: 409, words });
  if (what === 'answer') return ['accepted', 'cancelled'].includes(status) ? no(`${id} is ${status}: make another request`) : null;
  if (what === 'cancel') return kind === 'software' && task && !(goal && status === 'accepted' && !goal.over) ? no(`${id} has started: close its pull request instead`) : null;
  if (what !== 'accept') return null;
  if (!Number.isInteger(revision)) return { code: 400, words: 'give the "revision" of the proposal you have read' };
  if (issue !== null) return no(`${id} makes issue #${issue} clear: accept it with "peer go ${id}"`);
  const read = proposal?.revision === revision; if (status === 'accepted' && read) return null;
  if (status !== 'proposed') return no(`${id} has no proposal to accept yet: it is ${status}`);
  return read ? null : no(`${id} has changed: read proposal ${proposal?.revision} first`);
};
// A session is one's own, the task it is about may not be: to stop or change work under way takes the right to do so.
export const steers = (caller) => caller.may.includes('control') && (caller.kind === 'person' ? caller.may.includes('read') : true);
// So does what gives Peer a right to merge, which the words of a request may ask for (orders.mjs).
const GIVES = { waives: 'this proposal has Peer merge without one of its safeguards', merges: 'this proposal has Peer merge by itself (effort "sama")' };
export const unsteered = (what, caller, proposal) => {
  if (what !== 'accept' || steers(caller)) return null; if (proposal?.about) return lacks(caller, 'control');
  const gives = givesIn(proposal?.body); return gives ? { ...lacks(caller, 'control'), words: `${GIVES[gives]}, and ${lacks(caller, 'control').words}. Ask for it again without that` } : null;
};
export const effortProblem = (effort) => (effort === undefined || EFFORTS.includes(effort) ? null : { code: 400, words: `effort: ${EFFORTS.join(', ')}` });
export const both = (mine, others) => RIGHTS.filter((r) => mine.includes(r) && others.includes(r));

// --- what leaves, and what comes in -----------------------------------------------------------------
// One line of what a program or a model said, with nothing in it that looks like a secret.
export const oneLine = (text, most = 160) => { const l = plain(String(text ?? '')); return secretIn(l) ? '(hidden: it looks like a secret)' : l.slice(0, most); };
const webOnly = (url) => (typeof url === 'string' && /^https:\/\//.test(url) ? url : null);
// Or a pull request that this very instance keeps: its page opens it.
export const pullOnly = (url) => (typeof url === 'string' && IS_LOCAL.test(url) ? url : webOnly(url));
const mapped = (v, word) => {
  const go = (x, key) => (typeof x === 'string' ? word(x, key) : Array.isArray(x) ? x.map((y) => go(y, key)) : isMap(x) ? Object.fromEntries(Object.entries(x).flatMap(([k, y]) => { const said = go(y, k); return said === undefined ? [] : [[k, said]]; })) : x);
  return go(v);
};
// What another machine sent: hidden characters show, and an address is a web address or nothing.
export const received = (v) => mapped(shown(v), (text, key) => (key === 'url' ? webOnly(text) : text));
// What the owner of the machine named, or Peer did: a long name is not a secret.
const NAMED = ['name', 'project', 'repo', 'id', 'instance', 'status', 'kind', 'hub'];
const PLACES = ['folder', 'file'];
export const leaving = (v, { places = [] } = {}) => mapped(v, (text, key) => {
  if (PLACES.includes(key)) return undefined;
  if (NAMED.includes(key)) return shown(text);
  const { text: said, held } = outgoing(text, { places });
  return key === 'url' && (held || !webOnly(said)) ? null : said;
});
// Nobody agrees to a text with a hole in it.
export const hasHole = ({ title = '', body = '' }, { places = [] } = {}) => outgoing(`${title}\n${body}`, { places }).held;

// What a link shows of a machine: its own projects. That the machine is busy with something else is said, and not with what.
const wordsOf = (text) => new Set(String(text).split(/[^\p{L}\p{N}_-]+/u));
export const speaksOf = (text, others) => { const words = wordsOf(text); return others.some((n) => words.has(n)); };
export const viewFor = (view, projects) => {
  if (projects === null) return view;
  const kept = view.projects.filter((p) => names(projects, p.repo)); const mine = new Set(kept.map((p) => p.name)); const others = view.projects.filter((p) => !mine.has(p.name)).map((p) => p.name);
  const blank = (n) => ({ ...Object.fromEntries(Object.keys(n).map((k) => [k, null])), title: 'work that this link does not name', stages: [], doing: '', last: '' });
  return {
    ...view, projects: kept,
    now: view.now.map((n) => (n.project === null || mine.has(n.project) ? n : blank(n))),
    held: view.held.map((h) => (speaksOf(`${h.text} ${h.remedy}`, others) ? { ...h, text: 'something about a project that this link does not name', remedy: 'look at it on the machine' } : h)),
    // What names no project is about the machine itself.
    waiting: view.waiting.filter((w) => (w.project ? mine.has(w.project) : !speaksOf(w.text, others))),
    ...(view.journal ? { journal: view.journal.filter((j) => mine.has(j.project)) } : {}),
  };
};

// --- a session --------------------------------------------------------------------------------------
// Whose turn it is: `yours`, the person's; `peer`, it answers; `work`, it is being made or waits for its place; `over`.
export const turnOf = ({ status, kind, task, production, deliver }, { later = false } = {}) => {
  if (status === 'cancelled') return 'over';
  if (status === 'thinking') return 'peer';
  if (status !== 'accepted') return 'yours';
  // A film or a track that was asked for in the repository goes on as a task.
  if (kind !== 'software' && !(production?.step === 'approved' && deliver)) return !production ? 'work' : production.step === 'approved' ? 'over' : production.stopped || ['changed', 'finished'].includes(production.step) ? 'yours' : 'work';
  if (task?.stopped) return 'yours';
  if (task?.stage === 'closed') return 'over';
  // An open pull request waits for a person, unless Peer merges it by itself.
  return task?.stage === 'open' && !later ? 'yours' : 'work';
};
// `said`: what `told` of src/interfaces/api.mjs gives. `opened`: when, in ms. `ahead` is filled once all of them are known.
export const sessionOf = (said, { instance, repo, stages = [], later = false, issue = null }) => {
  const { id, project, kind, status, proposal, events, task, production } = said;
  const opened = Date.parse(events.find((e) => e.type === 'opened')?.at ?? '');
  return {
    instance, project, repo, id, kind, status, title: oneLine(proposal?.title ?? events.find((e) => e.type === 'said')?.text), by: said.by ?? null, at: Number.isFinite(opened) ? opened : null,
    turn: turnOf(said, { later }),
    task: task ? { stage: task.stage ?? null, stages, url: pullOnly(task.url), stopped: task.stopped ? oneLine(String(task.stopped).split('\n')[0]) || 'stopped' : null, further: Boolean(task.stopped && task.further), asks: Boolean(task.stopped && task.asks) } : null,
    issue, production: production ? { step: production.step, stopped: production.stopped ? oneLine(String(production.stopped).split('\n')[0]) || 'stopped' : null } : null,
    ahead: said.piece?.waits.length ?? 0, count: events.length,
  };
};
// The accepted ones, opened earlier, that nobody has started yet. What has started, or is over, waits behind nobody.
const unstarted = (s) => s.kind === 'software' && s.status === 'accepted' && s.task === null;
// A piece of a goal waits for those it needs at least, and behind what was asked for in one piece, which it never holds back.
export const withAhead = (sessions, isPiece = () => false) => {
  const waiting = sessions.filter(unstarted); const before = (w, s) => w !== s && (isPiece(w) === isPiece(s) ? w.at < s.at : isPiece(s));
  return sessions.map((s) => (s.turn === 'over' || s.task || s.production ? s : { ...s, ahead: Math.max(s.ahead, waiting.filter((w) => before(w, s)).length) }));
};

// --- an instance ------------------------------------------------------------------------------------
const loopOf = ({ loop, paused, now }) => (loop !== 'running' ? 'off' : paused ? 'paused' : now.length > 0 ? 'working' : 'idle');
// `view`: what /state.json shows; `projects`: [{ name, repo, enabled, parts }]; `sessions`: those of this instance.
export const summaryOf = ({ name, self = true, view, sessions, projects, os, version, role = null, write, may, link = null }) => ({
  name, self, at: view.at, link, os, version, role, write, may,
  machine: view.machine ? { tier: view.machine.tier, memory: view.machine.memory, sandbox: view.machine.sandbox ?? null } : null,
  loop: loopOf(view), paused: view.paused,
  now: view.now.map(({ project, name: id, title, stage, stages, stageSince }) => ({ project, name: id, title, stage, stages, stageSince })),
  held: view.held.map(({ text, remedy, since }) => ({ text, remedy, since })),
  waiting: view.waiting.filter((w) => !w.quiet).length, stopped: view.projects.flatMap((p) => p.tasks).filter((t) => t.stopped).length,
  sessions: { yours: sessions.filter((s) => s.turn === 'yours').length, thinking: sessions.filter((s) => s.turn === 'peer').length, accepted: sessions.filter((s) => s.turn === 'work').length },
  projects,
});
// Without `read`: what placing a session needs, and nothing of what the machine does, why it is paused or what holds it back.
export const bareSummary = (s) => ({ ...s, machine: null, paused: s.paused !== false, now: [], held: [], stopped: 0 });
// One that does not answer keeps its name and its link: what it said before would mislead.
export const silent = ({ name, link, os = null, role = null }) => ({
  name, self: false, at: null, link, os, version: null, role, write: false, may: [], machine: null, loop: null, paused: false, now: [], held: [], waiting: 0, stopped: 0,
  sessions: { yours: 0, thinking: 0, accepted: 0 }, projects: [],
});
export const unlinked = ({ fleet }, known) => (fleet ? Object.entries(fleet.machines).filter(([n]) => n !== fleet.name && !known.includes(n)).map(([name, m]) => silent({ name, os: m.os ?? null, role: m.role ?? null, link: { state: 'none', seen: null, ms: null, error: null, may: [] } })) : []);

// --- the repositories of the fleet ------------------------------------------------------------------
// `all`: [{ name, repos }], where `repos` is what each instance says of itself.
export const reposOf = (all) => {
  const found = [];
  for (const { name, repos } of all) {
    for (const { repo, instances } of repos) {
      let one = found.find((r) => same(r.repo, repo));
      if (!one) { one = { repo, instances: [] }; found.push(one); }
      one.instances.push(...instances.map((i) => ({ ...i, name })));
    }
  }
  return found.sort((a, b) => (a.repo.toLowerCase() < b.repo.toLowerCase() ? -1 : 1));
};

// --- where a new session goes -----------------------------------------------------------------------
const SILENT = {
  none: 'is not linked to this one', late: 'has not answered in time', unreachable: 'cannot be reached', refused: 'refused the question',
  unknown: 'does not know this link, or is not Peer', clock: 'has a clock that is too far from this one',
};
const missingOf = ({ summary, repos }, { repo, kind, part }) => {
  const { link, may, role, write, projects } = summary;
  if (link && link.state !== 'ok') return { missing: [SILENT[link.state]] };
  const all = projects.filter((p) => same(p.repo, repo)); const on = all.filter((p) => p.enabled);
  const places = (repos.find((r) => same(r.repo, repo))?.instances ?? []).filter((i) => on.some((p) => p.name === i.project));
  const able = places.filter((p) => p.kinds.includes(kind)); const place = able.find((p) => part === undefined || p.parts.includes(part));
  const missing = [
    ...(may.includes('talk') ? [] : ['may not be asked by you: the right "talk" is missing there']),
    ...(all.length === 0 ? ['does not work on it, or its link does not name it'] : on.length === 0 ? ['has it disabled'] : []),
    ...(role === null || role === 'writer' ? [] : [`takes no task: its role is ${role}`]),
    ...(write ? [] : ['allows no change from the console: "peer config set dashboard.write true" there']),
    ...(on.length > 0 && able.length === 0 ? [`cannot make ${kind === 'software' ? 'software for it' : `a ${KIND_WORDS[kind] ?? kind}`}`] : []),
    ...(able.length > 0 && !place ? [`has no part "${part}" in it`] : []),
  ];
  return { missing, place };
};
const LOOP = { paused: 'it is paused: the work starts once somebody resumes it', off: 'its loop is off: the work starts after "peer start" there' };
const runs = ({ summary }) => (['working', 'idle'].includes(summary.loop) ? 0 : 1);
const holds = ({ summary }) => (summary.held.length > 0 ? 1 : 0);
const queue = ({ summary: { sessions, waiting } }) => sessions.thinking + sessions.accepted + waiting;
// In this order, each with what a person is told when it decides between the first two.
const TIES = [
  [runs, (a, b) => `its loop runs, and that of ${b.summary.name} is ${b.summary.loop === 'paused' ? 'paused' : 'off'}`],
  [holds, (a, b) => `nothing holds it back, and ${b.summary.name} waits: ${b.summary.held[0].text}`],
  [queue, (a, b) => `it has less waiting than ${b.summary.name} (${queue(a)} against ${queue(b)})`],
  [({ summary }) => (summary.self ? 0 : 1), (a, b) => `it is the one you are on, and ${b.summary.name} is no freer`],
  [({ summary }) => summary.name, (a, b) => `it is as free as ${b.summary.name}, and comes first by name`],
];
// `instances`: [{ summary, repos }], `repos` being what the instance says it can be asked about. `only`: the person chose.
// → { name, project, why } or { missing: [{ name, why }] }: what each one lacks.
export const placeFor = (instances, { repo, kind = 'software', part, only }) => {
  const seen = instances.filter((i) => only === undefined || i.summary.name === only).map((i) => ({ ...i, ...missingOf(i, { repo, kind, part }) }));
  const good = seen.filter((i) => i.missing.length === 0)
    .sort((a, b) => TIES.reduce((d, [rank]) => { if (d !== 0) return d; const [x, y] = [rank(a), rank(b)]; return x === y ? 0 : x < y ? -1 : 1; }, 0));
  if (good.length === 0) return { missing: seen.map((i) => ({ name: i.summary.name, why: and(i.missing) })) };
  const [first, second] = good; const { name, loop, held } = first.summary;
  const reason = only !== undefined ? 'you chose it' : !second ? (instances.length === 1 ? 'it is the only instance' : 'it is the only one that can take it now') : TIES.find(([rank]) => rank(first) !== rank(second))?.[1](first, second) ?? 'it comes first';
  const slow = LOOP[loop] ?? (held.length > 0 ? `it waits for now: ${held[0].text}` : null);
  return { name, project: first.place.project, why: [reason, slow].filter(Boolean).join('; ') };
};
export const nowhere = (repo, missing) => `no instance can take work for ${repo}: ${missing.map((m) => `${m.name} ${m.why}`).join('; ') || 'there is none'}`;
