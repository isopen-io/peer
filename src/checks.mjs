// THE CHECKS of a task: what CI would judge, played here, zone by zone.
// A failure only blames the task if the base does not already have it: the same check is then played on the base.

import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { hostFailure, NeedsApproval, stop } from './config.mjs';
import { check, CODE_BOX, genuine, git, gitList, inSandbox, NOTES, noteTime, now, P, placeNative, policy, project, reapOrphans, say, sleep, tryGit, usualTime } from './host.mjs';
import { others, placeHere, thisHost } from './elsewhere.mjs';
import { affectedTests, READABLE } from './impact.mjs';
import { nameIn } from './slots.mjs';
import { outOfTerms, outsideText } from './team/contract.mjs';
import { inPlace, noPlace, sayPlace } from './places.mjs';
import { escapingLines, filesFor, fill, interrupted, isTest, lostNetwork, matches, newFailures, reaches, overBudget, protectedPaths, signatures, zonesOf } from './rules.mjs';

const isFile = (p) => lstatSync(join(P.work, p), { throwIfNoEntry: false })?.isFile() ?? false;
const lineCount = (text) => (text === '' ? 0 : text.split('\n').length - (text.endsWith('\n') ? 1 : 0));

const prepare = async (trace) => {
  const { prepare: p } = project();
  if (!p) return { code: 0, output: '' };
  // A download that was lost says nothing about the task, and some installers then wait for ever.
  const once = () => check(p.run, { trace, silence: 15 });
  let r = await once();
  for (let again = 1; again < 3 && r.code !== 0 && lostNetwork(r.output); again += 1) { say('the installation lost the network: once more'); await sleep(20_000); r = await once(); }
  return r;
};
// What another task brought may change the dependencies: they are installed again.
export const bringsDependencies = (paths) => needsPrepare(paths) || paths.some((p) => /(^|\/)(package\.json|[^/]*\.lockb?|[^/]*-lock\.(json|yaml)|requirements[^/]*\.txt|pyproject\.toml|go\.sum)$/.test(p));
const needsPrepare = (paths) => { const { prepare: p } = project(); return Boolean(p?.when && paths.some((x) => matches(x, p.when))); };

// Dependencies, build products and caches are ignored by git, so outside the diff, and the agent can write them:
// whatever judges a task is installed again before it judges.
export const startFresh = async (trace) => {
  reapOrphans();
  genuine();
  ['cache', 'tmp', 'data', 'state', 'config'].forEach((d) => rmSync(join(CODE_BOX, d), { recursive: true, force: true }));
  git('reset', '-q', '--hard');
  git('clean', '-ffdxq', '-e', `/${NOTES}`);
  say('dependencies and build products, from scratch');
  now({ doing: 'installing dependencies', log: trace });
  return install(trace);
};
// What is built belongs to the branch it was built from: another task's would judge this one by rules it does not have.
const builtFor = () => join(P.root, nameIn('built-for.json'));
const here = () => tryGit('symbolic-ref', '-q', '--short', 'HEAD').text;
const install = async (trace) => {
  rmSync(builtFor(), { force: true });
  const r = await prepare(trace);
  // Never an empty text: whoever reads it takes that for a success.
  if (r.code !== 0) return r.output.trim().slice(-3000) || `it ended with code ${r.code} and said nothing`;
  writeFileSync(builtFor(), JSON.stringify({ branch: here() }));
  return null;
};
export const ownProducts = async (trace) => {
  let branch; try { ({ branch } = JSON.parse(readFileSync(builtFor(), 'utf8'))); } catch { /* never written, or cut: built again */ }
  if (branch !== undefined && branch !== '' && branch === here()) return null;
  // Work that is not committed yet stays: only the products are made again.
  return tryGit('status', '--porcelain').text.trim() === '' ? startFresh(trace) : install(trace);
};

// The shell command of a check, or null when nothing it looks at has changed.
export const commandOf = (c, paths) => {
  const files = c.files ? filesFor(paths.filter(isFile), c) : [];
  if (c.files && files.length === 0) return null;
  return fill(c.run, { files, dot_files: files.map((f) => (f.startsWith('..') ? f : `./${f}`)) });
};
export const named = (c, shell) => ({ name: c.name, place: c.place, shell, cwd: c.cwd ?? '', accept: c.accept ?? [0], ends: c.ends, host: c.host ?? false, slow: c.slow ?? false });

