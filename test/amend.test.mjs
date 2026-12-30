// An issue that is rewritten, or closed, while Peer works on it: nothing made for the former text is delivered for the new one.
import { ACCEPT, agents, examiner, file, go, home, host, issueOf, put, RIGHT, seen, VISIBLE, world } from './scene.mjs';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { MACHINE_FILE, setValue } = await import('../src/config.mjs');
const { closeTask, runTask } = await import('../src/pipeline.mjs');
const { askedIn } = await import('../src/shape.mjs');
const { sendBack, walkHere } = await import('../src/steer.mjs');
const { git, readTask, taskFolder, writeTask } = host;
const journal = (n) => readFileSync(join(taskFolder(n), 'journal.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const path = (n) => journal(n).filter((e) => ['step-done', 'step-stopped', 'amended'].includes(e.type)).map(({ type, facts: f }) => (type === 'step-stopped' ? `${f.step} left` : `${f.step ?? f.from}>${f.to}${type === 'amended' ? ' amended' : ''}`));
const flow = (steps) => setValue('flow', `[${steps}]`);
const PLANNED = '{ step: plan, agent: builder }, { step: test, agent: builder }, { step: code, agent: builder, tries: 4 }, { step: hidden, agent: examiner }, { step: review, agent: reviewer }';
const NEW = 'double(x) is twice x, and says so in a comment';
const rewritten = (n, body = NEW) => ({ ...issueOf(n), body });
// The issue as GitHub gives it: the former text until a file says otherwise.
const flag = (n) => join(home, `rewritten-${n}`);
const served = (n, body) => () => (existsSync(flag(n)) ? rewritten(n, body) : issueOf(n));
const scripts = { plan: `echo 'NOTE decided: for the text of that day'; ${file('.peer-task/plan.md', 'Change src/double.mjs')}`, test: file('test/double.test.mjs', VISIBLE), code: file('src/double.mjs', RIGHT), examiner, review: ACCEPT };
const start = (n) => { const { tests, provenAt, red, ...task } = world(n); git('reset', '-q', '--hard', task.base); writeTask(n, { ...task, stage: 'plan' }); return readTask(n); };
const prompts = (words) => seen('.prompt').filter((p) => p.includes(words));

test('rewritten once its code was judged, a task starts again from its plan: no plan, test, check or verdict of the former text is left', async () => {
  agents(scripts); flow(PLANNED); const first = await go(1, start(1), ['merge']);
  assert.deepEqual([first.stage, first.accepted, first.asked.revision], ['merge', { review: true }, 1]); const before = git('rev-parse', 'HEAD');
  const again = await go(1, readTask(1), ['review'], { issue: rewritten(1) });
  assert.deepEqual(path(1).slice(5), ['merge>plan amended', 'plan>test', 'test>code', 'code>hidden', 'hidden>review']);
  assert.deepEqual([again.accepted, again.asked.revision], [{}, 2]);
  for (const words of ['Step: THE PLAN', 'THE FAILING TEST', 'THE CODE.', 'THE EXAMINER']) { const [old, now] = prompts(words); assert.ok(!old.includes(NEW), words); assert.ok(now.includes(NEW), words); }
  assert.match(prompts('Step: THE PLAN')[1], /The issue was rewritten\nOnly its text above counts/);
  assert.equal(git('merge-base', '--is-ancestor', before, 'HEAD'), '', 'the history of the branch stays');
  assert.ok(readdirSync(taskFolder(1)).includes('plan-text-1.md')); assert.match(readFileSync(join(taskFolder(1), readdirSync(taskFolder(1)).find((f) => /^plan-\d+\.patch$/.test(f))), 'utf8'), /x \* 2/);
  assert.deepEqual(walkHere(1).moves.find((m) => m.by === 'amend'), { from: 'merge', to: 'plan', by: 'amend', times: 1 });
});
test('rewritten between two tries, no other call is made for the former text', async () => {
  agents({ ...scripts, code: file('src/double.mjs', 'export const double = () => 5;') + `touch ${flag(2)}`, fix: file('src/double.mjs', RIGHT) }); flow(PLANNED);
  // The first code is wrong; without a look at the issue, it would be corrected for a text that nobody asks for any more.
  const r = await go(2, start(2), ['code'], { latest: () => undefined }); assert.equal(r.stage, 'code');
  const calls = []; const latest = served(2);
  await go(2, r, ['test'], { latest: () => { const i = latest(); calls.push(i.body === NEW); return i; } });
  assert.deepEqual(prompts('THE FIX'), []); assert.deepEqual(path(2).slice(2), ['code left', 'code>plan amended', 'plan>test']);
});
test('a box that is ticked, a layout or a limit is not another text', async () => {
  const a = { title: 'T', body: '## Done when\n- [ ] one\n- [ ] two' };
  assert.equal(askedIn(a), askedIn({ title: 'T', body: '## Done when\r\n\r\n- [x] one\n- [X] two\n\nLoops: review 5' }));
  assert.notEqual(askedIn(a), askedIn({ ...a, title: 'U' })); assert.notEqual(askedIn(a), askedIn({ ...a, body: '## Done when\n- [ ] one' })); assert.equal(askedIn({ title: 'T', body: null }), 'T');
  agents(scripts); flow(PLANNED); start(3); await go(3, readTask(3), ['code']);
  const r = await go(3, readTask(3), ['hidden'], { latest: () => rewritten(3, `${issueOf(3).body}\n\nLoops: review 5`) });
  assert.deepEqual([r.asked.revision, r.shape.limits.review], [1, 5]); assert.ok(!path(3).some((p) => p.includes('amended')));
});
test('without a plan or a test in the flow, the code is told to follow the new text', async () => {
  agents({ ...scripts, fix: "echo '// twice' >> src/double.mjs" }); flow('{ step: code, agent: builder, tries: 2 }, { step: review, agent: reviewer }');
  const r = await go(4, world(4), ['merge']); await go(4, r, ['review'], { issue: rewritten(4) });
  const [fix] = prompts('THE FIX'); assert.match(fix, /remove what is no longer asked/); assert.ok(fix.includes(NEW)); assert.deepEqual(path(4).slice(2), ['merge>code amended', 'code>review']);
});
test('sent back by a person and rewritten at once, it keeps their words', async () => {
  agents(scripts); flow(PLANNED); const r = await go(5, start(5), ['merge']);
  sendBack(5, 'code', 'The comment comes first.'); await go(5, r, ['test'], { issue: rewritten(5) });
  assert.match(prompts('Step: THE PLAN')[1], /The issue was rewritten[\s\S]*The comment comes first\./);
});

// --- through GitHub ---------------------------------------------------------------------------------
const github = (n, more = {}) => {
  put(home, 'fake/issue.json', JSON.stringify({ number: n, title: 'Double', body: `## Context\n${issueOf(n).body}\n## Done when\n- [ ] it doubles`, state: 'open', author_association: 'OWNER', labels: [], ...more }));
  put(home, 'fake/bin/gh', `#!/bin/sh\ncat ${home}/fake/issue.json\n`); chmodSync(join(home, 'fake/bin/gh'), 0o755);
  if (!process.env.PATH.startsWith(home)) process.env.PATH = `${home}/fake/bin:${process.env.PATH}`;
};
const closes = (n) => `sed 's/"state":"open"/"state":"closed"/' ${home}/fake/issue.json > ${home}/fake/issue.new; mv ${home}/fake/issue.new ${home}/fake/issue.json; touch ${flag(n)}`;
test('closed while its code is written, a task stops before the next call', async () => {
  agents({ ...scripts, code: file('src/double.mjs', 'export const double = () => 5;') + closes(6) }); flow(PLANNED); github(6); start(6);
  await assert.rejects(runTask(6), /#6 is not ready:\n- it is not open/);
  assert.ok(existsSync(flag(6))); assert.deepEqual(prompts('THE FIX'), []); assert.equal(readTask(6).stage, 'code'); assert.equal(path(6).at(-1), 'code left');
});
test('a task begun before Peer kept its text is compared with the one it last read, and a silent GitHub changes nothing', async () => {
  agents({ ...scripts, code: closes(7) }); flow(PLANNED); github(7); start(7); await assert.rejects(runTask(7));
  const { asked, ...old } = readTask(7); writeTask(7, old); github(7, { body: '## Context\nanother\n## Done when\n- [ ] it triples' }); agents({ ...scripts, code: closes(7) }); flow(PLANNED);
  await assert.rejects(runTask(7), /not open/); assert.ok(path(7).includes('code>plan amended')); assert.match(prompts('Step: THE PLAN')[0], /it triples/);
  assert.equal(readTask(7).asked.revision, 2);
});
test('rewritten once its pull request is open, it is not merged by itself', async () => {
  agents(scripts); flow(PLANNED); writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace(/base: main/, 'base: main, merge: auto'));
  const body = '## Context\nx\n## Done when\ny'; const r = await go(8, start(8), ['merge'], { issue: { ...issueOf(8), body } });
  writeTask(8, { ...r, stage: 'open', auto: true, url: 'https://x/pull/8', head: git('rev-parse', 'HEAD') });
  const pr = JSON.stringify({ state: 'OPEN', number: 8, headRefOid: git('rev-parse', 'HEAD'), baseRefName: 'main', isCrossRepository: false, isDraft: false, reviewDecision: '', statusCheckRollup: [] });
  const said = () => { closeTask(8, { quiet: true }); return readTask(8).merging.holds.join('; '); };
  github(8, { body }); put(home, 'fake/bin/gh', `#!/bin/sh\ncase "$1" in pr) echo '${pr}';; run) echo '[]';; *) cat ${home}/fake/issue.json;; esac\n`); chmodSync(join(home, 'fake/bin/gh'), 0o755);
  assert.doesNotMatch(said(), /rewritten/);
  put(home, 'fake/issue.json', readFileSync(join(home, 'fake/issue.json'), 'utf8').replace('\\ny', '\\nz')); assert.match(said(), /its text was rewritten after this was judged/);
});
