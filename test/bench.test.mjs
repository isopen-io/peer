// From an idea to issues, and the bench, from end to end, with scripted agents and a scripted GitHub.
import assert from 'node:assert/strict';
import { chmodSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ACCEPT, agents, CHEAT, file, home, host, origin, put, RIGHT, seen, sh, spec, VISIBLE } from './scene.mjs';

const { designProject, openIssue } = await import('../src/pipeline.mjs');
const { bench } = await import('../src/bench.mjs');

const draft = (title, on = '') => `# ${title}\n\n## Context\nx\n\n## Done when\n- [ ] y\n${on}`;
const fakeGh = (body) => { put(home, 'bin/gh', `#!/bin/sh\n${body}`); chmodSync(join(home, 'bin/gh'), 0o755); if (!process.env.PATH.startsWith(join(home, 'bin'))) process.env.PATH = `${join(home, 'bin')}:${process.env.PATH}`; };
test('an idea becomes ordered issues, opened once and linked to each other', async () => {
  origin(6);
  const wrong = file('.peer-task/product.md', 'product') + file('.peer-task/issue-01.md', draft('First', 'Depends on: 02')) + file('.peer-task/issue-02.md', draft('Second'));
  const right = file('.peer-task/issue-01.md', draft('First')) + file('.peer-task/issue-02.md', draft('Second', 'Depends on: 01'));
  agents({ design: `case "$1" in *"is refused"*) ${right};; *) ${wrong};; esac` });
  await designProject('a calculator');
  assert.match(seen('.prompt')[1], /issue-01\.md: it depends on 2/);
  const folder = join(host.P.state, readdirSync(host.P.state).find((f) => f.startsWith('design-')));
  fakeGh(`n=$(cat ${home}/count 2>/dev/null || echo 40); n=$((n+1))
if [ $n = 42 ] && [ ! -f ${home}/cut ]; then touch ${home}/cut; echo network >&2; exit 1; fi
echo $n > ${home}/count; while [ $# -gt 0 ]; do [ "$1" = --body-file ] && cp "$2" ${home}/body-$n; shift; done; echo https://github.com/me/demo/issues/$n`);
  assert.throws(() => openIssue(folder), /network/);
  openIssue(folder);
  assert.equal(readFileSync(join(home, 'count'), 'utf8').trim(), '42', 'the first one was not opened twice');
  assert.match(readFileSync(join(home, 'body-42'), 'utf8'), /Depends on: #41/);
});

test('the bench keeps an issue its tests can judge, plays it without the answer, and counts what was delivered wrong', async () => {
  const from = origin(7);
  put(from, 'src/double.mjs', `${RIGHT}\n`); put(from, 'test/people.test.mjs', `import { seven } from './helpers/seven.mjs';\n${spec('people', 'assert.equal(m.double(seven), 14);')}`); put(from, 'test/helpers/seven.mjs', 'export const seven = 7;\n');
  // Rules written after that time, which the state before the fix does not have.
  put(from, 'RULES.md', 'be brief'); put(from, '.peer/project.yaml', `instructions: RULES.md\n${readFileSync(join(from, '.peer/project.yaml'), 'utf8')}`);
  sh(from, 'add', '-A'); sh(from, 'commit', '-qm', 'the fix'); const fix = sh(from, 'rev-parse', 'HEAD');
  put(from, 'src/double.mjs', `${RIGHT}\n// later\n`); sh(from, 'commit', '-qam', 'no test'); const untested = sh(from, 'rev-parse', 'HEAD');
  fakeGh(`echo '{"number":7,"title":"Double","body":"twice","state":"closed","author_association":"OWNER","labels":[]}'`);
  sh(host.P.clone, 'pull', '-q');
  await assert.rejects(bench(['add', '7', untested]), /brings no test/);
  const { root } = host.P;
  // GitHub knows four closed issues: one refused, one too vague, one whose fix brings no test, and the good one.
  const issue = (number, more = {}) => ({ number, title: 'Double', body: '## Context\nx\n\n## Done when\n- [ ] twice', state: 'closed', author_association: 'OWNER', labels: [], ...more });
  const all = [issue(10, { state_reason: 'not_planned' }), issue(9, { body: 'twice' }), issue(8), issue(7)];
  all.forEach((i) => put(home, `gh/${i.number}.json`, JSON.stringify(i))); put(home, 'gh/list.json', JSON.stringify(all));
  fakeGh(`echo "$*" >> ${home}/gh/asked; case "$*" in *state=closed*) cat ${home}/gh/list.json;; "api repos/me/demo/issues/"*) cat ${home}/gh/$(basename $2).json;; "issue view "*) echo '{"closedByPullRequestsReferences":[{"url":"u'$3'"}]}';; "pr view u8 "*) echo '{"mergeCommit":{"oid":"${untested}"},"changedFiles":1}';; "pr view u7 "*) echo '{"mergeCommit":{"oid":"${fix}"},"changedFiles":1}';; *) exit 1;; esac`);
  await bench(['fill', '1']);
  assert.deepEqual(readdirSync(join(root, 'bench/cases')).filter((f) => f.endsWith('.json')), ['7.json']);
  const refused = JSON.parse(readFileSync(join(root, 'bench/refused.json'), 'utf8'));
  assert.match(refused[9], /needs a filled/); assert.match(refused[8], /brings no test/); assert.equal(refused[10], undefined);
  put(home, 'gh/asked', ''); await bench(['fill', '2']);
  assert.equal(readFileSync(join(home, 'gh/asked'), 'utf8').trim().split('\n').length, 1, 'nothing is examined twice');
  const tests = file('test/double.test.mjs', VISIBLE);
  const looks = `git log --all --format=%s >> ${home}/fake/history; git rev-list --all --objects | git cat-file --batch-check='%(objectname) %(objecttype)' | while read o t; do [ $t = blob ] && git cat-file blob $o | grep -q 'x \\* 2' && echo FOUND >> ${home}/fake/history; done;`;
  agents({ test: `${looks}${tests}`, code: file('src/double.mjs', CHEAT), examiner: 'true', review: ACCEPT });
  await bench(['run'], '1');
  agents({ test: tests, code: file('src/double.mjs', RIGHT), examiner: 'true', review: ACCEPT }, { extra: 'pick: label' });
  await bench(['run'], '2');
  const lines = () => readFileSync(join(root, 'bench/results.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(lines().map((r) => [r.outcome, r.pass]), [['wrong', 1], ['solved', 2]], JSON.stringify(lines(), null, 1));
  const told = []; const { log } = console; console.log = (x) => told.push(x); try { await bench([]); } finally { console.log = log; }
  assert.match(told.join('\n'), /delivered wrong   1:[\s\S]*default, in the flow of today: never run here/, 'the speed stands beside what was delivered');
  const history = readFileSync(join(home, 'fake/history'), 'utf8');
  assert.ok(!/the fix|FOUND/.test(history), history);
  assert.equal(host.P.root, root, 'the project is itself again');
  assert.ok(!existsSync(join(root, 'bench/world')));
  await bench(['run'], '2');
  assert.equal(lines().length, 2, 'what was played is not played again');
});