export const testChecks = (tests) => {
  const { zones } = project(); const host = thisHost();
  return Object.entries(zones).flatMap(([name, z]) => {
    const own = tests.filter((t) => matches(t, z.paths));
    // Tests that this system cannot play prove nothing here, as if the zone had no command for them.
    if (own.length === 0 || !z.tests || !inPlace(z.tests, host)) return [];
    const shell = commandOf({ ...z.tests, files: z.tests.files ?? z.paths }, own);
    return shell ? [named({ name: `${name} tests`, cwd: z.tests.cwd }, shell)] : [];
  });
};

// The zones of these files whose tests can be played here.
export const testableHere = (paths) => { const host = thisHost(); return Object.values(project().zones).some((z) => z.tests && inPlace(z.tests, host) && paths.some((p) => matches(p, z.paths))); };

// The existing tests that reach these files, as many as the project wants played first.
export const testsReaching = (paths) => {
  const { affected_tests: limit, test_files: extra, zones } = project();
  if (limit === 0 || paths.length === 0) return [];
  const host = thisHost(); const quick = Object.values(zones).filter((z) => z.tests && inPlace(z.tests, host));
  if (quick.length === 0) return [];
  const tracked = gitList('ls-files', '-z');
  const read = (p) => { const s = lstatSync(join(P.work, p), { throwIfNoEntry: false }); return s?.isFile() && s.size < 500_000 ? readFileSync(join(P.work, p), 'utf8') : null; };
  const files = new Map(tracked.filter((p) => READABLE.test(p)).map((p) => [p, read(p)]).filter(([, t]) => t !== null));
  const packages = Object.fromEntries(tracked.filter((p) => /(^|\/)package\.json$/.test(p)).flatMap((p) => { try { const { name } = JSON.parse(read(p)); return typeof name === 'string' && name ? [[name, dirname(p)]] : []; } catch { return []; } }));
  return affectedTests(files, paths, (p) => isTest(p, extra), { packages })
    .filter((t) => quick.some((z) => matches(t, z.paths) && matches(t, z.tests.files ?? z.paths))).slice(0, limit);
};
// The tests that a change concerns first: its own, then those that reach a file it changed. A guess, for a quick
// answer while the code is being written; the final judgement plays the whole suites.
const concerned = (base, paths) => {
  const own = separate(paths).tests.filter(isFile);
  const known = (p) => tryGit('cat-file', '-e', `${base}:${p}`).code === 0;
  return [
    ...testChecks(own.filter((p) => !known(p))).map((c) => ({ ...c, name: `${c.name} of the task`, isNew: true })),
    ...testChecks(own.filter(known)).map((c) => ({ ...c, name: `${c.name} changed by the task` })),
    ...testChecks(testsReaching(paths).filter(known)).map((c) => ({ ...c, name: `${c.name} around the change`, near: true })),
  ];
};

export const separate = (paths) => { const extra = project().test_files; return { tests: paths.filter((p) => isTest(p, extra)), sources: paths.filter((p) => !isTest(p, extra)) }; };
export const zonesTouched = (paths) => zonesOf(paths, project().zones);

