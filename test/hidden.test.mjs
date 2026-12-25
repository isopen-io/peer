// The hidden checks and the map of tests, from end to end, with scripted agents.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ACCEPT, agents, CHEAT, deliver, examiner, file, go, host, issueOf, LIST, origin, put, RIGHT, seen, sh, spec, VISIBLE, world } from './scene.mjs';

const { git, taskFolder, writeTask } = host;
const { kinds, tidy } = await import('../src/pipeline.mjs');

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
test('an examiner that is cut leaves no copy of its checks where the next session can read', async () => {
  agents({ code: file('src/double.mjs', RIGHT), examiner: `${examiner}exit 1` });
  await assert.rejects(go(6, world(6)), /agent failed/);
  tidy(6);
  const blobs = sh(host.P.clone, 'cat-file', '--batch-all-objects', '--batch-check=%(objectname) %(objecttype)').split('\n').filter((l) => l.endsWith('blob')).map((l) => sh(host.P.clone, 'cat-file', 'blob', l.split(' ')[0]));
  assert.ok(blobs.length > 0 && blobs.every((b) => !b.includes('SECRET')));
  assert.equal(git('status', '--porcelain', '-uall', '--', ':!.peer-task'), '');
});
test('when no session can say whether a failing check is fair, the code is not blamed and a person decides', async () => {
  const wrong = file('test/examiner.test.mjs', spec('SECRET', 'assert.equal(m.double(21), 43);')) + file('.peer-task/hidden.json', LIST);
  agents({ code: file('src/double.mjs', RIGHT), examiner: wrong, fair: 'echo it is unfair' });
  const r = await go(7, world(7));
  assert.equal(r.stage, 'review'); assert.equal(r.hidden, false);
  assert.equal(JSON.parse(readFileSync(join(taskFolder(7), 'hidden/checks.json'), 'utf8')).doubt, true);
});
test('on the merged tree, a check whose name was taken goes back to the examiner, not to the code', async () => {
  agents({ code: file('src/double.mjs', RIGHT), examiner });
  const r = await go(8, world(8));
  put(host.P.work, 'test/examiner.test.mjs', VISIBLE); git('add', '-A'); git('commit', '-qm', 'same name');
  const task = { ...r, stage: 'merge', issue: issueOf(8), accepted: { review: true } };
  const merged = await kinds.merge(task);
  assert.equal(merged.stage, 'hidden'); assert.equal(merged.feedback, undefined);
  writeTask(8, { ...r, ...merged });
  agents({ examiner: examiner.replaceAll('examiner.test', 'other.test') });
  const again = await go(8, { ...r, ...merged });
  assert.equal(again.hidden, true);
});
test('a near test that the quick command cannot play blames nobody', async () => {
  const task = world(9);
  git('switch', '-q', '--detach', task.base);
  put(host.P.work, 'test/screen.spec.mjs', "import '../src/double.mjs';\nprocess.stdout.write('No tests found'); process.exit(1);\n");
  git('add', '-A'); git('commit', '-qm', 'a screen test'); const base = git('rev-parse', 'HEAD');
  deliver(base);
  git('switch', '-q', task.branch); git('merge', '-q', '--no-edit', base);
  agents({ code: file('src/double.mjs', RIGHT), examiner });
  // A quick command whose refusal says nothing that Peer can read.
  put(host.P.root, 'project.yaml', readFileSync(join(host.P.clone, '.peer/project.yaml'), 'utf8').replace('node --test {files}', 'node {files}').replace('node --test test/*.test.mjs', 'node --test test/double.test.mjs'));
  assert.equal((await go(9, { ...task, base })).stage, 'review');
  assert.ok(!readFileSync(join(taskFolder(9), 'checks.log'), 'utf8').includes('not ok'));
  assert.match(readFileSync(join(taskFolder(9), 'checks.log'), 'utf8'), /No tests found/);
});

test('a file name cannot write in the pull request', async () => {
  const { checkShape } = await import('../src/checks.mjs');
  origin('names');
  for (const name of ['src/a`b.mjs', 'src/a\u202eb.mjs', 'src/a\nb.mjs', 'src/-a.mjs']) assert.throws(() => checkShape('HEAD', [name]), /file names refused/, name);
});
