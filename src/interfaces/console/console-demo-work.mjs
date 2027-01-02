// THE INVENTED FLEET AT WORK: what each session, instance and list looks like at a given moment, and how the made-up Peer
// answers. A world in memory and a clock: no file, no network, no timer. What is due is done when somebody looks.

import { beginning } from './console-demo-fleet.mjs';
import { goneOn, heard, modelsFor, teamFor } from './console-demo-mind.mjs';
import { momentsOf } from './console-mind.mjs';
import { MACHINE_DEFAULTS } from '../../config.mjs';
import { graphOf, issueGraph, returnsFor, trailOf, walkOf } from '../../graph.mjs';
import { aboutLine } from '../../change.mjs';
import { viewOf } from './dashboard.mjs';
import { standingOf as phasesOf } from '../../practices.mjs';
import { goalStand, statesOf } from '../../pieces.mjs';
import { routed } from '../../route.mjs';
import { conversationOf, nameOf, sequence } from '../../rules.mjs';
import { light, lookOf } from '../api.mjs';
import { productionGraph, productionWalk, standing } from '../../studio-graph.mjs';
import { rightsHere } from './console-rules.mjs';

const THINKS = 4000; const STEP = 6000;
const iso = (at) => new Date(at).toISOString();
const said = (s) => s.events.filter((e) => e.type === 'said');
const short = (text) => { const line = text.replace(/\s+/g, ' ').trim(); return line.length > 90 ? `${line.slice(0, 89)}…` : line; };

