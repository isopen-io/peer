// One instance: what it does now, what holds it back, what waits for a person, its projects, what happened lately, and its
// own check-up.
import { sure, toast } from './boxes.js';
import { arrows, h, out } from './dom.js';
import { icon } from './icons.js';
import { openMemory } from './mind.js';
import { drawModels } from './models.js';
import { age, empty, exact, loading, note, panel, pill, presser, steps, title, trouble } from './pieces.js';
import { at, change, GIVEN_UP, got, redraw, S, troubleWith } from './store.js';
import { chooseMachine, drawSonde } from './sonde.js';
import { drawTeam } from './team.js';
import { drawTerminal } from './terminal.js';
import { openPhases } from './phases.js';
import { drawGraph, openMap, openWay } from './way.js';
import { answers, atStep, hashOf, LINK_HELP, machineLine, many, said, sentence, sondeOf, spent, stateOf, VIEWS } from './words.js';

const press = presser(() => redraw()); const enc = encodeURIComponent;
const hold = async (name, paused) => {
  if (!paused && !await sure({ title: `Pause ${name}?`, text: 'The task under way ends first. Nothing new starts until somebody resumes it.', yes: 'Pause it' })) return;
  press.run('hold', async () => { if (await change(paused ? 'resume' : 'pause', `/instances/${enc(name)}/${paused ? 'resume' : 'pause'}`, { what: `${paused ? 'Resume' : 'Pause'} ${name}` }) !== GIVEN_UP) toast(`${name} is ${paused ? 'working again' : 'paused'}`); });
};
const retry = (name, project, number) => press.run(`retry ${project} ${number}`, async () => { if (await change('retry', `/instances/${enc(name)}/retry/${enc(project)}/${enc(number)}`, { what: `Retry ${project} ${number}` }) !== GIVEN_UP) toast('It will be taken again at the same step'); });

const details = (instance, project, t, may) => h('button', { type: 'button', 'data-entry': '', onclick: () => openWay({ instance, project, number: t.number, name: t.name, may: may.includes('control') }), 'aria-label': `Details of ${project} ${t.name}` }, 'Details');
const nowPanel = (name, s, may) => panel('now', 'Now', null, s.now.length === 0 ? h('p', { class: 'soft' }, s.loop === 'off' ? 'Nothing is running: the loop is off. On the machine: "peer start".' : s.paused ? 'Nothing is running: Peer is paused.' : 'Nothing is running. Peer looks for work again by itself.')
  : s.now.map((t) => h('div', { class: 'task', key: `${t.project} ${t.number}` }, h('div', { class: 'row apart' }, h('p', { class: 'id' }, [t.project, t.name].filter(Boolean).join(' ') || 'A command'), t.graph && t.number && details(name, t.project, t, may)), h('h3', {}, t.title || 'A command is using the model'), t.stage && (drawGraph(t, `now ${t.project} ${t.number}`) ?? steps(t, { named: true })),
    h('p', {}, t.stage && h('strong', {}, t.stage), t.attempt && `, attempt ${t.attempt} of ${t.tries}`, t.stageSince && [', for ', age(t.stageSince)]), t.doing && h('p', { class: 'soft' }, t.doing, t.since && [', for ', age(t.since)], t.usual && ` (${spent(t.usual * 1000)} last time)`), t.last && h('p', { class: 'last' }, t.last))));
const heldPanel = (s) => {
  const all = [...(s.paused ? [{ text: typeof s.paused === 'string' && s.paused ? `Paused: ${s.paused}` : 'Paused', remedy: s.elsewhere ? 'Its owner resumes it there, with "peer resume". From here, only a pause set from here is lifted.' : 'Resume it, here or with "peer resume".' }] : []), ...(s.loop === 'off' ? [{ text: 'The loop is off', remedy: 'On the machine: "peer start".' }] : []), ...(s.engine === 'off' ? [{ text: 'The model server is off', remedy: 'On the machine: "peer start".' }] : []), ...s.held];
  return all.length > 0 && panel('held', 'What holds it back', null, h('ul', { class: 'rows', role: 'list' }, all.map((x) => h('li', { key: x.text }, icon('hold'), h('div', {}, h('p', {}, h('strong', {}, x.text), x.since && h('span', { class: 'soft' }, ', for ', age(x.since))), h('p', { class: 'soft' }, x.remedy))))));
};
const waitingPanel = (name, s, may) => panel('waiting', 'Waiting for you', s.waiting.length > 0 && h('span', { class: 'count' }, s.waiting.length), s.waiting.length === 0 ? h('p', { class: 'soft' }, 'Nothing. Peer says it when it needs you.')
  : h('ul', { class: 'rows', role: 'list', onkeydown: arrows }, s.waiting.map((w) => h('li', { key: `${w.project} ${w.number}` }, icon(/^stopped: it asks you/.test(w.text) ? 'question' : /^stopped/.test(w.text) ? 'stopped' : w.url ? 'pull' : w.talk ? 'question' : 'stopped'), h('div', {}, h('p', { class: 'id' }, `${w.project} ${w.name}`), h('p', {}, sentence(said(w.text)))),
    !w.talk && w.task && details(name, w.project, w, may), w.talk ? h('a', { class: 'button', 'data-entry': '', href: hashOf('sessions', name, w.project, w.number), 'aria-label': `Read ${w.project} ${w.name}` }, 'Read') : w.url ? h('span', { class: 'button' }, out(w.url, 'Pull request')) : may.includes('control') && h('button', { type: 'button', 'data-entry': '', disabled: press.busy !== null, onclick: () => retry(name, w.project, w.number), 'aria-label': `Retry ${w.project} ${w.name}` }, icon('retry'), 'Retry')))));
