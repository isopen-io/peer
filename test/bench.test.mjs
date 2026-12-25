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
  await bench(['add', '7', fix]);
  const { root } = host.P;
  const tests = file('test/double.test.mjs', VISIBLE);
  const looks = `git log --all --format=%s >> ${home}/fake/history; git rev-list --all --objects | git cat-file --batch-check='%(objectname) %(objecttype)' | while read o t; do [ $t = blob ] && git cat-file blob $o | grep -q 'x \\* 2' && echo FOUND >> ${home}/fake/history; done;`;
  agents({ test: `${looks}${tests}`, code: file('src/double.mjs', CHEAT), examiner: 'true', review: ACCEPT });
  await bench(['run'], '1');
  agents({ test: tests, code: file('src/double.mjs', RIGHT), examiner: 'true', review: ACCEPT }, { extra: 'pick: label' });
  await bench(['run'], '2');
  const lines = () => readFileSync(join(root, 'bench/results.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(lines().map((r) => [r.outcome, r.pass]), [['wrong', 1], ['solved', 2]], JSON.stringify(lines(), null, 1));
  const history = readFileSync(join(home, 'fake/history'), 'utf8');
  assert.ok(!/the fix|FOUND/.test(history), history);
  assert.equal(host.P.root, root, 'the project is itself again');
  assert.ok(!existsSync(join(root, 'bench/world')));
  await bench(['run'], '2');
  assert.equal(lines().length, 2, 'what was played is not played again');
});