export const world = ({ clock = Date.now, version = '0.1.0' } = {}) => {
  const w = beginning(clock()); const self = w.instances[0];
  const named = (name) => w.instances.find((i) => i.name === name); const well = (i) => i.link === null || i.link.state === 'ok';
  const flowOf = (s) => routed(MACHINE_DEFAULTS.flow, s?.route); const stagesOf = (s) => (s?.route ? sequence(flowOf(s)) : w.stages);
  const note = (who, what, instance = self.name) => w.journal.unshift({ at: clock(), who, hub: null, what, instance });
  const find = (instance, project, id) => w.sessions.find((s) => s.instance === instance && s.project === project && s.id === id);

  // The made-up Peer only recognises a task by its number, as in "stop r2".
  const concerned = (s) => {
    if (conversationOf(s.events).apart) return null; const all = said(s).map((e) => e.text).join('\n');
    const session = w.sessions.find((o) => o !== s && o.instance === s.instance && o.project === s.project && o.task && !o.task.stopped && !['open', 'closed'].includes(taskOf(o).stage) && new RegExp(`\\b${o.id}\\b`, 'i').test(all));
    return session ? { session, number: session.id, do: /\bstop|arr[êe]te/i.test(all) ? 'stop' : 'change' } : null;
  };

  // --- what is due by now -----------------------------------------------------------------------------
  const answerTo = (s, at) => {
    const words = said(s); const plans = s.events.filter((e) => e.type === 'proposed').length; const read = s.events.length;
    const put = (e) => s.events.push({ ...e, read, at: iso(at) }); const title = short(words[0].text);
    if (plans === 0 && !concerned(s) && !s.events.some((e) => e.type === 'asked')) return put({ type: 'asked', questions: [{ question: 'Who is this for first?', options: ['Everybody', 'People who are signed in', 'The team only'] }, { question: 'How will you know that it works?', options: [] }] });
    const last = short(words.at(-1).text); const about = concerned(s);
    const effort = s.events.find((e) => e.type === 'opened')?.effort; const orders = effort ? `\n\nEffort: ${effort}` : '';
    if (about) return put({ type: 'proposed', revision: plans + 1, title: about.do === 'stop' ? `Stop ${about.number}` : sessionOf(about.session).title, about: { number: about.number, do: about.do }, body: `${aboutLine({ number: about.number, title: sessionOf(about.session).title }, about.do)}\n\n${about.do === 'stop' ? last : `## Done when\n- [ ] ${sessionOf(about.session).title}\n- [ ] ${last}`}` });
    return put({ type: 'proposed', revision: plans + 1, title, body: `## Context\nThe repository was read. Nothing there does this yet.\n\n## Done when\n- [ ] ${title}\n- [ ] ${plans === 0 ? 'a test that failed before shows it' : `what you asked to change is there: ${last}`}\n\n## Assumptions\n- You answered: ${last}\n\n## Left out\n- Anything else that this could bring: each is another session.${orders}` });
  };
  const settle = () => {
    const at = clock();
    for (const s of w.sessions) {
      const c = conversationOf(s.events); const last = s.events.at(-1);
      if (c.status === 'thinking' && !s.slow && at - Date.parse(last.at) >= THINKS) answerTo(s, Date.parse(last.at) + THINKS);
      if (s.started && !s.task?.stopped && s.kind === 'software') {
        const n = Math.floor((at - s.started) / STEP); if (n < 1) continue; const stage = stagesOf(s)[n - 1] ?? 'open';
        s.task = { stage, url: stage === 'open' ? `https://github.com/${repoOf(s)}/pull/${300 + Number(s.id.slice(1))}` : null, stopped: null };
      }
      if (s.started && s.kind !== 'software' && !s.production) s.production = { step: 'studio', stopped: null };
    }
  };

  // --- a session, an instance ---------------------------------------------------------------------------
  const repoOf = (s) => named(s.instance).projects.find((p) => p.name === s.project).repo;
  const taskOf = (s) => { if (s.task?.stage !== 'moving') return s.task; const { stage, since, every } = named(s.instance).move; const all = stagesOf(s); const from = all.indexOf(stage); const n = from + Math.floor((clock() - w.at) / every); return { ...s.task, stage: all[Math.min(n, all.length - 1)], since: n === from ? since : w.at + (n - from) * every }; };
  const turnOf = (s, status) => {
    if (status === 'cancelled') return 'over'; if (status === 'thinking') return 'peer'; if (status !== 'accepted') return 'yours';
    if (s.production) return s.production.step === 'approved' ? 'over' : s.production.stopped || s.production.step === 'finished' ? 'yours' : 'work';
    const t = taskOf(s); return t?.stopped || t?.stage === 'open' ? 'yours' : t?.stage === 'closed' ? 'over' : 'work';
  };
  const unstarted = (s) => s.kind === 'software' && !s.task && conversationOf(s.events).status === 'accepted';
  // Its pieces, or what it is a piece of, as `standIn` of src/requests.mjs says it.
  const statesFor = (s, goal) => statesOf(w.sessions.filter((o) => o.instance === s.instance && o.project === s.project && o.of?.goal === goal).map((o) => { const c = conversationOf(o.events); const t = taskOf(o); return { id: o.id, title: c.proposal?.title ?? '', kind: o.of.kind, needs: o.of.needs, serves: o.of.serves, status: c.status, task: t && { ...t, branch: true } }; }));
  const standOf = (s, c) => { if (s.of) { const { state, waits } = statesFor(s, s.of.goal).find((p) => p.id === s.id); return { piece: { of: s.of.goal, state, waits } }; } return c.proposal?.goal && ['accepted', 'cancelled'].includes(c.status) ? { goal: goalStand(c.proposal.goal.body, c.looks ?? [], statesFor(s, s.id), taskOf(s)?.stage === 'closed') } : {}; };
  const sessionOf = (s) => {
    const c = conversationOf(s.events); const t = taskOf(s);
    return {
      instance: s.instance, project: s.project, repo: repoOf(s), id: s.id, kind: s.kind, status: c.status, title: c.proposal?.title ?? short(said(s)[0].text), by: s.by, at: s.opened, turn: turnOf(s, c.status),
      task: t && { stage: t.stage, stages: c.proposal?.goal ? [] : stagesOf(s), url: t.url, stopped: t.stopped, further: Boolean(t.stopped && t.further), asks: Boolean(t.stopped && s.waits) }, issue: s.issue, production: s.production, count: s.events.length,
      ahead: unstarted(s) ? w.sessions.filter((o) => o !== s && o.instance === s.instance && o.opened < s.opened && unstarted(o)).length : 0,
    };
  };
  const toldOf = (s) => {
    const c = conversationOf(s.events); const t = taskOf(s);
    return { id: s.id, project: s.project, kind: s.kind, status: c.status, questions: c.questions, proposal: c.proposal && light(c.proposal), ...standOf(s, c), why: c.status === 'failed' ? c.why : null, ...(s.kind === 'software' ? { task: t && { stage: t.stage, url: t.url, stopped: t.stopped, ...(t.stopped && s.waits && { asks: true }) } } : { production: s.production }), by: s.by, count: s.events.length, events: s.events.map(({ key, read, ...e }) => (e.type === 'looked' ? lookOf(e) : light(e))) };
  };
  const working = (i) => (i.paused ? [] : w.sessions.filter((s) => s.instance === i.name && s.task && !s.task.stopped && !['open', 'closed', 'goal'].includes(taskOf(s).stage)));
  const sinceOf = (s) => taskOf(s).since ?? s.started + Math.floor((clock() - s.started) / STEP) * STEP;
  const graphFor = (s, route = s?.route) => graphOf(routed(MACHINE_DEFAULTS.flow, route), { shape: s?.shape }); const graph = graphFor();
  // What each work went through, as its journal says it: the story that it has, then what the flow foresaw up to where it stands.
  // What a person told it is read, and answered, a moment later.
  const entriesOf = (s, { stage, stopped }) => {
    const moving = s?.task?.stage === 'moving'; const since = moving ? sinceOf(s) : s?.started ? sinceOf(s) : w.at - 20 * 60_000; const model = (s?.instance ?? self.name) === self.name ? 'cloud' : 'default';
    const own = goneOn(s?.log ?? [], stagesOf(s), stage, { since, each: s?.started ? STEP : moving ? named(s.instance).move.every : 9 * 60_000, model });
    const walked = s?.log || !stopped ? own : [...own, { at: iso(since), type: 'step-stopped', facts: { step: stage, seconds: 300 } }]; const words = (s?.told ?? []).filter((m) => clock() - m.at >= THINKS).flatMap((m) => [{ at: iso(m.at + THINKS - 1), type: 'said', facts: { by: 'person', words: m.words } }, { at: iso(m.at + THINKS), ...heard(m.words) }]);
    return [...walked, ...words].map((e, n) => [e, n]).sort(([a, n], [b, m]) => Date.parse(a.at) - Date.parse(b.at) || n - m).map(([e]) => e);
  };
  // What a person does to a work ends its story there: what comes next is told from that point.
  const closeStory = (s, ...more) => { s.log = entriesOf({ ...s, told: [] }, taskOf(s) ?? { stage: stagesOf(s)[0] }); s.log.push(...more.map((e) => ({ at: iso(clock()), ...e }))); };
  const issuesOf = (i, project) => issueGraph(w.map[i.name]?.[project] ?? []);
  const mapOf = (i, project) => { const { nodes, ...rest } = issuesOf(i, project); const titles = new Map((w.map[i.name]?.[project] ?? []).map((x) => [x.number, x.title])); return { at: nodes.length > 0 ? clock() - 4 * 60_000 : null, ...rest, issues: nodes.map((n) => ({ ...n, title: titles.get(n.number) })) }; };
  const madeOf = (s) => {
    const { plan, facts, steps } = s.made; const over = s.production.step !== 'studio'; const way = standing(productionGraph(s.kind, plan, facts), steps, { plan: true, board: true, final: s.production.step === 'approved' });
    return { project: s.project, number: s.id, name: nameOf(s.id), title: sessionOf(s).title, stage: over ? way.graph.nodes.at(-1).name : way.stage, url: null, stopped: null, graph: way.graph, foreseen: way.graph.nodes.map((n) => n.name), walk: productionWalk(way.graph, steps), trail: [], ways: [], retry: false, approval: false, sent: false };
  };
  const wayOf = (i, project, number) => {
    const film = find(i.name, project, number); if (film?.made) return madeOf(film);
    const t = stateOf(i).projects.find((p) => p.name === project)?.tasks.find((x) => String(x.number) === number); if (!t) return null;
    const s = find(i.name, project, number); const over = t.stage === 'closed'; const entries = entriesOf(s, t);
    return { project, number, name: nameOf(number), title: s ? sessionOf(s).title : '', stage: t.stage, url: t.url, stopped: t.stopped ? [t.stopped] : null, graph: graphFor(s), foreseen: graphFor(s, null).nodes.map((n) => n.name), walk: walkOf(entries), trail: trailOf(entries), ways: over || !s ? [] : returnsFor(flowOf(s), t.stage), retry: Boolean(t.stopped), approval: false, sent: false };
  };
  // What its mind decided, with what it cost for who sees the machine.
  const mindOf = (i, project, number) => {
    const t = stateOf(i).projects.find((p) => p.name === project)?.tasks.find((x) => String(x.number) === number); const s = find(i.name, project, number); if (!t || s?.made || t.stage === 'goal') return null;
    const all = momentsOf(entriesOf(s, t)); const choices = all.filter((m) => m.after !== undefined); const sum = (f) => choices.reduce((n, d) => n + f(d), 0); const spent = modelsOf(i).spent.works.find((x) => x.project === project && x.number === number);
    return {
      project, number, name: nameOf(number), by: s?.by ?? null, led: true, stage: t.stage, deciding: null, waits: s?.waits && t.stopped ? s.waits : null, unread: (s?.told ?? []).some((m) => clock() - m.at < THINKS), deaf: ['open', 'closed'].includes(t.stage) ? 'over' : null, earlier: 0, moments: all,
      sum: { decisions: choices.length, nobody: sum((d) => (d.nobody ? 1 : 0)), refused: sum((d) => d.refused.length), seconds: sum((d) => d.seconds) }, cost: { in: sum((d) => d.used?.in ?? 0), out: sum((d) => d.used?.out ?? 0), money: spent?.money ?? 0, currency: 'USD', limit: i === self ? 2 : null },
    };
  };
  const modelsOf = (i) => modelsFor(i, { at: clock(), desk: i === self, named: (project, number) => { const s = find(i.name, project, number); return s ? sessionOf(s).title : ''; } });
  const teamOf = (i) => teamFor(i, { at: clock(), desk: i === self });
  const memoryOf = (i, project) => ({ project, repo: i.projects.find((p) => p.name === project).repo, led: true, facts: i === self ? w.memory[project] ?? [] : [] });
  const stateOf = (i) => {
    const [first] = working(i);
    const now = first ? { project: first.project, number: first.id, title: sessionOf(first).title, stage: taskOf(first).stage, attempt: 1, tries: 4, stageSince: sinceOf(first), doing: 'npm test -- src/price', since: clock() - 40_000, usual: 95, last: 'ok 41 - the price keeps two digits for the yen' } : null;
    const projects = i.projects.map((p) => {
      const mine = w.sessions.filter((s) => s.instance === i.name && s.project === p.name);
      return {
        ...p, base: 'main', requests: mine.map((s) => ({ ...conversationOf(s.events), number: s.id, events: s.events, ...(s.kind === 'software' ? {} : { kind: s.kind, production: s.production && { ...s.production, file: 'takes/slow-piano.wav' } }) })),
        tasks: [...(w.issues[i.name]?.[p.name] ?? []), ...mine.filter((s) => s.task && s.task.stage !== 'goal').map((s) => { const t = taskOf(s); return { number: s.id, stage: t.stage, branch: `peer/${s.id}-${sessionOf(s).title.toLowerCase().replace(/[^a-z]+/g, '-').slice(0, 28)}`, url: t.url, ...(t.stopped ? { stopped: { reason: t.stopped } } : {}) }; })],
      };
    });
    const at = clock(); const went = first ? entriesOf(first, taskOf(first)) : []; const journal = first ? went.slice(-8).reverse().map((e) => ({ project: first.project, number: first.id, ...e })) : i.name === 'studio' ? [] : [{ project: i.projects[0].name, number: 91, at: iso(at - 42 * 60_000), type: 'step-done', facts: { step: 'pr' } }];
    return viewOf({ engine: 'running', loop: i.on ? 'running' : 'off', paused: i.paused, hindrances: i.held, now, projects }, { at, machine: i.machine, flows: Object.fromEntries(i.projects.map((p) => [p.name, first?.project === p.name ? stagesOf(first) : w.stages])), graphs: Object.fromEntries(i.projects.map((p) => [p.name, first?.project === p.name ? graphFor(first) : graph])), walk: first ? walkOf(went) : null, issues: Object.fromEntries(i.projects.map((p) => [p.name, issuesOf(i, p.name).nodes.length])), journal });
  };
  // Without "read", a caller learns that it is there and one word for its loop: no title and no reason.
  const reduced = (s) => ({ ...s, machine: null, paused: s.loop === 'paused', now: [], held: [], stopped: 0 });
  const summaryOf = (i, may) => { const s = wholeOf(i, may); return !well(i) || s.may.includes('read') ? s : reduced(s); };
  const wholeOf = (i, may) => {
    const base = { name: i.name, self: i === self, link: i.link && { ...i.link, seen: well(i) ? clock() - 900 : i.link.seen }, os: i.os, role: i.role, write: i.write };
    if (!well(i)) return { ...base, at: null, version: null, may: [], machine: null, loop: null, paused: false, now: [], held: [], waiting: 0, stopped: 0, sessions: { yours: 0, thinking: 0, accepted: 0 }, projects: [] };
    const v = stateOf(i); const mine = w.sessions.filter((s) => s.instance === i.name).map(sessionOf); const count = (turn) => mine.filter((s) => s.turn === turn).length;
    return {
      ...base, at: v.at, version, may: rightsHere(i.link ? may.filter((r) => i.link.may.includes(r)) : may, { ...i.opens, write: i.write }), machine: i.machine, loop: v.loop === 'off' ? 'off' : i.paused ? 'paused' : v.now.length > 0 ? 'working' : 'idle', paused: v.paused,
      now: v.now.map(({ project, name, title, stage, stages, stageSince }) => ({ project, name, title, stage, stages, stageSince })), held: v.held, waiting: v.waiting.filter((x) => !x.quiet).length, stopped: v.projects.flatMap((p) => p.tasks).filter((t) => t.stopped).length,
      sessions: { yours: count('yours'), thinking: count('peer'), accepted: count('work') }, projects: i.projects.map(({ name, repo, enabled, parts }) => ({ name, repo, enabled, parts })),
    };
  };

  // --- where a new one goes, in short: the rule itself is src/interfaces/console/console-rules.mjs ----------------------------
  const places = () => w.instances.filter((i) => well(i) && i.write && (!i.link || i.link.may.includes('talk'))).flatMap((i) => i.projects.map((p) => ({ i, p })));
  const reposOf = () => [...new Set(places().map(({ p }) => p.repo))].sort().map((repo) => ({ repo, instances: places().filter(({ p }) => p.repo === repo).map(({ i, p }) => ({ name: i.name, project: p.name, parts: p.parts, kinds: i.kinds })) }));
  const queue = (i) => { const { sessions, waiting } = summaryOf(i, ['read']); return sessions.thinking + sessions.accepted + waiting; };
  const placeFor = ({ repo, kind, instance }) => {
    const good = places().filter(({ i, p }) => p.repo === repo && i.kinds.includes(kind) && (!instance || i.name === instance)).sort((a, b) => Number(Boolean(a.i.paused)) - Number(Boolean(b.i.paused)) || a.i.held.length - b.i.held.length || queue(a.i) - queue(b.i));
    if (good.length === 0) return null; const [a, b] = good;
    return { ...a, why: instance ? 'you chose it' : !b ? 'it is the only one that can take it now' : b.i.paused ? `its loop runs, and that of ${b.i.name} is paused` : `it has less waiting than ${b.i.name} (${queue(a.i)} against ${queue(b.i)})` };
  };

  const standingOf = (i, project) => { const { repo } = i.projects.find((p) => p.name === project); const { files, kinds, lead } = w.standing[project] ?? w.standing.other; return { project, repo, at: clock() - 11 * 60_000, kinds, phases: phasesOf({ files: Object.keys(files), read: (f) => files[f], kinds }).map(({ phase, items }) => ({ phase, items: items.map(({ name, what, seen, ask }) => ({ name, what, seen, ask })) })), state: lead?.state ?? null, moved: false, next: lead?.next ?? [] }; };
  return { w, self, version, named, well, standingOf, mindOf, modelsOf, teamOf, memoryOf, stagesOf, closeStory, find, note, settle, sessionOf, toldOf, stateOf, wayOf, mapOf, summaryOf, reposOf, placeFor, iso, clock };
};
