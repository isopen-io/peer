// What this machine cannot play: listed in the pull request, never passed, and held until its judge has answered.
import { ACCEPT, agents, examiner, file, go, home, host, issueOf, PROJECT, put, RIGHT, seen, world } from './scene.mjs';
import assert from 'node:assert/strict';
import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { MACHINE_FILE, Stop } = await import('../src/config.mjs');
const { machinesSay, useHandoff } = await import('../src/elsewhere.mjs');
const { OS } = await import('../src/platform.mjs');
const { statusText } = await import('../src/interfaces/cli/status.mjs');
const { closeTask } = await import('../src/pipeline.mjs');
// GitHub gives the text the task was made from.
const TEXT = { title: 'Double', body: '## Context\nx\n## Done when\ny' }; const asIssue = (n) => ({ ...issueOf(n), ...TEXT });
const { git, readTask, taskFolder, writeTask } = host;

const other = OS === 'windows' ? 'linux' : 'windows';
const AWAY = (more) => `${PROJECT}      - { name: app, run: "exit 1", on: [${other}]${more} }\n`;
const answers = (name, value) => put(home, `fake/${name}`, typeof value === 'string' ? value : JSON.stringify(value));
const asked = () => readFileSync(join(home, 'fake/gh.log'), 'utf8').split('\n').filter((l) => /^pr (ready|merge)/.test(l));
const run = (more) => ({ databaseId: 1, event: 'pull_request', status: 'completed', conclusion: 'success', url: 'https://x/run/1', ...more });
const job = (conclusion, more) => ({ name: 'win', databaseId: 7, conclusion, status: 'completed', ...more });

const opened = async (number, { merge = 'draft', project = AWAY(', ci: win') } = {}) => {
  put(home, 'fake/gh.log', '');
  put(home, 'fake/bin/gh', `#!/bin/sh\ncd ${home}/fake; echo "$@" >> gh.log\ncase "$1 $2" in "pr list") echo '[]';; "pr create") echo https://x/pull/${number};; "pr view") cat pr.json;; "run view") case "$*" in *--log-failed*) cat log.txt;; *) cat "jobs-$3.json";; esac;; "run list") case "$*" in *"--status success"*) echo '[]';; *--branch*) cat base.json;; *) cat runs.json;; esac;; "api repos"*) cat issue.json;; "pr ready"|"pr edit"|"pr merge");; *) exit 1;; esac\n`);
  chmodSync(join(home, 'fake/bin/gh'), 0o755);
  if (!process.env.PATH.startsWith(home)) process.env.PATH = `${home}/fake/bin:${process.env.PATH}`;
  agents({ code: file('src/double.mjs', RIGHT), fix: file('src/double.mjs', `${RIGHT}\n// corrected`), examiner, review: ACCEPT, security: ACCEPT });
  writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace('base: main }', `base: main, merge: ${merge} }`));
  answers('issue.json', { number, ...TEXT, state: 'open', author_association: 'OWNER', labels: [] });
  answers('base.json', []); answers('runs.json', []); answers('jobs-1.json', { jobs: [] }); answers('log.txt', '');
  const task = await go(number, world(number, project), ['open'], { issue: asIssue(number) });
  answers('pr.json', { state: 'OPEN', number: 1, headRefOid: task.head, baseRefName: 'main', isCrossRepository: false, isDraft: false, reviewDecision: '', statusCheckRollup: [] });
  return task;
};
const ci = (task, jobs, more) => { answers('runs.json', [run({ headSha: task.head, ...more })]); answers('jobs-1.json', { jobs }); };
const look = (number) => { closeTask(number, { quiet: true }); return readTask(number); };
const text = (number) => statusText({ engine: 'on', loop: 'on', paused: false, now: null, projects: [{ name: 'demo', repo: 'x', base: 'main', enabled: true, settings: '', tasks: [{ number, ...readTask(number) }] }] });
const body = (number) => readFileSync(join(taskFolder(number), 'pr.md'), 'utf8');

