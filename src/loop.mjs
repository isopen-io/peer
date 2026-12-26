// THE LOOP: choose, work, tidy up, start again, and never stay stuck.
//
// The loop itself does almost nothing: each turn is a new process (`peer turn <project>`), so Peer's own code and
// every YAML file are read again each time, and a turn that crashes takes nothing else down. Projects take turns.

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, rmSync, statfsSync, statSync, truncateSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { BadSettings, HOME, HostFailure, machine, policyFor, Stop, stop } from './config.mjs';
import {
  activity, adopt, agentNamed, alone, APP, cloneGit, engineReady, fetchBase, gh, ghBeside, LOGS, P, PAUSE_FILE, policy, project, readTask, replaceWorkTree, run, say, sleep, tryGit, useProject, writeTask, baseRef,
} from './host.mjs';
import { apiFollows } from './api.mjs';
import { answerAll } from './clarify.mjs';
import { closeTask, runTask, tidy } from './pipeline.mjs';
import { requests, unanswered } from './requests.mjs';
import { advanceProduction, nextProduction, productionOf } from './productions.mjs';
import { latestEngine, refreshEngine, restart, serviceState } from './services.mjs';
import { isRequest, nameOf, taskOrder, taskToResume } from './rules.mjs';
import { plain, statusText } from './status.mjs';

const WORKED = 0; const IDLE = 10; const RETRY = 11; const NO_MODEL = 12;

export const pause = () => { writeFileSync(PAUSE_FILE, ''); say('pausing: the current task ends first'); };
export const resume = () => { rmSync(PAUSE_FILE, { force: true }); say('the loop goes on'); };
const alert = (text) => run('osascript', ['-e', 'on run a', '-e', 'display notification (item 1 of a) with title "Peer"', '-e', 'end run', text.slice(0, 180)]);

const readable = (n) => { try { return readTask(n); } catch (e) { return { stage: 'unreadable', stopped: { reason: `unreadable state: ${e.message}` } }; } };
export const tasks = () => (existsSync(P.state) ? readdirSync(P.state) : []).filter((n) => /^[1-9]\d*$/.test(n) || isRequest(n)).map((n) => ({ number: isRequest(n) ? n : Number(n), ...readable(n) }))
  // A folder with neither a branch nor a stop is a false start: the issue is still to take.
  .filter((t) => (t.branch || t.stopped) && t.stage !== 'studio');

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
export const candidates = async () => {
  const p = project(); const { pick, native } = policy();
  return taskOrder(await openIssues(), { pick, native, seen: new Set(tasks().map((t) => t.number)), issues: p.issues, selection: p.selection, sensitive: p.sensitive });
};

// Nobody edits the clone: it always moves straight ahead.
export const syncClone = () => {
  fetchBase();
  const r = run('git', ['-c', 'core.hooksPath=/dev/null', '-C', P.clone, 'merge', '-q', '--ff-only', baseRef()]);
  if (r.code !== 0) { say(`${P.clone} was modified, it is set back to ${baseRef()}`); cloneGit('reset', '-q', '--hard', baseRef()); }
};

const noteStop = (number, reason, more = {}) => {
  writeTask(number, { ...readTask(number), retries: 0, stopped: { reason: reason.slice(0, 4000), ...more, when: new Date().toISOString() } });
  say(`${nameOf(number)} stopped: ${reason}`);
  alert(`${nameOf(number)} stopped: ${reason}`);
};
const SICK = join(HOME, 'sick');

// The machine failed, or the work did: the first is tried again, the second waits for a human.
const failed = (number, e, more) => {
  if (e instanceof BadSettings) { say(`waiting for a setting to be corrected: ${e.message}`); return RETRY; }
  const itsFault = e instanceof Stop && !(e instanceof HostFailure);
  const retries = itsFault ? 0 : (readTask(number).retries ?? 0) + 1;
  if (!itsFault && retries < 3) { writeTask(number, { ...readTask(number), retries }); say(`${nameOf(number)}: this machine failed, I will try again: ${e.message.slice(0, 600)}`); return RETRY; }
  noteStop(number, e instanceof Stop ? e.message : `Peer crashed: ${e.stack}`, more);
  // Two tasks in a row fell on the machine: it is not them. The queue waits for a human.
  if (itsFault) rmSync(SICK, { force: true });
  else if (existsSync(SICK)) { rmSync(SICK); pause(); alert('two failures in a row come from this Mac: Peer is paused'); }
  else writeFileSync(SICK, String(number));
  return WORKED;
};
const LAST = () => join(P.root, 'last-turn');
const studioTurn = async (r) => {
  writeFileSync(LAST(), 'studio');
  const { digest } = productionOf(P.name, r);
  writeTask(r.number, { ...readTask(r.number), stage: 'studio' });
  try {
    if (await alone(() => advanceProduction(r.number), { wait: true })) alert(`${r.number} is finished: ${r.proposal.title}`);
    rmSync(SICK, { force: true });
    writeTask(r.number, { stage: 'studio' });
    return WORKED;
  } catch (e) { return failed(r.number, e, { digest }); }
};

