// THE LOOP: choose, work, tidy up, start again, and never stay stuck.
//
// The loop itself does almost nothing: each turn is a new process (`peer turn <project>`), so Peer's own code and
// every YAML file are read again each time, and a turn that crashes takes nothing else down. Projects take turns.

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, rmSync, statSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BadSettings, HOME, HostFailure, machine, Offline, policyFor, Spent, Stop, stop, Taken } from './config.mjs';
import { mayClaim } from './fleet.mjs';
import { forget } from './handoff.mjs';
import {
  activity, adopt, agentNamed, alone, APP, cloneGit, doingIn, engineReady, fetchBase, LOGS, P, PAUSE_FILE, policy, project, readTask, replaceWorkTree, run, say, sleep, tryGit, useProject, wanted, writeTask, baseRef, ghBeside,
} from './host.mjs';
import { choosing, keepWaiting, lanes, leave, letGo, records, reserve, runHere, Waits, writersNow } from './lanes.mjs';
import { keepAll } from './seams.mjs';
import { dropNote } from './change.mjs';
import { someoneWaits } from './asks.mjs';
import { answerAll } from './clarify.mjs';
import { freed, hindered, hindrances, missed, modelRemedy, modelRestarted, networkDown, noted, observed, paused } from './hindrance.mjs';
import { keepTold, notices, reminderFile, tell, waitingFor } from './notify.mjs';
import { toPhones } from './outbox.mjs';
import { EFFORTS, WHOLE } from './orders.mjs';
import { closeTask, heldFast, mayGoFurther, reopened, spokenTo, tidy } from './pipeline.mjs';
import { isDue, requests, standIn } from './requests.mjs';
import { goalToRead, goOn, lookAtGoal, tendGoals } from './goal.mjs';
import { advanceProduction, nextProduction, productionOf, toDeliver } from './productions.mjs';
import { latestEngine, refreshEngine, restart, serviceState } from './services.mjs';
import { issueGraph } from './graph.mjs';
import { leadsOn } from './lead.mjs';
import { readNext, toRead } from './pulls.mjs';
import { sayByHand } from './remarks.mjs';
import { standingHere } from './standing.mjs';
import { keepIssues } from './steer.mjs';
import { isRequest, nameOf, taskOrder, taskToResume } from './rules.mjs';
import { crowded, nameIn, SLOT, WRITERS } from './slots.mjs';
import { plain } from './status.mjs';
import { isAway } from './team/contract.mjs';
import { tendMinds } from './mind/goal.mjs';
import { asked as questionsOf, share as shareOut } from './team/share.mjs';
import { tendTaken } from './team/taken.mjs';

const WORKED = 0; const IDLE = 10; const RETRY = 11; const NO_MODEL = 12; const AWAY = 13;

export const pause = (why = '') => { writeFileSync(PAUSE_FILE, why); say('pausing: the current task ends first'); };
export const resume = () => { rmSync(PAUSE_FILE, { force: true }); say('the loop goes on'); };

const readable = (n) => { try { return readTask(n); } catch (e) { return { stage: 'unreadable', stopped: { reason: `unreadable state: ${e.message}` } }; } };
export const tasks = () => (existsSync(P.state) ? readdirSync(P.state) : []).filter((n) => /^[1-9]\d*$/.test(n) || isRequest(n)).map((n) => ({ number: isRequest(n) ? n : Number(n), ...readable(n) }))
  // A folder with neither a branch nor a stop, and that nobody else has, is a false start: the issue is still to take.
  .filter((t) => (t.branch || t.stopped || t.given) && t.stage !== 'studio');

// One page at a time takes over a minute with thousands of issues: they are read ten at a time, until one is empty.
const PAGES = 10;
const pagesOfIssues = async () => {
  const page = async (n) => { const text = await ghBeside('api', `repos/${P.repo}/issues?state=open&per_page=100&page=${n}`); return JSON.parse(text); };
  const pages = [await page(1)];
  while (pages.at(-1).length > 0 && !(pages.length === 1 && pages[0].length < 100)) pages.push(...await Promise.all(Array.from({ length: PAGES }, (_, i) => page(pages.length + 1 + i))));
  // An issue opened meanwhile pushes the others down: one may then be read twice.
  return [...new Map(pages.flat().map((i) => [i.number, i])).values()];
};
export const openIssues = async () => (await pagesOfIssues())
  .filter((i) => !i.pull_request)
  .map((i) => ({
    number: i.number, title: i.title, body: i.body ?? '', state: 'OPEN', authorAssociation: i.author_association, labels: i.labels,
    milestone: i.milestone && { title: i.milestone.title, dueOn: i.milestone.due_on },
  }));
