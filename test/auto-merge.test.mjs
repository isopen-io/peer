// "merge: auto": each missing proof holds the merge and is said; only the proven commit, green on the CI, goes in.
import { ACCEPT, agents, deliver, examiner, file, go, home, host, issueOf, put, RIGHT, sh, world } from './scene.mjs';
import assert from 'node:assert/strict';
import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { MACHINE_FILE } = await import('../src/config.mjs');
const { statusText } = await import('../src/interfaces/cli/status.mjs');
const { closeTask } = await import('../src/pipeline.mjs');
const { waitingFor } = await import('../src/notify.mjs');
const { ordersOf } = await import('../src/remarks.mjs');
const { ciVerdict, leftToPeople, mergeHolds, pullHolds } = await import('../src/trust.mjs');
const { git, readTask, taskFolder, writeTask } = host;

const PROVEN = {
  head: 'a', judged: 'a', people: [], proofs: [{ name: 'suite', state: 'passes' }], red: 'proven', hidden: { wanted: true, played: true, doubt: false }, owed: undefined, reviews: true, security: [], secrets: [],
  sensitive: [], seen: 'yes', screen: [{ state: 'proven' }], native: false, touched: [], corrected: [], media: [], decided: '', questions: 'ask',
};
test('each missing proof holds the merge, in words, and nothing at all proves nothing', () => {
  assert.deepEqual(mergeHolds(PROVEN), []);
  const held = (more, words) => { const list = mergeHolds({ ...PROVEN, ...more }); assert.equal(list.length, 1, JSON.stringify([more, list])); assert.match(list[0], words); };
  held({ judged: 'b' }, /another commit/); held({ head: undefined, judged: undefined }, /another commit/);
  held({ people: undefined }, /could not be read/); held({ people: ['its label x'] }, /label x/);
  held({ proofs: [] }, /no check/); held({ proofs: [...PROVEN.proofs, { name: 'types', state: 'same failures as the base, none new' }] }, /"types" is not green/);
  held({ red: undefined }, /proven to fail/); held({ red: 'partly proven, to read: a' }, /proven to fail/);
  held({ hidden: { wanted: true, played: false } }, /no hidden check/); held({ hidden: { wanted: true, played: true, doubt: true } }, /fair/);
  held({ owed: 'security' }, /"security" has not accepted/); held({ reviews: false }, /no review/);
  held({ security: [{ severity: 'minor' }] }, /left 1 finding/); held({ secrets: ['a:1'] }, /a:1/); held({ sensitive: ['payments'] }, /payments/); held({ sensitive: undefined }, /unknown/);
  held({ seen: 'no' }, /screen/); held({ seen: undefined }, /screen/); held({ screen: [{ state: 'unverifiable' }] }, /1 criterion/);
  held({ native: true }, /outside the sandbox/); held({ touched: ['a', 'b', 'c', 'd', 'e'] }, /a, b, c and 2 more/); held({ corrected: ['a'] }, /corrects/);
  held({ media: ['a.png'] }, /looked at the media/); held({ decided: 'one choice' }, /in your place/); held({ decided: null, questions: 'decide' }, /does not say/);
  assert.deepEqual(mergeHolds({ ...PROVEN, hidden: { wanted: false }, decided: null }), []);
  assert.ok(mergeHolds({}).length >= 8);
  // What a person may do without, each by its own word; what nobody may, whatever is said.
  const all = ['ci', 'tests', 'screen', 'choices', 'media']; const left = (more, without = all) => mergeHolds({ ...PROVEN, ...more, without }).length;
  assert.deepEqual([left({ red: 'unproven' }), left({ red: 'unproven' }, ['ci']), left({ touched: ['test/a.mjs'] }), left({ touched: ['test/a.mjs'] }, ['screen'])], [0, 1, 0, 1]);
  for (const never of [{ judged: 'another' }, { proofs: [{ name: 'suite', state: 'fails' }] }, { reviews: 0 }, { owed: 'security' }, { security: [{ text: 'x' }] }, { secrets: ['a.mjs:1'] }, { sensitive: ['payments'] }, { people: ['the label "ask"'] }]) assert.equal(left(never), 1, JSON.stringify(never));
});
test('what a project leaves to people is never merged alone', () => {
  const selection = { skip_titles: ['/deploy/i'], skip_labels: ['/security/i'] };
  assert.deepEqual(leftToPeople({ title: 'Double', labels: [{ name: 'web' }] }, selection), []);
  assert.match(leftToPeople({ title: 'Deploy it', labels: [] }, selection)[0], /title/); assert.match(leftToPeople({ title: 'x', labels: [{ name: 'Security' }] }, selection)[0], /label Security/);
});
const run = (more) => ({ databaseId: 1, headSha: 'abc', event: 'pull_request', status: 'completed', conclusion: 'success', url: 'https://x/run/1', ...more });
const says = (runs, checks = [], waited = 0) => { const v = ciVerdict({ runs, checks }, { head: 'abc', workflow: 'ci.yml', waited }); return Object.entries(v)[0]; };
test('the CI is a success on that commit, or it is not a pass', () => {
  assert.deepEqual(says([run()]), ['green', 'https://x/run/1']);
  assert.match(says([])[1], /no CI run of ci\.yml for abc yet/); assert.deepEqual([says([])[0], says([], [], 2 * 3_600_000)[0]], ['waits', 'red']);
  for (const more of [{ headSha: 'other' }, { event: 'pull_request_target' }, { event: 'workflow_dispatch' }, { event: 'schedule' }]) assert.equal(says([run(more)])[0], 'waits', JSON.stringify(more));
  for (const conclusion of ['failure', 'cancelled', 'skipped', 'neutral', 'timed_out', 'action_required', '']) assert.equal(says([run({ conclusion })])[0], 'red', conclusion);
  for (const status of ['queued', 'in_progress', 'waiting']) assert.equal(says([run({ status, conclusion: '' })])[0], 'waits', status);
  assert.equal(says([run({ databaseId: 2 }), run({ conclusion: 'cancelled' })])[0], 'green', 'the last run counts'); assert.equal(says([run(), run({ databaseId: 2, status: 'queued' })])[0], 'waits');
  assert.equal(says([run(), run({ databaseId: 2, event: 'push', conclusion: 'failure' })])[0], 'red', 'both events must pass');
});
test('one red check of any other workflow holds it too', () => {
  const job = (name, conclusion, more) => ({ name, workflowName: 'Lint', status: 'COMPLETED', conclusion, startedAt: '2026-01-01', ...more });
  assert.equal(says([run()], [job('a', 'SUCCESS'), job('b', 'SKIPPED'), { context: 'cov', state: 'SUCCESS' }])[0], 'green');
  assert.match(says([run()], [job('a', 'FAILURE')])[1], /Lint \/ a \(failure\)/); assert.match(says([run()], [{ context: 'cov', state: 'ERROR' }])[1], /cov \(error\)/);
  assert.equal(says([run()], [{ context: 'cov', state: 'PENDING' }])[0], 'waits');
  assert.equal(says([run()], [job('a', 'FAILURE'), job('a', 'SUCCESS', { startedAt: '2026-01-02' })])[0], 'green', 'played again');
  assert.equal(says([run()], [job('a', '', { status: 'QUEUED', startedAt: '0001-01-01' }), job('a', 'SUCCESS')])[0], 'waits', 'a new run is not over');
});
test('what people did on the pull request holds it', () => {
  const pr = { headRefOid: 'a', baseRefName: 'main', isCrossRepository: false, isDraft: false, reviewDecision: '' }; const at = { head: 'a', base: 'main', ready: true };
  assert.deepEqual(pullHolds(pr, at), []);
  for (const [more, words] of [[{ headRefOid: 'b' }, /not the commit/], [{ baseRefName: 'x' }, /targets x/], [{ isCrossRepository: undefined }, /another repository/], [{ isDraft: true }, /back into a draft/], [{ reviewDecision: 'CHANGES_REQUESTED' }, /asked for changes/]]) assert.match(pullHolds({ ...pr, ...more }, at).join(), words);
  assert.deepEqual(pullHolds({ ...pr, isDraft: true }, { ...at, ready: undefined }), [], 'not ready yet is not a refusal');
});

