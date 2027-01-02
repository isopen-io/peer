// What the page works out from what Peer answers: groups, ages, filters, sentences. No screen here, no request, no clock of
// its own, so each rule is tested without a browser.

// --- time -------------------------------------------------------------------------------------------
export const when = (at) => (typeof at === 'number' ? at : typeof at === 'string' ? Date.parse(at) || null : null);
export const spent = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000)); if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60); if (m < 60) return `${m} min`;
  const hours = Math.floor(m / 60); return hours < 48 ? `${hours} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}` : `${Math.floor(hours / 24)} days`;
};
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
export { many };

// --- where the page is -------------------------------------------------------------------------------
// Who runs the platform sees all of it. Who uses Peer to create sees neither its machines nor its administration: what they ask
// goes to Peer, whichever machine takes it.
export const runsIt = (me) => me.may.includes('read') || me.may.includes('admin');
export const placeName = (name, me) => (me.may.includes('read') ? name : 'Peer');
export const missingLine = (names, me) => (me.may.includes('read') ? `${names.join(', ')} ${names.length === 1 ? 'does not answer: its' : 'do not answer: their'} sessions are not in this list.` : 'A part of Peer does not answer: some of your sessions may not be in this list.');
// What a caller sees. An instance that follows nobody has no fleet: it opens on itself.
export const placesFor = (me) => {
  const may = (r) => me.may.includes(r);
  return [
    ...(may('talk') || may('read') ? [{ id: 'sessions', label: 'Sessions', icon: 'chat' }] : []),
    ...(may('read') ? [me.links > 0 ? { id: 'fleet', label: 'Fleet', icon: 'fleet' } : { id: 'instance', label: 'Instance', icon: 'machine' }] : []),
    ...(may('talk') || may('read') ? [{ id: 'papers', label: 'Documents', icon: 'doc' }] : []),
    ...(may('read') || may('admin') ? [{ id: 'projects', label: 'Projects', icon: 'pull' }] : []),
    ...(may('admin') ? [{ id: 'admin', label: 'Administration', short: 5, icon: 'admin' }] : []),
  ];
};
const safe = (s) => { try { return decodeURIComponent(s); } catch { return ''; } };
export const hashOf = (...parts) => `#/${parts.map(encodeURIComponent).join('/')}`;
// What one looks at of an instance, beside its work: each is a right of its own.
export const VIEWS = { models: 'read', team: 'read', sonde: 'machine', terminal: 'terminal' };
// The machine under an instance, in Sonde: one of its parts, and what is looked at there. The overview is where one arrives,
// and has one address. `partOf`: what a route asks of Sonde.
export const sondeOf = (name, part = null, row = null) => hashOf('fleet', name, 'sonde', ...(part && (part !== 'overview' || row) ? [part, ...(row ? [row] : [])] : []));
export const partOf = (r) => ({ place: r.part ?? 'overview', aim: r.row ?? null });
const viewOf = (view, part, row) => (view !== 'sonde' ? { view } : { view, ...(/^[a-z]+$/.test(part ?? '') && (part !== 'overview' || row) && { part, ...(row && { row }) }) });
// The address says the place; one that this caller does not have becomes their first.
export const routeOf = (hash, me) => {
  const [place, a, b, c, d] = hash.replace(/^#\/?/, '').split('/').map(safe); const has = placesFor(me).map((p) => p.id);
  if (place === 'sessions' && has.includes('sessions')) return a === 'new' ? { place, compose: true } : a && b && c ? { place, instance: a, project: b, id: c } : { place };
  // "shop" lists one project, "shop/r7" one of its sessions, and "shop/d3" is a document.
  if (place === 'papers' && has.includes('papers')) return a === 'new' && !b ? { place, compose: true } : a && /^r?[1-9]\d*$/.test(b ?? '') ? { place, project: a, session: b } : a && b ? { place, project: a, id: b } : a ? { place, project: a } : { place };
  if (place === 'fleet' && a && me.may.includes('read')) return { place: 'instance', instance: a, ...(Object.hasOwn(VIEWS, b ?? '') && me.may.includes(VIEWS[b]) && viewOf(b, c, d)) };
  if (place === 'admin' && has.includes('admin')) return { place };
  if (place === 'projects' && has.includes('projects')) return a === 'new' && !b ? { place, compose: true } : a && /^[1-9]\d*$/.test(b ?? '') ? { place, project: a, id: b } : a ? { place, project: a } : { place };
  const home = me.may.includes('read') ? (me.links > 0 ? 'fleet' : 'instance') : has[0] ?? 'none';
  return home === 'instance' ? { place: home, instance: me.instance.name } : { place: home };
};
// What the address bar says of a route: whoever is led elsewhere than they asked reads where they are.
export const hashFor = (r) => ({
  projects: () => (r.compose ? hashOf('projects', 'new') : hashOf('projects', ...[r.project, r.id].filter(Boolean))),
  sessions: () => (r.compose ? hashOf('sessions', 'new') : r.id ? hashOf('sessions', r.instance, r.project, r.id) : hashOf('sessions')), instance: () => (r.view === 'sonde' ? sondeOf(r.instance, r.part, r.row) : hashOf('fleet', r.instance, ...(r.view ? [r.view] : []))), fleet: () => hashOf('fleet'), papers: () => (r.compose ? hashOf('papers', 'new') : hashOf('papers', ...[r.project, r.id ?? r.session].filter(Boolean))), admin: () => hashOf('admin'),
}[r.place]?.() ?? '#/');
export const sameRoute = (a, b) => ['place', 'instance', 'project', 'id', 'session', 'compose', 'view', 'part', 'row'].every((k) => a?.[k] === b?.[k]);

// A session reads, opens, answers and writes documents. The machine's key through a tunnel asks for a code at each change.
const FREELY = ['open', 'task', 'answer', 'compose', 'send', 'save', 'rewind', 'remove', 'recover', 'share', 'unshare', 'ask'];
export const needsCode = (me, action) => me.code && (Boolean(me.as.owner) || !FREELY.includes(action));

// --- sessions ---------------------------------------------------------------------------------------
export const TURNS = [
  { turn: 'yours', title: 'Your turn' }, { turn: 'peer', title: 'Peer is thinking' }, { turn: 'waits', title: 'Waiting for the loop' }, { turn: 'work', title: 'At work' }, { turn: 'over', title: 'Over' },
];
export const keyOf = (s) => `${s.instance}/${s.project}/${s.id}`;
// Peer has to read this session, and nothing there does: → 'off', 'paused', or null when it reads, or when that is not known.
// A task that ends before the pause still answers the sessions of its own project, between two steps.
const waitOf = (s, instances) => {
  const there = s.status === 'thinking' && instances?.find((i) => i.name === s.instance); if (!there || !answers(there)) return null;
  return ['off', 'paused'].includes(there.loop) && !there.now.some((t) => t.project === s.project) ? there.loop : null;
};
export const waitLine = (s, instances) => ({ off: `${s.instance}’s loop is off: Peer reads this once "peer start" runs there.`, paused: `${s.instance} is paused: Peer reads this once somebody resumes it.` })[waitOf(s, instances)] ?? null;
export const groups = (sessions, instances) => TURNS.map((t) => ({ ...t, sessions: sessions.filter((s) => (waitOf(s, instances) ? 'waits' : s.turn) === t.turn).sort((a, b) => (when(b.at) ?? 0) - (when(a.at) ?? 0)) })).filter((g) => g.sessions.length > 0);
// The page a session was opened at. No hub: the instance's own page, or its terminal.
const openedAt = (s) => s.by?.hub ?? s.instance;
// What this very person opened, and nobody else: ana behind another hub, or the owner of another machine, is somebody else.
export const isMine = (s, me) => openedAt(s) === me.instance.name && (me.as.owner ? !s.by?.person : s.by?.person === me.as.person);
// Only who opened a session goes on with it, besides the owner.
export const mayGoOn = (s, me) => me.write && me.may.includes('talk') && (Boolean(me.as.owner) || isMine(s, me));
export const whoOpened = (s, me) => {
  if (isMine(s, me)) return 'you';
  const at = openedAt(s); const elsewhere = at !== me.instance.name;
  return s.by?.person ? `${s.by.person}${elsewhere ? ` at ${at}` : ''}` : `the owner${elsewhere ? ` of ${at}` : ''}`;
};
// At the start of a line. The name of a person or of a machine stays as it is written.
export const nameLine = (who) => (/^(you$|the owner)/.test(who) ? sentence(who) : who);
// Who wrote one message. Only a person signs theirs: without a name it is the one who opened the session, or else an owner,
// and no answer says which one when two machines are concerned. → { mine, who }
export const whoSaid = (event, first, s, me) => {
  if (event.person ? event.person === s.by?.person : first || !s.by?.person) return { mine: isMine(s, me), who: whoOpened(s, me) };
  if (event.person) return { mine: false, who: event.person };
  const mine = Boolean(me.as.owner) && openedAt(s) === me.instance.name && s.instance === me.instance.name; return { mine, who: mine ? 'you' : 'the owner' };
};
export const sieve = (sessions, { whose = 'all', text = '', me }) => {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return sessions.filter((s) => (whose === 'all' || isMine(s, me)) && words.every((w) => `${s.title} ${s.repo} ${s.project} ${s.id} ${s.instance} ${s.by?.person ?? ''} ${s.by?.hub ?? ''}`.toLowerCase().includes(w)));
};
const KIND = { film: 'film', music: 'piece of music' };
// Where one stands, in a few words; `instances`: those of the fleet, when the page knows them. → { tone, icon, text }
export const standing = (s, instances) => {
  const it = (tone, icon, text) => ({ tone, icon, text }); const { task: t, production: p } = s; const wait = waitOf(s, instances);
  if (s.status === 'cancelled') return it('calm', 'close', 'Over');
  if (s.status === 'asks') return it('you', 'question', 'Asks you');
  if (s.status === 'proposed') return it('you', 'doc', 'Proposal to read');
  if (s.status === 'failed') return it('bad', 'alert', 'No answer found');
  if (wait) return it('calm', 'clock', wait === 'off' ? 'Waits for the loop' : 'Waits while paused');
  if (s.status === 'thinking') return it('think', 'dots', 'Peer reads and thinks');
  if (t?.stopped && t.asks) return it('you', 'question', 'Asks you');
  if (t?.stopped || p?.stopped) return it('bad', 'stopped', 'Stopped');
  if (p) return { studio: it('work', 'bolt', 'Being made'), finished: it('you', 'play', 'Ready to approve'), changed: it('you', 'alert', 'Changed since'), approved: it('good', 'done', 'Approved') }[p.step] ?? it('work', 'bolt', p.step);
  if (t?.stage === 'closed') return it('good', 'done', 'Delivered');
  if (t?.stage === 'open') return it(s.turn === 'over' ? 'good' : 'you', 'pull', 'Pull request open');
  if (t?.stage) return it('work', 'bolt', atStep(t.stage));
  return it('calm', 'clock', s.ahead > 0 ? `After ${many(s.ahead, 'other')}` : 'Starts next');
};
// Where a piece of a large request stands. → { tone, icon, text }
export const pieceStand = ({ state, waits = [], held }) => { const [tone, icon, text] = {
  delivered: ['good', 'done', 'Delivered'], open: ['you', 'pull', 'Pull request open'], 'at work': ['work', 'bolt', 'At work'], given: ['work', 'bolt', 'Made by another Peer'], stopped: ['bad', 'stopped', 'Stopped'], refused: ['calm', 'close', 'Refused'], 'given up': ['calm', 'close', 'Given up'], blocked: ['calm', 'close', 'Cannot start'], failed: ['calm', 'close', 'Did not work'], 'left behind': ['calm', 'close', 'Left out'],
}[state] ?? ['calm', 'clock', waits.length > 0 ? `After ${waits.join(', ')}` : held ? 'Waits with the rest' : 'Starts next']; return { tone, icon, text }; };
export const merged = (pieces) => `${pieces.filter((p) => p.state === 'delivered').length} of ${many(pieces.length, 'piece')} delivered`;
// What the last look at the goal found, in one line.
const COURSE = { loop: 'it goes round, so it stopped', 'maybe loop': 'it was about to go round, so it stopped', drift: 'it moved away from your goal, so it stopped' };
export const lookLine = ({ reached, criteria, pieces, course }) => `Compared with your goal: ${reached} of ${many(criteria, 'criterion', 'criteria')} reached${pieces > 0 ? `, ${many(pieces, 'more piece')}` : ''}${COURSE[course] ? `, ${COURSE[course]}` : ''}`;
// A session of the list, as its conversation says it is by now.
export const upTo = (session, read) => ({ ...session, status: read.status, title: read.proposal?.title ?? session.title, task: read.task ? { stages: [], ...session.task, ...read.task } : session.task });
export const kindWord = (kind) => KIND[kind] ?? 'software';
export const track = ({ stage, stages }) => {
  const at = ['open', 'closed'].includes(stage) ? stages.length : stages.indexOf(stage);
  return stages.map((name, i) => ({ name, state: i < at ? 'done' : i === at ? 'now' : 'next' }));
};

// One answer from the options that were picked and the words that were typed.
export const answerText = (questions, picks, words) => [
  ...questions.flatMap((q, i) => (picks[i] === undefined || !q.options?.[picks[i]] ? [] : [questions.length === 1 ? q.options[picks[i]] : `${i + 1}. ${q.options[picks[i]]}`])), words.trim(),
].filter(Boolean).join('\n');

// The text of a proposal, as blocks: titles, lists, boxes, lines. What is not recognised stays as it is written.
export const blocksOf = (text) => {
  const blocks = []; let fence = null;
  for (const line of String(text).split('\n')) {
    if (/^\s*```/.test(line)) { if (fence) fence = null; else { fence = { type: 'code', lines: [] }; blocks.push(fence); } continue; }
    if (fence) { fence.lines.push(line); continue; }
    const title = /^#{1,6}\s+(.*)$/.exec(line); const item = /^\s*(?:[-*]|\d+[.)])\s+(?:\[([ xX])\]\s+)?(.*)$/.exec(line); const last = blocks.at(-1);
    if (title) blocks.push({ type: 'title', text: title[1] });
    else if (item) { const one = { box: item[1] !== undefined, text: item[2] }; if (last?.type === 'list') last.items.push(one); else blocks.push({ type: 'list', items: [one] }); }
    else if (line.trim() === '') { if (last?.type === 'text') blocks.push({ type: 'gap' }); }
    else if (last?.type === 'text') last.text += `\n${line}`;
    else if (last?.type === 'list' && /^\s+/.test(line)) last.items.at(-1).text += ` ${line.trim()}`;
    else blocks.push({ type: 'text', text: line });
  }
  return blocks.filter((b) => b.type !== 'gap');
};

// "asks you 3 question(s)", as a person would say it.
export const said = (text) => text.replace(/^stopped: it asks you: /, 'asks you: ').replace(/\b(\d+) question\(s\)/, (all, n) => many(Number(n), 'question'));

// What a machine says starts in lower case, as in a terminal; on its own line here, it is a sentence.
export const sentence = (text) => (text ? text[0].toUpperCase() + text.slice(1) : '');
export const STEP = { goal: 'its pieces', hidden: 'the hidden tests', test: 'the tests', plan: 'the plan', code: 'the code', review: 'the review', pr: 'the pull request' };
export const atStep = (stage) => `At ${STEP[stage] ?? stage}`;

// --- instances --------------------------------------------------------------------------------------
const LOST = {
  late: 'Slow to answer', unreachable: 'Does not answer', refused: 'Refuses this page', unknown: 'Not recognised', clock: 'Its clock is off', none: 'Not linked',
};
// What to do about a link that is not well, in one sentence.
export const LINK_HELP = {
  ok: 'The link works.', late: 'It took more than 10 seconds. It is asked again by itself.',
  unreachable: 'Check that the machine is on, that Peer runs there and that the tunnel is open.', refused: 'The link no longer gives this right. Its owner can invite this instance again.',
  unknown: 'What answers there does not know this link: it was removed, or another program holds the port.', clock: 'Set the clock of that machine, or of this one: they differ by more than 90 seconds, so nothing it says is believed.',
  none: 'It is one of the fleet’s machines, and no link reaches it. On that machine: "peer link invite", then follow it from here.',
};
export const answers = (s) => s.self || s.link?.state === 'ok' || s.link === null;
// Whether it is worth asking an instance for its state: one that is silent, that no link reaches, or whose link does not
// give this right would refuse each time. Until the fleet is known, it is asked.
export const mayRead = (instances, name) => { if (!instances) return true; const s = instances.find((i) => i.name === name); return Boolean(s) && answers(s) && s.may.includes('read'); };
export const stateOf = (s) => {
  const it = (key, tone, icon, text) => ({ key, tone, icon, text });
  if (!answers(s)) return it('silent', s.link.state === 'none' ? 'calm' : 'bad', { clock: 'clock', none: 'link', refused: 'lock' }[s.link.state] ?? 'silent', LOST[s.link.state]);
  if (s.loop === 'off') return it('off', 'bad', 'stopped', 'Loop off');
  if (s.loop === 'paused') return it('paused', 'you', 'pause', s.now.length > 0 ? 'Pausing' : 'Paused');
  if (s.loop === 'working' || s.now.length > 0) return it('working', 'work', 'bolt', 'Working');
  if (s.held.length > 0) return it('held', 'you', 'hold', 'Held back');
  return it('idle', 'calm', 'moon', 'Idle');
};
export const needsYou = (s) => answers(s) && (s.waiting > 0 || s.stopped > 0);
export const FILTERS = [
  { id: 'all', label: 'All', test: () => true }, { id: 'you', label: 'Need you', test: needsYou }, { id: 'working', label: 'Working', test: (s) => stateOf(s).key === 'working' },
  { id: 'held', label: 'Held back', test: (s) => ['paused', 'held', 'off'].includes(stateOf(s).key) }, { id: 'silent', label: 'Out of reach', test: (s) => !answers(s) },
];
export const counted = (instances) => FILTERS.map((f) => ({ ...f, count: instances.filter(f.test).length })).filter((f) => f.id === 'all' || f.count > 0);
// "3 instances, 1 needs you, 1 does not answer"
export const fleetLine = (instances) => {
  const need = instances.filter(needsYou).length; const lost = instances.filter((s) => !answers(s) && s.link.state !== 'none').length;
  return { count: many(instances.length, 'instance'), need: need === 0 ? 'nothing waits for you' : need === 1 ? '1 needs you' : `${need} need you`, lost: lost === 0 ? '' : lost === 1 ? '1 does not answer' : `${lost} do not answer`, calm: need === 0 };
};
// The first to look at comes first; the order holds between two refreshes that say the same.
export const inOrder = (instances) => { const rank = (s) => (s.self ? 0 : needsYou(s) ? 1 : answers(s) ? 2 : s.link.state === 'none' ? 4 : 3); return [...instances].sort((a, b) => rank(a) - rank(b) || (a.name < b.name ? -1 : 1)); };
export const machineLine = (s) => [({ macos: 'macOS', linux: 'Linux', windows: 'Windows' })[s.os] ?? s.os, !s.may?.includes('machine') && s.machine?.memory && `${s.machine.memory} GB`, s.version && `Peer ${s.version}`].filter(Boolean).join(' · ');

// Under its name on the fleet's page. One that was seen before says when at the bottom of its card, so nothing here denies it.
export const underName = (s) => machineLine(s) || (s.link?.state === 'none' ? 'Named in "fleet"' : s.link?.seen ? '' : 'Nothing known yet');

// What a link lets through is all this page may say: without "read" there are two counts and one word for the loop.
export const knowsState = (s) => s.self || s.may.includes('read');
// The figures of a card, and none that its link does not give. → [number, word, tone]
export const figuresOf = (s) => [[s.waiting, 'wait for you', 'you'], ...(knowsState(s) ? [[s.stopped, 'stopped', 'bad']] : []), [s.sessions.thinking + s.sessions.accepted, 'to come', '']];
// What a card says when no task and nothing that holds it back is known.
export const restLine = (s) => {
  if (!knowsState(s)) return 'Its link does not show what it does.';
  return { off: 'Nothing runs there. On that machine: "peer start".', paused: 'Nothing new starts until it is resumed.', working: 'It works.' }[s.loop] ?? 'Nothing to do right now. It looks for work by itself.';
};

// --- links ------------------------------------------------------------------------------------------
// An invitation is made by the owner, on the machine, and by nobody else.
export const ownerHere = (me) => Boolean(me.as.owner) && me.from === 'here';
export const mayInvite = (me) => ownerHere(me) && me.write;
// Why an instance does not show its machine, or gives no terminal: null when it does, or when it is not known yet.
export const whyClosed = (right, about, me) => {
  if (!about || about.may.includes(right) || (about.link && about.link.state !== 'ok')) return null;
  if (me.as.person && !me.may.includes(right)) return `Your address does not give "${right}". The owner of ${me.instance.name} adds it on that machine, in remote.people.${me.as.person}.may.`;
  if (right === 'terminal' && !me.write) return 'This page is read-only, and a terminal changes things. On the machine that serves it: peer config set dashboard.write true.';
  if (about.link && !about.link.may.includes(right)) return `The link to ${about.name} does not give this. On that machine, invite this instance again: peer link invite ${me.instance.name} --may ${[...new Set([...about.link.may, right])].join(',')} --projects all.`;
  return `Only the owner of ${about.name} opens it, on that machine: peer config set dashboard.${right} true${right === 'terminal' && !about.write ? ', and peer config set dashboard.write true' : ''}.`;
};
// Sonde and the terminal of an instance → [{ word, icon, to } or { word, icon, why }], nothing for one that does not answer.
export const waysOf = (about, me) => (!about || (about.link && about.link.state !== 'ok') ? [] : [['Sonde', 'machine', 'machine', sondeOf(about.name)], ['Terminal', 'terminal', 'terminal', hashOf('fleet', about.name, 'terminal')]].map(([word, icon, right, to]) => { const why = whyClosed(right, about, me); return { word, icon, ...(why ? { why } : { to }) }; }));
export const reposLine = (projects) => (projects.includes('all') ? 'every repository' : projects.length > 0 ? projects.join(', ') : 'no repository');
// What a hub could do with this invitation, one sentence for each thing it opens or leaves closed. `which`: none, some or all.
export const inviteSays = (may, which) => {
  const has = (r) => may.includes(r); const these = which === 'all' ? 'every repository, and of those added later' : 'these repositories';
  return [
    ...(has('read') ? [which === 'none' ? 'It sees whether this machine works, and the name of no repository.' : `It sees the state of ${these}.`] : []),
    ...(has('talk') ? [which === 'none' ? 'It can ask for nothing: that takes a repository.' : `It asks for work in ${which === 'all' ? 'every repository' : 'these repositories'}, and goes on with the sessions it opened.`] : []),
    ...(which === 'all' && has('control') ? ['It can pause and resume this whole machine, retry any task and send it back to a step.'] : has('control') ? [`It cannot pause or resume this machine: that takes every repository.${which === 'some' ? ' It can retry a task of these.' : ''}`] : ['It cannot pause, resume or retry anything.']),
    ...(has('work') ? [which === 'none' ? 'Its Peer can give no work here: that takes a repository.' : `Its Peer gives work to this one and asks it questions, for ${these}. What is delivered is code. This one takes work only once team.take says so.`] : []),
    ...(has('machine') || has('terminal') ? [which !== 'all' ? 'It sees nothing inside this machine and opens no terminal: that takes every repository.' : [has('machine') && `It sees this machine whole, in Sonde: its settings, its services, its processes, its files, its devices.${has('control') ? ' It changes the parts that dashboard.change names here.' : ''}`, has('terminal') && 'It opens a terminal here, and runs any command you could run yourself.'].filter(Boolean).join(' ')] : []),
  ];
};

// Where a tunnel ends on a machine. Written in two halves: no file of the page holds an address it could load from.
export const tunnelEnd = (port = '<port>') => `http:${'//'}127.0.0.1:${port}`;
// The end of a tunnel, as a person types it. Any other address stays as it is, and Peer says what is wrong with it.
export const addressOf = (text) => (/^127\.0\.0\.1:\d+\/?$/.test(text) ? `http:${'//'}${text}` : text).replace(/\/$/, '');

// --- projects ---------------------------------------------------------------------------------------
export const WHERE = { here: { icon: 'machine', text: 'On this machine only' }, git: { icon: 'link', text: 'On a git server' }, github: { icon: 'pull', text: 'At GitHub' } };
export const itemState = (i) => (i.state === 'merged' ? { tone: 'good', icon: 'done', text: 'Merged' } : i.state === 'closed' ? { tone: 'calm', icon: 'close', text: 'Closed' } : i.kind === 'pull' ? { tone: 'you', icon: 'pull', text: 'To read' } : i.taken ? { tone: 'work', icon: 'bolt', text: 'For Peer' } : { tone: 'calm', icon: 'hold', text: 'Waits' });
// A change as git writes it → its files, each with its lines, `most` of them in all. `left`: how many are not shown.
export const diffOf = (text, most = Infinity) => {
  const files = []; let seen = 0; let left = 0; let head = true;
  for (const line of text.replace(/\n$/, '').split('\n')) {
    if (line.startsWith('diff --git ')) { files.push({ name: / b\/(.*)$/.exec(line)?.[1] ?? line.slice(11), added: 0, gone: 0, what: '', lines: [] }); head = true; continue; }
    const f = files.at(-1); if (!f) continue;
    if (head && !line.startsWith('@@')) { if (/^new file/.test(line)) f.what = 'new'; else if (/^deleted file/.test(line)) f.what = 'removed'; else if (/^rename from/.test(line)) f.what = `was ${line.slice(12)}`; else if (/^Binary files/.test(line)) f.what = 'not text'; continue; }
    head = false; const kind = line.startsWith('@@') ? 'at' : line[0] === '+' ? 'added' : line[0] === '-' ? 'gone' : 'same'; if (kind === 'added') f.added += 1; if (kind === 'gone') f.gone += 1;
    if (seen < most) { f.lines.push({ kind, text: line }); seen += 1; } else left += 1;
  }
  return { files, left };
};

// --- the composer -----------------------------------------------------------------------------------
// What can be asked about this repository, and where. A kind that no machine makes is not offered.
export const choices = (repo, instance) => {
  const places = (repo?.instances ?? []).filter((p) => !instance || p.name === instance);
  return { places: repo?.instances ?? [], kinds: [...new Set(places.flatMap((p) => p.kinds))], parts: [...new Set(places.flatMap((p) => p.parts))] };
};

// Under the name of an instance: what is known of it, and nothing for what is not.
export const placeHint = (place, summary, me) => [place.name === me.instance.name ? 'This instance' : place.project && `As "${place.project}"`, summary && ['paused', 'off', 'held'].includes(stateOf(summary).key) && stateOf(summary).text.toLowerCase()].filter(Boolean).join(', ');
// Why it went there. Who may not read the fleet is told where, and no more: said twice, it is noise.
export const whyLine = ({ instance, why }) => (why && ![instance, `it went to ${instance}`].includes(why) ? `${sentence(why)}.` : '');

// --- what changed, said once to who does not see the screen -------------------------------------------
// `instances`: what the page knows of them now. A loop that starts or stops is no news of each of its sessions.
export const news = (before, after, instances) => {
  const was = new Map((before?.sessions ?? []).map((s) => [keyOf(s), s])); const were = new Map((before?.instances ?? []).map((s) => [s.name, s]));
  const said = (after.sessions ?? []).filter((s) => was.has(keyOf(s)) && standing(was.get(keyOf(s)), instances).text !== standing(s, instances).text).map((s) => `${s.title}: ${standing(s, instances).text}`);
  const seen = (after.instances ?? []).filter((s) => were.has(s.name) && answers(were.get(s.name)) !== answers(s)).map((s) => (answers(s) ? `${s.name} answers again` : `${s.name} stopped answering`));
  return [...seen, ...said].slice(0, 3).join('. ');
};

// --- the command palette ----------------------------------------------------------------------------
// Every word must be there; the start of the name counts most, then the start of a word.
export const rank = (items, query) => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean); if (words.length === 0) return items.filter((i) => !i.hidden);
  return items.map((item) => {
    const label = item.label.toLowerCase(); const all = `${label} ${(item.hint ?? '').toLowerCase()} ${item.group.toLowerCase()}`;
    const score = words.reduce((n, w) => (n < 0 || !all.includes(w) ? -1 : n + (label.startsWith(w) ? 4 : label.includes(` ${w}`) ? 3 : label.includes(w) ? 2 : 1)), 0);
    return { item, score };
  }).filter((r) => r.score > 0).sort((a, b) => b.score - a.score).map((r) => r.item);
};