test('a check of another system is never played, nor said to pass, and the pull request names its job', async () => {
  const task = await opened(1);
  assert.equal(task.stage, 'open'); assert.deepEqual(task.proofs.map((p) => [p.name, p.state]), [['app', 'elsewhere'], ['suite', 'passes']]);
  const said = body(1); assert.match(said, /## Not played on this machine\n[^\n]*\n\n- `app: judged by the CI job "win"`/); assert.doesNotMatch(said, /- `?app: (passes|elsewhere)/); assert.match(said, /- suite: passes/);
  assert.match(look(1).elsewhere.says[0], /^waits: /); assert.match(text(1), /pull request to read[\s\S]*not judged here: waits/);
  ci(task, [job('success', { name: 'linux' })]); assert.match(look(1).elsewhere.says[0], /"win" did not judge/);
  ci(task, [job('skipped')]); assert.match(look(1).elsewhere.says[0], /skipped/); assert.equal(readTask(1).elsewhere.done, false);
  ci({ head: 'f'.repeat(40) }, [job('success')]); assert.equal(look(1).elsewhere.done, false, 'the job of another commit');
  answers('runs.json', 'not json'); assert.match(look(1).elsewhere.says[0], /could not be looked at/);
  ci(task, [job('success')]); assert.deepEqual(look(1).elsewhere, { says: [], done: true }); assert.doesNotMatch(text(1), /not judged here/);
  assert.deepEqual(asked(), [], 'a draft is left to its reader');
});
test('a job that refuses sends the task back to its code, with the end of its log', async () => {
  const task = await opened(2); ci(task, [job('failure')], { conclusion: 'failure' });
  answers('log.txt', 'win\tbuild\t2026-01-01T00:00:00.0Z app.cs(3,1): error CS1002: ; expected\nwin\tbuild\t2026-01-01T00:00:01.0Z Build FAILED.\n');
  const back = look(2);
  assert.deepEqual([back.stage, back.elsewhereRounds, back.passed, back.accepted], ['code', 1, undefined, {}]); assert.match(back.feedback, /CI job "win"[\s\S]*CS1002/); assert.doesNotMatch(back.feedback, /2026-01-01T/);
  const again = await go(2, back, ['open'], { issue: asIssue(2) }); assert.equal(again.stage, 'open'); assert.ok(seen('.prompt').some((p) => p.includes('CS1002')), 'the model reads it');
  writeTask(2, { ...again, elsewhereRounds: 3 }); ci(again, [job('failure')]); answers('pr.json', { headRefOid: again.head, state: 'OPEN' });
  assert.match(look(2).elsewhere.says[0], /still refuses it after 3 corrections/); assert.equal(readTask(2).stage, 'open');
});
test('a job that is red on the base too does not blame the task, and does not pass it', async () => {
  const task = await opened(3); ci(task, [job('failure')]); answers('base.json', [run({ databaseId: 9, event: 'push', headSha: 'b' })]); answers('jobs-9.json', { jobs: [job('failure')] });
  assert.match(look(3).elsewhere.says[0], /fails on main too/); assert.equal(readTask(3).stage, 'open');
  answers('base.json', 'not json'); assert.match(look(3).elsewhere.says[0], /base cannot be compared/);
});
test('it merges by itself only once the named job judged that very commit', async () => {
  const task = await opened(4, { merge: 'auto' }); const later = () => writeTask(4, { ...readTask(4), readied: Date.now() - 180_000 });
  assert.deepEqual(task.merging.holds, []); ci(task, [job('success', { name: 'linux' })]); later();
  assert.match(look(4).merging.holds[0], /"win" did not judge/, 'the CI is green, without that job');
  ci(task, [job('skipped')]); assert.match(look(4).merging.holds[0], /skipped/); assert.ok(!asked().some((l) => l.startsWith('pr merge')));
  ci(task, [job('success')]); assert.equal(look(4).merged.head, task.head);
});
test('a check that nobody can judge stops the task before anything is published', async () => {
  await assert.rejects(opened(5, { project: AWAY('') }), /"app" has no place to be judged[\s\S]*Windows|Linux/); assert.equal(readFileSync(join(home, 'fake/gh.log'), 'utf8').includes('pr create'), false);
});

// The hand-over as the fleet writes it: { state, why?, machine?, results? }.
const handing = (said, run) => { const calls = []; const before = useHandoff({ ask: (head, names, how) => { calls.push([head, names, how]); }, verdictFor: (head, how) => said(head, how, calls) }); return Promise.resolve(run(calls)).finally(() => useHandoff(before)); };
const owed = (name, os = 'macos') => ({ name, state: 'elsewhere', place: { fleet: `my ${os}`, os }, accept: [0] });
const TASK = { head: 'abc', branch: 'peer/9', proofs: [{ name: 'suite', state: 'passes', seconds: 1 }, owed('app')] };
test('another machine answers yes by name, or the task is held', async () => {
  const says = (said, task = TASK) => handing(() => said, () => machinesSay(task));
  assert.equal(machinesSay({ proofs: [TASK.proofs[0]] }), null);
  assert.match((await says({ state: 'waits', why: 'a macos machine plays it' })).waits, /"app": a macos machine/);
  for (const said of [undefined, {}, { state: 'holds', why: 'no answer in 45 min' }, { state: 'passed', machine: 'm', results: [] }, { state: 'passed', machine: 'm', results: [{ name: 'app', passes: 'yes' }] }, { state: 'passed', results: [{ name: 'other', passes: true }] }, { state: 'failed', results: [] }]) assert.match((await says(said)).holds[0], /"app" not judged/, JSON.stringify(said));
  const { back } = await says({ state: 'failed', machine: 'mini', results: [{ name: 'app', passes: false, code: 65, signatures: ['a.swift:3: error'] }] }); assert.deepEqual(back, { name: 'app, on mini', details: 'a.swift:3: error' });
  const { proofs } = await says({ state: 'passed', machine: 'mini', results: [{ name: 'app', passes: true, code: 0, seconds: 9 }] }); assert.equal(proofs[1].state, 'passes, on mini'); assert.equal(proofs[1].seconds, 9); assert.equal(proofs[1].place, undefined);
  const before = useHandoff({ ask: () => { throw new Stop('no macos writer'); }, verdictFor: () => assert.fail() }); try { assert.deepEqual(machinesSay(TASK), { holds: ['no macos writer'] }); useHandoff(null); assert.match(machinesSay(TASK).holds[0], /can be asked any more/); } finally { useHandoff(before); }
});
test('two systems are asked one after the other', () => handing((head, how, calls) => ({ state: 'passed', machine: how.branch, results: calls.at(-1)[1].map((name) => ({ name, passes: true, code: 0, seconds: 1 })) }), (calls) => {
  const task = { ...TASK, proofs: [owed('app'), owed('exe', 'windows'), owed('ui')] };
  const first = machinesSay(task); assert.match(first.waits, /"exe": asked next/); assert.deepEqual(calls, [['abc', ['app', 'ui'], { os: 'macos', branch: 'peer/9' }]]); assert.equal(first.proofs[1].state, 'elsewhere');
  const second = machinesSay({ ...task, proofs: first.proofs }); assert.equal(second.waits, undefined); assert.ok(second.proofs.every((p) => p.state.startsWith('passes, on')));
}));
test('a pull request waits for another machine, alone or left to you, and goes back to its code when it refuses', async () => {
  let said = { state: 'waits', why: 'it plays' };
  await handing(() => said, async (calls) => {
    for (const [number, merge] of [[6, 'draft'], [7, 'auto']]) {
      const task = await opened(number, { merge }); writeTask(number, { ...readTask(number), readied: Date.now() - 180_000, proofs: [readTask(number).proofs[1], owed('app')] }); const asOpened = readTask(number); ci(task, []); said = { state: 'waits', why: 'it plays' };
      const after = look(number); assert.match(JSON.stringify([after.merging, after.elsewhere]), /it plays/); assert.deepEqual(calls.at(-1), [task.head, ['app'], { os: 'macos', branch: task.branch }]);
      said = { state: 'failed', machine: 'mini', results: [{ name: 'app', passes: false, code: 1, signatures: ['boom'] }] };
      const back = look(number); assert.equal(back.stage, 'code'); assert.match(back.feedback, /app, on mini\nboom/);
      writeTask(number, asOpened); said = { state: 'passed', machine: 'mini', results: [{ name: 'app', passes: true, code: 0, seconds: 2 }] };
      const done = look(number); if (merge === 'auto') assert.equal(done.merged.head, task.head); else assert.equal(done.elsewhere.done, true);
      assert.equal(done.proofs[1].state, 'passes, on mini');
    }
  });
});