export const checkShape = (base, paths) => {
  const { max_file_lines: limit, protected: more } = project();
  // A name that starts with a dash would be an option for the program that receives it; a backtick or a hidden character
  // would let a name write in the pull request.
  const odd = paths.filter((p) => /[\p{C}\p{Zl}\p{Zp}"\\`]|(^|\/)-/u.test(p));
  if (odd.length > 0) stop(`file names refused: ${JSON.stringify(odd)}`);
  const closed = protectedPaths(paths, more);
  if (closed.length > 0) stop(`the task touches files that only a human changes here: ${closed.join(', ')}`);
  const links = paths.filter((p) => lstatSync(join(P.work, p), { throwIfNoEntry: false })?.isSymbolicLink());
  if (links.length > 0) stop(`the task adds symbolic links: ${links.join(', ')}`);
  const measures = paths.filter((p) => /\.(tsx?|jsx?|mjs|swift|kt|java|py|go|rs|rb)$/.test(p) && isFile(p)).map((path) => {
    const before = tryGit('show', `${base}:${path}`);
    return { path, before: before.code === 0 ? lineCount(before.raw) : 0, after: lineCount(readFileSync(join(P.work, path), 'utf8')) };
  });
  return overBudget(measures, limit).map((m) => `${m.path}: ${m.after} lines (limit ${limit}, ${m.before} before)`);
};

// Some projects describe their files in a generated one (an Xcode project): it follows additions and removals.
export const regenerate = async (base, changed) => {
  const moved = changed.filter((p) => !isFile(p) || tryGit('cat-file', '-e', `HEAD:${p}`).code !== 0);
  for (const g of project().regenerate.filter((x) => moved.some((p) => matches(p, x.when)))) {
    // Its recipe may start commands: it is protected, and it stays in the sandbox.
    checkShape(base, changed);
    const r = await inSandbox(['/bin/sh', '-c', g.run], { minutes: 5 });
    if (r.code !== 0) stop(`${g.name ?? g.run} failed: ${r.output.trim().slice(-800)}`);
  }
};

// A final verdict is about a commit: nothing still runs, and no tracked file differs from it.
export const asCommitted = (commit) => {
  reapOrphans();
  git('reset', '-q', '--hard');
  git('clean', '-ffdq', '-e', `/${NOTES}`);
  if (git('rev-parse', 'HEAD') !== git('rev-parse', commit) || git('status', '--porcelain', '--untracked-files=no') !== '') hostFailure('the tree does not match the commit to judge');
};
// "Clean" is the final judgement: the task's own tests have just run, and could have broken what judges the base.
const playOnBase = async (base, c, trace, clean) => {
  if (c.host) { placeNative(base); return check(c.shell, { host: true, trace, cwd: c.cwd }); }
  // The checks another machine asks for are played on no branch.
  const branch = tryGit('symbolic-ref', '-q', '--short', 'HEAD').text || git('rev-parse', 'HEAD');
  if (clean) reapOrphans();
  const again = needsPrepare(git('diff', '--name-only', base, 'HEAD').split('\n'));
  const ready = async () => { if (clean) { const failed = await startFresh(trace); if (failed) hostFailure(`the preparation failed: ${failed.slice(-800)}`); } else if (again) await prepare(trace); };
  try {
    git('checkout', '-q', '-f', '--detach', base);
    await ready();
    if (clean) asCommitted(base);
    return await check(c.shell, { trace, cwd: c.cwd, locked: clean });
  } finally {
    git('checkout', '-q', '-f', branch);
    await ready();
  }
};
// The base with the task's tests and none of its code: there, a test that proves something fails.
export const withoutCode = async (base, paths, put, trace, play) => {
  const branch = git('symbolic-ref', '--short', 'HEAD');
  const tests = separate(paths).tests.filter((p) => tryGit('cat-file', '-e', `HEAD:${p}`).code === 0);
  const again = async () => { if (bringsDependencies(paths)) { const r = await prepare(trace); if (r.code !== 0) hostFailure(`the preparation failed: ${r.output.trim().slice(-800)}`); } };
  try {
    git('checkout', '-q', '-f', '--detach', base);
    await again();
    if (tests.length > 0) git('checkout', '-q', branch, '--', ...tests);
    put();
    return await play(tests);
  } finally {
    git('checkout', '-q', '-f', branch);
    await again();
  }
};
// The base does not change from one attempt to the next: its verdict is kept for as long as the commit is the same.
// One obtained while the code was being written only serves there: the final judgement accepts a clean one alone.
const verdictOfBase = async (base, c, trace, clean) => {
  const folder = join(P.state, nameIn('base'));
  const id = `${base.slice(0, 12)}-${createHash('sha256').update(`${c.cwd}\0${c.shell}${c.ends ? `\0${c.ends}` : ''}`).digest('hex').slice(0, 16)}`;
  const trusted = join(folder, `${id}.clean.json`); const kept = clean || c.host ? trusted : join(folder, `${id}.json`);
  const found = [trusted, kept].find((f) => existsSync(f));
  if (found) return JSON.parse(readFileSync(found, 'utf8'));
  now({ doing: `${c.name}, on the base`, usual: usualTime(c.name), log: trace });
  const played = await playOnBase(base, c, trace, clean);
  mkdirSync(folder, { recursive: true });
  readdirSync(folder).filter((f) => !f.startsWith(base.slice(0, 12))).forEach((f) => rmSync(join(folder, f)));
  // A timeout or a crash says nothing about the base: it is not kept.
  const known = signatures(played.output);
  if (!interrupted(played) && reaches(c.ends, played.output) && (known.length > 0 || played.code === 0)) writeFileSync(kept, JSON.stringify({ code: played.code, known }));
  return played;
};

// A failure of a check asked by another machine: → { fresh } what this task adds to the base, or { refused } when nobody can say.
export const beyondBase = async (base, c, task, trace) => {
  const theirs = await verdictOfBase(base, c, trace, true);
  if (theirs.code === 75 || interrupted(theirs)) return { refused: 'it fails, and the base could not be played to its end' };
  // One that was kept reached its end.
  if (c.accept.includes(theirs.code) && (theirs.known || reaches(c.ends, theirs.output))) return { fresh: signatures(task.output) };
  const known = new Set(theirs.known ?? signatures(theirs.output)); const fresh = signatures(task.output).filter((s) => !known.has(s));
  return fresh.length > 0 ? { fresh } : { refused: 'it fails on the base too, and this change adds no failure that can be read: repair the base first' };
};

// Xcode, Gradle and the simulator do not run in the sandbox: they execute the model's code with your rights.
// So a human has read it, and that approval is worth THIS commit. Every way out of the sandbox goes through here.
// The search for suspicious lines covers the whole change, whatever the folder: it warns, it does not prove.
export const nativeGate = (base, approved) => {
  // Without a named simulator, the suite would take the one of another session.
  if (Object.values(project().host_env).some((v) => v.includes('{udid}')) && !process.env.PEER_UDID) hostFailure('the test simulator is missing: run "peer setup"');
  const head = git('rev-parse', 'HEAD');
  if (approved === head) return;
  const how = `Read the change:\n  git -C ${P.clone} diff --text --no-ext-diff ${base.slice(0, 10)} ${head.slice(0, 10)}\nthen, if you accept running it:\n  peer run <issue> --native ${head}`;
  const suspect = escapingLines(git('diff', '--no-color', '--no-ext-diff', '--no-textconv', '--text', '-U0', base, 'HEAD'));
  const native = { base, head, suspect: suspect.slice(0, 10), more: Math.max(0, suspect.length - 10) };
  if (suspect.length > 0) throw new NeedsApproval(`this native task adds lines that reach outside an app.\n${suspect.slice(0, 10).join('\n')}${native.more > 0 ? `\n… and ${native.more} more` : ''}\n${how}`, { native });
  if (policy().native !== 'auto') throw new NeedsApproval(`this native task runs outside the sandbox. ${how}`, { native });
};

export const judge = async (base, paths, trace, approved, { skipHost = false, clean = false, own = async () => [], passed = null, beforeNative = () => {}, targeted = false, full = true, bare = false } = {}) => {
  const { zones, checks } = project();
  const touched = zonesTouched(paths);
  const human = touched.find((z) => zones[z].human_only);
  if (human) stop(`${human}: ${zones[human].human_only}`);
  const long = checkShape(base, paths);
  if (long.length > 0) return { failures: [{ name: 'file size', details: long.join('\n') }], proofs: [] };
  // Given by another Peer, it keeps to the files that were agreed: one elsewhere would have the whole of it refused.
  const outside = outOfTerms(paths, P.contract); if (outside.length > 0) return { failures: [{ name: 'the files of the contract', details: outsideText(outside, P.contract) }], proofs: [] };

  await others;
  const all = [...touched.flatMap((z) => zones[z].checks ?? []), ...checks]
    .map((c) => ({ c, shell: commandOf(c, paths) })).filter(({ shell }) => shell).map(({ c, shell }) => named({ ...c, place: placeHere(c) }, shell));
  const lost = all.filter((c) => c.place.nowhere);
  if (lost.length > 0) stop(lost.map((c) => noPlace(`"${c.name}"`, c.place.nowhere)).join('\n'));
  // Judged by others, so never played nor passed here: the pull request says who, and waits for them.
  const away = all.filter((c) => !c.place.here); const list = all.filter((c) => c.place.here && !(skipHost && c.host));
  // No command checks a picture or a text. The caller then says so, and who judged it instead: nothing of that kind but words
  // merges by itself (src/trust.mjs).
  if (list.length + away.length === 0 && !skipHost && !bare) stop('no check covers this change: describe its zone in .peer/project.yaml');
  if (!passed && needsPrepare(paths)) {
    const r = await prepare(trace);
    if (r.code !== 0) return { failures: [{ name: 'preparation', details: r.output.trim().slice(-6000) || `it ended with code ${r.code} and said nothing` }], proofs: [] };
  }

  const failures = []; const proofs = passed ? [...passed] : away.map((c) => ({ name: c.name, state: 'elsewhere', place: c.place, accept: c.accept }));
  if (!passed) away.forEach((c) => say(`  · ${c.name}: not played here, judged by ${sayPlace(c.place)}`));
  const play = async (c) => {
    const start = Date.now();
    now({ doing: c.name, usual: usualTime(c.name), log: trace });
    if (c.host) placeNative(git('rev-parse', 'HEAD')); else if (clean) asCommitted('HEAD');
    const task = await check(c.shell, { host: c.host, trace, cwd: c.cwd, locked: clean });
    if (task.code === 75) hostFailure('the build lock stayed taken for 90 minutes');
    const seconds = Math.round((Date.now() - start) / 1000);
    noteTime(c.name, seconds);
    const ended = reaches(c.ends, task.output);
    if (c.accept.includes(task.code) && ended) {
      proofs.push({ name: c.name, state: task.code === 0 ? 'passes' : 'passes, partial verdict', seconds, host: c.host });
      say(`  ✓ ${c.name} (${seconds} s)`);
      return;
    }
    // These files were chosen by their imports: the quick command may not know how to play one. Only a failure that
    // can be read, and that the base does not have, counts here. The full checks judge the rest.
    const mute = (r) => !r.known && r.code !== 0 && (interrupted(r) || signatures(r.output).length === 0);
    const silent = () => { say(`  · ${c.name}: no readable verdict, left to the other checks`); };
    if (c.near && mute(task)) return silent();
    const lonely = c.isNew || interrupted(task);
    if (!lonely) say(`  … ${c.name} fails: comparing with the base`);
    const theirs = lonely ? { known: [] } : await verdictOfBase(base, c, trace, clean);
    if (c.near && mute(theirs)) return silent();
    // Nothing to compare, and nothing the agent could repair: it would be sent after a fault that is not its own.
    const unjudged = (r, whole) => !r.known && (!whole || mute(r));
    if (!lonely && unjudged(task, ended) && unjudged(theirs, reaches(c.ends, theirs.output))) stop(`"${c.name}" cannot judge this task: on the base too, it stops before its end or gives no readable failure. Repair the base, then: peer retry <issue>\n${task.output.trim().slice(-800)}`);
    const fresh = [...(ended ? [] : [`"${c.name}" stops before its end`]), ...(ended || task.code !== 0 ? newFailures(task, theirs) : [])];
    if (fresh.length === 0) {
      proofs.push({ name: c.name, state: 'same failures as the base, none new', seconds, host: c.host });
      say(`  ✓ ${c.name}: same failures as the base`);
      return;
    }
    failures.push({ name: c.name, details: `To fix, and nothing else:\n${fresh.slice(0, 40).join('\n')}\n\nEnd of the log. Any failure missing from the list above already exists on the base: ignore it.\n${task.output.slice(-6000)}` });
    say(`  ✗ ${c.name}: ${fresh.length} new failure(s)`);
  };
  if (!passed) {
    // From the quickest answer to the slowest. A failure is corrected before anything slow is played.
    for (const c of [...(targeted ? concerned(base, paths) : []), ...list.filter((x) => !x.host && !x.slow)]) await play(c);
    failures.push(...(await own({ clean })));
    const slow = list.filter((c) => !c.host && c.slow); const names = slow.map((c) => c.name).join(', ');
    // While the code is being written they wait for the final judgement, unless it has already refused this task, or a
    // native suite follows: you are asked only about a change that passed everything else.
    const due = full || list.some((c) => c.host);
    if (slow.length > 0 && failures.length > 0) say(`  · ${names}: not played, there is already something to correct`);
    else if (slow.length > 0 && !due) say(`  · ${names}: slow, played on the merged tree`);
    else for (const c of slow) await play(c);
  }
  // You are asked last, and only for a change that everything else accepts: any correction would void your answer.
  const native = list.filter((c) => c.host);
  if (native.length > 0 && failures.length === 0) {
    beforeNative(proofs);
    nativeGate(base, approved);
    for (const c of native) await play(c);
  }
  return { failures, proofs };
};