// In a fleet, an issue that another machine took is left alone for a while, then looked at again: that one may give it up.
const LEFT = 6 * 3_600_000;
const elsewhere = () => (machine().fleet && existsSync(P.state) ? readdirSync(P.state) : []).filter((n) => /^[1-9]\d*$/.test(n) && Date.now() - (readable(n).taken ?? 0) < LEFT).map(Number);
export const candidates = async () => {
  const p = project(); const { pick, native } = policy();
  const open = await openIssues(); const { nodes } = issueGraph(open);
  keepIssues(open);
  return taskOrder(open, { chain: new Map(nodes.map((n) => [n.number, n.chain])), pick, native, seen: new Set([...tasks().map((t) => t.number), ...elsewhere()]), issues: p.issues, selection: p.selection, sensitive: p.sensitive });
};

// Nobody edits the clone: it always moves straight ahead.
export const syncClone = () => {
  fetchBase();
  const r = run('git', ['-c', 'core.hooksPath=/dev/null', '-C', P.clone, 'merge', '-q', '--ff-only', baseRef()]);
  if (r.code !== 0) { say(`${P.clone} was modified, it is set back to ${baseRef()}`); cloneGit('reset', '-q', '--hard', baseRef()); }
  // The page shows where the project stands; a reading that fails stops nothing.
  try { standingHere(); } catch (e) { if (e instanceof BadSettings) throw e; say(`${P.name}: its state was not read, ${e.message.slice(0, 200)}`); }
};

const noteStop = (number, reason, more = {}) => {
  writeTask(number, { ...readTask(number), retries: 0, stopped: { reason: reason.slice(0, 4000), ...more, when: new Date().toISOString() } });
  say(`${nameOf(number)} stopped: ${reason}`);
};
// What its effort could not do, a higher one may.
const goFurther = (number) => `\n"peer retry ${number}" tries again. "peer retry ${number} --effort max" does not stop there: it looks again at what holds it, for as long as it takes`;
const SICK = join(HOME, nameIn('sick'));
// The setting that could not be read during this turn, or what ended it, if any.
let trouble;

