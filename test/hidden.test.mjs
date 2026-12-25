// The hidden checks and the map of tests, from end to end, with scripted agents.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ACCEPT, agents, CHEAT, examiner, file, go, host, issueOf, LIST, RIGHT, seen, spec, world } from './scene.mjs';

const { git, taskFolder } = host;
const { kinds } = await import('../src/pipeline.mjs');

test('code that only satisfies the visible test is sent back with the requirement, and never sees the check', async () => {
  agents({ code: file('src/double.mjs', CHEAT), fix: file('src/double.mjs', RIGHT), examiner, fair: `test -f test/examiner.test.mjs && ${ACCEPT}` });
  const r = await go(1, world(1));
  assert.equal(r.stage, 'review');
  assert.equal(r.hidden, true); assert.equal(r.hiddenRounds, 1);
  const prompts = seen('.prompt');
  assert.match(prompts[0], /Existing tests that reach the files of the plan[\s\S]*- test\/user\.test\.mjs/);
  assert.match(prompts.at(-1), /any number is doubled/);
  assert.ok(prompts.every((p) => !p.includes('SECRET')));
  assert.deepEqual(seen('.leak'), ['', ''], 'neither the tree nor the boxes still hold it');
  assert.equal(git('status', '--porcelain', '-uall', '--', ':!.peer-task'), '');
  assert.match(readFileSync(join(taskFolder(1), 'checks.log'), 'utf8'), /loads/);
  // The final judgement plays them again.
  git('update-ref', 'refs/remotes/origin/main', r.base);
  const merged = await kinds.merge({ ...r, stage: 'merge', issue: issueOf(1), accepted: { review: true }, judged: git('rev-parse', 'HEAD') });
  assert.equal(merged.stage, 'pr');
});
test('a check that another session judges unfair does not blame the code', async () => {
  const wrong = file('test/examiner.test.mjs', spec('SECRET', 'assert.equal(m.double(21), 43);')) + file('.peer-task/hidden.json', LIST);
  agents({ code: file('src/double.mjs', RIGHT), examiner: wrong, fair: `echo 'VERDICT: {"accepted":false,"findings":[{"severity":"blocking","where":"test/examiner.test.mjs","text":"43 is not twice 21"}]}'` });
  const r = await go(2, world(2));
  assert.equal(r.stage, 'review');
  assert.equal(r.hidden, false, 'nothing hidden is left: this task will not merge alone');
  assert.match(JSON.parse(readFileSync(join(taskFolder(2), 'hidden/checks.json'), 'utf8')).requirements[0].why, /unfair/);
});
test('checks that prove nothing, or do not load, are asked again, then given up and said', async () => {
  agents({ code: file('src/double.mjs', RIGHT), examiner: file('test/examiner.test.mjs', spec('SECRET', 'assert.ok(true);')) + file('.peer-task/hidden.json', LIST) });
  const r = await go(3, world(3));
  assert.equal(r.stage, 'review'); assert.equal(r.hidden, false);
  assert.match(seen('.prompt').at(-1), /also pass without the code/);
  assert.match(JSON.parse(readFileSync(join(taskFolder(3), 'hidden/checks.json'), 'utf8')).none, /no usable check after 2 tries/);
});
