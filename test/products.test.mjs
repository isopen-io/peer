// What is built belongs to the branch it was built from.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { agents, deliver, file, go, host, put, seen, world } from './scene.mjs';

const { ownProducts, startFresh } = await import('../src/checks.mjs');
const { git } = host;

test('a task never works with what was built for another one, and keeps its uncommitted work', async () => {
  const { base, branch } = world(20); const { work } = host.P; const log = join(host.P.root, 'prepare.log');
  git('switch', '-q', '--detach', base);
  put(work, '.gitignore', 'built.txt\n'); put(work, '.peer/project.yaml', `prepare: { run: "cat src/double.mjs > built.txt" }\n${readFileSync(join(work, '.peer/project.yaml'), 'utf8')}`);
  git('add', '-A'); git('commit', '-qm', 'prepared'); deliver(git('rev-parse', 'HEAD')); put(host.P.guide, '.peer/project.yaml', readFileSync(join(work, '.peer/project.yaml'), 'utf8'));
  git('switch', '-q', '-C', 'peer/other'); put(work, 'src/double.mjs', 'export const other = 1;\n'); git('commit', '-qam', 'other');
  const built = () => readFileSync(join(work, 'built.txt'), 'utf8');
  assert.equal(await startFresh(log), null); assert.match(built(), /other/);
  git('switch', '-q', '-C', branch, 'peer/other~1');
  assert.equal(await ownProducts(log), null); assert.match(built(), /double/, 'built again for this branch');
  // Its own: nothing to do.
  put(work, 'built.txt', 'mine'); await ownProducts(log); assert.equal(built(), 'mine');
  // Built for another one while work is not committed: that work stays.
  git('switch', '-q', 'peer/other'); await startFresh(log); git('switch', '-q', branch);
  put(work, 'src/double.mjs', '// under way\n'); put(work, 'src/new.mjs', '');
  await ownProducts(log); assert.equal(built(), '// under way\n'); assert.ok(existsSync(join(work, 'src/new.mjs')));
});
test('a preparation that fails without a word is a failure, and says its code', async () => {
  world(29); const log = join(host.P.root, 'prepare.log'); put(host.P.guide, '.peer/project.yaml', `prepare: { run: "exit 9" }\n${readFileSync(join(host.P.guide, '.peer/project.yaml'), 'utf8')}`);
  assert.match(await startFresh(log), /code 9/); assert.match(await ownProducts(log), /code 9/, 'nor is it kept as built');
});
test('a model is reminded of what earlier attempts failed on', async () => {
  const wrong = (n) => file('src/double.mjs', `export const double = () => ${n};`);
  agents({ code: wrong(5), fix: `if grep -q '=> 5' src/double.mjs; then ${wrong(6)}else ${wrong(7)}fi` }, { tries: 3 });
  await assert.rejects(go(21, world(21)), /checks still fail/);
  const prompts = seen('.prompt'); assert.equal(prompts.length, 3);
  assert.doesNotMatch(prompts[1], /Already seen/);
  assert.match(prompts[2], /6 !== 4[\s\S]*Already seen in earlier attempts[\s\S]*5 !== 4/);
});
const suite = (number, script) => {
  const task = world(number); const { work, guide } = host.P;
  git('switch', '-q', '--detach', task.base); put(work, 'suite.sh', script); git('add', '-A'); git('commit', '-qm', 'suite'); const base = git('rev-parse', 'HEAD'); deliver(base);
  git('switch', '-q', task.branch); git('merge', '-q', '--no-edit', base);
  put(guide, '.peer/project.yaml', readFileSync(join(guide, '.peer/project.yaml'), 'utf8').replace(/checks:.*/, '$&') + '\nchecks: [{ name: long suite, run: "sh suite.sh", ends: "the end" }]\n');
  return { ...task, base };
};
const right = file('src/double.mjs', 'export const double = (x) => x * 2;');
test('a suite that stops before its end on the base too stops the task, without sending the model after it', async () => {
  agents({ code: right, fix: "echo '// again' >> src/double.mjs" }, { tries: 3 });
  await assert.rejects(go(22, suite(22, "echo 'FAIL old.test.ts'; exit 1")), /"long suite" cannot judge this task: on the base too/);
  assert.equal(seen('.prompt').length, 1);
});
test('a suite that only the task stops halfway is a failure, even with the failures of the base', async () => {
  agents({ code: right, fix: file('src/double.mjs', 'export const double = (x) => 2 * x;') }, { tries: 2 });
  const r = await go(23, suite(23, "echo 'FAIL old.test.ts'; grep -q 'x \\* 2' src/double.mjs && exit 1; echo the end; exit 1"), ['hidden']);
  assert.equal(r.stage, 'hidden'); assert.equal(seen('.prompt').length, 2);
  assert.match(seen('.prompt')[1], /"long suite" stops before its end/);
});
