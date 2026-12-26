// THE HAND-OVER: a check that needs another system is played by another machine of the fleet. Git carries both ways, and
// no machine listens to anything.
//
//   refs/peer/ask/<branch>       "play these checks on this commit"
//   refs/peer/verdict/<branch>   what they gave, for that commit and no other
//
// Whoever can push to the repository can write both, so both are read as hostile. A request only NAMES checks: the
// commands come from the project file of the base branch on the machine that plays them, inside its sandbox, on the tip
// of a branch of Peer. A check marked "host" runs outside the sandbox: it is never played for somebody else.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { asCommitted, beyondBase, checkShape, commandOf, named, startFresh } from './checks.mjs';
import { HOME, HostFailure, hostFailure, machine, Offline, policyFor, readProjectFile, Stop, stop } from './config.mjs';
import { helpers, me, serves } from './fleet.mjs';
import { noted, paused } from './hindrance.mjs';
import { adopt, alone, APP, baseRef, check, cloneGit, ensureWorkTree, fetchBase, git, gitList, inTree, must, P, project, projectFile, remoteFailure, run, say, taskFolder } from './host.mjs';
import { closesPorts, OS } from './platform.mjs';
import { exact, interrupted, reaches, signatures } from './rules.mjs';
import { exclusively, HANDS, SLOT } from './slots.mjs';

// --- what is read, and what is refused --------------------------------------------------------------
const MOST = 20; const BYTES = 64 * 1024;
const COMMIT = /^[0-9a-f]{40}$/; const BRANCH = /^peer\/[A-Za-z0-9][A-Za-z0-9-]{0,120}$/;
const parsed = (text) => { try { const v = JSON.parse(text); return v !== null && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } };
const names = (v) => Array.isArray(v) && v.length > 0 && v.length <= MOST && v.every((n) => typeof n === 'string' && n !== '' && n.length <= 200) && new Set(v).size === v.length;
// → { head, checks }, or { problem }.
export const readAsk = (text, { fleet, os }) => {
  const { head, os: wanted, checks, asked_by: by } = parsed(text);
  if (typeof head !== 'string' || !COMMIT.test(head)) return { problem: 'it names no commit' };
  if (!names(checks)) return { problem: `it does not name 1 to ${MOST} checks` };
  if (typeof by !== 'string' || !Object.hasOwn(fleet.machines, by) || fleet.machines[by].role !== 'writer' || by === fleet.name) return { problem: 'it does not come from another writer of the fleet' };
  return wanted === os ? { head, checks, by } : { problem: `it is for ${typeof wanted === 'string' ? wanted.slice(0, 20) : 'no system'}` };
};
// → the results, one for each check that was asked, or null when this is not an answer to that question.
export const readVerdict = (text, { head, checks, os, fleet }) => {
  const { head: judged, machine: by, results } = parsed(text);
  if (judged !== head || typeof by !== 'string' || !Object.hasOwn(fleet.machines, by) || by === fleet.name || !serves(fleet.machines[by], os) || !Array.isArray(results)) return null;
  const found = checks.map((name) => results.filter((r) => r?.name === name));
  if (found.some((r) => r.length !== 1)) return null;
  return { machine: by, results: found.map(([r]) => {
    const seconds = Number.isFinite(r.seconds) && r.seconds >= 0 ? Math.round(r.seconds) : 0;
    if (typeof r.refused === 'string' || typeof r.passes !== 'boolean' || !Number.isInteger(r.code)) return { name: r.name, refused: exact(String(r.refused ?? 'it gave no readable result')).slice(0, 300), seconds, ...(r.again === true && { again: true }) };
    return { name: r.name, passes: r.passes, code: r.code, seconds, signatures: (Array.isArray(r.signatures) ? r.signatures : []).filter((s) => typeof s === 'string').slice(0, 40).map((s) => exact(s).slice(0, 300)) };
  }) };
};
// Where a question stands. Silence, a refusal or a cut is a hold: only every check, played and passed, passes.
export const settled = ({ at, os }, verdict, { now = Date.now(), minutes }) => {
  if (!verdict) return now - at > minutes * 60_000 ? { state: 'holds', why: `no ${os} machine of the fleet answered in ${minutes} min` } : { state: 'waits', why: `a ${os} machine of the fleet plays it` };
  const refused = verdict.results.filter((r) => r.refused);
  if (refused.length > 0) return { state: 'holds', why: refused.map((r) => `${r.name}, not played on ${verdict.machine}: ${r.refused}`).join('; '), again: refused.every((r) => r.again), ...verdict };
  return { state: verdict.results.every((r) => r.passes) ? 'passed' : 'failed', ...verdict };
};

