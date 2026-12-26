// An issue the base already delivers: the model says so, Peer proves it, a person closes it.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { agents, file, home, host, issueOf, origin, put, seen, sh, spec } from './scene.mjs';

const { ensureWorkTree, git, readTask, writeTask } = host;
const { kinds, closeTask } = await import('../src/pipeline.mjs');
const { readDelivered } = await import('../src/rules.mjs');

const PROOF = "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\nimport { double } from '../src/double.mjs';\ntest('doubles', () => assert.equal(double(2), 4));\n";
// The base holds the code and its test, in a commit that may name the issue.
const world = (number, { message = `feat: double (#${number})`, code = 'export const double = (x) => x * 2;\n' } = {}) => {
  const from = origin(number);
  put(from, 'src/double.mjs', code); put(from, 'test/double.test.mjs', PROOF);
  sh(from, 'add', '-A'); sh(from, 'commit', '-qm', message);
  host.cloneGit('pull', '-q', '--ff-only'); ensureWorkTree();
  const sha = git('rev-parse', 'HEAD');
  return { sha, task: { stage: 'plan', branch: `peer/${number}`, base: sha, issue: issueOf(number) } };
};
const says = (...lines) => file('.peer-task/plan.md', lines.join('\n'));
const plan = (task) => kinds.plan(task, { step: 'plan', agent: 'builder' });
const outcome = async (task) => { try { return { went: await plan(task) }; } catch (e) { return { stopped: e }; } };

test('the claim is read whatever the small model puts around it', () => {
  assert.equal(readDelivered('# Plan\nDELIVERED: x'), null, 'only the first line decides');
  assert.deepEqual(readDelivered('**DELIVERED**: it is there\n- COMMIT: `abcdef1`\n* WITNESS: `test/a.test.mjs`\nLEFT: none\nLEFT: the frame rate'), { reason: 'it is there', commits: ['abcdef1'], witnesses: ['test/a.test.mjs'], left: ['the frame rate'] });
});
test('commits of the base and tests that pass prove it: the task waits to be closed, with its evidence', async () => {
  const { sha, task } = world(41);
  agents({ plan: says('DELIVERED: double already exists', `COMMIT: ${sha.slice(0, 10)}`, 'WITNESS: test/double.test.mjs') });
  const { stopped } = await outcome(task);
  assert.deepEqual(stopped.delivered, { reason: 'double already exists', commits: [sha], named: true, witnesses: ['test/double.test.mjs'], left: [] });
  assert.equal(seen('.prompt').length, 1);
});
test('a test that fails refutes it: the model is told, and never believed', async () => {
  const { sha, task } = world(42, { code: 'export const double = () => 0;\n' });
  agents({ plan: says('DELIVERED: done', `COMMIT: ${sha}`, 'WITNESS: test/double.test.mjs') });
  const { stopped } = await outcome(task);
  assert.equal(stopped.delivered, undefined); assert.match(stopped.message, /could not verify/);
  const prompts = seen('.prompt'); assert.equal(prompts.length, 3); assert.match(prompts[1], /test\/double\.test\.mjs fails/);
});
test('an unknown commit, a file that is no test, or no proof at all is refused', async () => {
  const { sha, task } = world(43);
  for (const [lines, why] of [[[`COMMIT: ${'0'.repeat(40)}`, 'WITNESS: test/double.test.mjs'], /not in the base/], [[`COMMIT: ${sha}`, 'WITNESS: src/double.mjs'], /not a test/], [[`COMMIT: ${sha}`, 'WITNESS: test/absent.test.mjs'], /not a test/], [[], /COMMIT/]]) {
    agents({ plan: says('DELIVERED: done', ...lines) });
    const { stopped } = await outcome(task);
    assert.equal(stopped.delivered, undefined); assert.match(stopped.message, why);
  }
});
test('a model that changes its mind goes on with a plan', async () => {
  const { task } = world(44);
  agents({ plan: `if [ -f ${home}/fake/again-44 ]; then ${says('Change src/double.mjs')}else touch ${home}/fake/again-44\n${says('DELIVERED: done')}fi` });
  assert.equal((await outcome(task)).went.stage, 'test');
});
test('closing posts the evidence once the base is green, and leaves open what nobody verified', () => {
  const closing = (number, left, runs) => {
    const { sha } = world(number);
    put(home, 'bin/gh', `#!/bin/sh\ncase "$1" in run) echo '${JSON.stringify(runs(sha))}';; *) printf '%s\\n' "$@" > ${home}/gh-said;; esac\n`); chmodSync(join(home, 'bin/gh'), 0o755);
    rmSync(join(home, 'gh-said'), { force: true });
    writeTask(number, { stage: 'plan', stopped: { reason: 'x', delivered: { reason: 'there @someone', commits: [sha], named: true, witnesses: ['test/double.test.mjs'], left } } });
    try { closeTask(number); } catch (e) { assert.equal(existsSync(join(home, 'gh-said')), false); return e.message; }
    assert.equal(readTask(number).stage, 'closed'); assert.equal(readTask(number).stopped, undefined);
    return readFileSync(join(home, 'gh-said'), 'utf8');
  };
  const path = process.env.PATH; process.env.PATH = `${home}/bin:${path}`;
  const green = (sha) => [{ headSha: sha, url: 'https://x/run' }];
  try {
    agents({});
    assert.match(closing(45, [], green), /^issue\nclose\n45\n[\s\S]*Already delivered on `main`: `there @someone`[\s\S]*https:\/\/x\/run[\s\S]*test\/double\.test\.mjs/);
    assert.match(closing(46, ['the frame rate on a phone'], green), /^issue\ncomment\n46\n[\s\S]*- `the frame rate on a phone`/);
    assert.match(closing(47, [], () => []), /no green CI/);
  } finally { process.env.PATH = path; }
});
test('what the session left in ignored files does not make a test pass', async () => {
  const { sha, task } = world(48, { code: "import { existsSync } from 'node:fs';\nexport const double = (x) => (existsSync('cache.txt') ? x * 2 : 0);\n" });
  put(host.P.clone, '.git/info/exclude', 'cache.txt\n');
  agents({ plan: `echo x > cache.txt\n${says('DELIVERED: done', `COMMIT: ${sha}`, 'WITNESS: test/double.test.mjs')}` });
  assert.equal((await outcome(task)).stopped.delivered, undefined);
});
test('a hostile claim is read at once', () => {
  const start = Date.now();
  readDelivered(`DELIVERED: x\n${`COMMIT${' :'.repeat(200_000)}\n`.repeat(3)}`); readDelivered(`${'*'.repeat(500_000)}DELIVERED`);
  assert.ok(Date.now() - start < 500);
});
test('a test named with its line is still that test', () => assert.deepEqual(readDelivered('DELIVERED: x\nWITNESS: test/a.test.mjs:12-18\nWITNESS: test/a.test.mjs:40,52 — the menu').witnesses, ['test/a.test.mjs']));
test('two fetches at the same moment do not stop the second', () => {
  const from = origin(49); const lock = join(host.P.clone, '.git/refs/remotes/origin/main.lock');
  put(from, 'x', 'x'); sh(from, 'add', '-A'); sh(from, 'commit', '-qm', 'x'); agents({});
  put(host.P.clone, '.git/refs/remotes/origin/main.lock', ''); spawn('/bin/sh', ['-c', `sleep 1; rm "${lock}"`]);
  host.fetchBase();
  assert.equal(sh(host.P.clone, 'rev-parse', 'origin/main'), sh(from, 'rev-parse', 'HEAD'));
});