// The machine failed, or the work did: the first is tried again, the second waits for a human.
const failed = (number, e, more) => {
  if (e instanceof BadSettings) { trouble = e; say(e instanceof Spent ? e.message : `waiting for a setting to be corrected: ${e.message}`); return RETRY; }
  // Expected between several machines: nobody has to be told, and the next issue is taken.
  if (e instanceof Taken && machine().fleet) { writeTask(number, { stage: 'ready', taken: Date.now() }); say(`${nameOf(number)} belongs to another machine: ${e.message.split('\n')[0]}`); return WORKED; }
  const itsFault = e instanceof Stop && !(e instanceof HostFailure);
  // A person stopped it, or what held it was seen again and ends it: that is written already, in better words.
  if (itsFault && readTask(number).stopped) { say(`${nameOf(number)} stopped: ${readTask(number).stopped.reason}`); rmSync(SICK, { force: true }); return WORKED; }
  // Nobody can reach GitHub: whatever this machine failed to do, a dependency to download for example, may come from
  // there. The task does not pay for it.
  if (!itsFault && networkDown()) { say(`${nameOf(number)} waits for the network: ${e.message.slice(0, 300)}`); return RETRY; }
  const retries = itsFault ? 0 : (readTask(number).retries ?? 0) + 1;
  if (!itsFault && retries < 3) { writeTask(number, { ...readTask(number), retries }); say(`${nameOf(number)}: this machine failed, I will try again: ${e.message.slice(0, 600)}`); return RETRY; }
  // `itself`: it had tried all it could, and no approval or decision of a person is missing. A goal then takes another way.
  const itself = itsFault && !more?.native && !more?.assets && !more?.script && !more?.delivered && !e.person;
  // "max" and "sama" do not stop there: the next turn sees the difficulty again (src/again.mjs).
  if (itself && e.tried && heldFast(number, e.message)) { rmSync(SICK, { force: true }); return WORKED; }
  const further = Boolean(itself && e.tried && mayGoFurther(number));
  noteStop(number, e instanceof Stop ? `${e.message.slice(0, 3600)}${further ? goFurther(number) : ''}` : `Peer crashed: ${e.stack}`, { ...more, ...(itself ? { itself } : {}), ...(e.asks ? { asks: true } : {}), ...(further ? { further } : {}) });
  // Two tasks in a row fell on the machine: it is not them. The queue waits for a human.
  if (itsFault) rmSync(SICK, { force: true });
  else if (existsSync(SICK)) { rmSync(SICK); pause('two failures in a row come from this Mac'); }
  else writeFileSync(SICK, String(number));
  return WORKED;
};
// On this screen, and to the phones that peer.yaml names.
const announce = (text) => { tell(text); toPhones(text); };
// Good news stays silent unless it was asked for.
const finished = (number) => { const { stage, refused, url, branch } = readTask(number); if (stage === 'closed' && machine().fleet) forget(branch); if (stage === 'closed' && !refused && machine().notify.done) announce(`${P.name} ${nameOf(number)} is delivered: ${url}`); };
const LAST = () => join(P.root, 'last-turn');
const studioTurn = async (r) => {
  writeFileSync(LAST(), 'studio');
  const { digest } = productionOf(P.name, r); const { made } = readTask(r.number);
  writeTask(r.number, { ...readTask(r.number), stage: 'studio' });
  try {
    await alone(() => advanceProduction(r.number), { wait: true });
    rmSync(SICK, { force: true });
    writeTask(r.number, { stage: 'studio', ...(made ? { made } : {}) });
    return WORKED;
  } catch (e) { return failed(r.number, e, { digest }); }
};