// GitHub, as far as this needs it: what it answers lies in files, what it is asked is kept.
const answers = (name, value) => put(home, `fake/${name}.json`, JSON.stringify(value));
const asked = () => readFileSync(join(home, 'fake/gh.log'), 'utf8').split('\n').filter((l) => /^pr (ready|merge)/.test(l));
// GitHub gives the text the task was made from.
const TEXT = { title: 'Double', body: '## Context\nx\n## Done when\ny' }; const asIssue = (n) => ({ ...issueOf(n), ...TEXT });
const opened = async (number, { issue = {}, merge = 'auto', until = ['open'] } = {}) => {
  put(home, 'fake/gh.log', '');
  put(home, 'fake/bin/gh', `#!/bin/sh\ncd ${home}/fake; echo "$@" >> gh.log\ncase "$1 $2" in "pr list") echo '[]';; "pr create") echo https://x/pull/${number};; "pr view") cat pr.json;; "run list") case "$*" in *"--status success"*) echo '[]';; *) cat runs.json;; esac;; "api repos"*) cat issue.json;; "pr ready");; "pr merge") if [ -f refuse ]; then echo 'not mergeable' >&2; exit 1; fi;; *) exit 1;; esac\n`);
  chmodSync(join(home, 'fake/bin/gh'), 0o755);
  if (!process.env.PATH.startsWith(home)) process.env.PATH = `${home}/fake/bin:${process.env.PATH}`;
  agents({ code: file('src/double.mjs', RIGHT), examiner, review: ACCEPT, security: ACCEPT });
  writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace('base: main }', `base: main, merge: ${merge} }`));
  const task = await go(number, world(number), until, { issue: asIssue(number) });
  answers('issue', { number, ...TEXT, state: 'open', author_association: 'OWNER', labels: [], ...issue });
  github(task); answers('runs', []);
  return task;
};
const github = (task, more = {}) => answers('pr', { state: 'OPEN', number: 1, headRefOid: task.head, baseRefName: 'main', isCrossRepository: false, isDraft: true, reviewDecision: '', statusCheckRollup: [], ...more });
const green = (task, more) => answers('runs', [run({ headSha: task.head, ...more })]);
const look = (number) => { closeTask(number, { quiet: true }); return readTask(number); };
const later = (number) => writeTask(number, { ...readTask(number), readied: Date.now() - 3 * 60_000 });
const text = (number) => statusText({ engine: 'on', loop: 'on', paused: false, now: null, projects: [{ name: 'demo', repo: 'x', base: 'main', enabled: true, settings: '', tasks: [{ number, ...readTask(number) }] }] });

