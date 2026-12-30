// THE BENCH: closed issues, done again, and judged by the tests that people wrote for them.
//
// Peer's own checks say that a task is ready; only somebody else's tests say whether that was true. Each issue is
// played in a repository made for it, which holds the state before the fix and no history: the answer is not there
// to be found. Nothing is pushed to GitHub, and no pull request is opened.

import { createHash } from 'node:crypto';
import { appendFileSync, copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { startFresh, zonesTouched } from './checks.mjs';
import { HostFailure, Stop, stop } from './config.mjs';
import { agentNamed, alone, APP, cloneGit, ensureWorkTree, fetchBase, gh, git, localEntry, must, P, policy, project, projectFile, run, say, taskFolder, tryGit, usePart, useProject } from './host.mjs';
import { lastMeasure, sayMeasure } from './measures.mjs';
import { advance, playEach, readIssue } from './pipeline.mjs';
import { benchReport, isTest, kindOf, matches, notReady, partOf, sequence } from './rules.mjs';

const folder = (home) => join(home, 'bench');
const casesOf = (home) => join(folder(home), 'cases');
const resultsOf = (home) => join(folder(home), 'results.jsonl');
const readCases = (home) => (existsSync(casesOf(home)) ? readdirSync(casesOf(home)).filter((f) => /^\d+\.json$/.test(f)).map((f) => JSON.parse(readFileSync(join(casesOf(home), f), 'utf8'))).sort((a, b) => a.issue.number - b.issue.number) : []);
const results = (home) => (existsSync(resultsOf(home)) ? readFileSync(resultsOf(home), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);

// The commit that delivered an issue: the merge of the only pull request that closed it.
const fixOf = (number) => {
  const closers = JSON.parse(gh('issue', 'view', String(number), '-R', P.repo, '--json', 'closedByPullRequestsReferences')).closedByPullRequestsReferences ?? [];
  const merged = closers.map((c) => JSON.parse(gh('pr', 'view', c.url, '--json', 'mergeCommit'))).map((p) => p.mergeCommit?.oid).filter(Boolean);
  if (merged.length === 1) {
    // Merged by rebase, its commits lie one after the other: the state before the last one already holds the others.
    const { url } = closers.find((c) => JSON.parse(gh('pr', 'view', c.url, '--json', 'mergeCommit')).mergeCommit?.oid === merged[0]);
    const { changedFiles } = JSON.parse(gh('pr', 'view', url, '--json', 'changedFiles'));
    fetchBase();
    const held = cloneGit('diff', '--name-only', `${merged[0]}^1`, merged[0]).split('\n').filter(Boolean).length;
    if (held < changedFiles) stop(`#${number}: its pull request changed ${changedFiles} files and the commit ${merged[0].slice(0, 10)} holds ${held}: it was merged in several commits, and cannot be used`);
  }
  return merged.length === 1 ? merged[0] : stop(`#${number}: ${merged.length} merged pull requests close it, give the commit: peer bench add ${number} <sha>`);
};

// A repository that holds one commit: what the project was before the fix.
const world = (home, name, { issue, before }) => {
  const root = join(folder(home), 'world');
  const settings = readFileSync(projectFile(), 'utf8');
  const { base } = policy();
  const first = cloneGit('-c', 'user.name=Peer', '-c', 'user.email=peer@localhost', 'commit-tree', `${before}^{tree}`, '-m', 'the project, before');
  rmSync(root, { recursive: true, force: true });
  mkdirSync(root, { recursive: true });
  const origin = join(root, 'origin.git');
  must('git', ['init', '-q', '--bare', origin]);
  cloneGit('push', '-q', origin, `${first}:refs/heads/${base}`);
  must('git', ['clone', '-q', '--branch', base, origin, join(root, 'repo')]);
  // The settings of today, not those of that time: Peer is what is measured.
  writeFileSync(join(root, 'project.yaml'), settings);
  useProject(name, root, join(home, 'repo'));
  usePart(partOf(issue, policy().parts));
  cloneGit('config', 'user.name', 'Peer'); cloneGit('config', 'user.email', 'peer@localhost');
  ensureWorkTree();
  return cloneGit('rev-parse', 'HEAD');
};
const back = (home, name) => { if (P.root !== home) { rmSync(join(folder(home), 'world'), { recursive: true, force: true }); useProject(name, home); } };

const put = (file, bytes) => {
  const at = join(P.work, file);
  mkdirSync(dirname(at), { recursive: true });
  rmSync(at, { force: true });
  writeFileSync(at, bytes, { flag: 'wx' });
};
// What the people's tests read beside them: fixtures, helpers, snapshots. It comes with them, or they judge nothing.
const SUPPORT = /(^|\/)(__tests__|__mocks__|__snapshots__|__fixtures__|tests?|specs?|fixtures?|testdata|mocks?|test-(utils|support|helpers)|\w*Tests)\/|\.snap$/;
const goldOf = (home, { issue, tests, support = [] }) => [...tests, ...support].map((t, i) => ({ path: t, bytes: readFileSync(join(casesOf(home), String(issue.number), String(i))), test: i < tests.length }));
const fresh = async () => { const failed = await startFresh(join(taskFolder(0), 'prepare.log')); if (failed) stop(`the preparation fails: ${failed.slice(-600)}`); };
// The people's tests, on whatever the tree now holds.
const grade = async (gold) => {
  // The task's own file of the same name leaves, and a folder replaced by a link receives nothing.
  gold.forEach(({ path }) => { for (let d = dirname(join(P.work, path)); d.startsWith(`${P.work}/`); d = dirname(d)) if (lstatSync(d, { throwIfNoEntry: false })?.isSymbolicLink()) stop(`${d} is a link`); });
  gold.forEach(({ path, bytes }) => put(path, bytes));
  return (await playEach(gold.filter((g) => g.test).map((g) => g.path), join(taskFolder(0), 'grade.log'), gold.map((g) => g.path))).state;
};

// An issue is only worth playing if the people's tests fail before their fix and pass after it, here, on this machine.
const add = async (home, name, number, given) => {
  if (!/^[1-9]\d*$/.test(number ?? '') || (given && !/^[0-9a-f]{7,40}$/.test(given))) stop('usage: peer bench add <issue> [commit]');
  const issue = readIssue(Number(number));
  fetchBase();
  const fix = cloneGit('rev-parse', '--verify', `${given ?? fixOf(issue.number)}^{commit}`);
  const before = cloneGit('rev-parse', `${fix}^1`);
  const paths = cloneGit('-c', 'core.quotePath=false', 'diff', '--name-only', '--no-renames', before, fix).split('\n').filter(Boolean);
  const { test_files: extra, zones } = project();
  const there = (p) => run('git', ['-C', P.clone, 'cat-file', '-e', `${fix}:${p}`]).code === 0;
  const tests = paths.filter((p) => isTest(p, extra) && there(p)); const others = paths.filter((p) => !isTest(p, extra));
  const support = others.filter((p) => SUPPORT.test(p) && there(p)); const sources = others.filter((p) => !support.includes(p));
  const skip = (why) => stop(`#${number} cannot be used: ${why}`);
  if (sources.length === 0) skip('its commit changes no code');
  if (!tests.some((t) => Object.values(zones).some((z) => z.tests && matches(t, z.paths)))) skip('its commit brings no test that a quick command plays');
  const native = zonesTouched(paths).filter((z) => zones[z].human_only || (zones[z].checks ?? []).some((c) => c.host));
  if (native.length > 0) skip(`${native.join(', ')} needs a person or runs outside the sandbox`);
  const bytes = (p) => { const f = join(folder(home), 'one'); must('/bin/sh', ['-c', 'git -C "$1" cat-file blob "$2" > "$3"', 'sh', P.clone, `${fix}:${p}`, f]); const b = readFileSync(f); rmSync(f); return b; };
  mkdirSync(casesOf(home), { recursive: true });
  const beside = support.map((path) => ({ path, bytes: bytes(path), test: false }));
  const gold = tests.map((path) => ({ path, bytes: bytes(path), test: true }));
  const theirs = sources.map((path) => ({ path, bytes: there(path) ? bytes(path) : null }));
  try {
    world(home, name, { issue, before });
    await fresh();
    const without = await grade([...gold, ...beside]);
    git('reset', '-q', '--hard'); git('clean', '-ffdxq');
    theirs.forEach(({ path, bytes: b }) => (b === null ? rmSync(join(P.work, path), { force: true }) : put(path, b)));
    // Committed here: preparing again puts the tree back to its last commit.
    git('add', '-A'); git('commit', '-q', '-m', 'the fix');
    await fresh();
    const withFix = await grade([...gold, ...beside]);
    // A test that already passed before, or that fails even with their fix, says nothing.
    const telling = gold.filter(({ path }) => without[path] !== 'passes' && withFix[path] === 'passes');
    if (telling.length === 0) skip(`none of its tests fails before the fix and passes after it here:\n${tests.map((t) => `${t}: before ${without[t] ?? 'not played'}, after ${withFix[t] ?? 'not played'}`.slice(0, 400)).join('\n')}`);
    const guards = gold.filter(({ path }) => without[path] === 'passes' && withFix[path] === 'passes');
    const kept = [...telling, ...guards];
    const at = join(casesOf(home), number);
    rmSync(at, { recursive: true, force: true }); mkdirSync(at, { recursive: true });
    [...kept, ...beside].forEach((g, i) => writeFileSync(join(at, String(i)), g.bytes));
    writeFileSync(join(casesOf(home), `${number}.json`), `${JSON.stringify({ issue, fix, before, tests: kept.map((g) => g.path), support, telling: telling.length }, null, 2)}\n`);
    say(`#${number} is in the bench: ${telling.length} test file(s) tell its fix from its absence`);
  } finally { back(home, name); }
};

// The most recent closed issues that can be judged here, until the bench holds as many as asked. What was refused is
// written down: started again, it does not prepare the same project for nothing.
const PAGES = 5;
const fillUp = async (home, name, goal) => {
  const file = join(folder(home), 'refused.json');
  const refused = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const refuse = (number, why) => { mkdirSync(folder(home), { recursive: true }); refused[number] = why.slice(0, 600); writeFileSync(file, `${JSON.stringify(refused, null, 2)}\n`); say(`#${number} left out: ${why.split('\n')[0].replace(/^#\d+( cannot be used)?: /, '')}`); };
  for (let page = 1; page <= PAGES; page += 1) {
    const closed = JSON.parse(gh('api', `repos/${P.repo}/issues?state=closed&per_page=100&page=${page}`));
    for (const { number, state_reason: reason, pull_request: pull } of closed) {
      if (readCases(home).length >= goal) return say(`the bench holds ${readCases(home).length} issue(s): peer bench run`);
      if (pull || reason === 'not_planned' || reason === 'duplicate' || refused[number] || readCases(home).some((c) => c.issue.number === number)) continue;
      // Peer would not have taken it: playing it says nothing about Peer.
      const vague = notReady({ ...readIssue(number), state: 'OPEN', milestone: {}, labels: [] }, project().issues);
      if (vague.length > 0) { refuse(number, vague.join('; ')); continue; }
      try { await add(home, name, String(number)); } catch (e) { if (!(e instanceof Stop) || e instanceof HostFailure) throw e; refuse(number, e.message); }
    }
    if (closed.length < 100) break;
  }
  return say(`the bench holds ${readCases(home).length} issue(s) of the ${goal} asked: no other recent closed issue can be judged here. ${file} says why`);
};

// What is compared: the version of Peer, the flow, and who plays it. Two runs with the same mark are the same trial.
const setupMark = () => {
  const { flow, agents, engine, models, tools, parts, grants, mcp } = policy();
  const version = run('git', ['-C', APP, 'rev-parse', '--short', 'HEAD']).text; const dirty = run('git', ['-C', APP, 'status', '--porcelain']).text;
  // What the files say, not only their names: a prompt changed twice is two setups.
  const inside = ['src', 'prompts', 'practices', 'templates'].flatMap((d) => readdirSync(join(APP, d), { recursive: true }).filter((f) => lstatSync(join(APP, d, f)).isFile()).sort().map((f) => `${f}\0${readFileSync(join(APP, d, f), 'utf8')}`));
  const { instructions } = project();
  const own = [...flow.map((s) => s.prompt), instructions].filter(Boolean).map((f) => resolve(P.guide, f.replace(/^~(?=\/)/, homedir()))).map((f) => (existsSync(f) ? readFileSync(f, 'utf8') : f));
  const who = [...new Set(flow.map((s) => { const a = agentNamed(s.agent, s.model); return `${a.entry ?? a.model} with ${a.tool}`; }))].join(', ');
    return { setup: createHash('sha256').update(JSON.stringify([inside, own, flow, agents, parts, engine, models, tools, ...(grants ? [grants, mcp] : []), readFileSync(projectFile(), 'utf8')])).digest('hex').slice(0, 8), label: `Peer ${version}${dirty ? ' (modified)' : ''}: ${flow.map((s) => s.step).join(' → ')}; ${who}` };
};

const play = async (home, name, one, pass, mark) => {
  const { issue } = one; const start = Date.now();
  say(`bench: #${issue.number}, pass ${pass}`);
  const branch = `peer/${issue.number}`;
  let outcome; let why;
  try {
    const base = world(home, name, one);
    git('switch', '-q', '-c', branch);
    await fresh();
    const { flow } = policy();
    // The screen needs a server and an account of today: the bench judges the code.
    const last = [...flow.filter((s) => kindOf(s) === 'acceptance').map((s) => s.step), 'pr'];
    const task = { stage: sequence(flow)[1], base, branch };
    try {
      // Nobody is there to approve a list of media, and the tests judge code.
      await advance(task, { ...issue, media: false }, branch, undefined, last);
      await fresh();
      const state = await grade(goldOf(home, one));
      const failed = one.tests.filter((t) => state[t] !== 'passes');
      // A test that does not load never judged: another file name, or a helper that only the fix brought.
      outcome = failed.length === 0 ? 'solved' : failed.some((t) => state[t] === 'fails') ? 'wrong' : 'unjudged';
      why = failed.map((t) => `${t} ${state[t]}`.slice(0, 300)).join('\n');
    } catch (e) { if (e instanceof HostFailure) throw e; outcome = 'stopped'; why = e instanceof Stop ? e.message.slice(0, 600) : `Peer crashed: ${e.stack}`; }
    // The proposal stays readable after its repository is gone.
    const at = join(folder(home), 'kept', `${issue.number}-${mark.setup}-${pass}`);
    rmSync(at, { recursive: true, force: true }); mkdirSync(at, { recursive: true });
    if (tryGit('rev-parse', '--verify', '-q', `refs/heads/${branch}`).code === 0) git('diff', '--binary', `--output=${join(at, 'proposal.patch')}`, base, branch);
    readdirSync(taskFolder(issue.number)).filter((f) => /\.(log|md|json)$/.test(f)).forEach((f) => copyFileSync(join(taskFolder(issue.number), f), join(at, f)));
  } finally { back(home, name); }
  const result = { issue: issue.number, pass, outcome, why, minutes: Math.round((Date.now() - start) / 6000) / 10, when: new Date().toISOString(), ...mark };
  appendFileSync(resultsOf(home), `${JSON.stringify(result)}\n`);
  say(`bench: #${issue.number}, pass ${pass}: ${outcome}`);
};

const percent = (x) => `${Math.round(x * 100)} %`;
const report = (home) => {
  const all = benchReport(results(home));
  if (all.length === 0) stop('no result yet: peer bench add <issue>, then peer bench run');
  all.forEach((r) => console.log(`${r.setup}  ${r.label}
  solved            ${r.solved} of ${r.runs}: ${percent(r.rate)} (between ${percent(r.low)} and ${percent(r.high)}, 19 times out of 20, if runs were independent)
  delivered wrong   ${r.wrong}: Peer's checks accepted them, the people's tests did not
  not judged        ${r.unjudged}: delivered, but the people's tests could not load
  stopped           ${r.stopped}
  by issue          ${r.issues.length} issues, ${r.once} solved at least once, ${r.always} every time
  median time       ${r.minutes} min
`));
  // Beside what each setup delivers, how fast its models write here. Two figures for a person to weigh: Peer moves no work by itself.
  const m = policy(); const names = [...new Set(m.flow.map((s) => { const a = agentNamed(s.agent, s.model); return a.entry ?? localEntry(a, m); }).filter(Boolean))];
  names.forEach((n) => console.log(`${n}, in the flow of today: ${sayMeasure(lastMeasure(m, n))}`));
  if (all.length > 1) console.log('Compare two lines only if they played the same issues; when their intervals overlap widely, nothing is shown yet.');
};

export const bench = async ([action, ...args], passes = '3') => {
  const { root: home, name } = P;
  if (action === undefined || action === 'report') return report(home);
  if (action === 'list') return console.log(readCases(home).map((c) => `#${c.issue.number}  ${c.issue.title.slice(0, 90)}  (${c.telling} test files)`).join('\n') || 'the bench is empty: peer bench add <issue>');
  if (action === 'remove') { if (!/^\d+$/.test(args[0] ?? '')) stop('usage: peer bench remove <issue>'); rmSync(join(casesOf(home), `${args[0]}.json`), { force: true }); rmSync(join(casesOf(home), args[0]), { recursive: true, force: true }); return say(`#${args[0]} is no longer in the bench`); }
  if (action === 'add') return alone(() => add(home, name, args[0], args[1]), { wait: true });
  if (action === 'fill') { const goal = args[0] ?? '10'; if (!/^[1-9]\d?$/.test(goal)) stop('usage: peer bench fill [how many, from 1 to 99]'); return alone(() => fillUp(home, name, Number(goal)), { wait: true }); }
  if (action !== 'run') return stop('usage: peer bench [report | list | fill [n] | add <issue> [commit] | remove <issue> | run [--passes <n>]]');
  if (!/^[1-9]\d?$/.test(passes)) stop('--passes: a number from 1 to 99');
  const cases = readCases(home);
  if (cases.length === 0) stop('the bench is empty: peer bench fill');
  return alone(async () => {
    const mark = setupMark();
    // Pass after pass: cut in the middle, every issue has been played about as often. What is done is not done again.
    for (let pass = 1; pass <= Number(passes); pass += 1) for (const one of cases) if (!results(home).some((r) => r.setup === mark.setup && r.issue === one.issue.number && r.pass === pass)) await play(home, name, one, pass, mark);
    report(home);
  }, { wait: true });
};