// One turn for one project. Software and studio alternate when both have work: neither waits for the other to end.
export const turn = async () => {
  const { name } = P;
  trouble = undefined;
  try { return await share(); } catch (e) { trouble = e; throw e; } finally {
    const said = trouble && `${name}: ${trouble.message.replace(/\s+/g, ' ').slice(0, 300)}`;
    if (!said) freed(`turn of ${name}`);
    // A setting stays wrong until a person corrects it; anything else is first tried again.
    else if (trouble instanceof BadSettings) hindered(`turn of ${name}`, { text: said, misses: undefined, remedy: trouble instanceof Spent ? 'Peer goes on by itself' : 'correct it, Peer reads it again by itself' });
    else missed(`turn of ${name}`, { text: said, remedy: '"peer logs loop"; Peer tries again by itself' });
  }
};
const share = async () => {
  if (!mayClaim(machine())) { say('this machine takes no task: its role in the fleet is another one'); return IDLE; }
  // The other slots only write software; the rest is the main one's.
  if (SLOT > 0) return crowdTurn();
  const made = nextProduction(P.name);
  // A film needs neither GitHub nor the text model. Whoever sent a message is answered first.
  if (made && !someoneWaits(P.name) && !(existsSync(LAST()) && readFileSync(LAST(), 'utf8') === 'studio')) return studioTurn(made);
  let code; try { code = await softwareTurn(); } catch (e) {
    const cut = e instanceof Offline && networkDown();
    if (!made && !cut) throw e;
    say(`no software this time: ${e.message.slice(0, 300)}`); code = cut ? RETRY : IDLE;
  }
  // Nothing to do here, and a neighbour at work for this project: it may ask something, or deliver, at any minute.
  if (code === IDLE && !made && tasks().some(isAway)) return AWAY;
  return code === WORKED || !made ? code : studioTurn(nextProduction(P.name) ?? made);
};
// On this Mac, any model that answers will do here: each step then asks for its own.
const modelAnswers = async () => {
  const first = agentNamed(); const own = first.url.includes(`127.0.0.1:${machine().engine.port}`);
  const cause = own ? 'model' : first.provider ? `provider ${first.provider.name}` : `model at ${new URL(first.url).host}`;
  if (await engineReady(own ? {} : { agent: first })) { freed(cause); return true; }
  // A command played by hand may have taken the memory back: that server is not dead.
  if (activity() || wanted() === null) return false;
  const tried = own && noted().model?.restarted;
  missed(cause, tried ? {} : { text: `the ${own ? 'model server' : cause} does not answer`, remedy: own ? '"peer logs engine" says why' : first.provider ? 'Peer tries again by itself' : 'start that server, Peer goes on by itself' });
  return false;
};
// These two begin with what others delivered: without the network they wait, and playing them would only prepare for nothing.
const NEEDS_GITHUB = ['merge', 'pr'];
// What this machine carries itself, and not what waits for a person or for a neighbour.
const underWay = (known) => known.filter((t) => !['open', 'closed'].includes(t.stage) && !t.stopped && !isAway(t));
// Neighbours: what they say and deliver, what the mind of each goal makes of it, and what they may make while this machine goes on with
// something else. `here`: the work that begins or goes on in this very slot.
const neighbourhood = (busy = () => underWay(tasks()).length > 0 || askedFor(tasks()).some((r) => !r.of), here = null) => shareOut({ busy, here, lead: (options) => tendMinds({ busy, ...options }) });
// Between two steps the model is free: whoever waits for an answer gets it, here or at a neighbour's.
const between = async (number) => { await answerAll(); await neighbourhood(() => true, number); };
const online = () => { if (networkDown()) return false; try { syncClone(); return true; } catch (e) { if (e instanceof Offline && networkDown()) return false; throw e; } };
// A pull request that GitHub refuses to read does not stop the others.
const followPulls = (known) => known.filter((t) => t.stage === 'open').forEach((t) => { try { closeTask(t.number, { quiet: true }); finished(t.number); } catch (e) { say(`${nameOf(t.number)}: not followed, ${e.message.slice(0, 200)}`); } });
// Sent back by a person: a stopped task starts again, and an open pull request goes back to work.
const heardAll = () => tasks().forEach((t) => { try { reopened(t.number); } catch (e) { if (e instanceof BadSettings) throw e; say(`${nameOf(t.number)}: not sent back, ${e.message.slice(0, 200)}`); } });
const stillOpen = (known) => known.filter((t) => t.stage === 'open' && readTask(t.number).stage === 'open').length;
// A piece waits for those it needs, and what a person asks for in one piece does not wait behind the twelve of a goal.
const askedFor = (known) => { const all = requests(P.name); return all.filter((r) => r.status === 'accepted' && (!r.kind || toDeliver(P.name, r)) && !r.proposal.about && !r.proposal.goal && !known.some((t) => t.number === r.number) && isDue(P.name, r, all)).sort((a, b) => Number(Boolean(a.of)) - Number(Boolean(b.of))); };
// All its pieces are settled: whether the goal is reached is asked before anything new begins.
const goalRead = async (number) => { const said = await lookAtGoal(number); if (said && machine().notify.done) announce(`${P.name} ${said}`); return WORKED; };
// The queue is empty: Peer looks at where the project stands, and proposes the next step when it may (`lead: idle`).
const nothingLeft = async () => {
  if (await leadsOn()) return WORKED;
  say(`${P.name}: no issue is ready`); return IDLE;
};
// Follow the pull requests, have the next one read, or carry one task as far as it goes. Without the network, what is on this machine goes on.
const softwareTurn = async () => {
  if (crowded()) return crowdTurn();
  const connected = online();
  if (!connected) say(noted().network?.text ?? 'network down');
  const { limits } = policy();
  if (!(await modelAnswers())) return NO_MODEL;
  if (someoneWaits(P.name)) await alone(answerAll, { wait: true });
  tendTaken(); heardAll(); tendGoals(); await neighbourhood();
  const known = tasks();
  if (connected) followPulls(known);
  // What is almost delivered goes before anything new: its specialist reads it, in a tree of its own.
  const due = connected ? toRead(tasks()) : undefined;
  if (due !== undefined) { await alone(() => readNext(due), { wait: true }); finished(due); return WORKED; }
  // One that may take weeks leaves a turn to the others each time it is about to be seen again.
  const later = known.filter((t) => yields(t) && !isAway(t)); const resumed = (all) => taskToResume(all, existsSync(P.work) ? tryGit('symbolic-ref', '-q', '--short', 'HEAD').text : ''); const current = resumed(known.filter((t) => !yields(t) && !isAway(t)));
  const waiting = stillOpen(known); const goal = connected && !current ? goalToRead() : undefined;
  if (goal !== undefined) return alone(() => goalRead(goal), { wait: true });
  // What you asked for yourself, and accepted, goes before the issues and does not wait for your other pull requests.
  const asked = current ? undefined : askedFor(known)[0];
  if (!current && !asked && waiting >= limits.open_prs && later.length === 0) { say(`${P.name}: ${waiting} pull requests wait for you, I open no other`); return IDLE; }
  if (!connected && (current ? NEEDS_GITHUB.includes(current.stage) : !asked)) return RETRY;
  const { number } = current ?? asked ?? (waiting >= limits.open_prs ? undefined : (await candidates())[0]) ?? {};
  if (!number) return later.length > 0 ? playOne(resumed(later).number) : alone(nothingLeft, { wait: true });
  if (!current) later.forEach((t) => giveWay(t.number));
  return playOne(number);
};
const playOne = async (number) => {
  writeFileSync(LAST(), 'software');
  try {
    await alone(() => runHere(number, undefined, { between }), { wait: true });
    rmSync(SICK, { force: true });
    if (readTask(number).retries) writeTask(number, { ...readTask(number), retries: 0 });
    return WORKED;
  } catch (e) {
    const code = failed(number, e, kept(e));
    if (code !== WORKED) return code;
    await alone(() => cleanUp(number), { wait: true });
    return WORKED;
  }
};
// Whatever the model left behind, the next task finds a clean tree.
const cleanUp = (number) => { try { tidy(number); } catch (x) { if (x instanceof BadSettings) throw x; say(`the tree cannot be cleaned (${x.message.slice(0, 200)}): it is set aside, a new one takes its place`); replaceWorkTree(); } };

