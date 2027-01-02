// PEER FROM A PHONE, by SMS or WhatsApp. The loop asks each channel for its messages; `remote-rules.mjs` judges them, and
// each accepted word plays what the command line already plays. Nothing listens. Off until peer.yaml names a channel.

import { randomInt } from 'node:crypto';
import { appendFileSync, chmodSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { channelOf } from './channels.mjs';
import { HOME, machine, Stop, stop } from '../../config.mjs';
import { freed, hindered } from '../../hindrance.mjs';
import { cloneGit, readTask, say, sleep, useProject, writeTask } from '../../host.mjs';
import { tell, waitingFor } from '../../notify.mjs';
import { OUTBOX } from '../../outbox.mjs';
import { conversationPage, cut, EMPTY, hasRead, isPaired, judge, mediumOf, offerFor, outgoing, pairingFor, routeTo, statusLine, unpaired, unread } from './remote-rules.mjs';
import { givesIn } from '../../orders.mjs';
import { tell as tellMind } from '../../mind/said.mjs';
import { accept, answer, cancel, openRequest, requestOf, standIn, wake } from '../../requests.mjs';
import { isRequest, listed } from '../../rules.mjs';
import { standWords } from '../../pieces.mjs';
import { newSecret } from '../totp.mjs';

const ROOT = join(HOME, 'remote'); const STATE = join(ROOT, 'state.json'); const LOCK = join(ROOT, 'lock'); const POLLED = join(ROOT, 'polled.json');
const HOUR = 3_600_000;

// --- what is remembered -----------------------------------------------------------------------------
// It holds the secrets of the phones. What cannot be read pairs nobody, and is never written over.
const usedOnPage = () => { try { return JSON.parse(readFileSync(join(HOME, 'dashboard-codes.json'), 'utf8')) ?? {}; } catch { return {}; } };
export const stateNow = () => {
  if (!existsSync(STATE)) return EMPTY;
  if (process.platform !== 'win32' && (statSync(STATE).mode & 0o077) !== 0) stop(`${STATE} can be read by others: chmod 600 it, and pair the phones again`);
  let read; try { read = JSON.parse(readFileSync(STATE, 'utf8')); } catch { /* said below */ }
  // A code given to the dashboard is used here too.
  if (read?.paired && read.seen) { const used = usedOnPage(); return { ...EMPTY, ...read, paired: Object.fromEntries(Object.entries(read.paired).map(([n, p]) => [n, { ...p, lastStep: Math.max(p.lastStep ?? -1, used[n] ?? -1) }])) }; }
  return stop(`${STATE} cannot be read: delete it, and pair the phones again`);
};
// The loop and the command line both write it. A lost write would let a code serve twice: one at a time.
const update = async (change) => {
  mkdirSync(ROOT, { recursive: true, mode: 0o700 }); if (process.platform !== 'win32') chmodSync(ROOT, 0o700);
  for (let i = 0; ; i += 1) {
    try { closeSync(openSync(LOCK, 'wx')); break; } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      // It is held for an instant: an old one was left by a crash.
      try { if (Date.now() - statSync(LOCK).mtimeMs > 30_000) rmSync(LOCK, { force: true }); } catch { /* just given back */ }
      if (i > 400) stop(`${LOCK} stays held: delete it if Peer is not running`);
      await sleep(100);
    }
  }
  try {
    const { state, ...rest } = change(stateNow());
    writeFileSync(`${STATE}.new`, JSON.stringify(state), { mode: 0o600 }); renameSync(`${STATE}.new`, STATE);
    return rest;
  } finally { rmSync(LOCK, { force: true }); }
};
const journal = (fact) => appendFileSync(join(ROOT, 'journal.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), ...fact })}\n`, { mode: 0o600 });
const safe = (text) => outgoing(text, { places: [HOME] });

// --- what each word does ----------------------------------------------------------------------------
const enabled = () => Object.entries(machine().projects).filter(([, p]) => p.enabled !== false).map(([n]) => n);
const known = (name) => (enabled().includes(name) ? name : stop(`no project "${name}". There is: ${enabled().join(', ') || 'none'}`));
const holds = (project, id) => ['talk.jsonl', 'task.json'].some((f) => existsSync(join(HOME, 'projects', project, 'state', id, f)));
// r1 exists in each project: it is named when several have one.
const placed = ({ project, id }) => {
  const found = (project === undefined ? enabled() : [known(project)]).filter((n) => holds(n, id));
  return found.length === 1 ? found[0] : stop(found.length === 0 ? `nothing here is called ${id}` : `several projects have ${id}: write ${found.map((n) => `${n} ${id}`).join(' or ')}`);
};
const request = (act) => { const project = placed(act); return isRequest(act.id) ? { project, id: act.id, key: `${project} ${act.id}` } : stop(`${act.id} is an issue, not a request`); };
const readable = (project, id) => { const r = requestOf(project, id); const { goal } = standIn(project)(r); return { ...r, asked: listed(r.questions ?? []), ...(goal?.pieces.length > 0 ? { stand: standWords(goal.pieces) } : {}) }; };
// `after` is kept once the answer has left: what was not sent was not read.
const read = (project, id, page, name) => {
  const p = conversationPage(readable(project, id), page, safe); const text = cut(p.text);
  return { reply: text, ready: true, ...(p.page ? { after: (s) => hasRead(s, name, `${project} ${id}`, { ...p, held: p.held || text !== p.text }) } : {}) };
};
// Counted now, not once the message has left: Peer may have answered meanwhile.
const follows = (project, id, name, channel) => { const told = requestOf(project, id).events.length; return (s) => ({ ...s, talks: { ...s.talks, [`${project} ${id}`]: { project, id, name, channel, told } } }); };
const later = (paused) => (paused ? ' Peer is paused: it answers after "resume".' : ' I send you what Peer answers.');
const word = () => Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('');

// Stopping or changing the work of others takes more than the right to ask.
const maySteer = (name) => { const { may = [] } = machine().remote.people[name] ?? {}; return may.includes('control') && may.includes('read'); };
const VERBS = {
  status: async (_, { at, loop }) => { const p = loop.picture(); return { reply: statusLine({ ...p, waits: waitingFor({ ...p, projects: p.projects.filter((x) => x.enabled), hindrances: loop.held() }, at).length }, at) }; },
  waiting: async (_, { at, loop }) => { const p = loop.picture(); return { reply: waitingFor({ ...p, projects: p.projects.filter((x) => x.enabled), hindrances: loop.held() }, at).map((w) => `- ${w.text}`).join('\n') || 'Nothing waits for you' }; },
  read: async (act, { name }) => { const { project, id } = request(act); return read(project, id, act.page, name); },
  pause: async ({ text }, { loop }) => { loop.pause(text); return { reply: 'Paused: the current task ends first.' }; },
  resume: async (_, { loop }) => { loop.resume(); return { reply: 'The loop goes on.' }; },
  remind: async (act, { loop }) => { const project = placed(act); useProject(project); loop.remind(isRequest(act.id) ? act.id : Number(act.id), act.hours); return { reply: `${project} ${act.id}: told again later if it still waits.` }; },
  // They change no rule of the work: the model that leads it reads them before its next decision (src/mind/said.mjs).
  tell: async (act, { name, loop }) => { const project = placed(act); useProject(project); tellMind(isRequest(act.id) ? act.id : Number(act.id), act.text, name); return { reply: `${project} ${act.id}: received.${loop.isPaused() ? ' Peer is paused: it is read after "resume".' : ' It is read before the next decision.'}` }; },
  // The words are data for the usual conversation: the model asks or proposes, and nothing is developed before `go`.
  talk: async ({ project, text }, { name, channel, loop }) => { const { number } = openRequest(known(project), text, undefined, { apart: !maySteer(name) }); return { reply: `${project} ${number}: received.${later(loop.isPaused())}`, after: follows(project, number, name, channel) }; },
  answer: async (act, { name, channel, loop }) => { const { project, id } = request(act); answer(project, id, act.text); return { reply: `${project} ${id}: received.${later(loop.isPaused())}`, after: follows(project, id, name, channel) }; },
  go: async (act, { name }) => {
    const { project, id, key } = request(act); const { proposal, status } = requestOf(project, id);
    if (status !== 'proposed') stop(`${key} has no proposal to accept: it is ${status}`);
    const missing = unread(stateNow(), name, key, proposal.revision);
    if (missing) stop(`${key}: ${missing}. Send: read ${key}`);
    if (proposal.about && !maySteer(name)) stop(`${key} is about a task under way: that takes the right "control"`);
    const gives = givesIn(proposal.body); if (gives && !maySteer(name)) stop(`${key} has Peer merge ${gives === 'waives' ? 'without one of its safeguards' : 'by itself (effort "sama")'}: that takes the right "control"`);
    const { over } = accept(project, id, proposal.revision); return { reply: over ? `${key} is accepted: ${over}.` : `${key} is accepted and goes next.` };
  },
  drop: async (act) => { const { project, id, key } = request(act); cancel(project, id); return { reply: `${key} is given up.` }; },
  approve: async (act, { at }) => {
    const project = placed(act); useProject(project);
    const task = readTask(act.id); const native = task.stopped?.native;
    const files = native ? cloneGit('diff', '--no-ext-diff', '--no-textconv', '--name-only', '-z', native.base, native.head).split('\0').filter(Boolean).length : 0;
    const { offer, text } = offerFor(task, { project, id: act.id, files, word: word(), at });
    return { reply: text, offer };
  },
  yes: async ({ project, id, head }) => {
    useProject(known(project)); const { stopped, ...task } = readTask(id); const native = stopped?.native;
    if (!native || native.head !== head || native.suspect.length > 0 || native.more > 0) stop(`${project} ${id} has changed since: nothing is approved`);
    // Like --native: the gate compares it with the commit it is about to run, and this one only.
    writeTask(id, { ...task, retries: 0, approved: head }); wake();
    return { reply: `${project} ${id}: head ${head.slice(0, 8)} is approved, the task goes on.` };
  },
};

// --- one message, one look --------------------------------------------------------------------------
const theLoop = async () => { const [l, h] = await Promise.all([import('../../loop.mjs'), import('../../hindrance.mjs')]); return { picture: l.picture, pause: l.pause, resume: l.resume, remind: l.remind, held: h.noted, isPaused: h.paused }; };
// `ready`: a page of a conversation, already searched as a whole.
const send = (doors, { channel, to }, text, { ready = false } = {}) => doors(channel).send(to, ready ? text : cut(safe(text).text));

export const handle = async (message, { channel, remote, doors, at, loop }) => {
  const medium = mediumOf(remote.channels[channel]);
  const { name, reply, act, alarm, log } = await update((s) => judge(message, s, { remote, medium, at }));
  if (log) journal({ who: name, channel, did: log, ...(act?.project && { project: act.project }), ...(act?.id && { id: act.id }) });
  if (alarm) { say(alarm); tell(alarm); }
  let done = { reply };
  if (act) {
    try { done = await VERBS[act.verb](act, { name, channel, at, loop: loop ?? await theLoop() }); } catch (e) {
      if (!(e instanceof Stop)) say(`remote ${act.verb}: ${e.stack}`);
      done = { reply: e instanceof Stop ? `Not done: ${e.message}` : 'Peer itself failed: its log says why.' };
    }
    if (log) say(`${name}, from a phone: ${act.verb}${act.id ? ` ${act.id}` : ''}`);
  }
  if (done.offer) await update((s) => ({ state: { ...s, offers: { ...s.offers, [name]: done.offer } } }));
  if (!done.reply) return;
  try { await send(doors, { channel, to: remote.people[name][medium] }, done.reply, done); } catch (e) { say(`no answer could be sent to ${name}: ${e.message}`); if (act?.verb === 'read') return; }
  if (done.after) await update((s) => ({ state: done.after(s) }));
};

// What could not be sent is tried again, later and later. Each try is written down before it is made: a message costs
// money, and a disk that is full must not repeat it for ever.
const WAITS = [1, 5, 15, 30].map((m) => m * 60_000);
const tried = (before, at) => { const n = (before?.n ?? 0) + 1; return { n, next: at + (WAITS[n - 1] ?? HOUR) }; };

// What Peer answered to a conversation held from a phone goes back to that phone.
const TRIES = 3;
const answers = async ({ remote, doors, at }) => {
  const change = (key, how) => update((s) => ({ state: { ...s, talks: Object.fromEntries(Object.entries(s.talks).flatMap(([k, v]) => { const next = k === key ? how(v) : v; return next ? [[k, next]] : []; })) } }));
  for (const [key, t] of Object.entries(stateNow().talks)) {
    let r; try { r = requestOf(t.project, t.id); } catch { /* its project is gone */ }
    if (!r || ['accepted', 'cancelled'].includes(r.status)) { await change(key, () => null); continue; }
    const count = r.events.length;
    if (r.status === 'thinking' || count <= t.told) continue;
    // Its tries are those of this very answer.
    const past = t.trying?.count === count ? t.trying : undefined;
    if (past && at < past.next) continue;
    const route = routeTo(t.name, { remote, state: stateNow(), at, prefer: t.channel }); const trying = { count, ...tried(past, at) }; const last = trying.n >= TRIES;
    // Without a way to reach the phone, or after the last try, `read` still asks for it.
    const over = ({ trying: gone, ...v }) => ({ ...v, told: count });
    await change(key, (v) => (!route || last ? over(v) : { ...v, trying }));
    if (!route) continue;
    const page = read(t.project, t.id, 1, t.name);
    try { await send(doors, route, page.reply, page); } catch (e) { say(`${key}: its answer could not be sent to ${t.name}${last ? '' : ', it is tried again'}: ${e.message}`); continue; }
    await change(key, over); if (page.after) await update((s) => ({ state: page.after(s) }));
  }
};
// The notices of the screen, for the people named in remote.notify: one line of LEFT for each person still to tell.
const LEFT = join(ROOT, 'notices.json'); const MOST = 20;
const left = () => { try { const v = JSON.parse(readFileSync(LEFT, 'utf8')); return Array.isArray(v) ? v : []; } catch { return []; } };
const keepLeft = (all) => { if (all.length === 0) return rmSync(LEFT, { force: true }); writeFileSync(`${LEFT}.new`, JSON.stringify(all), { mode: 0o600 }); return renameSync(`${LEFT}.new`, LEFT); };
const notices = async ({ remote, doors, at }) => {
  const taken = `${OUTBOX}.taken`; let waiting = left();
  // One that is still there was left by a crash.
  if (existsSync(OUTBOX) && !existsSync(taken)) renameSync(OUTBOX, taken);
  if (existsSync(taken)) {
    const fresh = readFileSync(taken, 'utf8').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }).filter((n) => at - n.at < HOUR);
    waiting = [...waiting, ...fresh.slice(-5).flatMap(({ at: when, text }) => remote.notify.map((name) => ({ at: when, text, name })))].slice(-MOST);
    keepLeft(waiting); rmSync(taken);
  }
  waiting = waiting.filter((n) => at - n.at < HOUR && remote.notify.includes(n.name));
  for (const notice of [...waiting]) {
    if (at < (notice.next ?? 0)) continue;
    const gone = () => { waiting = waiting.filter((n) => n !== notice); keepLeft(waiting); };
    const route = routeTo(notice.name, { remote, state: stateNow(), at });
    if (!route) { say(`${notice.name} is not told: not paired, or no channel reaches them now`); gone(); continue; }
    Object.assign(notice, tried(notice, at)); keepLeft(waiting);
    try { await send(doors, route, notice.text); gone(); } catch (e) { say(`${notice.name} could not be told: ${e.message}`); }
  }
  if (left().length !== waiting.length) keepLeft(waiting);
};

