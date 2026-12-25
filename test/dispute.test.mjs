// The code step from end to end, in the real sandbox, with an agent whose answers are written here.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';

const skip = process.platform !== 'darwin' || spawnSync('nono', ['--version']).status !== 0;
const home = realpathSync(mkdtempSync(join(homedir(), '.peer-test-')));
process.env.PEER_HOME = home;
const host = await import('../src/host.mjs');
const { cloneGit, ensureWorkTree, git, markBoxes, readFromAgent, readTask, taskFolder, useProject, writeTask } = host;
const { MACHINE_FILE } = await import('../src/config.mjs');
const { kinds } = await import('../src/pipeline.mjs');

const engine = createServer((_, r) => { r.setHeader('content-type', 'application/json'); r.end('{"choices":[]}'); });
const put = (root, path, text) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); };
const spec = (body) => `import assert from 'node:assert/strict';\nimport { test } from 'node:test';\nimport { double } from '../src/double.mjs';\ntest('doubles', () => { ${body} });\n`;
const WRONG = spec('assert.equal(double(2), 5);');
const RIGHT = spec('assert.equal(double(2), 4);');
const EMPTY = spec("assert.equal(typeof double(2), 'number');");
const T = 'test/double.test.mjs';
const settings = (port, { corrected = RIGHT, verdict = '{"accepted":true,"findings":[]}' } = {}) => {
  // The code agent writes the right code, contests the test and rewrites it; the reviewer gives the verdict.
  put(home, 'fake/agent.sh', `case "$1" in
*"A CORRECTED TEST"*) git diff HEAD > .peer-task/seen.diff; echo 'VERDICT: ${verdict}';;
*) echo 'export const double = (x) => x * 2;' > src/double.mjs
cat > ${T} <<'X'
${corrected}X
echo 'it expects 5 for 2 + 2, @someone' > .peer-task/wrong-test.md;;
esac\n`);
  writeFileSync(MACHINE_FILE, `engine: { port: ${port} }
tools: { fake: { run: "/bin/sh ${home}/fake/agent.sh {prompt}", read: ["${home}/fake"] } }
agents: { builder: { tool: fake }, reviewer: { tool: fake } }
flow: [{ step: code, agent: builder, tries: 4 }, { step: review, agent: reviewer }]
limits: { build_lock: "${home}/lock" }
projects: { demo: { repo: me/demo, base: main, native: ask } }
`);
};
const PROJECT = (native, slow) => `${slow ? 'checks: [{ name: long, run: "node long.mjs", slow: true }]\n' : ''}zones:
  code:
    paths: ["src/**", "test/**"]
    tests: { run: "node --test {files}", files: ["test/**"] }
    checks:
${native ? '      - { name: phone, run: "true", host: true }\n' : ''}      - { name: suite, run: "node --test test/*.test.mjs" }
`;
const sh = (cwd, ...args) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };

// A task whose proven test is wrong: it wants 5.
const world = (number, native = false, slow = false) => {
  rmSync(host.P.root, { recursive: true, force: true });
  const origin = join(home, `origin-${number}`);
  mkdirSync(origin); sh(origin, 'init', '-q', '-b', 'main');
  put(origin, 'src/double.mjs', 'export const double = () => 0;\n'); put(origin, '.peer/project.yaml', PROJECT(native, slow));
  if (slow) put(origin, 'long.mjs', slow);
  put(origin, 'src/user.mjs', "import { double } from './double.mjs';\nexport const use = () => double(1);\n");
  put(origin, 'test/user.test.mjs', "import { test } from 'node:test';\nimport '../src/double.mjs';\ntest('nearby', () => {});\n");
  sh(origin, 'add', '-A'); sh(origin, 'commit', '-qm', 'base');
  mkdirSync(dirname(host.P.clone), { recursive: true }); sh(home, 'clone', '-q', origin, host.P.clone);
  cloneGit('config', 'user.name', 't'); cloneGit('config', 'user.email', 't@t');
  ensureWorkTree();
  const base = git('rev-parse', 'HEAD');
  git('switch', '-q', '-c', `peer/${number}`);
  put(host.P.work, T, WRONG); git('add', '-A'); git('commit', '-qm', 'failing test');
  mkdirSync(join(host.P.work, '.peer-task'), { recursive: true });
  const task = { stage: 'code', branch: `peer/${number}`, base, tests: [T], red: 'proven', provenAt: git('rev-parse', 'HEAD') };
  writeTask(number, task);
  return { ...task, issue: { number, title: 'double', body: 'double(2) is 4' } };
};
const code = (task, tries = 1) => kinds.code(task, { step: 'code', kind: 'code', agent: 'builder', tries });
const logOf = (number) => readFileSync(join(taskFolder(number), 'corrected-tests.log'), 'utf8');