// The same turn when several tasks may be under way: what this slot takes is chosen among what the others leave, and
// the lock of the slot is held from the choice to the end.
const crowdTurn = async () => {
  // Slot 0 looks after the server; the others only use it.
  if (!(SLOT === 0 ? await modelAnswers() : await engineReady({ agent: agentNamed() }))) return NO_MODEL;
  return alone(takeOne, { wait: true });
};
// Seen again only once the others had their turn: then it is its own.
const yields = (t) => Boolean(t.hard) && !t.hard.waited && !t.stopped;
const giveWay = (number) => { const task = readTask(number); if (task.hard) writeTask(number, { ...task, hard: { ...task.hard, waited: true } }); };
const takeOne = async () => {
  choosing();
  try {
    const connected = SLOT === 0 ? online() : !networkDown();
    if (!connected) say(noted().network?.text ?? 'network down');
    if (SLOT === 0) await answerAll();
    if (SLOT === 0) { tendTaken(); heardAll(); tendGoals(); await neighbourhood(); }
    if (SLOT === 0 && connected) followPulls(tasks());
    const due = SLOT === 0 && connected ? toRead(tasks()) : undefined;
    if (due !== undefined) { await readNext(due); finished(due); return WORKED; }
    const goal = SLOT === 0 && connected ? goalToRead() : undefined; if (goal !== undefined) return await goalRead(goal);
    const picked = await pick(connected);
    if (picked.code !== undefined) return picked.code;
    const { number } = picked;
    if (SLOT === 0) writeFileSync(LAST(), 'software');
    try {
      await runHere(number, undefined, { between: SLOT === 0 ? between : undefined });
      rmSync(SICK, { force: true });
      if (readTask(number).retries) writeTask(number, { ...readTask(number), retries: 0 });
      if (SLOT > 0) leave(number);
      return WORKED;
    } catch (e) {
      if (e instanceof Waits) { say(e.message); keepWaiting(number, e.message); if (SLOT > 0) leave(number); return RETRY; }
      const code = failed(number, e, kept(e));
      if (code === WORKED) { cleanUp(number); if (SLOT > 0) leave(number); }
      return code;
    }
  } finally { letGo(); }
};
// What an approval, or a proof of delivery, needs to be read later.
const kept = (e) => ({ ...(e.native && { native: e.native }), ...(e.assets && { assets: e.assets }), ...(e.script && { script: e.script }), ...(e.delivered && { delivered: e.delivered }) });
const pick = async (connected) => {
  const known = tasks(); const { limits } = policy();
  const mine = existsSync(P.work) ? tryGit('symbolic-ref', '-q', '--short', 'HEAD').text : '';
  const active = underWay(known); const current = taskToResume(active, mine);
  let waits = 0;
  const take = (number, issue) => { const may = reserve(number, issue); if (may !== true) { waits += 1; say(`${nameOf(number)} ${may}`); } return may === true; };
  const later = active.filter(yields); const other = (number) => { later.forEach((t) => giveWay(t.number)); return { number }; }; const left = () => later.find((t) => take(t.number));
  for (const t of [current, ...active.filter((x) => x !== current)].filter((x) => x && !yields(x) && (connected || !NEEDS_GITHUB.includes(x.stage)))) if (take(t.number)) return { number: t.number };
  for (const r of askedFor(known)) if (take(r.number, { ...r, title: r.proposal.title, labels: [] })) return other(r.number);
  if (!connected) return { code: RETRY };
  const full = stillOpen(known) >= limits.open_prs; const mineNow = full ? left() : undefined; if (mineNow) return { number: mineNow.number };
  if (full) { say(`${P.name}: as many pull requests wait for you as limits.open_prs allows, I open no other`); return { code: IDLE }; }
  // Each task that waits for its turn holds an issue that nobody else can take: no more of them than there are slots.
  if (SLOT > 0 && waits >= limits.writers) return { code: RETRY };
  for (const i of await candidates()) if (take(i.number, i)) return other(i.number);
  const again = left(); if (again) return { number: again.number };
  return { code: SLOT === 0 ? await nothingLeft() : IDLE };
};

