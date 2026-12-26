// `peer ci`: the checks of the project file on a runner, which never calls green what it did not play.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { parse } from 'yaml';

const root = mkdtempSync(join(tmpdir(), 'peer-ci-')); process.env.PEER_HOME = join(root, 'none');
const { jobsFor, linesFor, planOf, shellOf, starterIn, workflowFor } = await import('../src/ci.mjs');
const { checkText } = await import('../src/config.mjs');
const { hasProgram } = await import('../src/elsewhere.mjs');
const { OS } = await import('../src/platform.mjs');
const { quote } = await import('../src/rules.mjs');
after(() => rmSync(root, { recursive: true, force: true }));

let n = 0;
const repo = (files) => {
  const at = join(root, `r${n += 1}`); mkdirSync(at);
  for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(at, f)), { recursive: true }); writeFileSync(join(at, f), text); }
  const git = (...a) => assert.equal(spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: at }).status, 0, a.join(' '));
  git('init', '-q', '-b', 'main'); git('add', '-A'); git('commit', '-qm', 'x');
  return at;
};
const peer = (cwd, ...args) => { const r = spawnSync('node', [join(import.meta.dirname, '../src/cli.mjs'), 'ci', ...args], { cwd, encoding: 'utf8' }); return { code: r.status, text: `${r.stdout}${r.stderr}` }; };
const other = OS === 'windows' ? 'linux' : 'windows';