let port;
before(async () => { await new Promise((done) => engine.listen(0, '127.0.0.1', done)); ({ port } = engine.address()); settings(port); markBoxes(); useProject('demo'); });
after(() => { engine.close(); spawnSync('rm', ['-rf', home]); });

test('a wrong proven test is corrected when both plays and another session agree', { skip }, async () => {
  settings(port);
  const world1 = world(1);
  const r = await code(world1);
  assert.equal(r.stage, 'review');
  assert.equal(git('show', `HEAD:${T}`), RIGHT.trim());
  assert.match(readFromAgent('seen.diff') ?? '', /-.*, 5\)[\s\S]*\+.*, 4\)/, 'the reviewer reads the correction, not the code around it');
  assert.equal(r.corrected[T].at, git('rev-parse', 'HEAD'), 'what the next steps receive, not only what was written on the way');
  assert.equal(r.disputes, 1);
  // The final judgement plays the corrected version, not the wrong one.
  const task = { ...world1, ...r };
  const merged = await kinds.merge({ ...task, accepted: { review: true } });
  assert.equal(merged.feedback, undefined);
  assert.notEqual(merged.stage, 'code');
  assert.match(logOf(1), /pass 1[\s\S]*fail 1/, 'played with the code, then without it');
});
test('a correction that passes without the code is refused, and the proven test stands', { skip }, async () => {
  settings(port, { corrected: EMPTY });
  await assert.rejects(code(world(2)), /proven version stands: without the code, .*passes/);
  assert.equal(git('show', `HEAD:${T}`), WRONG.trim());
  assert.equal(readTask(2).corrected, undefined);
});
test('a correction that the other session refuses changes nothing', { skip }, async () => {
  settings(port, { verdict: '{"accepted":false,"findings":[{"severity":"blocking","text":"it demands less"}]}' });
  await assert.rejects(code(world(3)), /proven version stands: it demands less/);
  assert.equal(git('show', `HEAD:${T}`), WRONG.trim());
});
test('the native approval is asked after every other check, and answering it plays none of them again', { skip }, async () => {
  settings(port);
  const task = world(4, true);
  await assert.rejects(code(task), (e) => /runs outside the sandbox/.test(e.message) && e.native.head === git('rev-parse', 'HEAD'));
  const { passed } = readTask(4);
  assert.deepEqual(passed.proofs.map((p) => p.name), ['code tests of the task', 'code tests around the change', 'suite']);
  const trace = join(taskFolder(4), 'checks.log'); rmSync(trace, { force: true });
  const r = await code({ ...task, ...readTask(4), approved: passed.head });
  assert.deepEqual(r.proofs.map((p) => p.name), ['code tests of the task', 'code tests around the change', 'suite', 'phone']);
  assert.ok(!existsSync(trace) || !readFileSync(trace, 'utf8').includes('doubles'), 'the suite was not played again');
});
test('while another check fails, the native approval is not asked', { skip }, async () => {
  settings(port, { corrected: EMPTY });
  await assert.rejects(code(world(5, true)), /checks still fail/);
});
test('a folder replaced by a link receives nothing', { skip }, async () => {
  settings(port);
  const task = world(6); const elsewhere = join(home, 'elsewhere'); mkdirSync(elsewhere);
  put(home, 'fake/agent.sh', `rm -rf test; ln -s ${elsewhere} test; echo 'export const double = (x) => x * 2;' > src/double.mjs; echo wrong > .peer-task/wrong-test.md; echo x > test/double.test.mjs 2>/dev/null; true\n`);
  await assert.rejects(code(task), /link/);
  assert.deepEqual(readdirSync(elsewhere), []);
});
test('a slow check waits for the merged tree, and is played in the code step once it has refused the task', { skip }, async () => {
  settings(port);
  // It fails only with the code of the task: the base passes.
  const task = world(7, false, "import { double } from './src/double.mjs'; if (double(2)) { console.log('not ok 1 - long'); process.exit(1); }\n");
  const r = await code(task);
  assert.deepEqual(r.proofs.map((p) => p.name), ['code tests of the task', 'code tests around the change', 'suite']);
  const merged = await kinds.merge({ ...task, ...r, accepted: { review: true } });
  assert.equal(merged.stage, 'code'); assert.equal(merged.full, true); assert.match(merged.feedback, /not ok long/);
  await assert.rejects(kinds.code({ ...task, ...r, ...merged, feedback: '' }, { step: 'code', kind: 'code', agent: 'builder', tries: 1 }), /checks still fail[\s\S]*long/);
});