const MISSES = 3; const LONGEST_WAIT = 5 * 60_000;
// One look at every channel. A channel that fails is left alone for longer and longer, and never stops the work.
export const look = async (remote, { doors, failing, at = Date.now(), loop }) => {
  const names = Object.keys(remote.channels);
  Object.keys(failing).filter((n) => !names.includes(n)).forEach((n) => { delete failing[n]; freed(`remote ${n}`); });
  if (names.length === 0) return;
  for (const channel of names) {
    if (failing[channel]?.until > at) continue;
    let messages;
    try {
      messages = await doors(channel).poll(at);
      if (failing[channel]) { freed(`remote ${channel}`); delete failing[channel]; }
      mkdirSync(ROOT, { recursive: true, mode: 0o700 }); writeFileSync(POLLED, JSON.stringify({ ...polled(), [channel]: at }));
    } catch (e) {
      const misses = (failing[channel]?.misses ?? 0) + 1;
      failing[channel] = { misses, until: misses < MISSES ? 0 : at + Math.min(LONGEST_WAIT, 60_000 * 2 ** (misses - MISSES)) };
      if (misses >= MISSES) hindered(`remote ${channel}`, { text: `messages of "${channel}" cannot be read: ${e.message.slice(0, 200)}`, remedy: 'the work goes on; "peer remote" says more' });
      continue;
    }
    for (const m of messages.sort((a, b) => a.at - b.at)) {
      try { await handle(m, { channel, remote, doors, at: Date.now() > at ? Date.now() : at, loop }); } catch (e) { say(`a message from "${channel}" was not handled: ${e.message}`); }
    }
  }
  await answers({ remote, doors, at }); await notices({ remote, doors, at });
};
const polled = () => { try { return JSON.parse(readFileSync(POLLED, 'utf8')); } catch { return {}; } };
// A door is opened once: asking the keychain every twenty seconds would be heavy. It is opened again when its settings
// change, or when it fails.
const doorsOf = (options = {}) => {
  const open = {};
  return (remote, failing) => (name) => {
    const c = remote.channels[name]; const key = JSON.stringify(c);
    if (open[name]?.key !== key || failing[name]) open[name] = { key, door: channelOf(c, options) };
    return open[name].door;
  };
};

