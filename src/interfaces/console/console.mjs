// THE CONSOLE: one instance or a fleet, behind the addresses of roadmap/23-console.md, point 4.
//
// src/interfaces/console/dashboard.mjs finds who is calling and hands the request over. What comes back is what src/interfaces/console/console-shapes.mjs
// says. Rules without input or output live in src/interfaces/console/console-rules.mjs.

import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { bodyOf, Refused, refuse, route, told } from '../api.mjs';
import { HOME, machine, policyFor, Stop } from '../../config.mjs';
import { mapOf, standingOf, titleOf, wayOf } from './console-graph.mjs';
import { journal, note } from './console-journal.mjs';
import { canForget, forgetHere, memoryOf, mindOf, withoutMachines } from './console-mind.mjs';
import { modelsOf } from './console-models.mjs';
import { teamNow } from './console-team.mjs';
import { asked, asksCode, bareSummary, both, byOf, codeRight, effortProblem, hasHole, isChange, isKind, isTheirs, leaving, nameOfCaller, names, notNow, nowhere, openedBy, placeFor, received, refusal, reposOf, rightFor, RIGHTS, sessionOf, rightsHere, silent, speaksOf, steers, summaryOf, TO_TASK, unlinked, unsteered, viewFor, WHOLE, withAhead } from './console-rules.mjs';
import { notePause, pauseProblem } from './console-pause.mjs';
import { fits } from './console-shapes.mjs';
import { machineWith } from '../machine/machine.mjs';
import { waiting, waitOf, waits as ofServer } from './console-waits.mjs';
import { me } from '../../fleet.mjs';
import { APP, P, readTask, say, sleep, useProject } from '../../host.mjs';
import { ask, followed, linksRoute, selfName } from '../links/links.mjs';
import { mayGive, papersRoute, veiled } from './console-papers.mjs';
import { projectsHere as projectsOnPage, projectsRoute } from './console-projects.mjs';
import { peopleRoute } from './people.mjs';
import * as asks from '../../asks.mjs';
import * as papers from '../../papers.mjs';
import * as files from '../../files.mjs';
import { giving } from '../../given.mjs';
import * as made from '../../made.mjs';
import { OS } from '../../platform.mjs';
import { which } from '../../platform/common.mjs';
import { routed } from '../../route.mjs';
import { KIND_WORDS, partFor, rowOf, shown } from '../../rules.mjs';
import { openRequest, requests, standIn, wake, worded } from '../../requests.mjs';
import { plain } from '../../status.mjs';
import { canTell, tell } from '../../mind/said.mjs';
import { canHold, canSendBack, holdTask, sendBack } from '../../steer.mjs';

const VERSION = JSON.parse(readFileSync(join(APP, 'package.json'), 'utf8')).version;
const no = (r) => (r ? refuse(r.code, r.words) : undefined);

