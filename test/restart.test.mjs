// The second start of a task whose code cannot be repaired.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ACCEPT, agents, CHEAT, deliver, examiner, file, go, home, host, put, RIGHT, seen, VISIBLE, world } from './scene.mjs';

const { git, readTask, taskFolder } = host;

test('when every try fails, the task starts again once from its proven tests, told what did not work', async () => {
  const code = `if [ -f ${home}/fake/second ]; then ${file('src/double.mjs', RIGHT)}else touch ${home}/fake/second; ${file('src/double.mjs', 'export const double = () => 5;')}${file('src/left.mjs', 'export {};')}fi`;
  agents({ code, fix: "echo '// again' >> src/double.mjs", examiner }, { restarts: 1 });
  const r = await go(4, world(4));
  assert.equal(r.stage, 'review'); assert.equal(r.restarts, 1);
  assert.equal(git('show', 'HEAD:src/double.mjs'), RIGHT);
  assert.ok(!existsSync(join(host.P.work, 'src/left.mjs')));
  assert.match(readFileSync(join(taskFolder(4), 'abandoned-1.patch'), 'utf8'), /=> 5/);
  assert.match(seen('.prompt')[2], /was abandoned[\s\S]*doubles two/);
  rmSync(join(home, 'fake/second'));
});
const failing = { code: file('src/double.mjs', 'export const double = () => 5;'), fix: "echo '// again' >> src/double.mjs", examiner };
test('the second start keeps the media Peer made for the task', async () => {
  agents(failing, { restarts: 1 });
  const task = world(18);
  put(host.P.work, 'src/cart.png', 'drawn'); git('add', '-A'); git('commit', '-qm', 'media');
  await assert.rejects(go(18, { ...task, assets: [{ path: 'src/cart.png', kind: 'image', words: 'a cart' }] }), /checks still fail/);
  assert.equal(readTask(18).restarts, 1); assert.equal(git('show', 'HEAD:src/cart.png'), 'drawn');
});
test('a task that fails again after its second start stops for a person', async () => {
  agents({ code: file('src/double.mjs', CHEAT), fix: "echo '// again' >> src/double.mjs", examiner, fair: ACCEPT }, { restarts: 1 });
  await assert.rejects(go(5, world(5)), /hidden checks still fail after 2 rounds:\n- any number is doubled[\s\S]*peer retry 5/);
  assert.equal(readTask(5).restarts, 1);
});
const T = 'test/double.test.mjs';
test('the second start keeps tests that could not be played alone, and those that were corrected', async () => {
  agents(failing, { restarts: 1 });
  const { provenAt, ...untold } = world(6);
  const task = { ...untold, testsAt: provenAt, disputes: 1, corrected: { [T]: { at: provenAt, why: 'x' } } };
  await assert.rejects(go(6, task), /checks still fail/);
  assert.equal(git('show', `HEAD:${T}`), VISIBLE.trim());
  const { restarts, corrected, disputes } = readTask(6);
  assert.deepEqual({ restarts, corrected, disputes }, { restarts: 1, corrected: task.corrected, disputes: 1 });
});
test('the second start keeps what others changed in a test the task completed, or does not take place', async () => {
  const both = async (number, theirs) => {
    const task = world(number);
    git('switch', '-q', '--detach', task.base);
    const old = `${VISIBLE.replace('assert.equal(m.double(2), 4)', 'assert.ok(m)').replace('doubles two', 'loads')}// one\n// two\n// three\n// four\n`;
    put(host.P.work, T, old); git('add', '-A'); git('commit', '-qm', 'already there'); const before = git('rev-parse', 'HEAD');
    put(host.P.work, T, theirs(old)); git('commit', '-qam', 'by others'); const base = git('rev-parse', 'HEAD');
    git('switch', '-q', '-C', task.branch, before);
    put(host.P.work, T, old.replace('// four', "test('mine', () => { assert.equal(m.double(2), 4); });")); git('commit', '-qam', 'proven'); const provenAt = git('rev-parse', 'HEAD');
    git('merge', '-q', '-X', 'ours', '--no-edit', base); deliver(base);
    agents(failing, { restarts: 1 });
    await assert.rejects(go(number, { ...task, base, provenAt }), /checks still fail/);
    return { text: git('show', `HEAD:${T}`), restarts: readTask(number).restarts };
  };
  const { text, restarts } = await both(7, (t) => `// theirs\n${t}`);
  assert.equal(restarts, 1); assert.match(text, /^\/\/ theirs[\s\S]*'mine'/);
  assert.equal((await both(8, (t) => t.replace('// four', '// four, theirs'))).restarts, undefined);
});