test('it plays the checks of this system, and refuses when one fails or stops halfway', { skip: OS === 'windows' }, () => {
  const good = repo({ 'a/x.txt': 'x', "a/it's.txt": 'y', '.peer/project.yaml': `prepare: { run: "echo ready > made" }\nzones: { a: { paths: ["a/**"], checks: [{ name: files, cwd: a, files: ["a/**"], run: "test -f ../made && ls {files}" }, { name: partial, run: "exit 3", accept: [0, 3] }, { name: far, run: "exit 1", on: [${other}], ci: far }] } }\nchecks: [{ name: whole, run: "echo THE END", ends: THE END }]\n` });
  const r = peer(good); assert.equal(r.code, 0, r.text); assert.match(r.text, /it's\.txt/); assert.match(r.text, /far: not played here, judged by the job "far"/); assert.match(r.text, /3 check\(s\) pass/); assert.doesNotMatch(r.text, /✓ far/);
  // From anywhere, with the file named: its folder is the root.
  assert.equal(peer(root, '--file', join(good, '.peer/project.yaml')).code, 0);
  const bad = repo({ '.peer/project.yaml': 'checks: [{ name: one, run: "exit 1" }, { name: two, run: "echo half", ends: THE END }, { name: three, run: "true" }]\n' });
  const b = peer(bad); assert.equal(b.code, 1); assert.match(b.text, /2 check\(s\) refuse this commit:\n  - one: code 1\n  - two: it stops before "THE END"/); assert.match(b.text, /✓ three/);
  assert.match(peer(repo({ '.peer/project.yaml': 'prepare: { run: "exit 9" }\nchecks: [{ name: one, run: "true" }]\n' })).text, /preparation failed: nothing was judged/);
});
test('a job that judged nothing is not green', { skip: OS === 'windows' }, () => {
  const at = repo({ '.peer/project.yaml': `checks: [{ name: far, run: "true", on: [${other}], ci: far }]\n` });
  for (const args of [[], ['--job', 'other']]) { const r = peer(at, ...args); assert.equal(r.code, 1); assert.match(r.text, /nothing was played/); }
  const named = peer(at, '--job', 'far'); assert.equal(named.code, 1); assert.match(named.text, /far: it could not be played, it runs on/, 'the job that must judge it cannot');
  const lacks = peer(repo({ '.peer/project.yaml': 'checks: [{ name: built, run: "true", needs: [no-such-program] }, { name: fine, run: "true" }]\n' })); assert.equal(lacks.code, 1); assert.match(lacks.text, /built: it could not be played, no-such-program is missing/);
  assert.match(peer(repo({ a: '' })).text, /is missing: "peer kinds"/); assert.equal(peer(at, 'extra').code, 1);
});
test('each job plays its own checks, and a workflow starts only those a change needs', () => {
  const p = checkText('project', 'zones: { w: { paths: ["w/**"], checks: [{ name: app, run: x, on: [windows], ci: windows }] }, c: { paths: ["c/**"], checks: [{ name: lib, run: x }, { name: style, run: "x {files}", files: ["c/**/*.c"], on: [linux], ci: style }] } }');
  assert.deepEqual(jobsFor(p), ['linux', 'style', 'windows']); assert.deepEqual(jobsFor(p, ['w/a.cs']), ['windows']); assert.deepEqual(jobsFor(p, ['c/a.h']), ['linux']); assert.deepEqual(jobsFor(p, ['README.md']), []);
  const all = Object.values(p.zones).flatMap((z) => z.checks); const does = (os, job) => planOf(all, { os, has: () => true }, job).map((x) => `${x.c.name}:${x.play ? 'play' : x.fail ? 'fail' : 'left'}`);
  assert.deepEqual(does('windows', 'windows'), ['app:play', 'lib:left', 'style:left'], 'what names no job belongs to the one of Linux'); assert.deepEqual(does('windows'), ['app:play', 'lib:play', 'style:left']); assert.deepEqual(does('linux', 'linux'), ['app:left', 'lib:play', 'style:left']); assert.deepEqual(does('linux', 'style'), ['app:left', 'lib:play', 'style:play']);
  assert.deepEqual(does('linux', 'windows'), ['app:fail', 'lib:play', 'style:left']);
  const needs = [{ name: 'app', on: ['windows', 'macos'], run: 'x' }]; assert.equal(planOf(needs, { os: 'macos', has: () => true }, 'macos')[0].play, true);
});
test('names of files reach each shell whole, and a long list is played in several times', () => {
  assert.deepEqual(linesFor({ run: 'x {files}', files: ['**/*.c'], cwd: 'a' }, ["a/it's.c", 'b.h'], quote), ["x 'it'\\''s.c'"]);
  assert.deepEqual(linesFor({ run: 'x {files}', files: ['**'] }, ['a b.c'], shellOf('windows').quoted), ['x "a b.c"']); assert.throws(() => shellOf('windows').quoted('a%PATH%'), /cannot be given/);
  const many = Array.from({ length: 3000 }, (_, i) => `folder/file-${i}.c`); const lines = linesFor({ run: 'x {files}', files: ['**'] }, many, quote);
  assert.ok(lines.length > 1); assert.equal(lines.join(' ').match(/file-\d+/g).length, 3000); assert.deepEqual(linesFor({ run: 'x', files: ['**/*.z'] }, many, quote), []);
});
test('a program is looked for as a file that can be started', { skip: OS === 'windows' }, () => {
  assert.equal(hasProgram('sh'), true); assert.equal(hasProgram('no-such-program'), false); assert.equal(hasProgram('etc', '/'), false, 'a folder is no program');
});
test('the starter of a C project builds and judges it for real', { skip: !['gcc', 'make'].every((p) => hasProgram(p, process.env.PATH)) }, () => {
  const files = (value) => ({ Makefile: 'suite: tests/two.c two.c\n\t$(CC) -o $@ tests/two.c two.c\ntest: suite\n\t./suite\n', 'two.c': `int two(void) { return ${value}; }\n`, 'tests/two.c': 'int two(void);\nint main(void) { return two() == 2 ? 0 : 1; }\n' });
  for (const [value, code] of [[2, 0], [3, 1]]) {
    const at = repo(files(value)); const { found, text } = starterIn(at); assert.deepEqual(found.map((k) => k.kind), ['c-cpp']);
    mkdirSync(join(at, '.peer')); writeFileSync(join(at, '.peer/project.yaml'), text);
    const r = peer(at); assert.equal(r.code, code, r.text);
  }
});
test('the starter of a command line in Node judges it for real', () => {
  const at = repo({ 'package.json': '{"name":"x","type":"module","bin":"x.mjs"}', 'x.mjs': 'console.log("usage: x")', 'x.test.mjs': "import { test } from 'node:test';\ntest('a', () => {});\n" });
  mkdirSync(join(at, '.peer')); writeFileSync(join(at, '.peer/project.yaml'), starterIn(at).text);
  // Such a check belongs to the job of Linux: by hand it is played on any system.
  const r = peer(at, ...(process.platform === 'linux' ? ['--job', 'linux'] : [])); assert.equal(r.code, 0, r.text);
});
test('the workflow is plain YAML, asks for no right, and names its jobs as the checks do', () => {
  const w = parse(workflowFor('develop')); assert.deepEqual(w.on.push.branches, ['develop']); assert.deepEqual(w.permissions, { contents: 'read' });
  assert.equal(w.jobs.play.name, '${{ matrix.job }}'); assert.doesNotMatch(JSON.stringify(w), /secrets\./);
  // Every program that a starter asks for, and that the runners do not have, is installed before the checks, and only where its files are.
  const steps = w.jobs.play.steps; const last = steps.findIndex((s) => s.name === 'Checks'); const of = (words) => steps.findIndex((s) => JSON.stringify(s).includes(words));
  for (const [tool, file] of [['corepack enable', 'pnpm-lock.yaml'], ['setup-bun', 'bun.lock'], ['setup-uv', 'uv.lock'], ['flutter-action', 'pubspec.yaml'], ['meson', 'meson.build'], ['setup-msbuild', 'vcxproj']]) { const i = of(tool); assert.ok(i > 0 && i < last, tool); assert.match(steps[i].if, new RegExp(`hashFiles\\(.*${file}`), tool); }
});