// --- the two refs -----------------------------------------------------------------------------------
const refOf = (kind, branch) => `refs/peer/${kind}/${BRANCH.test(branch ?? '') ? branch : stop(`not a branch of Peer: ${exact(String(branch)).slice(0, 80)}`)}`;
const FILE = 'peer.json';
// A commit of its own, with one file and no parent: neither the branch nor its history knows about it. No name of a person.
const send = (ref, value) => {
  const blob = must('git', ['-C', P.clone, 'hash-object', '-w', '--stdin'], { input: `${JSON.stringify(value, null, 1)}\n` });
  const tree = must('git', ['-C', P.clone, 'mktree'], { input: `100644 blob ${blob}\t${FILE}\n` });
  const who = { ...process.env, ...Object.fromEntries(['AUTHOR', 'COMMITTER'].flatMap((w) => [[`GIT_${w}_NAME`, 'Peer'], [`GIT_${w}_EMAIL`, 'peer@localhost']])) };
  const commit = must('git', ['-C', P.clone, 'commit-tree', '--no-gpg-sign', '-m', 'peer', tree], { env: who });
  cloneGit('push', '-q', 'origin', `+${commit}:${ref}`);
  return commit;
};
// Read as a git object, never laid down as a file.
const contentOf = (commit) => {
  const tree = run('git', ['-C', P.clone, 'ls-tree', '-z', commit]);
  if (tree.code !== 0) return '';
  const file = tree.text.split('\0').filter(Boolean);
  const [, blob] = file.length === 1 ? file[0].match(/^100644 blob ([0-9a-f]{40})\t/) ?? [] : [];
  return blob && Number(cloneGit('cat-file', '-s', blob)) <= BYTES ? cloneGit('cat-file', 'blob', blob) : '';
};
const remoteRefs = (...patterns) => {
  const r = run('git', ['-C', P.clone, 'ls-remote', 'origin', ...patterns]);
  if (r.code !== 0) remoteFailure(`git ls-remote: ${r.output.trim().slice(-300)}`);
  return new Map(r.text.split('\n').filter(Boolean).map((l) => l.split('\t').reverse()));
};
// Named by its commit, checked against the address it was listed at.
const take = (ref, commit) => {
  const mine = `refs/peer-in/${SLOT}`;
  exclusively('git', () => cloneGit('fetch', '-q', '--no-tags', 'origin', `+${ref}:${mine}`));
  const got = cloneGit('rev-parse', mine);
  cloneGit('update-ref', '-d', mine);
  return got === commit ? got : null;
};

