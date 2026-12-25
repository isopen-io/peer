// The second start of a task whose code cannot be repaired.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ACCEPT, agents, CHEAT, examiner, file, go, home, host, RIGHT, seen, world } from './scene.mjs';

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
test('a task that fails again after its second start stops for a person', async () => {
  agents({ code: file('src/double.mjs', CHEAT), fix: "echo '// again' >> src/double.mjs", examiner, fair: ACCEPT }, { restarts: 1 });
  await assert.rejects(go(5, world(5)), /hidden checks still fail after 2 rounds:\n- any number is doubled[\s\S]*peer retry 5/);
  assert.equal(readTask(5).restarts, 1);
});