const TASK = (t) => (t.stopped ? ['bad', 'stopped', `Stopped at ${t.stage}`] : t.refused ? ['calm', 'close', 'Refused'] : t.stage === 'closed' ? ['good', 'done', 'Delivered'] : t.stage === 'open' ? (t.later ? ['work', 'pull', 'Merges once its CI is green'] : ['you', 'pull', 'To be merged']) : ['work', 'bolt', atStep(t.stage)]);
const task = (name, project, may) => (t) => { const [tone, sign, text] = TASK(t); return h('li', { key: t.number }, h('button', { type: 'button', class: 'id plain', onclick: () => openWay({ instance: name, project, number: t.number, name: t.name, may: may.includes('control') }), 'aria-label': `Details of ${project} ${t.name}` }, t.name), h('span', { class: 'grow soft' }, t.branch ?? ''), pill({ tone, icon: sign, text }), t.url && out(t.url, icon('out'), h('span', { class: 'unseen' }, `Pull request of ${t.name}`))); };
const project = (name, may) => (p) => {
  const line = task(name, p.name, may);
  const live = p.tasks.filter((t) => t.stage !== 'closed' || t.stopped); const done = p.tasks.filter((t) => !live.includes(t)).reverse();
  return h('li', { key: p.name, class: 'project' }, h('header', {}, h('h3', {}, p.name), h('p', { class: 'soft small' }, `${p.repo}@${p.base}${p.enabled ? '' : ', disabled'}`)),
    live.length > 0 ? h('ul', { class: 'tasks', role: 'list' }, live.map(line)) : h('p', { class: 'soft small' }, 'No task under way.'),
    h('div', { class: 'row project-does', key: 'does' }, h('button', { type: 'button', class: 'quiet', key: 'phases', 'aria-label': `Phases of ${p.name}`, onclick: () => openPhases(name, p.name, may.includes('talk')) }, 'Phases, and what comes next'),
      h('button', { type: 'button', class: 'quiet', key: 'memory', 'aria-label': `What it remembers of ${p.name}`, onclick: () => openMemory(name, p.name, may.includes('control')) }, 'What it remembers'),
      p.issues > 0 && h('button', { type: 'button', class: 'quiet', key: 'map', onclick: () => openMap(name, p.name) }, `What holds what, among ${many(p.issues, 'open issue')}`)),
    done.length > 0 && h('details', { key: 'done' }, h('summary', {}, `${done.length} delivered`), h('ul', { class: 'tasks', role: 'list' }, done.slice(0, 50).map(line))));
};
const lately = (s) => panel('lately', 'Lately', null, s.journal.length === 0 ? h('p', { class: 'soft' }, 'Nothing yet.') : h('ul', { class: 'lately', role: 'list' }, s.journal.map((j, i) => h('li', { key: `${j.at} ${i}` }, h('span', { class: 'id' }, `${j.project} ${j.name}`), h('span', { class: 'grow' }, j.text), h('span', { class: 'soft small', title: exact(j.at) }, age(j.at, { after: ' ago' }))))));
const checkup = (name) => {
  const read = got(at.doctor(name)); const error = troubleWith(at.doctor(name)); const bad = read?.lines.filter((l) => !l.ok) ?? []; const good = read?.lines.filter((l) => l.ok) ?? [];
  const line = (l) => h('li', { key: l.text, 'data-ok': l.ok ? '' : undefined }, icon(l.ok ? 'check' : 'alert'), h('span', {}, h('span', { class: 'unseen' }, l.ok ? 'Good: ' : 'To look at: '), l.text));
  return panel('check', 'Check-up', read && h('span', { class: 'soft small' }, age(read.at, { after: ' ago' })), !read ? (error ? h('p', { class: 'soft' }, `No check-up: ${error.message}.`) : loading(1)) : [bad.length > 0 && h('ul', { class: 'checks', role: 'list' }, bad.map(line)), good.length > 0 && (bad.length === 0 ? h('ul', { class: 'checks', role: 'list' }, good.map(line)) : h('details', { key: 'good' }, h('summary', {}, `${many(good.length, 'thing')} in order`), h('ul', { class: 'checks', role: 'list' }, good.map(line))))]);
};