// --- the machine that asks --------------------------------------------------------------------------
const memory = (branch) => { const n = /^peer\/(\d+|r\d+)(-|$)/.exec(branch)?.[1] ?? stop(`${branch} belongs to no task`); return join(taskFolder(n), 'handed-over.json'); };
const recall = (branch) => { try { return JSON.parse(readFileSync(memory(branch), 'utf8')); } catch { return null; } };
const branchHere = () => git('symbolic-ref', '--short', 'HEAD');
const remember = (branch, asked) => { writeFileSync(`${memory(branch)}.new`, JSON.stringify(asked)); renameSync(`${memory(branch)}.new`, memory(branch)); return asked; };
const drop = (...refs) => { const there = remoteRefs(...refs); const left = refs.filter((r) => there.has(r)); if (left.length > 0) cloneGit('push', '-q', 'origin', ...left.map((r) => `:${r}`)); };
// What that machine could not play for a reason of its own, a lock or an installation, is asked again: an hour later,
// three times in all. Then it holds for good, as another refusal does.
const AGAIN = 3_600_000; const TIMES = 3;
// The commit must be on the branch over there. Asked twice for the same thing, nothing is sent again.
export const ask = (head, checks, { os, branch = branchHere(), now = Date.now() }) => {
  const settings = machine(); const ref = refOf('ask', branch);
  if (!settings.fleet || helpers(settings, os).length === 0) stop(`no ${os} writer in the fleet can play: ${checks.join(', ')}`);
  if (!COMMIT.test(head) || !names(checks)) stop(`a hand-over names one commit and 1 to ${MOST} different checks`);
  const known = recall(branch); const list = [...checks].sort();
  const same = known?.head === head && known.os === os && JSON.stringify(known.checks) === JSON.stringify(list);
  const times = same ? known.times ?? 1 : 0;
  if (same && !(known.again && times < TIMES && now - known.at > AGAIN)) return known;
  const asked = { head, os, checks: list, at: now, times: times + 1 };
  // The refusal is about this very commit too: it goes first, or it would answer the new question.
  if (same) drop(refOf('verdict', branch));
  send(ref, { head, os, checks: list, asked_by: settings.fleet.name });
  remember(branch, asked);
  say(`${list.join(', ')}: asked of a ${os} machine, at ${head.slice(0, 10)}`);
  return asked;
};
// → { state: 'waits' | 'holds' | 'failed' | 'passed', why?, machine?, results? }, about this very commit.
export const verdictFor = (head, { branch = branchHere() } = {}) => {
  const asked = recall(branch); const { fleet, limits } = machine();
  if (!fleet || asked?.head !== head) return { state: 'holds', why: 'nobody was asked about this commit' };
  const ref = refOf('verdict', branch); const there = remoteRefs(ref).get(ref);
  const commit = there && take(ref, there);
  const said = settled(asked, commit ? readVerdict(contentOf(commit), { ...asked, fleet }) : null, { minutes: limits.check_minutes });
  if (said.again && !asked.again) remember(branch, { ...asked, again: true });
  return said;
};
// The task is closed: nothing of it stays on the server. Failing to do so stops nothing.
export const forget = (branch) => {
  if (!BRANCH.test(branch ?? '')) return;
  try {
    if (!recall(branch)) return;
    drop(...['ask', 'verdict'].map((k) => refOf(k, branch)));
  } catch (e) { say(`the hand-over of ${exact(String(branch)).slice(0, 80)} was not removed: ${e.message.slice(0, 200)}`); }
};

// --- the machine that plays -------------------------------------------------------------------------
const answeredFile = () => join(P.state, 'served.json');
const answered = () => { try { const v = JSON.parse(readFileSync(answeredFile(), 'utf8')); return Array.isArray(v) ? v.filter((a) => typeof a === 'string') : []; } catch { return []; } };
const keepAnswered = (commit) => { writeFileSync(`${answeredFile()}.new`, JSON.stringify([...answered(), commit].slice(-500))); renameSync(`${answeredFile()}.new`, answeredFile()); };
// A failure of this machine is not an answer: it is counted beside them, and played again at the next round, twice.
const TRIES = 3;
const failedOnce = (commit) => { const n = answered().filter((a) => a.startsWith(`${commit}:`)).length + 1; if (n < TRIES) keepAnswered(`${commit}:${n}`); return n; };
// What a program prints may show where this person's files are.
const discreet = (text) => text.replaceAll(homedir(), '~');