// --- the supervisor ---------------------------------------------------------------------------------
const sources = (path) => (statSync(path).isDirectory() ? readdirSync(path).sort().flatMap((f) => sources(join(path, f))) : [readFileSync(path, 'utf8')]);
// A version that this one cannot even read is another version: starting again is the only way to it.
const fingerprint = () => { try { return createHash('sha256').update(['src', 'package.json'].flatMap((d) => sources(join(APP, d))).join('\0')).digest('hex'); } catch { return 'unreadable'; } };

// Native build products can be built again: they leave first when the disk is full.
const purge = () => Object.keys(machine().projects).forEach((n) => WRITERS.filter((s) => s === 0 || !doingIn(s)).forEach((s) => rmSync(join(HOME, 'projects', n, nameIn('derived', s)), { recursive: true, force: true })));
// A model server that no longer answers is started again once, then waits for a person. The studio can do without the
// text model: as long as it works, Peer is not paused.
export const nurseModel = ({ worked, at = Date.now() }) => {
  const { model } = noted();
  const remedy = model && !activity() && serviceState('engine') !== 'off' ? modelRemedy(model, at) : 'wait';
  if (remedy === 'restart') { say('the model generates nothing: restarting it'); restart('engine'); modelRestarted(); }
  if (remedy !== 'stop' || worked) return 'wait';
  freed('model');
  pause('the model server does not answer, even started again; "peer logs engine" says why');
  return 'stop';
};
const trimLogs = () => ['engine', 'loop'].map((n) => join(LOGS, `${n}.log`)).filter((f) => existsSync(f) && statSync(f).size > 50e6).forEach((f) => truncateSync(f, 0));