// An instance is its work; the models that do it; its neighbours; its machine, in Sonde; and a terminal on it: the same wherever it runs.
const TABS = [[undefined, 'Work', 'bolt'], ['models', 'Models', 'choose'], ['team', 'Team', 'team'], ['sonde', 'Sonde', 'machine'], ['terminal', 'Terminal', 'terminal']];
const tabs = (name, view, about) => { const mine = TABS.filter(([v]) => !v || v === view || (['sonde', 'models', 'team'].includes(v) ? about?.may ?? S.me.may : S.me.may).includes(VIEWS[v])); return mine.length > 1 && h('div', { class: 'views' }, h('nav', { 'aria-label': `Views of ${name}` }, mine.map(([v, word, sign]) => h('a', { key: word, href: v === 'sonde' ? sondeOf(name) : hashOf('fleet', name, ...(v ? [v] : [])), 'aria-current': v === view ? 'page' : undefined }, icon(sign), word))), view === 'sonde' && chooseMachine(name)); };

export const drawInstance = () => {
  const { instance: name, view } = S.route; const path = at.state(name); const s = got(path); const error = troubleWith(path); const about = got('/fleet.json')?.instances.find((i) => i.name === name); const lost = about && !answers(about);
  const back = S.me.links > 0 && h('a', { class: 'back quiet button', href: hashOf('fleet') }, icon('back'), 'Fleet');
  const may = (about?.write ?? S.me.write) && S.me.write ? about?.may ?? S.me.may : [];
  const head = h('div', { class: 'instance-head' }, back, title(name, about && pill(stateOf(about)), may.includes('control') && s && !lost && h('button', { type: 'button', class: s.paused ? 'main' : '', disabled: press.busy !== null, onclick: () => hold(name, Boolean(s.paused)) }, icon(s.paused ? 'play' : 'pause'), press.busy === 'hold' ? 'One moment' : s.paused ? 'Resume' : 'Pause')), view !== 'sonde' && h('p', { class: 'soft' }, about ? machineLine(about) : '', about?.machine?.sandbox && ` · sandbox: ${about.machine.sandbox}`),
    press.error && h('p', { class: 'wrong', role: 'alert' }, icon('alert'), h('span', {}, press.error)), (about || s) && tabs(name, view, about));
  if (about?.link?.state === 'none' || (!about && got('/fleet.json') && !s)) return [head, empty('link', about ? 'No link reaches it' : `No instance is called ${name}`, about ? LINK_HELP.none : 'It may have been removed, or renamed on its own machine.')];
  if (lost && !s) return [head, empty(stateOf(about).icon, stateOf(about).text, LINK_HELP[about.link.state], h('p', { class: 'soft small' }, about.link.error && `${sentence(about.link.error)}. `, about.link.seen && ['Last seen ', age(about.link.seen), ' ago.']))];
  if (view === 'terminal') return [head, drawTerminal(name, about)]; if (view === 'sonde') return [head, drawSonde(name, about)];
  if (about && !lost && !about.may.includes('read')) return [head, empty('lock', 'Its state is not shown here', `The link to ${name} gives its sessions, not its state. On that machine, invite this instance again with "--may ${['read', ...about.link.may].join(',')}".`)];
  if (!s) return [head, error ? trouble(error.message, 'This page tries again by itself.') : loading(4)];
  const old = lost && note('bad', 'silent', h('p', {}, h('strong', {}, stateOf(about).text), about.link.seen && [', last seen ', age(about.link.seen), ' ago'], '. What follows is from before.'), h('p', { class: 'soft' }, LINK_HELP[about.link.state]));
  if (view === 'models' || view === 'team') return [head, old, (view === 'models' ? drawModels : drawTeam)(name, may)];
  return [head, old,
    may.length === 0 && !s.write && S.me.write && note('calm', 'lock', h('p', {}, about?.link && about.link.may.every((r) => r === 'read') ? `The link to ${name} only reads. For more, invite this instance again on that machine, with "--may read,talk,control".` : `${name} may only be read. On that machine: peer config set dashboard.write true.`)),
    h('div', { class: 'panels', 'data-old': lost ? '' : undefined }, h('div', { class: 'column first', key: 'now' }, heldPanel({ ...s, elsewhere: about && !about.self }), nowPanel(name, s, may)), h('div', { class: 'column', key: 'a' }, waitingPanel(name, s, may), panel('projects', 'Projects', null, s.projects.length === 0 ? h('p', { class: 'soft' }, about && !about.self ? 'Its link names no repository. To see some, invite this instance again on that machine, with "--projects".' : 'No project yet. On the machine: peer init owner/name') : h('ul', { class: 'projects', role: 'list' }, s.projects.map(project(name, may))))), h('div', { class: 'column', key: 'b' }, checkup(name), lately(s)))];
};