const playOne = async (name, paths, trace) => {
  const { zones, checks } = project();
  const known = [...Object.values(zones).flatMap((z) => z.checks ?? []), ...checks].filter((c) => c.name === name);
  if (known.length !== 1) return { refused: known.length === 0 ? 'the base branch describes no check of that name' : 'several checks have this name' };
  const [c] = known;
  if (c.host) return { refused: 'it runs outside the sandbox: a person plays it on that machine' };
  const shell = commandOf(c, paths); if (!shell) return { refused: 'nothing it looks at has changed' };
  const mine = named(c, shell); const { accept, ends, cwd } = mine; const start = Date.now();
  asCommitted('HEAD');
  const r = await check(shell, { cwd, trace, locked: true });
  const seconds = Math.round((Date.now() - start) / 1000);
  if (r.code === 75) return { refused: 'another build held the lock', seconds, again: true };
  if (r.cut || interrupted(r)) return { refused: 'it was cut before its end', seconds, again: true };
  const passes = accept.includes(r.code) && reaches(ends, r.output);
  // Red before the task too: it is not to blame, as with a check played by its own machine.
  const { refused, fresh } = passes ? { fresh: signatures(r.output) } : await beyondBase(git('merge-base', 'HEAD', baseRef()), mine, r, trace);
  if (refused) return { refused, seconds };
  return { code: r.code, passes, seconds, signatures: fresh.slice(0, 40).map((s) => discreet(s).slice(0, 300)) };
};
const refuseAll = (checks, why, more) => checks.map((name) => ({ name, refused: discreet(why.split('\n')[0]).slice(0, 300), ...more }));
// The clone only follows the base between two tasks: what was just fetched says how the checks are played today.
const describedByBase = () => {
  const file = join(P.state, 'served-project.yaml'); const r = run('git', ['-C', P.clone, 'cat-file', 'blob', `${baseRef()}:.peer/project.yaml`]);
  rmSync(file, { force: true }); if (r.code === 0) writeFileSync(file, r.raw);
  return file;
};
// A tree of its own, with no branch: neither a task nor a conversation is there.
const playAsked = ({ head, checks }) => inTree('hand', async () => {
  const folder = join(P.state, 'served'); mkdirSync(folder, { recursive: true }); const trace = join(folder, 'last.log'); writeFileSync(trace, '');
  try {
    if (!projectFile()) return refuseAll(checks, `${baseRef()} has no .peer/project.yaml`);
    ensureWorkTree();
    git('checkout', '-q', '-f', '--detach', head);
    const base = git('merge-base', head, baseRef());
    const paths = gitList('diff', '--name-only', '-z', '--no-renames', `${base}...${head}`);
    // Links, and files that only a person changes, are refused here as they are for a task.
    checkShape(base, paths);
    const failed = await startFresh(trace);
    if (failed) hostFailure(`the preparation failed: ${failed.slice(-300)}`);
    const results = [];
    for (const name of checks) { const r = await playOne(name, paths, trace); say(`  ${r.passes ? '✓' : '✗'} ${exact(name)}${r.refused ? `: ${r.refused}` : ''}`); results.push({ name, ...r }); }
    return results;
  } catch (e) {
    if (!(e instanceof Stop) || e instanceof HostFailure) throw e;
    say(e.message); return refuseAll(checks, e.message);
  }
}, { described: describedByBase() });
// One round for one project: every question that this machine can answer, once each.
export const serveChecks = async () => {
  const settings = machine(); const { fleet } = settings;
  if (!fleet || !serves(me(settings), OS)) return [];
  const list = () => [...remoteRefs('refs/peer/ask/*')].map(([ref, commit]) => ({ commit, branch: ref.slice('refs/peer/ask/'.length) })).filter(({ commit, branch }) => BRANCH.test(branch) && !answered().includes(commit));
  // Most of the time nobody asks: the lock is not taken for that.
  if (list().length === 0) return [];
  return alone(async () => {
    const done = [];
    fetchBase();
    for (const { commit, branch } of list()) {
      const got = take(refOf('ask', branch), commit); if (!got) continue;
      const asked = readAsk(contentOf(got), { fleet, os: OS });
      if (asked.problem) { say(`${branch}: not played, ${asked.problem}`); keepAnswered(commit); continue; }
      // Only what the branch holds now: an old commit, or one that was only pushed here, is nobody's work in progress.
      const tip = `refs/heads/${branch}`;
      if (remoteRefs(tip).get(tip) !== asked.head || !take(tip, asked.head)) { say(`${branch}: not played, it is no longer at ${asked.head.slice(0, 10)}`); keepAnswered(commit); continue; }
      say(`${branch}: ${asked.by} asks for ${asked.checks.map(exact).join(', ')}`);
      // Without the network it is played again later, and that counts for nothing.
      const answer = (results) => { send(refOf('verdict', branch), { head: asked.head, machine: fleet.name, results }); done.push(branch); };
      try { answer(await playAsked(asked)); } catch (e) {
        if (e instanceof Offline) throw e;
        const tries = failedOnce(commit); say(`${branch}: no verdict could be given, ${e.message.slice(0, 300)}${tries < TRIES ? '. It is played again at the next round' : ''}`);
        if (tries < TRIES) continue;
        // The other machine hears it, and may ask again. What failed here may name what is private: only this log says it.
        try { answer(refuseAll(asked.checks, `that machine failed ${TRIES} times before its end, and its own log says why`, { again: true })); } catch (last) { if (last instanceof Offline) throw last; say(`${branch}: nor could that be said, ${last.message.slice(0, 300)}`); }
      }
      keepAnswered(commit);
    }
    return done;
  }, { wait: true });
};