const spawnTurn = (name, env) => adopt(spawn(process.execPath, [join(APP, 'src/cli.mjs'), 'turn', name], { stdio: ['ignore', 'inherit', 'inherit'], detached: true, ...(env ? { env: { ...process.env, ...env } } : {}) }));
const ended = (child) => new Promise((done) => { child.on('close', (code) => done(code ?? 1)); child.on('error', () => done(1)); });
const playTurn = (name) => ended(spawnTurn(name));
const enabledProjects = (settings) => Object.keys(settings.projects).filter((n) => policyFor(n).enabled);
// The other slots, when `limits.writers` asks for them. Heat and a low battery are read here too: the main turn lasts
// for hours, and they are the first to let go.
const besideTheMain = () => {
  let most = 1;
  const slots = lanes({
    start: (name, slot) => { say(`slot ${slot}: a turn for ${name}`); const child = spawnTurn(name, { PEER_SLOT: String(slot) }); return { done: ended(child), end: () => { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* already gone */ } } }; },
    most: () => most, names: () => enabledProjects(machine()), held: () => hindrances(machine().limits).length > 0,
  });
  const look = async () => {
    try {
      const settings = machine(); most = await writersNow(settings);
      if (most === 1 && slots.size() === 0) return;
      observed(hindrances(settings.limits)); slots.look();
    } catch (e) { say(`the other slots wait: ${e.message.slice(0, 200)}`); }
  };
  look(); const timer = setInterval(look, 30_000);
  return async () => { clearInterval(timer); await slots.end(); };
};

export const loop = async () => {
  const version = fingerprint();
  await keepAll(machine);
  const endOthers = besideTheMain();
  let said = ''; let mark = ''; let followed = false;
  // A pause lifted, a setting changed or a message received is seen at once, even when it came during the turn.
  const seen = () => ['peer.yaml', 'paused', 'inbox'].map((f) => (existsSync(join(HOME, f)) ? statSync(join(HOME, f)).mtimeMs : 0)).join();
  const wait = async (reason, minutes) => {
    if (reason && reason !== said) say(reason);
    said = reason ?? said;
    for (const end = Date.now() + minutes * 60_000; Date.now() < end && seen() === mark;) await sleep(3000);
  };
  for (;;) {
    try {
      mark = seen();
      if (fingerprint() !== version) { say('new version of Peer: restarting'); await endOthers(); return; }
      const settings = machine();
      // Peer or the model server's program may have just been updated: it starts again, once for each version.
      const latest = latestEngine();
      if (followed !== latest) { const done = refreshEngine(); if (done !== 'busy') followed = latest; if (done === 'restarted') say('the model server starts again: Peer or its program has a new version'); }
      const found = hindrances(settings.limits, { purge });
      observed(found);
      notify();
      const block = found.find((h) => h.blocks);
      if (block) { await wait(`${block.text} (${block.remedy})`, 5); continue; }
      trimLogs();
      const names = enabledProjects(settings);
      freed('loop');
      if (names.length === 0) { await wait('no project yet: "peer init owner/name"', 5); continue; }
      const codes = [];
      // A turn lasts for hours: whoever is needed after this one is told before the next.
      for (const name of names) { if (existsSync(PAUSE_FILE)) break; codes.push(await playTurn(name)); notify(); }
      if (nurseModel({ worked: codes.includes(WORKED) }) === 'stop') continue;
      if (codes.includes(NO_MODEL)) { await wait('the model does not answer yet', 1); continue; }
      if (codes.includes(WORKED)) { said = ''; continue; }
      await wait(null, codes.includes(AWAY) ? 1 : codes.some((c) => c !== IDLE) ? 5 : 10);
    } catch (e) {
      hindered('loop', { text: `turn missed: ${e.message.replace(/\s+/g, ' ').slice(0, 300)}`, remedy: '"peer logs loop"; Peer tries again by itself' });
      notify();
      await wait(`turn missed: ${e.message}`, 2);
    }
  }
};