// One turn for one project. Software and studio alternate when both have work: neither waits for the other to end.
export const turn = async () => {
  const made = nextProduction(P.name);
  // A film needs neither GitHub nor the text model. Whoever sent a message is answered first.
  if (made && unanswered(P.name).length === 0 && !(existsSync(LAST()) && readFileSync(LAST(), 'utf8') === 'studio')) return studioTurn(made);
  let code; try { code = await softwareTurn(); } catch (e) { if (!made) throw e; say(`no software this time: ${e.message.slice(0, 300)}`); code = IDLE; }
  return code === WORKED || !made ? code : studioTurn(nextProduction(P.name) ?? made);
};
// Follow the pull requests, then carry one task as far as it goes.
const softwareTurn = async () => {
  syncClone();
  const { limits } = policy();
  // On this Mac, any model that answers will do here: each step then asks for its own.
  const first = agentNamed();
  if (!(await engineReady(first.url.includes(`127.0.0.1:${machine().engine.port}`) ? {} : { agent: first }))) return NO_MODEL;
  if (unanswered(P.name).length > 0) await alone(answerAll, { wait: true });
  const known = tasks();
  // A pull request that GitHub refuses to read does not stop the others.
  known.filter((t) => t.stage === 'open').forEach((t) => { try { closeTask(t.number, { quiet: true }); } catch (e) { say(`${nameOf(t.number)}: not followed, ${e.message.slice(0, 200)}`); } });
  const current = taskToResume(known, existsSync(P.work) ? tryGit('symbolic-ref', '-q', '--short', 'HEAD').text : '');
  const waiting = known.filter((t) => t.stage === 'open' && readTask(t.number).stage === 'open').length;
  // What you asked for yourself, and accepted, goes before the issues and does not wait for your other pull requests.
  const asked = current ? undefined : requests(P.name).find((r) => r.status === 'accepted' && !r.kind && !known.some((t) => t.number === r.number));
  if (!current && !asked && waiting >= limits.open_prs) { say(`${P.name}: ${waiting} pull requests wait for you, I open no other`); return IDLE; }
  const { number } = current ?? asked ?? (await candidates())[0] ?? {};
  if (!number) { say(`${P.name}: no issue is ready`); return IDLE; }
  writeFileSync(LAST(), 'software');
  try {
    await alone(() => runTask(number, undefined, { between: answerAll }), { wait: true });
    rmSync(SICK, { force: true });
    if (readTask(number).retries) writeTask(number, { ...readTask(number), retries: 0 });
    return WORKED;
  } catch (e) {
    const code = failed(number, e, { ...(e.native && { native: e.native }), ...(e.assets && { assets: e.assets }), ...(e.delivered && { delivered: e.delivered }) });
    if (code !== WORKED) return code;
    // Whatever the model left behind, the next task finds a clean tree.
    await alone(() => { try { tidy(number); } catch (x) { if (x instanceof BadSettings) throw x; say(`the tree cannot be cleaned (${x.message.slice(0, 200)}): it is set aside, a new one takes its place`); replaceWorkTree(); } }, { wait: true });
    return WORKED;
  }
};

// --- the supervisor ---------------------------------------------------------------------------------
const fingerprint = () => createHash('sha256').update(['src', 'package.json'].flatMap((d) => (statSync(join(APP, d)).isDirectory()
  ? readdirSync(join(APP, d)).sort().map((f) => readFileSync(join(APP, d, f), 'utf8')) : [readFileSync(join(APP, d), 'utf8')])).join('\0')).digest('hex');

const hindrance = ({ limits }) => {
  if (existsSync(PAUSE_FILE)) return 'paused ("peer resume" to go on)';
  const { bavail, bsize } = statfsSync(homedir());
  if (bavail * bsize < limits.free_disk_gb * 1e9) {
    // Native build products can be built again: they leave first.
    Object.keys(machine().projects).forEach((n) => rmSync(join(HOME, 'projects', n, 'derived'), { recursive: true, force: true }));
    return `less than ${limits.free_disk_gb} GB free`;
  }
  const power = run('pmset', ['-g', 'batt']).output;
  if (/Battery Power/.test(power) && Number(power.match(/(\d+)%/)?.[1] ?? 100) < limits.battery_percent) return `battery below ${limits.battery_percent}%, unplugged`;
  return null;
};
const trimLogs = () => ['engine', 'loop'].map((n) => join(LOGS, `${n}.log`)).filter((f) => existsSync(f) && statSync(f).size > 50e6).forEach((f) => truncateSync(f, 0));