test('it waits for the CI without holding the loop, then merges the very commit that was proven', async () => {
  const task = await opened(1);
  assert.deepEqual([task.stage, task.head, task.merging.holds], ['open', git('rev-parse', 'HEAD'), []]); assert.deepEqual(asked(), [], 'opening it merges nothing');
  assert.match(look(1).merging.waits, /no CI run/); assert.deepEqual(asked(), ['pr ready https://x/pull/1']);
  assert.match(text(1), /UNDER WAY[\s\S]*merges by itself once its CI is green: https:\/\/x\/pull\/1\n {4}waits: no CI run/); assert.doesNotMatch(text(1), /WAITING FOR YOU/);
  github(task, { isDraft: false }); green(task, { status: 'in_progress', conclusion: '' });
  assert.match(look(1).merging.waits, /CI is running/);
  green(task, { conclusion: 'failure' });
  assert.match(look(1).merging.holds[0], /CI is not green/); assert.match(text(1), /WAITING FOR YOU[\s\S]*not merged by itself: CI is not green: ci\.yml ended with "failure"/);
  assert.throws(() => closeTask(1), /is not merged\n- CI is not green/);
  assert.equal(asked().length, 1);
  // The work tree goes on with something else: the answer is about the commit, not about what lies there.
  git('checkout', '-q', '--detach', task.base); green(task); later(1);
  assert.equal(look(1).merged.head, task.head); assert.match(text(1), /UNDER WAY[\s\S]*merged by itself, closes once the CI is green on main/);
  assert.deepEqual(asked().slice(1), [`pr merge https://x/pull/1 --merge --match-head-commit ${task.head}`]);
  assert.match(readFileSync(join(taskFolder(1), 'journal.jsonl'), 'utf8'), new RegExp(`"auto-merge","facts":\\{"head":"${task.head}","base":"main","ci":"https://x/run/1"`));
});
test('a push after the proofs, a changed mind and a refusal of GitHub each hold it, and it goes on when they are gone', async () => {
  const task = await opened(2); green(task);
  const held = (words) => { assert.match(look(2).merging.holds.join('; '), words); assert.ok(!asked().some((l) => l.startsWith('pr merge https') && !l.includes(task.head))); };
  github(task, { headRefOid: 'f'.repeat(40) }); held(/holds ffffffffff, not the commit/);
  github(task);
  const issue = JSON.parse(readFileSync(join(home, 'fake/issue.json'), 'utf8'));
  answers('issue', { ...issue, labels: [{ name: 'security' }] }); held(/label security/);
  answers('issue', { ...issue, state: 'closed' }); held(/not open/);
  answers('issue', { ...issue, title: 'Deploy to production' }); held(/title/);
  answers('issue', issue);
  writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace('merge: auto', 'merge: draft')); held(/no longer "auto"/);
  writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace('merge: draft', 'merge: auto'));
  writeTask(2, { ...readTask(2), judged: task.base }); held(/another commit/); writeTask(2, { ...readTask(2), judged: task.head });
  assert.deepEqual(asked(), [], 'none of them went as far as GitHub');
  put(home, 'fake/runs.json', 'not json'); held(/CI cannot be read/); green(task);
  github(task); held(/back into a draft/); github(task, { isDraft: false }); later(2);
  put(home, 'fake/refuse', ''); held(/GitHub refused the merge: .*not mergeable/);
  const { rmSync } = await import('node:fs'); rmSync(join(home, 'fake/refuse'));
  assert.equal(look(2).merged.head, task.head);
});
test('the green run of a draft does not merge it: being ready starts others', async () => {
  const task = await opened(5); green(task);
  assert.match(look(5).merging.waits ?? '', /once a pull request is ready/); github(task, { isDraft: false });
  assert.match(look(5).merging.waits, /once a pull request is ready/); assert.deepEqual(asked(), ['pr ready https://x/pull/5']);
  later(5); green(task, { databaseId: 2, status: 'queued', conclusion: '' }); assert.match(look(5).merging.waits, /CI is running/);
  green(task); assert.equal(look(5).merged.head, task.head);
});
test('a merge made by Peer after which the base is red waits for a person, who is told', async () => {
  const task = await opened(6); github(task, { isDraft: false }); green(task);
  assert.equal(look(6).merged.head, task.head);
  const told = () => waitingFor({ projects: [{ name: 'demo', tasks: [{ number: 6, ...readTask(6) }], requests: [] }], hindrances: {}, paused: false }).filter((w) => !w.silent).map((w) => w.text);
  github(task, { state: 'MERGED', mergeCommit: { oid: task.head } });
  green(task, { event: 'push', status: 'in_progress', conclusion: '' }); look(6); assert.deepEqual(told(), []);
  green(task, { event: 'push', conclusion: 'failure', url: 'https://x/run/9' }); look(6);
  assert.deepEqual(told(), ['demo #6 was merged by itself, and the CI of main is red since: https://x/run/9']);
  assert.match(text(6), /WAITING FOR YOU[\s\S]*merged by itself, and the CI of main is red since: https:\/\/x\/run\/9/);
});
test('when the base moved in the same zones, everything is judged again before the merge', async () => {
  const task = await opened(3); github(task, { isDraft: false }); green(task);
  git('switch', '-q', '--detach', task.base); put(host.P.work, 'src/other.mjs', 'export const other = 1;\n'); git('add', '-A', '--', 'src'); git('commit', '-qm', 'theirs'); deliver(git('rev-parse', 'HEAD')); git('switch', '-q', task.branch);
  const back = look(3);
  assert.deepEqual([back.stage, back.moves, back.merging], ['merge', 1, undefined]); assert.deepEqual(asked(), []);
  const again = await go(3, back, ['open'], { issue: asIssue(3) });
  assert.notEqual(again.head, task.head); assert.equal(sh(host.P.work, 'merge-base', '--is-ancestor', 'origin/main', again.head), '');
  assert.match(look(3).merging.holds[0], /not the commit that was proven/, 'GitHub still shows the old one');
  github(again, { isDraft: false }); green(task); assert.match(look(3).merging.waits, /no CI run/, 'the run of the old commit does not count');
  green(again); assert.equal(look(3).merged.head, again.head);
});
test('by default nothing merges, nor when a setting changes under a draft that was left to you', async () => {
  const task = await opened(4, { merge: 'draft' }); green(task);
  assert.deepEqual([task.auto, task.merging], [false, undefined]);
  writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace('merge: draft', 'merge: auto'));
  assert.equal(look(4).merging, undefined); assert.deepEqual(asked(), []); assert.match(text(4), /pull request to read: https:\/\/x\/pull\/4\n\n/);
});
// The word of a person, on a machine where merging is left to people.
const SAMA = { ...TEXT, body: `${TEXT.body}\n\nEffort: sama` };
const writers = () => put(home, 'fake/bin/gh', readFileSync(join(home, 'fake/bin/gh'), 'utf8').replace('"api repos"*) cat issue.json', `"api repos"*) case "$2" in */collaborators/*) echo '{"permission":"write"}';; *) cat issue.json;; esac`));
test('"sama" merges by itself although "merge" is "draft", with the same proofs, and never against a person', async () => {
  const task = await opened(15, { merge: 'draft' }); writers(); answers('issue', { number: 15, ...TEXT, state: 'open', author: { login: 'ana' }, user: { login: 'ana' }, author_association: 'OWNER', labels: [] }); green(task);
  assert.equal(ordersOf({ number: 15, ...TEXT, author: 'ana' }).alone, false);
  const sama = ordersOf({ number: 15, ...SAMA, author: 'ana' }); assert.deepEqual([sama.alone, sama.without, sama.dropped], [true, ['choices', 'media'], []], 'what it chose and what it made need no look; the rest does');
  assert.equal(ordersOf({ number: 15, title: 'x', body: `${SAMA.body}\nMerge: no`, author: 'ana' }).alone, false, 'the no of a person holds');
  put(home, 'fake/bin/gh', readFileSync(join(home, 'fake/bin/gh'), 'utf8').replace('"permission":"write"', '"permission":"read"')); const other = ordersOf({ number: 15, ...SAMA, author: 'passer-by' }); assert.deepEqual([other.alone, other.without], [false, []]); assert.match(other.dropped[0], /the line "Effort" of the issue": passer-by may not merge/);
  writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace('merge: draft', 'merge: never')); assert.equal(ordersOf({ number: 'r15', ...SAMA }).alone, false, '"never" speaks over every effort');
  writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace('merge: never', 'merge: draft')); assert.equal(ordersOf({ number: 'r15', ...SAMA }).alone, true);
});
test('where no CI exists, "sama" does not wait for one; any other effort does, and a check that speaks is heard', async () => {
  const task = await opened(16); github(task, { isDraft: false }); answers('runs', []); assert.match(look(16).merging.waits, /no CI run/);
  const { shape } = readTask(16); writeTask(16, { ...readTask(16), readied: Date.now() - 3 * 60_000, shape: { ...shape, ways: { start: 2 } } });
  github(task, { isDraft: false, statusCheckRollup: [{ context: 'circle', state: 'FAILURE' }] }); assert.match((look(16).merging.waits ?? '') + (readTask(16).merging.holds ?? []).join(), /no CI run|circle/); assert.ok(!asked().some((l) => l.startsWith('pr merge')));
  github(task, { isDraft: false }); assert.equal(look(16).merged.ci, 'this project has none'); assert.ok(asked().some((l) => l.startsWith('pr merge')));
  answers('pr', { state: 'MERGED', number: 16, mergeCommit: { oid: task.head } }); put(home, 'fake/bin/gh', readFileSync(join(home, 'fake/bin/gh'), 'utf8').replace('"pr ready");;', '"pr ready"|"issue close");;')); assert.equal(look(16).stage, 'closed', 'merged is the end, where no CI can say more'); assert.match(readFileSync(join(home, 'fake/gh.log'), 'utf8'), /Green CI: none, this project has no CI/);
});