// --- beside the loop --------------------------------------------------------------------------------
// Apart from every task when single ports can be shut. Elsewhere, code of another machine could reach the application
// that a task is testing here: it then takes its turn like a task. So it does where no port can be closed at all.
export const slotFor = (settings, screens, os = OS, closes = closesPorts()) => (closes && (os === 'macos' || !screens) ? HANDS : 0);
// Settings that cannot be read say nothing: then it is prudent to believe so.
const screens = (settings) => Object.keys(settings.projects).some((n) => {
  const root = join(HOME, 'projects', n); const file = [join(root, 'project.yaml'), join(root, 'repo/.peer/project.yaml')].find((f) => existsSync(f));
  try { return file !== undefined && Object.keys(readProjectFile(file).acceptance?.targets ?? {}).length > 0; } catch { return true; }
});
const played = (name, slot) => new Promise((done) => {
  const child = adopt(spawn(process.execPath, [join(APP, 'src/cli.mjs'), 'serve-checks', name], { stdio: ['ignore', 'inherit', 'inherit'], detached: true, env: { ...process.env, PEER_SLOT: String(slot) } }));
  child.on('close', done); child.on('error', done);
});
const EVERY = 2 * 60_000;
// Asks nothing of the network unless this machine is a writer among several.
export const keep = (settings, { every = EVERY, play = played, held = () => Boolean(paused() || noted().disk || noted().battery) } = {}) => {
  let under = false;
  const look = async () => {
    if (under) return;
    under = true;
    try {
      const all = settings(); const mine = me(all);
      if (!mine || !serves(mine, OS) || !Object.entries(all.fleet.machines).some(([n, m]) => n !== mine.name && m.role === 'writer')) return;
      for (const name of Object.keys(all.projects)) if (!held() && policyFor(name).enabled) await play(name, slotFor(all, screens(all)));
    } catch (e) { say(`the checks of other machines wait: ${e.message.slice(0, 200)}`); } finally { under = false; }
  };
  setInterval(look, every).unref();
};