// Beside the loop. The settings are read at each look, so a channel that is added or removed counts at once; without
// one, the look ends there: no request leaves.
export const keep = (settings, options) => {
  const failing = {}; const doors = doorsOf(options); let timer; let ended = false; let said = '';
  const round = async () => {
    let seconds = 20;
    try { const { remote } = settings(); seconds = remote.poll_seconds; await look(remote, { doors: doors(remote, failing), failing }); said = ''; } catch (e) { if (said !== e.message) say(`remote control: ${e.message}`); said = e.message; }
    if (!ended) timer = setTimeout(round, seconds * 1000).unref();
  };
  timer = setTimeout(round, 0).unref();
  return () => { ended = true; clearTimeout(timer); };
};

// --- at the machine ---------------------------------------------------------------------------------
const LEAVES = 'what leaves: what Peer is doing, what waits for you, its questions and proposals. No code, no log, no secret';
const person = (name) => { const { people } = machine().remote; return Object.hasOwn(people, name ?? '') ? people[name] : stop(`person: ${Object.keys(people).join(' or ') || 'none is described yet, see "peer help remote"'}`); };
const pair = async (name) => {
  const p = person(name);
  // It is shown here and nowhere else: never into a file, a log or another program.
  if (!process.stdout.isTTY) stop('peer remote pair shows a secret: run it in a terminal');
  const secret = newSecret(); const code = String(randomInt(1e8)).padStart(8, '0');
  await update((s) => ({ state: pairingFor(s, name, { secret, code, at: Date.now() }) }));
  console.log(`
1. In an authenticator app on ${name}'s phone, add an account by hand, time based, 6 digits:
     ${secret.match(/.{4}/g).join(' ')}
   or open this address there:
     otpauth://totp/Peer:${name}?secret=${secret}&issuer=Peer
2. Within 10 minutes, from ${[p.sms && 'the SMS number', p.whatsapp && 'the WhatsApp number'].filter(Boolean).join(' or ')}, send to Peer:
     pair ${code}

Whoever holds both that phone and this secret commands Peer. Clear this screen afterwards. The loop must run: peer start`);
};
// Paired in the terminal of this machine, for the console (src/interfaces/console/people.mjs): the app has shown a good code, and no phone has
// spoken. `numbers: false` is no number at all, so nothing opens by SMS or WhatsApp until "peer remote pair".
export const pairHere = (name, { secret, step, at }) => update((s) => { const rest = unpaired(s, name); return { state: { ...rest, paired: { ...rest.paired, [name]: { secret, since: at, lastStep: step, wrong: 0, numbers: false } } } }; });
const consoleOnly = (s, name) => s.paired[name]?.numbers === false;
const show = () => {
  const { remote } = machine(); const s = stateNow(); const last = polled();
  if (Object.keys(remote.channels).length === 0) return console.log('Remote control is off: no channel in peer.yaml. "peer help remote" says how to open one.');
  const names = Object.entries(remote.channels).map(([n, c]) => `  ${n}  ${c.whatsapp ? 'WhatsApp' : 'SMS'} by ${c.kind}, ${last[n] ? `read ${new Date(last[n]).toLocaleString()}` : 'never read yet'}`);
  const people = Object.entries(remote.people).map(([n, p]) => { const on = ['sms', 'whatsapp'].filter((m) => isPaired(s, n, m, p[m])); return `  ${n}  may ${(p.may ?? []).join(', ')}; ${on.length > 0 ? `paired for ${on.join(' and ')} since ${new Date(s.paired[n].since).toLocaleString()}` : consoleOnly(s, n) ? `paired for the console only${p.sms || p.whatsapp ? `; for the phone: peer remote pair ${n}` : ''}` : `not paired: peer remote pair ${n}`}`; });
  return console.log(['CHANNELS', ...names, '', 'PEOPLE', ...(people.length > 0 ? people : ['  none']), '', `approval from a phone: ${remote.approve}`, `messages from unknown numbers, left without an answer: ${s.dropped.strangers}`, LEAVES].join('\n'));
};
export const remoteCommand = async ([action, name], options) => {
  if (action === undefined) return show();
  if (action === 'pair') return pair(name);
  if (action === 'unpair') {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(name ?? '')) stop('usage: peer remote unpair <person>');
    await update((s) => ({ state: unpaired(s, name) })); return say(`${name} is no longer paired: that phone commands nothing`);
  }
  if (action === 'test') {
    const p = person(name); const { remote } = machine(); const doors = doorsOf(options)(remote, {});
    const reach = Object.entries(remote.channels).filter(([, c]) => p[mediumOf(c)] !== undefined);
    if (reach.length === 0) stop(`no channel reaches ${name}`);
    for (const [n, c] of reach) { await send(doors, { channel: n, to: p[mediumOf(c)] }, 'Peer: this channel works.'); say(`"${n}": sent to ${name}`); }
    return undefined;
  }
  return stop('usage: peer remote [pair | unpair | test] <person>');
};
// Nothing is sent to check: "peer remote test" does it.
export const doctorLines = async ({ secret } = {}) => {
  const { remote } = machine(); const channels = Object.entries(remote.channels);
  if (channels.length === 0) return [];
  const { secretOf } = await import('./channels.mjs'); const kept = secret ?? secretOf;
  const has = (c) => { try { return kept(c) ? null : 'its secret is missing: docs/interfaces/remote.md says where to put it'; } catch (e) { return e.message; } };
  let state; try { state = stateNow(); } catch (e) { return [{ ok: false, good: '', bad: e.message }]; }
  const unheard = Object.entries(remote.people).filter(([n, p]) => !['sms', 'whatsapp'].some((m) => isPaired(state, n, m, p[m]))).map(([n]) => n);
  // Whoever only opens the page misses nothing.
  const waiting = unheard.filter((n) => !consoleOnly(state, n)); const paged = unheard.filter((n) => consoleOnly(state, n));
  return [
    ...channels.filter(([, c]) => c.kind === 'twilio').map(([n, c]) => { const bad = has(c); return { ok: !bad, good: `remote channel ${n}: its secret is there`, bad: `remote channel ${n}: ${bad}` }; }),
    { ok: true, good: `remote control, ${LEAVES}` }, ...(waiting.length > 0 ? [{ ok: true, good: `remote control: ${waiting.join(', ')} not paired yet` }] : []),
    ...(paged.length > 0 ? [{ ok: true, good: `remote control: ${paged.join(', ')} paired for the console only` }] : []),
  ];
};