// --- what this instance says of itself --------------------------------------------------------------
const projectsHere = () => Object.entries(machine().projects).map(([name, p]) => ({ name, repo: p.repo, enabled: p.enabled !== false, parts: (p.parts ?? []).map((x) => x.part) }));
// A generator is only a line of peer.yaml until its program is there: without it, a film would be accepted and never made.
const present = (run) => {
  const [, folder, rest] = /^(?:cd (\S+) && )?([\s\S]*)$/.exec(run.trim()); const home = (p) => p.replace(/^~(?=\/|$)/, homedir());
  const program = home(rest.split(/\s+/).find((w) => !/^\w+=/.test(w)) ?? '');
  if (folder && !existsSync(home(folder))) return false;
  return which(folder && /^\.{0,2}[^/]*\//.test(program) && !program.startsWith('/') ? join(home(folder), program) : program) !== null;
};
const kindsOf = (project) => {
  const { models, use } = policyFor(project); const makes = { film: 'video', music: 'music' };
  return ['software', ...Object.keys(KIND_WORDS).filter((k) => { const m = models[use[makes[k]]]; return m?.kind === makes[k] && (!m.run || present(m.run)); })];
};
export const openable = (project, part, kind) => {
  if (kind !== undefined && !isKind(kind)) refuse(409, `kind: ${Object.keys(KIND_WORDS).join(' or ')}, or nothing for software`);
  const { parts } = policyFor(project); if (part !== undefined && !parts.some((p) => p.part === part)) refuse(409, `part: ${parts.map((p) => p.part).join(' or ') || `${project} has none`}`);
};
const reposHere = (name, projects) => ({ repos: projects.filter((p) => p.enabled).map((p) => ({ repo: p.repo, instances: [{ name, project: p.name, parts: p.parts, kinds: kindsOf(p.name) }] })) });
// Who opened a session of this instance: whoever spends a code for one asks it. → undefined when there is none.
export const openerOf = (project, id, self = selfName()) => { const r = requests(project).find((x) => x.number === id); return r && openedBy(r.events.find((e) => e.type === 'opened'), self); };
// A request as this instance tells it, called `self` when it is asked.
const telling = (self) => (r, stand) => ({ ...told(r, stand), by: openedBy(r.events.find((e) => e.type === 'opened'), self) });
// One that is wrong on disk is left out, and said once on this machine: it would make the whole answer unreadable for a hub.
const odd = new Set();
const oneSession = (name, id, make) => {
  let wrong; try { const s = make(); [wrong] = fits('session', s); if (!wrong) return [s]; } catch (e) { wrong = e.message; }
  const key = `${name}/${id}`; if (!odd.has(key)) { odd.add(key); say(`${id} of ${name} cannot be shown by the page: ${plain(String(wrong)).slice(0, 200)}`); }
  return [];
};
const rowNow = (flow, task) => rowOf(partFor(routed(flow, task.route), task.work), task);
// Its own steps, those that its plan chose, are not in what the page is told of a task.
const taskOf = (project, number) => { try { return JSON.parse(readFileSync(join(HOME, 'projects', project, 'state', String(number), 'task.json'), 'utf8')); } catch { return {}; } };
export const sessionsHere = (instance, view, projects) => { const pieces = new WeakSet(); return withAhead(projects.flatMap(({ name, repo }) => {
  const tasks = view.projects.find((p) => p.name === name)?.tasks ?? []; const flows = new Map();
  const stagesOf = (part) => { if (!flows.has(part)) flows.set(part, policyFor(name, part).flow); return flows.get(part); };
  const all = requests(name); const stand = standIn(name, all);
  return all.flatMap((r) => { const mine = tasks.find((t) => t.number === r.number); const stages = r.proposal?.goal ? [] : rowNow(stagesOf(r.part), mine ? taskOf(name, r.number) : {}); const [s] = oneSession(name, r.number, () => sessionOf(telling(instance)(r, stand), { instance, repo, stages, later: Boolean(mine?.later), issue: r.issue ?? null })); if (s && r.of) pieces.add(s); return s ? [s] : []; });
}), (s) => pieces.has(s)); };

const onPage = projectsOnPage();
const MINUTE = 60_000;
let checked = null;
const checkUp = async (clock) => {
  if (!checked || clock() - checked.at >= MINUTE || clock() < checked.at) {
    const mine = { at: clock(), lines: import('../../setup.mjs').then((m) => m.quickCheck()) };
    checked = mine; mine.lines.catch(() => { if (checked === mine) checked = null; });
  }
  const { at, lines } = checked;
  return { at, lines: await lines };
};

// --- the instances this one follows -----------------------------------------------------------------
// Each is asked on its own, once for all the pages open. One that fails is asked less and less often, and what a page waits
// for is never longer than `patience`: the answer goes on arriving, for the next look.
const RESTS = [5, 10, 30, 60].map((s) => s * 1000); const GOOD = 30_000;
const STATES = ['ok', 'late', 'unreachable', 'refused', 'unknown', 'clock'];
const SAID = {
  late: 'did not answer in time', unreachable: 'cannot be reached', refused: 'refused', unknown: 'does not know this link, or what answers there is not Peer',
  clock: 'has a clock that is too far from this one: set both to the same time',
};
// One session that cannot be read is left out. When none can, it is the instance: another version, or not Peer.
const readable = (body) => { if (!Array.isArray(body?.sessions)) return body; const good = body.sessions.map((s) => (s?.task ? { ...s, task: { asks: false, ...s.task } } : s)).filter((s) => fits('session', s).length === 0); return good.length > 0 ? { ...body, sessions: good } : body; };
const within = (work, ms) => { let timer; return Promise.race([work, new Promise((r) => { timer = setTimeout(r, ms); })]).finally(() => clearTimeout(timer)); };
const watching = (ask, patience) => {
  const all = new Map();
  const of = (link) => {
    const id = JSON.stringify([link.address, link.fingerprint, link.since]); const known = all.get(link.name);
    if (known?.id === id) return known;
    // Linked again: nothing of the former link is believed.
    const fresh = { id, state: null, seen: null, ms: null, error: null, misses: 0, next: 0, turn: 0, said: new Map(), asking: new Map() };
    all.set(link.name, fresh); return fresh;
  };
  const failed = (e, state, error, at) => { e.state = STATES.includes(state) ? state : 'unknown'; e.error = String(error ?? SAID[e.state]).slice(0, 300); if (at >= e.next) { e.next = at + RESTS[Math.min(e.misses, RESTS.length - 1)]; e.misses += 1; } };
  const question = async (link, e, key, { path, shape, person, clock }) => {
    const { turn } = e;
    try {
      const a = await ask(link.name, { path, person }); const at = clock();
      // A refusal that is proven has its status: it is about this question, and the instance is there.
      const there = a.state === 'ok' || (a.state === 'refused' && a.status);
      if (!there) { e.said.clear(); return failed(e, a.state, a.error, at); }
      if (a.status !== 200) { e.said.delete(key); return shape === 'summary' ? failed(e, 'refused', a.body?.error, at) : undefined; }
      const body = shape === 'sessions' ? readable(received(a.body)) : received(a.body); const wrong = fits(shape, body);
      if (wrong.length > 0) { e.said.delete(key); return failed(e, 'unknown', `its answer is not one this Peer reads: ${wrong[0]}`, at); }
      // Asked before a change, answered after it: it would show what was there before.
      if (e.turn === turn) e.said.set(key, { at, body });
      Object.assign(e, { state: 'ok', error: null, seen: at, ms: typeof a.ms === 'number' ? a.ms : null, misses: 0, next: 0 });
    } catch (err) { failed(e, 'unreachable', err.message, clock()); }
    return undefined;
  };
  // → what it says, or null when nothing recent is known.
  const read = async (link, path, shape, { person = null, clock }) => {
    const e = of(link); const key = JSON.stringify([path, person]); const recent = (ms) => { const s = e.said.get(key); return s && clock() - s.at < ms ? s.body : null; };
    if (recent(1000)) return recent(1000);
    if (clock() < e.next) return null;
    const { turn, asking } = e;
    if (!asking.has(key)) asking.set(key, question(link, e, key, { path, shape, person, clock }).finally(() => asking.delete(key)));
    await within(asking.get(key), patience);
    return e.turn === turn ? recent(GOOD) : read(link, path, shape, { person, clock });
  };
  const health = (link) => { const e = of(link); return { state: e.state ?? 'late', seen: e.seen, ms: e.ms, error: e.state === null ? 'it has not answered yet' : e.error, may: RIGHTS.filter((r) => link.may.includes(r)) }; };
  // What was changed there is asked again at the next look.
  return { read, health, forget: (link) => { const e = of(link); e.turn += 1; e.said.clear(); e.asking = new Map(); } };
};

// A wait on a followed instance is made of short ones, in seconds.
const SLICE = 5;
// What is read of a whole instance, as its own page shows it, and how a wrong answer is called.
const WHOLE_READ = ['state', 'doctor', 'map', 'way', 'standing', 'memory', 'models', 'team'];
const NAMED = { doctor: 'a check-up', standing: 'the state of a project', mind: 'what a mind decided', memory: 'a memory', models: 'a list of models', team: 'a list of neighbours' };
const DONE = { open: 'opened', answer: 'answered', accept: 'accepted', cancel: 'gave up', pause: 'paused', resume: 'resumed', retry: 'retried', back: 'sent back', hold: 'stopped', tell: 'told the mind of', forget: 'forgot fact' };
const ABOUT = [...TO_TASK, 'forget']; // what is done inside one project
const inWords = ({ what, id, number, to }, where) => [DONE[what], id ?? (/^\d/.test(number) && what !== 'forget' ? `#${number}` : number), to && `to ${to}`, where && `in ${where}`].filter(Boolean).join(' ');
const enc = encodeURIComponent; const NUMBER = /^r?[1-9]\d{0,8}$/;

// What a test gives in place of the links: `ask` and `followed` as in src/interfaces/links/links.mjs, `self` → this instance's name.
export const consoleWith = ({ links = (...a) => linksRoute(...a), people = (...a) => peopleRoute(...a), ask: question = (...a) => ask(...a), followed: following = () => followed(), self = () => selfName(), patience = 2000, waits = waiting(), team = teamNow } = {}) => {
  const watch = watching(question, patience);
  const writes = ({ settings }) => Boolean(settings().write);
  const codes = (caller, ground) => writes(ground) && asksCode(caller, 'accept');
  // Asked last, once everything else is known to be right: a code serves once.
  // `by` and `me` as in `codeRight`: a change to a session never goes without who opened it.
  const permit = (caller, what, by, me) => {
    const person = asksCode(caller, what) ? caller.code(codeRight(caller, what, by, me)) : null;
    // Questions and answers are counted together: asking is what costs the model its time.
    caller.spend?.(['open', 'answer', 'ask'].includes(what) ? 'talk' : what);
    return (instance, words) => note({ who: person ?? nameOfCaller(caller), hub: caller.hub, what: words, instance });
  };

  const summarised = (caller, ground, { view, sessions, projects }) => summaryOf({ name: self(), view, sessions, projects, os: OS, version: VERSION, role: me(machine())?.role ?? null, write: writes(ground), may: rightsHere(caller.may, ground.settings()) });
  const summaryHere = async (caller, ground) => { const view = await ground.look(); const projects = projectsHere(); return summarised(caller, ground, { view, projects, sessions: sessionsHere(self(), view, projects) }); };

  // Every document of this instance, and the sessions it was given to.
  const library = () => ({ papers, files, made, asks, projects: () => machine().projects, instance: self(), sessions: (project) => requests(project).map((r) => ({ id: r.number, by: openedBy(r.events.find((e) => e.type === 'opened'), self()), given: r.given.map((g) => g.id) })) });
  const givable = (caller, project, given) => { mayGive(caller, project, given, library()); giving(project, given); };

  // --- this instance, for whoever asks: → [status, body] ---
  const conversationHere = async (request, url, caller, ground, act) => {
    const { project, id, what } = act; const all = machine().projects;
    // A link is not told which other projects exist.
    if (!Object.hasOwn(all, project)) refuse(caller.kind === 'link' && caller.projects !== null ? 403 : 404, `no project "${project}" here for you`);
    const { repo } = all[project]; const at = { repo, write: writes(ground) }; const known = self();
    no(refusal(caller, what, at));
    const onlyMine = caller.kind === 'person' ? isChange(what) || !caller.may.includes('read') : url.searchParams.get('mine') === '1';
    const theirs = (by) => !onlyMine || isTheirs(caller, by);
    let open = null;
    const answer = (search = '') => route(request, new URL(`/requests/${enc(project)}${id === undefined ? '' : `/${enc(id)}`}${{ answer: '/messages', accept: '/accept', cancel: '/cancel' }[what] ?? ''}${search}`, 'http://localhost'), ground.gone, byOf(caller), telling(known), { apart: !steers(caller) || (caller.kind === 'link' && Boolean(caller.person)) });
    if (what === 'list') { const [status, body] = await answer(); return [status, { requests: body.requests.filter((r) => theirs(r.by)) }]; }
    if (id !== undefined) {
      const r = requests(project).find((x) => x.number === id);
      // Who sees only their own is not told whether there is another one.
      const own = caller.kind === 'link' ? onlyMine : caller.kind === 'person' && !caller.may.includes('read');
      if (!r && !own) refuse(404, `no request "${id}"`);
      no(refusal(caller, what, { ...at, theirs: r !== undefined && theirs(openedBy(r.events.find((e) => e.type === 'opened'), known)) }));
      open = { ...telling(known)(r), issue: r.issue ?? null };
      if (what === 'accept' && caller.kind === 'link' && r.proposal && hasHole(r.proposal, { places: [HOME] })) refuse(409, 'part of this proposal was held back and did not leave its machine: accept it there');
    }
    if (what === 'conversation') { const { after, wait } = waitOf(url); const [status, body] = await waits(caller, wait, () => answer(`?after=${after}&wait=${wait}`)); return [status, veiled(caller, project, body, library())]; }
    const { text, part, kind, revision, given, effort } = await bodyOf(request);
    if (open) { no(notNow(what, id, open, { revision, issue: open.issue })); no(unsteered(what, caller, open.proposal)); }
    if (['open', 'answer'].includes(what)) { worded(text); givable(caller, project, given); }
    if (what === 'open') { openable(project, part, kind); no(effortProblem(effort)); }
    const noted = permit(caller, what, open?.by); const [status, body] = await answer(); ground.look.forget?.();
    noted(known, inWords({ what, id: body.id }, repo));
    return [status, body];
  };
  const changeHere = async (request, caller, ground, { what, project, number }) => {
    const own = machine().projects; const one = ABOUT.includes(what); const found = !one || Object.hasOwn(own, project); const link = caller.kind === 'link' && caller.projects !== null;
    if (!found) refuse(link ? 403 : 404, `no project "${project}" here for you`);
    no(refusal(caller, what, { write: writes(ground), ...(one ? { repo: own[project].repo } : {}) }));
    if (TO_TASK.includes(what) && !NUMBER.test(number)) refuse(404, `no task "${number}"`);
    const { why, to, words, effort } = await bodyOf(request); const loop = await import('../../loop.mjs');
    if (caller.kind === 'link' && !one) no(pauseProblem(caller.hub, what));
    if (what === 'retry') { useProject(project); const t = readTask(number); if (!t.stopped && t.stage === 'ready' && !t.branch) refuse(409, `Peer does not know #${number}, or has not started it: there is nothing to try again`); no(effortProblem(effort)); }
    if (what === 'back') { useProject(project); canSendBack(number, to, words); }
    if (what === 'hold') { useProject(project); canHold(number); }
    if (what === 'tell') { useProject(project); canTell(number, words); }
    if (what === 'forget') canForget(project, number);
    const noted = permit(caller, what, TO_TASK.includes(what) ? openerOf(project, number, self()) : undefined);
    if (what === 'pause') { loop.pause(typeof why === 'string' ? plain(why).slice(0, 200) : ''); if (caller.kind === 'link') notePause(caller.hub); }
    else if (what === 'resume') loop.resume(); else if (what === 'back') sendBack(number, to, words); else if (what === 'hold') holdTask(number, words); else if (what === 'tell') tell(number, words, nameOfCaller(caller)); else if (what === 'forget') forgetHere(project, number); else { loop.retry(number, { effort }); wake(); }
    ground.look.forget?.();
    noted(self(), inWords({ what, number, to }, one ? own[project].repo : null));
    return [200, { done: true }];
  };
  const graphHere = (caller, { what, project, number }) => {
    const all = machine().projects; no(refusal(caller, what));
    if (!Object.hasOwn(all, project)) refuse(caller.kind === 'link' && caller.projects !== null ? 403 : 404, `no project "${project}" here for you`);
    no(refusal(caller, what, { repo: all[project].repo }));
    if (what === 'standing') return standingOf(project, all[project].repo);
    return what === 'map' ? mapOf(project) : (NUMBER.test(number) && wayOf(project, number)) || refuse(404, `no task "${number}"`);
  };
  // What its mind decides. Who only talks reads that of their own sessions, without what it cost.
  const mindHere = (url, caller, { project, number }) => {
    const all = machine().projects; const whole = caller.kind === 'link' ? caller.may.includes('read') && url.searchParams.get('mine') !== '1' : caller.may.includes('read');
    if (!Object.hasOwn(all, project)) refuse(caller.kind === 'link' && caller.projects !== null ? 403 : 404, `no project "${project}" here for you`);
    const by = NUMBER.test(number) ? openerOf(project, number, self()) ?? null : null; const theirs = by !== null && isTheirs(caller, by);
    no(refusal(caller, 'mind', { repo: all[project].repo, theirs })); if (!whole && !theirs) refuse(403, 'this work is not one of yours');
    const found = (NUMBER.test(number) && mindOf(project, number, by)) || refuse(404, `no task "${number}"`); return whole ? found : withoutMachines(found);
  };
  // What the machine works with, and with whom: a link reads the part of its own repositories.
  const runHere = (caller, ground, what, { project }) => {
    const all = machine().projects; no(refusal(caller, what));
    if (what === 'memory') {
      if (!Object.hasOwn(all, project)) refuse(caller.kind === 'link' && caller.projects !== null ? 403 : 404, `no project "${project}" here for you`);
      no(refusal(caller, what, { repo: all[project].repo })); return memoryOf(project, all[project].repo);
    }
    const projects = projectsHere().filter((p) => names(caller.projects, p.repo)); const whole = caller.projects === null;
    return what === 'team' ? team({ projects, all: whole, clock: ground.clock }) : modelsOf({ projects, whole, clock: ground.clock, titleOf: (name, number) => { try { useProject(name); return titleOf(number); } catch { return ''; } } });
  };
  const readHere = async (url, caller, ground, what) => {
    no(refusal(caller, what));
    const name = self(); const write = writes(ground); const projects = projectsHere().filter((p) => names(caller.projects, p.repo));
    if (what === 'repos') return reposHere(name, projects);
    if (what === 'doctor') {
      const { at, lines } = await checkUp(ground.clock); const others = projectsHere().filter((p) => !names(caller.projects, p.repo)).map((p) => p.name);
      return { at, lines: lines.filter((l) => !speaksOf(l.text, others)) };
    }
    const whole = await ground.look();
    if (what === 'state') return { ...viewFor(whole, caller.projects), write, code: codes(caller, ground) };
    const sessions = sessionsHere(name, whole, projectsHere()).filter((s) => names(caller.projects, s.repo));
    if (what === 'summary') { const all = summarised(caller, ground, { view: viewFor(whole, caller.projects), sessions, projects }); return caller.may.includes('read') ? all : bareSummary(all); }
    const onlyMine = caller.kind === 'person' ? !caller.may.includes('read') : url.searchParams.get('mine') === '1';
    return { at: ground.clock(), sessions: sessions.filter((s) => !onlyMine || isTheirs(caller, s.by)), missing: [] };
  };
  const here = async (request, url, caller, ground, act) => {
    const places = { places: [HOME] }; const { what } = act;
    const reading = () => (['map', 'way', 'standing'].includes(what) ? graphHere(caller, act) : what === 'mind' ? mindHere(url, caller, act) : ['memory', 'models', 'team'].includes(what) ? runHere(caller, ground, what, act) : readHere(url, caller, ground, what));
    try {
      const [status, body] = what in DONE || ['list', 'conversation'].includes(what)
        ? await (['pause', 'resume', ...ABOUT].includes(what) ? changeHere(request, caller, ground, act) : conversationHere(request, url, caller, ground, act))
        : [200, await reading()];
      return [status, caller.kind === 'link' ? leaving(body, places) : shown(body)];
    } catch (e) {
      // The words of a refusal may name a folder too.
      if (caller.kind === 'link' && (e instanceof Refused || e instanceof Stop)) refuse(e.code ?? 409, leaving({ text: e.message }, places).text);
      throw e;
    }
  };

  // --- an instance this one follows ---
  const unfollowed = (name) => `no instance "${name}" is followed from here: the Administration place adds one`;
  const linkTo = (name) => following().find((l) => l.name === name) ?? refuse(404, unfollowed(name));
  const answered = (name, a) => {
    if (a.state !== 'ok' && !(a.state === 'refused' && a.status)) refuse(a.state === 'late' ? 504 : 502, `${name} ${SAID[a.state] ?? SAID.unknown}${a.error ? `: ${plain(String(a.error)).slice(0, 300)}` : ''}`);
    const body = received(a.body); const good = body !== null && typeof body === 'object' && !Array.isArray(body);
    // 401 is about this page's own key: said by another machine, it would make the page forget it.
    if (a.status >= 400) refuse(a.status === 401 || a.status >= 500 ? 502 : a.status, `${name}: ${good && typeof body.error === 'string' ? body.error.slice(0, 1000) : 'it refused'}`);
    return good ? [a.status, body] : refuse(502, `${name} answered something that is not Peer's`);
  };
  // A followed instance names this hub as its invitation did; the page knows it by its own name.
  const ours = (link, said) => (link.me && said?.by?.hub === link.me ? { ...said, by: { ...said.by, hub: self() } } : said);
  const FIELDS = { open: ['text', 'part', 'kind', 'effort'], answer: ['text', 'apart'], accept: ['revision'], cancel: [], pause: ['why'], resume: [], retry: ['effort'], back: ['to', 'words'], hold: ['words'], tell: ['words'], forget: [] };
  const conversationThere = async (link, caller, { path, mine, after, wait }, ground) => {
    const until = Date.now() + wait * 1000;
    // In short pieces: a page that leaves is noticed between two of them, on both machines.
    for (;;) {
      const began = Date.now(); const left = Math.min(SLICE, Math.max(0, Math.ceil((until - Date.now()) / 1000)));
      const look = (wait) => question(link.name, { path: `${path}?after=${after}&wait=${wait}${mine ? '&mine=1' : ''}`, person: caller.person, wait: 10_000 + wait * 1000 });
      let a = await look(left); const full = left > 0 && a.status === 429;
      // The places of this link are taken by others here: looked at now and then, instead of waited for there.
      if (full) a = await look(0);
      const [status, body] = answered(link.name, a);
      if (typeof body.status !== 'string' || !Array.isArray(body.events) || typeof body.count !== 'number') refuse(502, `${link.name} answered something that is not a conversation`);
      if (mine && body.by?.person !== caller.person) refuse(403, 'this session is not one of yours');
      if (body.count > after || ground.gone() || Date.now() >= until) return [status, ours(link, body)];
      // One that answers at once whatever it is asked is not asked a thousand times.
      if (full || Date.now() - began < 500) await sleep(full ? 2000 : 500);
    }
  };
  // → who opened the session, as `codeRight` wants it.
  const wouldRefuse = async (link, caller, { what, project, id, number, mine, path, revision }, known) => {
    if (known?.write === false) refuse(403, `${link.name} allows no change from the console: "peer config set dashboard.write true" there`);
    if (project !== undefined && known && !known.projects.some((p) => p.name === project)) refuse(404, `${link.name} has no project "${project}", or its link does not name it`);
    // A link for every repository says so in one word.
    if (['pause', 'resume'].includes(what) && Array.isArray(link.projects) && link.projects[0] !== 'all') refuse(403, `${link.name}: ${WHOLE}`);
    if (TO_TASK.includes(what) && caller.kind === 'owner' && !/^\d+$/.test(number)) {
      const a = await question(link.name, { path: `/own/requests/${enc(project)}/${enc(number)}` });
      return a.status === 200 ? a.body?.by ?? null : null;
    }
    if (id === undefined) return undefined;
    const [, now] = answered(link.name, await question(link.name, { path: `${path.replace(/\/(messages|accept|cancel)$/, '')}${mine ? '?mine=1' : ''}`, person: caller.person }));
    if (mine && now.by?.person !== caller.person) refuse(403, 'this session is not one of yours');
    no(notNow(what, id, now, { revision })); no(unsteered(what, caller, now.proposal));
    return now.by ?? null;
  };
  const there = async (request, url, caller, ground, link, act) => {
    const { what, project, id, number } = act; const mine = caller.kind === 'person' && (isChange(what) || !caller.may.includes('read'));
    if (['list', 'conversation'].includes(what) && !link.may.includes('talk')) refuse(403, `the link to ${link.name} does not allow its sessions (talk)`);
    if (isChange(what) && !link.may.includes(rightFor(what))) refuse(403, `the link to ${link.name} does not allow this (${rightFor(what)})`);
    if (WHOLE_READ.includes(what) && !link.may.includes('read')) refuse(403, `the link to ${link.name} does not allow this (read)`);
    if (what === 'mind' && !link.may.includes(mine ? 'talk' : 'read')) refuse(403, `the link to ${link.name} does not allow this (${mine ? 'talk' : 'read'})`);
    no(refusal({ ...caller, projects: null }, what, { write: writes(ground) }));
    const path = `/own/${{ state: 'state.json', doctor: 'doctor.json', pause: 'pause', resume: 'resume', map: `graphs/${enc(project ?? '')}`, standing: `standing/${enc(project ?? '')}`, way: `graphs/${enc(project ?? '')}/${enc(number ?? '')}`, models: 'models.json', team: 'team.json', memory: `memory/${enc(project ?? '')}`, ...Object.fromEntries(['mind', ...ABOUT].map((k) => [k, `${k}/${enc(project ?? '')}/${enc(number ?? '')}`])) }[what] ?? `requests/${enc(project)}${id === undefined ? '' : `/${enc(id)}`}${{ answer: '/messages', accept: '/accept', cancel: '/cancel' }[what] ?? ''}`}`;
    const { person } = caller;
    if (what === 'conversation') { const { after, wait } = waitOf(url); return waits(caller, wait, () => conversationThere(link, caller, { path, mine, after, wait }, ground)); }
    if (!isChange(what)) {
      const [status, body] = answered(link.name, await question(link.name, { path: `${path}${mine && ['list', 'mind'].includes(what) ? '?mine=1' : ''}`, person }));
      if (what === 'state') return [status, { ...body, write: body.write === true && writes(ground), code: codes(caller, ground) }];
      if (WHOLE_READ.includes(what) || what === 'mind') {
        if (fits(what, body).length > 0) refuse(502, `${link.name} answered something that is not ${NAMED[what] ?? 'a graph'}: the two may have different versions`);
        if (what === 'mind' && mine && body.by?.person !== person) refuse(403, 'this work is not one of yours');
        return [status, what !== 'mind' ? body : ours(link, mine ? withoutMachines(body) : body)];
      }
      return [status, { requests: (Array.isArray(body.requests) ? body.requests : []).filter((r) => !mine || r?.by?.person === person).map((r) => ours(link, r)) }];
    }
    const given = await bodyOf(request); const body = Object.fromEntries(FIELDS[what].filter((k) => given[k] !== undefined).map((k) => [k, given[k]]));
    if (['open', 'answer'].includes(what)) worded(body.text);
    if (what === 'open' && ((body.kind !== undefined && !isKind(body.kind)) || (body.part !== undefined && typeof body.part !== 'string'))) refuse(400, 'kind and part are names');
    if (what === 'open') no(effortProblem(body.effort));
    // A code serves once: what that instance would refuse, as far as it can be known from here, is said before one is asked.
    const coded = asksCode(caller, what); const known = coded || TO_TASK.includes(what) ? await watch.read(link, '/own/summary.json', 'summary', ground) : null;
    const by = coded ? await wouldRefuse(link, caller, { ...act, mine, path, revision: body.revision }, known) : undefined;
    const noted = permit(caller, what, by, link.me ?? self());
    const [status, done] = answered(link.name, await question(link.name, { method: 'POST', path: `${path}${mine && what !== 'open' ? '?mine=1' : ''}`, body, person }));
    watch.forget(link);
    noted(link.name, inWords({ what, id: id ?? (what === 'open' && typeof done.id === 'string' ? done.id : undefined), number, to: what === 'back' ? plain(String(body.to)).slice(0, 60) : undefined }, typeof done.repo === 'string' ? done.repo : known?.projects.find((p) => p.name === project)?.repo ?? project));
    return [status, ours(link, done)];
  };

  // --- all of them ---
  const summaryThere = async (link, caller, ground) => {
    const said = await watch.read(link, '/own/summary.json', 'summary', ground); const health = watch.health(link); const { name } = link;
    // An answer that came just before the last silence is not shown as if it were of now.
    if (!said || health.state !== 'ok') return silent({ name, link: health });
    return { ...said, name, self: false, link: health, may: both(both(said.may, link.may), caller.may), write: said.write && writes(ground) };
  };
  const fleetNow = async (caller, ground) => {
    const all = following();
    const known = await Promise.all([summaryHere(caller, ground), ...all.map((l) => summaryThere(l, caller, ground))]);
    return [...known, ...unlinked(machine(), known.map((s) => s.name))];
  };
  const onlyTheirs = (caller) => caller.kind === 'person' && !caller.may.includes('read');
  const sessionsThere = (link, caller, ground) => { const mine = onlyTheirs(caller); return watch.read(link, `/own/sessions.json${mine ? '?mine=1' : ''}`, 'sessions', { person: mine ? caller.person : null, clock: ground.clock }); };
  const sessionsNow = async (caller, ground) => {
    const mine = onlyTheirs(caller); const name = self(); const sessions = sessionsHere(name, await ground.look(), projectsHere());
    const asks = following().filter((l) => l.may.includes('talk'));
    const found = await Promise.all(asks.map(async (l) => ({ l, said: await sessionsThere(l, caller, ground) })));
    return {
      at: ground.clock(), missing: found.filter((f) => !f.said).map((f) => f.l.name),
      sessions: [...sessions.filter((s) => !mine || isTheirs(caller, s.by)), ...found.flatMap(({ l, said }) => (said?.sessions ?? []).filter((s) => !mine || s.by?.person === caller.person).map((s) => ({ ...ours(l, s), instance: l.name })))]
        .sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0)),
    };
  };
  // One that says its projects and not what it can make, is asked for software.
  const reposThere = async (link, ground) => {
    if (!link.may.includes('talk')) return [];
    const [said, summary] = await Promise.all([watch.read(link, '/own/repos.json', 'repos', ground), watch.read(link, '/own/summary.json', 'summary', ground)]);
    return said?.repos ?? (summary?.projects ?? []).filter((p) => p.enabled).map((p) => ({ repo: p.repo, instances: [{ name: link.name, project: p.name, parts: p.parts, kinds: ['software'] }] }));
  };
  const reposNow = async (ground) => reposOf([{ name: self(), repos: reposHere(self(), projectsHere()).repos }, ...await Promise.all(following().map(async (l) => ({ name: l.name, repos: await reposThere(l, ground) })))]);

  const place = async (request, caller, ground) => {
    no(refusal(caller, 'open', { write: writes(ground) }));
    const { repo, text, kind = 'software', part, instance: wanted, given, effort } = await bodyOf(request);
    if (typeof repo !== 'string' || repo === '') refuse(400, 'give the "repo" this is about, such as "acme/shop"');
    if (typeof text !== 'string' || text.trim() === '') refuse(400, 'the message is empty');
    if (!isKind(kind)) refuse(400, `kind: software, ${Object.keys(KIND_WORDS).join(' or ')}`);
    if (![part, wanted].every((v) => v === undefined || typeof v === 'string')) refuse(400, 'part and instance are names');
    no(effortProblem(effort));
    const name = self(); const links = following();
    // What is given with it is here, and stays here: so does the session.
    const gives = given !== undefined && !(Array.isArray(given) && given.length === 0); if (gives && ![undefined, name].includes(wanted)) refuse(409, `what you give is on ${name}, and stays there: open the session on ${name}, or without it`); const instance = gives ? name : wanted;
    // The state of the machines is what "read" gives: without it, whether one can take this, and which one did.
    const reads = caller.may.includes('read'); const none = 'no instance can take it';
    if (instance !== undefined && instance !== name && !links.some((l) => l.name === instance)) refuse(reads ? 404 : 409, reads ? unfollowed(instance) : none);
    const all = await Promise.all([
      (async () => ({ summary: await summaryHere(caller, ground), repos: reposHere(name, projectsHere()).repos }))(),
      ...links.map(async (l) => { const [summary, repos] = await Promise.all([summaryThere(l, caller, ground), reposThere(l, ground)]); return { summary, repos }; }),
      ...unlinked(machine(), [name, ...links.map((l) => l.name)]).map((summary) => ({ summary, repos: [] })),
    ]);
    const found = placeFor(all, { repo, kind, part, only: instance });
    if (found.missing) refuse(409, reads ? nowhere(repo, found.missing) : none);
    worded(text); if (gives) givable(caller, found.project, given);
    const noted = permit(caller, 'open'); let said; let status = 201; let others; const { project } = found;
    if (found.name === name) {
      said = shown(told(openRequest(project, text, part, { kind: kind === 'software' ? undefined : kind, by: byOf(caller), apart: !steers(caller), given: gives ? given : undefined, effort })));
      ground.look.forget?.(); others = sessionsHere(name, await ground.look(), projectsHere());
    } else {
      const link = linkTo(found.name);
      const a = await question(link.name, { method: 'POST', path: `/own/requests/${enc(project)}`, body: { text, kind, ...(part === undefined ? {} : { part }), ...(effort === undefined ? {} : { effort }) }, person: caller.person });
      // It may have been opened all the same: sent again elsewhere, the work would be done twice.
      if (a.state === 'late') refuse(504, `${link.name} did not answer in time, and may have opened it: look at its sessions before you ask again`);
      [status, said] = answered(link.name, a); said = ours(link, said); watch.forget(link); others = (await sessionsThere(link, caller, ground))?.sessions;
    }
    noted(found.name, inWords({ what: 'open', id: said.id }, repo));
    let session; try { session = { ...sessionOf(said, { instance: found.name, repo }), ahead: others?.find((s) => s.project === project && s.id === said.id)?.ahead ?? 0 }; } catch { /* not a conversation */ }
    if (!session || fits('session', session).length > 0) refuse(502, `${found.name} opened something that this page cannot read: look at its sessions`);
    return [status, { instance: found.name, project, why: reads ? shown(found.why) : `it went to ${found.name}`, session }];
  };

  const inside = machineWith({ question, linkTo, answered, permit, self, known: (link, ground) => watch.read(link, '/own/summary.json', 'summary', ground) });
  const get = (request, work) => (request.method === 'GET' ? work() : refuse(405, 'GET'));
  const mine = async (request, url, caller, ground) => {
    const [head, ...rest] = url.pathname.split('/').slice(1).map((s) => { try { return decodeURIComponent(s); } catch { return refuse(400, 'unreadable address'); } });
    const what = (parts) => { const act = asked(request.method, parts); return act?.method ? refuse(405, act.method) : act; };
    if (head === 'own' && ['machine', 'terminal'].includes(rest[0])) return inside(request, url, caller, ground, null, rest);
    if (head === 'own') { const act = what(rest); return act && here(request, url, caller, ground, act); }
    // One hop: a hub is answered for this instance, never for the ones it follows.
    if (caller.kind === 'link') return null;
    if (head === 'instances') {
      const [name, ...parts] = rest; if (['machine', 'terminal'].includes(parts[0])) return inside(request, url, caller, ground, name === self() ? null : name, parts); const act = name === undefined ? null : what(parts);
      if (!act || ['summary', 'sessions', 'repos'].includes(act.what)) return null;
      return name === self() ? here(request, url, caller, ground, act) : there(request, url, caller, ground, linkTo(name), act);
    }
    if (rest.length > 0) return null;
    if (head === 'me') return get(request, () => [200, { instance: { name: self(), version: VERSION, os: OS }, as: caller.person ? { person: caller.person } : { owner: true }, from: caller.from, may: RIGHTS.filter((r) => caller.may.includes(r)), write: writes(ground), code: codes(caller, ground), links: following().length }]);
    if (head === 'fleet.json') return get(request, async () => { no(refusal(caller, 'summary')); return [200, shown({ at: ground.clock(), instances: await fleetNow(caller, ground) })]; });
    if (head === 'repos.json') return get(request, async () => { no(refusal(caller, 'repos')); return [200, { repos: await reposNow(ground) }]; });
    if (head === 'journal.json') return get(request, () => { no(refusal(caller, 'journal')); return [200, shown(journal())]; });
    if (head === 'sessions.json') return get(request, async () => { no(refusal(caller, 'sessions')); return [200, shown(await sessionsNow(caller, ground))]; });
    if (head === 'sessions') return request.method === 'POST' ? place(request, caller, ground) : refuse(405, 'POST');
    return null;
  };
  return async (request, url, caller, ground) => await links(request, url, caller, ground) ?? await people(request, url, caller, ground) ?? await papersRoute(request, url, caller, { ...library(), write: writes(ground), permit, loop: async () => { const { loop, paused } = await ground.look(); return loop !== 'running' ? 'off' : paused ? 'paused' : 'running'; } }) ?? await projectsRoute(request, url, caller, { here: onPage, write: writes(ground), permit, instance: self() }) ?? await mine(request, url, caller, ground) ?? null;
};

// → [status, body] for an address of the console, null for any other: the dashboard then answers as it did before.
//
// caller   { kind: 'owner' | 'person' | 'link', from: 'here' | 'tunnel' | 'link', person: <name> | null, hub: <name> | null,
//            may: [<right>], projects: null | [<repository>]     the repositories a link names; null: all of them,
//            code(right) → the person who gave a fresh code, null where none is asked; it refuses a wrong or absent one,
//            spend?(what) → nothing; it refuses (429) once this caller has used its changes of the hour,
//            seal?(status, body) → the headers that prove an answer to a hub }
// ground   { settings() → machine().dashboard, look() → this instance's state, gone() → whether the page left, clock() }
export const consoleRoute = consoleWith({ waits: ofServer });
