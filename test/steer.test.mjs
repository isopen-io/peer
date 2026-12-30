// The graph as it is really walked: scripted agents, a real repository, and a person who sends a task back.
import { ACCEPT, agents, examiner, file, go, home, host, issueOf, put, PROJECT, RIGHT, seen, VISIBLE, world } from './scene.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { MACHINE_FILE, setValue } = await import('../src/config.mjs');
const { advance, reopened } = await import('../src/pipeline.mjs');
const { sendBack, sentTo, walkHere, waysBack } = await import('../src/steer.mjs');
const { flowNow } = await import('../src/proven.mjs');
const { git, readTask, taskFolder, writeTask } = host;
const journal = (n) => readFileSync(join(taskFolder(n), 'journal.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const path = (n) => journal(n).filter((e) => e.type === 'step-done').map(({ facts: f }) => `${f.step}>${f.to}:${f.by}`);
const flow = (steps) => setValue('flow', `[${steps}]`);
const REFUSE = (text) => `echo 'VERDICT: {"accepted":false,"findings":[{"severity":"blocking","where":"src/double.mjs:1","text":"${text}"}]}'`;
// Each reader wants a word of its own in the code; the fix adds the words it was told about.
const wants = (word) => `if grep -q ${word} src/double.mjs; then ${ACCEPT}; else ${REFUSE(`say ${word}`)}; fi`;
const scripts = {
  code: file('src/double.mjs', RIGHT), examiner,
  fix: `for w in alpha beta; do case "$1" in *"say $w"*) echo "// $w" >> src/double.mjs;; esac; done`,
  review: `case "$1" in *"SECOND READER"*) ${wants('beta')};; *) ${wants('alpha')};; esac`,
};
const two = (join_) => { put(home, 'second.md', 'Step: THE REVIEW. SECOND READER'); return `{ step: test, agent: builder }, { step: code, agent: builder, tries: 2 }, { step: review, agent: reviewer${join_} }, { step: style, kind: review, agent: reviewer, prompt: "${home}/second.md"${join_} }`; };

test('two judges in a row cost two corrections; joined, one, and nothing is skipped', async () => {
  const run = async (n, joined) => { agents(scripts); flow(two(joined ? ', join: readers' : '')); const r = await go(n, world(n), ['merge']); return { r, fixes: seen('.prompt').filter((p) => p.includes('THE FIX')), calls: seen('.prompt').length, moves: path(n), walk: walkHere(n) }; };
  const row = await run(1, false); const both = await run(2, true);
  assert.deepEqual([row.fixes.length, both.fixes.length], [2, 1]); assert.deepEqual([row.calls, both.calls], [8, 6]);
  assert.match(both.fixes[0], /say alpha[\s\S]*say beta/);
  assert.deepEqual([both.r.accepted, both.r.pending], [{ review: true, style: true }, undefined]);
  assert.deepEqual(row.moves, ['code>review:next', 'review>code:back', 'code>review:next', 'review>style:next', 'style>code:back', 'code>review:next', 'review>style:next', 'style>merge:next']);
  assert.deepEqual(both.moves, ['code>review:next', 'review>style:next', 'style>code:back', 'code>review:next', 'review>style:next', 'style>merge:next']);
  const w = both.walk; assert.deepEqual([w.returns, w.steps.review.refused, w.steps.style.refused], [1, 1, 1]);
});
test('an answer that is held survives an interruption, and a flow that changed', async () => {
  agents(scripts); flow(two(', join: readers'));
  const held = await go(3, world(3), ['style']); assert.equal(held.pending.length, 1); assert.equal(readTask(3).pending[0].step, 'review');
  flow(two('')); const r = await go(3, readTask(3), ['merge']);
  assert.deepEqual(r.accepted, { review: true, style: true }); assert.match(seen('.prompt').find((p) => p.includes('THE FIX')), /say alpha[\s\S]*say beta/);
  agents(scripts); flow(two(', join: readers')); await go(4, world(4), ['style']);
  flow('{ step: code, agent: builder, tries: 2 }, { step: review, agent: reviewer }'); await go(4, readTask(4), ['merge']);
  assert.match(seen('.prompt').find((p) => p.includes('THE FIX')), /say alpha/);
});
test('a check that only fails on the merged tree sends the task back three times, then stops', async () => {
  // It passes where the code is written, and fails where every ignored file was removed first.
  const project = PROJECT.replace('run: "node --test test/*.test.mjs"', `run: "test -e .left || ! grep -q 'x \\\\* 2' src/double.mjs || { echo 'not ok 1 - only when clean'; exit 1; }"`);
  agents({ ...scripts, code: `${scripts.code}touch .left`, fix: "echo '// again' >> src/double.mjs; touch .left" }); flow('{ step: test, agent: builder }, { step: code, agent: builder, tries: 2 }');
  const task = world(5, `${project}prepare: { run: "true" }\n`);
  put(host.P.clone, '.git/info/exclude', '.left\n');
  await assert.rejects(go(5, task, ['pr']), /still fail on the merged tree, after 3 corrections/);
  assert.equal(path(5).filter((m) => m === 'merge>code:back').length, 3); assert.equal(journal(5).at(-1).type, 'step-stopped');
});
test('when every start has failed, the plan is written again, once, from the base', async () => {
  const n = `$(ls ${home}/fake/plans 2>/dev/null | wc -l | tr -d ' ')`;
  agents({ plan: `mkdir -p ${home}/fake/plans; touch ${home}/fake/plans/${n}; ${file('.peer-task/plan.md', 'Change src/double.mjs')}`, test: file('test/double.test.mjs', VISIBLE), examiner, review: ACCEPT,
    code: `if [ ${n} = 2 ]; then ${file('src/double.mjs', RIGHT)}else ${file('src/double.mjs', 'export const double = () => 5;')}${file('src/left.mjs', 'export {};')}fi`, fix: "echo '// again' >> src/double.mjs" });
  flow('{ step: plan, agent: builder, restarts: 1 }, { step: test, agent: builder }, { step: code, agent: builder, tries: 2, restarts: 1 }, { step: review, agent: reviewer }');
  const { tests, provenAt, red, ...task } = world(6); git('reset', '-q', '--hard', task.base); writeTask(6, { ...task, stage: 'plan' });
  const r = await go(6, readTask(6), ['merge']);
  assert.deepEqual([r.replans, r.restarts, r.red], [1, 0, 'proven']); assert.ok(!existsSync(join(host.P.work, 'src/left.mjs')));
  assert.deepEqual(path(6), ['plan>test:next', 'test>code:next', 'code>code:restart', 'code>plan:replan', 'plan>test:next', 'test>code:next', 'code>review:next', 'review>merge:next']);
  assert.match(seen('.prompt').filter((p) => p.includes('THE PLAN'))[1], /first plan was followed to its end and abandoned[\s\S]*doubles two/);
  assert.match(readFileSync(join(taskFolder(6), 'plan-1.patch'), 'utf8'), /=> 5/);
  rmSync(join(home, 'fake/plans'), { recursive: true });
});
test('a person sends an open pull request back to its code: the words arrive, and every judge reads again', async () => {
  agents({ ...scripts, fix: "echo '// alpha beta, in a comment' >> src/double.mjs", review: ACCEPT }); flow(two(''));
  const r = await go(7, world(7), ['merge']); writeTask(7, { ...r, stage: 'open', url: 'https://x/pull/1', refusals: { review: 2 }, mergeRounds: 3 });
  assert.deepEqual(waysBack(7), ['test', 'code']); assert.throws(() => sendBack(7, 'review', 'x'), /can go back to test or code/); assert.throws(() => sendBack(7, 'code', ' '), /say what is wrong/);
  sendBack(7, 'code', 'Say why in a comment.');
  assert.equal(readTask(7).stage, 'open', 'the loop alone writes where a task stands');
  assert.equal(reopened(7), true); assert.equal(readTask(7).stage, 'pr');
  const again = await go(7, readTask(7), ['merge']);
  assert.match(seen('.prompt').findLast((p) => p.includes('THE FIX')), /From the person who follows this task\nSay why in a comment\./);
  assert.deepEqual([again.accepted, again.refusals, again.told, again.url], [{ review: true, style: true }, {}, undefined, 'https://x/pull/1']);
  assert.equal(sentTo(7, flowNow(), 'merge'), null); assert.equal(walkHere(7).moves.find((m) => m.by === 'person').from, 'pr');
});
test('a stopped task goes back with your words even when its tree holds unfinished work', async () => {
  agents({ ...scripts, fix: file('src/double.mjs', RIGHT), review: ACCEPT }); flow(two(''));
  const task = world(8); put(host.P.work, 'src/double.mjs', 'export const double = () => 4; // half done\n');
  writeTask(8, { ...task, stopped: { reason: 'the checks still fail' }, retries: 2 });
  sendBack(8, 'code', 'It must hold for any number.'); assert.equal(reopened(8), true); assert.equal(readTask(8).stopped, undefined);
  await go(8, readTask(8), ['review']);
  assert.match(seen('.prompt')[0], /It must hold for any number/); assert.equal(git('show', 'HEAD:src/double.mjs'), RIGHT);
});
test('back to the tests, the code and the old tests leave the branch, and its history stays', async () => {
  agents({ ...scripts, test: file('test/double.test.mjs', VISIBLE.replace('doubles two', 'doubles two, again')), review: ACCEPT }); flow(two(''));
  const r = await go(9, world(9), ['merge']); const before = git('rev-parse', 'HEAD');
  sendBack(9, 'test', 'Test it with two.'); const again = await go(9, r, ['code']);
  assert.equal(git('merge-base', '--is-ancestor', before, 'HEAD'), ''); assert.match(git('show', 'HEAD:src/double.mjs'), /=> 0/); assert.match(git('show', 'HEAD:test/double.test.mjs'), /again/);
  assert.deepEqual([again.red, again.tests], ['proven', ['test/double.test.mjs']]); assert.match(seen('.prompt').at(-1), /Test it with two/);
});
test('nothing goes back once it is delivered, nor before it has begun', () => {
  world(10); const t = readTask(10);
  for (const more of [{ stage: 'closed' }, { stage: 'ready' }, { stage: 'open', merged: { head: 'x' } }, { stopped: { delivered: {} } }]) { writeTask(10, { ...t, ...more }); assert.deepEqual(waysBack(10), [], JSON.stringify(more)); }
  assert.throws(() => sendBack(10, 'code', 'x'), /nothing to go back to/); assert.ok(MACHINE_FILE && issueOf(1));
});
const SPEC = `if grep -q 'edge cases' .peer-task/plan.md; then ${ACCEPT}; else ${REFUSE('say the edge cases')}; fi`;
const planned = (n) => { const { tests, provenAt, red, ...task } = world(n); git('reset', '-q', '--hard', task.base); writeTask(n, { ...task, stage: 'plan' }); return readTask(n); };
const issue = (n, body) => ({ ...issueOf(n), body: `double(x) is twice x\n\n${body}` });
const goWith = (n, body, until) => { const t = readTask(n); return advance(t, issue(n, body), t.branch, undefined, until); };
test('a plan is read before its tests when words ask for it: what is refused goes back to the plan, with the first one to correct', async () => {
  agents({ plan: `if grep -q 'Change src' .peer-task/plan.md 2>/dev/null; then echo 'and the edge cases' >> .peer-task/plan.md; else ${file('.peer-task/plan.md', 'Change src/double.mjs')} fi`, spec: SPEC, test: file('test/double.test.mjs', VISIBLE), code: file('src/double.mjs', RIGHT), examiner, review: ACCEPT });
  planned(20); writeTask(20, { ...readTask(20), shape: { revision: 1, settings: {}, said: {}, limits: {}, why: {} } });
  const r = await goWith(20, 'Loops: spec 8, merge 8', ['code']);
  assert.deepEqual(path(20), ['plan>spec:next', 'spec>plan:back', 'plan>spec:next', 'spec>test:next', 'test>code:next']); assert.deepEqual([r.shape.revision, r.shape.limits, r.refusals.spec, r.reread], [2, { spec: 8, merge: 8 }, 1, undefined]);
  const plans = seen('.prompt').filter((p) => p.includes('Step: THE PLAN')); assert.match(plans[1], /What the reader of your plan refuses[\s\S]*say the edge cases/);
  assert.deepEqual(journal(20).filter((e) => e.type === 'shaped').map((e) => e.facts), [{ revision: 2, limits: { spec: 8, merge: 8 }, why: { spec: 'words', merge: 'words' } }]); assert.equal(walkHere(20).steps.spec.refused, 1);
});
test('a plan that its reader never accepts stops at the limit that was asked, before any code', async () => {
  agents({ plan: file('.peer-task/plan.md', 'Change src/double.mjs'), spec: REFUSE('no edge case') }); planned(21); writeTask(21, { ...readTask(21), shape: { revision: 1, settings: {}, said: {}, limits: {}, why: {} } });
  await assert.rejects(goWith(21, 'Loops: spec 2', ['code']), /spec still refuses the plan after 2 reading/);
  assert.equal(path(21).filter((m) => m === 'spec>plan:back').length, 1); assert.ok(!seen('.prompt').some((p) => p.includes('THE FAILING TEST')));
});
test('a long list of criteria has its plan read, a task begun before Peer had shapes does not, and the words of a return count', async () => {
  const long = Array.from({ length: 8 }, (_, i) => `- [ ] ${i}`).join('\n');
  agents({ ...scripts, fix: "echo '// again' >> src/double.mjs", review: ACCEPT }); world(22);
  const old = await goWith(22, long, ['review']); assert.deepEqual(old.shape.limits, {});
  sendBack(22, 'code', 'The yen has no cents. At most 6 reviews of the integration.'); const r = await goWith(22, long, ['merge']);
  assert.deepEqual([r.shape.revision, r.shape.limits], [2, { merge: 6 }]); assert.equal(journal(22).filter((e) => e.type === 'shaped').length, 2);
  const { reshaped } = await import('../src/shape.mjs'); const { policy } = host; assert.deepEqual(reshaped(undefined, { loops: policy().loops, body: long }).limits, { spec: 3 });
});
test('a limit on a step that this flow does not have is said, and never shown as if it counted', async () => {
  agents({ ...scripts, review: ACCEPT }); const { shape, ...t } = world(23); writeTask(23, { ...t, shape: { revision: 1, settings: {}, said: {}, limits: {}, why: {} } });
  const r = await goWith(23, 'Loops: spec 8, merge 8', ['merge']); assert.deepEqual(r.shape.limits, { merge: 8 });
});