const lastLine = (file) => {
  try {
    const { size } = statSync(file); const length = Math.min(size, 8192); const bytes = Buffer.alloc(length);
    const fd = openSync(file, 'r'); try { readSync(fd, bytes, 0, length, size - length); } finally { closeSync(fd); }
    return bytes.toString('utf8').split('\n').map(plain).findLast((l) => l !== '') ?? '';
  } catch { return ''; }
};
export const picture = () => {
  const doing = activity();
  return {
    engine: serviceState('engine'), loop: serviceState('loop'), paused: paused(), hindrances: Object.values(noted()),
    now: doing && { ...doing, last: doing.log ? lastLine(doing.log) : '' },
    // Several tasks at the same minute: each with its slot, and what it takes.
    slots: slotsNow(),
    projects: allProjects(),
  };
};
const slotsNow = () => { const all = records().filter((r) => r.number !== undefined); return all.length > 1 || all.some((r) => r.slot > 0) ? all.map((r) => ({ ...r, doing: doingIn(r.slot)?.doing })) : []; };
export const allProjects = () => Object.keys(machine().projects).map(projectNow);
const projectNow = (name) => {
  useProject(name); const asked = requests(name); const stand = standIn(name, asked);
  const p = policy();
  return { name, clone: P.clone, repo: p.repo, base: p.base, enabled: p.enabled, settings: `pick ${p.pick} · merge ${p.merge} · native ${p.native} · flow ${p.flow.map((s) => { const a = agentNamed(s.agent, s.model); return `${s.step}(${a.tool}${a.entry ? `, ${a.entry}` : ''})`; }).join(' → ')}${p.parts.length > 0 ? ` · parts ${p.parts.map((x) => x.part).join(', ')}` : ''}`, tasks: tasks(), asked: questionsOf(), requests: asked.map((r) => ({ ...r, ...stand(r), production: productionOf(name, r) })) };
};

// Whoever is needed is told, once. What waits is read again each time: an answer given anywhere ends it.
export const notify = () => {
  try {
    // What cannot be read now is not over: what was said of it stands, and the others are still told.
    let partial = false; let hours = 0; let names = [];
    const orUnknown = (work) => { try { return work(); } catch { partial = true; return undefined; } };
    orUnknown(() => { const m = machine(); hours = m.notify.remind_after; names = Object.keys(m.projects); });
    const projects = names.map((n) => orUnknown(() => projectNow(n))).filter((p) => p?.enabled);
    notices(waitingFor({ projects, hindrances: noted(), paused: paused() }), { hours, partial }).forEach(announce);
  } catch (e) { say(`nobody could be told: ${e.message.slice(0, 200)}`); }
};
export const remind = (number, hours = machine().notify.remind_after || 12) => {
  if (!(Number(hours) > 0)) stop('usage: peer remind <issue | request id> [hours]');
  const { name } = P;
  const all = waitingFor({ projects: allProjects().filter((p) => p.name === name), hindrances: {}, paused: false });
  if (!all.some((w) => String(w.number) === String(number))) stop(`${nameOf(number)} does not wait for you`);
  keepTold(reminderFile(name, number), Date.now() + Number(hours) * 3_600_000);
  say(`${nameOf(number)}: you will be told again in ${Number(hours)} h if it still waits for you`);
};
// `effort`: how far it goes from now on. It is kept with the task, and its specialist follows it too.
export const retry = (number, { effort, by } = {}) => {
  const { stopped, ...rest } = readTask(number); if (effort !== undefined && !EFFORTS.includes(effort)) stop(`effort: ${EFFORTS.join(', ')}`);
  if (rest.stage === 'goal') { if (effort !== undefined && effort !== WHOLE) stop(`${number} is a goal, and "${WHOLE}" is how it is reached: "peer retry ${number}" goes on`); return goOn(number); }
  if (effort !== undefined && rest.stage === 'studio') stop(`${number} is made in the studio, and its tries are those of its plan: "peer retry ${number}" gives it new ones`);
  if (!stopped && rest.stage === 'ready' && !rest.branch) stop(isRequest(number) ? `${number} has not started: peer talk ${number}` : `Peer does not know #${number}: "peer add ${number}" puts it first`);
  // The loop has in hand what is not stopped: two programs never write the same task.
  if (effort !== undefined && !stopped) stop(rest.stage === 'open' ? `${nameOf(number)} has an open pull request: peer review ${number} --effort ${effort}` : `${nameOf(number)} is not stopped: "peer hold ${number}", then "peer retry ${number} --effort ${effort}"`);
  dropNote(P.state, number, 'hold');
  if (effort !== undefined) sayByHand(number, { effort, ...(by && { by }) });
  writeTask(number, { ...rest, retries: 0, ...(stopped ? spokenTo(rest) : {}), ...(effort === undefined ? {} : { effort }) });
  return say(stopped ? `${nameOf(number)} will start again at "${rest.stage}"${effort ? `, with the effort "${effort}"` : ''}` : `${nameOf(number)} was not stopped`);
};