const playTurn = (name) => new Promise((done) => {
  adopt(spawn(process.execPath, [join(APP, 'src/cli.mjs'), 'turn', name], { stdio: ['ignore', 'inherit', 'inherit'], detached: true })).on('close', (code) => done(code ?? 1));
});

export const loop = async () => {
  const version = fingerprint();
  let said = ''; let mute = 0; let mark = ''; let followed = false;
  // A pause lifted, a setting changed or a message received is seen at once, even when it came during the turn.
  const seen = () => ['peer.yaml', 'paused', 'inbox'].map((f) => (existsSync(join(HOME, f)) ? statSync(join(HOME, f)).mtimeMs : 0)).join();
  const wait = async (reason, minutes) => {
    if (reason && reason !== said) { say(reason); alert(reason); }
    said = reason ?? said;
    for (const end = Date.now() + minutes * 60_000; Date.now() < end && seen() === mark;) await sleep(3000);
  };
  for (;;) {
    try {
      mark = seen();
      if (fingerprint() !== version) { say('new version of Peer: restarting'); return; }
      const settings = machine();
      apiFollows(settings.api.port);
      // Peer or the model server's program may have just been updated: it starts again, once for each version.
      const latest = latestEngine();
      if (followed !== latest) { const done = refreshEngine(); if (done !== 'busy') followed = latest; if (done === 'restarted') say('the model server starts again: Peer or its program has a new version'); }
      const block = hindrance(settings);
      if (block) { await wait(block, 5); continue; }
      trimLogs();
      const names = Object.keys(settings.projects).filter((n) => policyFor(n).enabled);
      if (names.length === 0) { await wait('no project yet: "peer init owner/name"', 5); continue; }
      const codes = [];
      for (const name of names) { if (existsSync(PAUSE_FILE)) break; codes.push(await playTurn(name)); }
      if (codes.includes(NO_MODEL)) {
        mute += 1;
        if (mute % 5 === 3 && serviceState('engine') !== 'off') { say('the model generates nothing: restarting it'); restart('engine'); }
        await wait('the model does not answer yet', 1);
        continue;
      }
      mute = 0;
      if (codes.includes(WORKED)) { said = ''; continue; }
      await wait(null, codes.some((c) => c !== IDLE) ? 5 : 10);
    } catch (e) { await wait(`turn missed: ${e.message}`, 2); }
  }
};

const lastLine = (file) => {
  try {
    const { size } = statSync(file); const length = Math.min(size, 8192); const bytes = Buffer.alloc(length);
    const fd = openSync(file, 'r'); try { readSync(fd, bytes, 0, length, size - length); } finally { closeSync(fd); }
    return bytes.toString('utf8').split('\n').map(plain).findLast((l) => l !== '') ?? '';
  } catch { return ''; }
};
const picture = () => {
  const m = machine(); const doing = activity();
  return {
    engine: serviceState('engine'), loop: serviceState('loop'), paused: existsSync(PAUSE_FILE),
    now: doing && { ...doing, last: doing.log ? lastLine(doing.log) : '' },
    projects: Object.keys(m.projects).map((name) => {
      useProject(name);
      const p = policy();
      return { name, clone: P.clone, repo: p.repo, base: p.base, enabled: p.enabled, settings: `pick ${p.pick} · merge ${p.merge} · native ${p.native} · flow ${p.flow.map((s) => { const a = agentNamed(s.agent, s.model); return `${s.step}(${a.tool}${a.entry ? `, ${a.entry}` : ''})`; }).join(' → ')}${p.parts.length > 0 ? ` · parts ${p.parts.map((x) => x.part).join(', ')}` : ''}`, tasks: tasks(), requests: requests(name).map((r) => ({ ...r, production: productionOf(name, r) })) };
    }),
  };
};
export const status = async ({ watch = false } = {}) => {
  if (Object.keys(machine().projects).length === 0) stop('no project yet: "peer init owner/name"');
  if (!watch || !process.stdout.isTTY) return console.log(statusText(picture()));
  for (;;) {
    let text; try { text = statusText(picture(), { width: process.stdout.columns }); } catch (e) { text = e.message; }
    process.stdout.write(`\u001b[H\u001b[2J${text}\n\nCtrl-C to leave; Peer goes on.\n`);
    await sleep(2000);
  }
};

export const retry = (number) => {
  const { stopped, ...rest } = readTask(number);
  if (!stopped && rest.stage === 'ready' && !rest.branch) stop(isRequest(number) ? `${number} has not started: peer talk ${number}` : `Peer does not know #${number}: "peer add ${number}" puts it first`);
  writeTask(number, { ...rest, retries: 0 });
  say(stopped ? `${nameOf(number)} will start again at "${rest.stage}"` : `${nameOf(number)} was not stopped`);
};
