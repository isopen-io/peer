// The security review: which change needs it is decided from its paths and the base branch's project file.
import { ACCEPT, agents, examiner, file, go, host, put, RIGHT, seen, sh, spec, world } from './scene.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { checkText } = await import('../src/config.mjs');
const { flowProblems, missingReview, nextStep, sequence } = await import('../src/rules.mjs');
const { changeId, foldersOf, guardedPaths, readSecurity, reviewOwed, secretsAdded, withSecurity } = await import('../src/trust.mjs');
const { changeOf, flowNow } = await import('../src/proven.mjs');
const { git, writeTask } = host;

const ZONES = { api: { paths: ['src/api/**'], security: true }, web: { paths: ['web/**'] } };
const FLOW = [{ step: 'code' }, { step: 'review', agent: 'reader', model: 'big' }, { step: 'acceptance' }];

test('a flagged zone adds the step to any flow, and only its paths ask for it', () => {
  const flow = withSecurity(FLOW, ZONES);
  assert.deepEqual(sequence(flow), ['ready', 'code', 'review', 'security', 'merge', 'acceptance', 'pr']);
  assert.deepEqual([flow[2].agent, flow[2].model], ['reader', 'big']);
  assert.equal(nextStep(flow, 'review', ['web/a.ts']), 'merge'); assert.equal(nextStep(flow, 'review', ['src/api/a.ts']), 'security');
  assert.equal(nextStep(flow, 'review', ['src/API/a.ts']), 'security', 'this disk ignores case');
  assert.equal(missingReview(flow, { review: true }, ['src/api/a.ts']), 'security'); assert.equal(missingReview(flow, { review: true }, ['web/a.ts']), undefined);
  assert.deepEqual(withSecurity(FLOW, { web: ZONES.web }), FLOW, 'nothing flagged, nothing changes');
  assert.deepEqual(foldersOf(guardedPaths(['src/api/v1/a.ts', 'src/api/b.ts', 'src/api/c.ts', 'web/a.ts'], ZONES)), ['src/api', 'src/api/v1']);
});
test('a step of the flow says who plays it, never when; a review that has its name does not replace it', () => {
  const own = withSecurity([{ step: 'code' }, { step: 'guard', kind: 'security', agent: 'x' }], ZONES);
  assert.deepEqual(own.map((s) => s.step), ['code', 'guard']); assert.deepEqual(own[1].when, ['src/api/**']);
  assert.deepEqual(withSecurity([{ step: 'code' }, { step: 'security', kind: 'review', when: ['x'] }], ZONES).map((s) => s.step), ['code', 'security', 'security-zones']);
  assert.equal(missingReview([{ step: 'code' }, { step: 'security' }], {}, ['a']), 'security', 'a step nobody restricted is due');
  assert.match(flowProblems([{ step: 'code' }, { step: 'security', when: ['web/**'] }], []).join(), /the project says which zones/);
  assert.match(flowProblems([{ step: 'security' }, { step: 'code' }], []).join(), /comes after "code"/);
  assert.equal(checkText('project', 'zones: { api: { paths: ["src/**"], security: true } }').zones.api.security, true);
  assert.throws(() => checkText('project', 'zones: { api: { paths: ["src/**"], security: "no" } }'), /expected a boolean/);
});
test('only a clear agreement passes', () => {
  const say = (v) => readSecurity(`thinking\nVERDICT: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
  assert.equal(say({ accepted: true, findings: [] }).accepted, true);
  assert.equal(say({ accepted: true, findings: [{ severity: 'minor', text: 'a detail' }] }).accepted, true);
  for (const severity of ['blocking', 'critical', 'HIGH', undefined]) assert.deepEqual([say({ accepted: true, findings: [{ severity, text: 'open to all' }] })].map((r) => [r.accepted, r.silent]), [[false, undefined]], String(severity));
  for (const v of ['{', { accepted: 'true', findings: [] }, { accepted: true }, { accepted: false, findings: [] }, { accepted: true, findings: ['open'] }]) assert.equal(say(v).silent, true, JSON.stringify(v));
  assert.equal(readSecurity('all good, accepted').silent, true); assert.equal(readSecurity('').accepted, false);
});
test('a review stands for the text it has read', () => {
  const at = (line, context) => `diff --git a/a b/a\nindex 1234567..89abcde 100644\n--- a/a\n+++ b/a\n@@ -${line},2 +${line},3 @@ function x\n ${context}\n+new\n end\n`;
  assert.equal(changeId(at(3, 'start')), changeId(at(90, 'start').replace('1234567', '7654321')));
  assert.notEqual(changeId(at(3, 'start')), changeId(at(3, 'moved'))); assert.notEqual(changeId(at(3, 'start')), changeId(at(3, 'start').replace('+new', '+ new')));
  const flow = withSecurity(FLOW, ZONES); const accepted = { review: true, security: true }; const paths = ['src/api/a.ts'];
  assert.equal(reviewOwed(flow, { accepted, reviewed: { security: 'a' } }, paths, 'a'), undefined);
  assert.equal(reviewOwed(flow, { accepted, reviewed: { security: 'a' } }, paths, 'b'), 'security');
  assert.equal(reviewOwed(flow, { accepted }, paths, 'a'), 'security');
  assert.equal(reviewOwed(flow, { accepted, reviewed: { security: 'a' } }, paths, 'a', { strict: true }), 'review', 'what merges alone needs every review on this text');
});

// Written in two pieces: this file must not look like what it searches for.
const AWS = `AKIA${'ABCDEFGH12345678'}`; const KEY = `-----BEGIN ${'RSA PRIVATE KEY'}-----`;
const diffOf = (path, ...lines) => `--- a/${path}\n+++ b/${path}\n@@ -1,0 +5,${lines.length} @@\n${lines.map((l) => `+${l}`).join('\n')}\n`;
test('known secrets are found by a program, with their place and without their value', () => {
  const [found, ...more] = secretsAdded(diffOf('src/a.mjs', '++ b/src/other.mjs', `const k = '${AWS}';`));
  assert.deepEqual([found.where, found.severity, more.length], ['src/a.mjs:6', 'blocking', 0]); assert.doesNotMatch(JSON.stringify(found), /AKIA/);
  const one = (line, path = 'src/a.mjs') => secretsAdded(diffOf(path, line)).length;
  assert.equal(one(KEY), 1); assert.equal(one(`token = "gh${'p_'}${'a1'.repeat(20)}"`), 1); assert.equal(one(`  dbPassword: '${'xK9'.repeat(8)}',`), 1);
  assert.equal(one(`  password: '${'xK9'.repeat(8)}',`, 'test/a.test.mjs'), 0, 'a made-up password in a test'); assert.equal(one(KEY, 'test/a.test.mjs'), 1);
  for (const line of ['const token = process.env.TOKEN;', "password: 'Your password must hold 12 letters'", "import { token } from './risk-assessment-of-a-very-long-module-name-1.mjs';"]) assert.equal(one(line), 0, line);
  assert.equal(secretsAdded(`--- a/x\n+++ b/x\n@@ -1 +0,0 @@\n-${AWS}\n`).length, 0, 'taking one away is not adding it');
});
test('a long line made to slow the search down is read in no time', () => {
  for (const word of ['token', 'sk-', 'token="']) { const start = Date.now(); secretsAdded(diffOf('src/a.mjs', word.repeat(100_000 / word.length))); assert.ok(Date.now() - start < 1000, `${word}: ${Date.now() - start} ms`); }
});

const guard = (number, extra = '') => put(host.P.root, 'project.yaml', `${readFileSync(join(host.P.clone, '.peer/project.yaml'), 'utf8')}  door:\n    paths: ["src/**"]\n    security: true\n${extra}`);
const REFUSE = (text) => `echo 'VERDICT: {"accepted":false,"findings":[{"severity":"blocking","where":"src/double.mjs:1","text":"${text}"}]}'`;
const task = (number) => { const t = world(number); sh(host.P.clone, 'push', '-q', 'origin', `${t.branch}:refs/heads/${t.branch}`); guard(number); return t; };
const secured = () => seen('.prompt').filter((p) => p.includes('THE SECURITY REVIEW'));

test('a finding sends the task back to its code, and the agreement is kept with the change it read', async () => {
  agents({ code: file('src/double.mjs', RIGHT), fix: file('src/double.mjs', `// checked\n${RIGHT}`), examiner, review: ACCEPT, security: `grep -q checked src/double.mjs && ${ACCEPT} || ${REFUSE('anyone may call it')}` });
  const r = await go(1, task(1), ['merge']);
  assert.equal(r.accepted.security, true); assert.equal(r.reviewed.security, changeOf(r.base)); assert.equal(r.rounds.security, 2);
  assert.match(seen('.prompt').find((p) => p.includes('THE FIX')), /anyone may call it/);
  assert.match(secured()[0], /Guarded files that changed:\n- src\/double\.mjs\n\nChanged with them:\n- test\/double\.test\.mjs/);
});
test('an answer that cannot be read stops the task, and the merge stage does not go round it', async () => {
  agents({ code: file('src/double.mjs', RIGHT), examiner, review: ACCEPT, security: 'echo it looks fine to me' });
  const t = task(2);
  await assert.rejects(go(2, t, ['merge']), /no readable verdict twice/);
  assert.equal(secured().length, 2);
  const { kinds } = await import('../src/pipeline.mjs');
  const known = { ...host.readTask(2), issue: { number: 2, title: 'x', labels: [] }, judged: git('rev-parse', 'HEAD'), accepted: { review: true } };
  assert.equal((await kinds.merge(known)).stage, 'security'); assert.equal((await kinds.pr(known)).stage, 'security');
  assert.equal((await kinds.pr({ ...known, accepted: { review: true, security: true }, reviewed: { security: 'another text' } })).stage, 'security');
});
test('the branch cannot take the mark away, and a change elsewhere is not read', async () => {
  agents({ code: file('src/double.mjs', RIGHT), examiner, review: ACCEPT, security: ACCEPT });
  const t = task(3);
  put(host.P.root, 'project.yaml', readFileSync(join(host.P.root, 'project.yaml'), 'utf8').replace('paths: ["src/**"]\n    security', 'paths: ["api/**"]\n    security'));
  const r = await go(3, t, ['merge']);
  assert.equal(r.accepted.security, undefined); assert.equal(secured().length, 0);
  // The file the branch carries is never the one that is read.
  put(host.P.work, '.peer/project.yaml', readFileSync(join(host.P.root, 'project.yaml'), 'utf8'));
  guard(3); assert.deepEqual(flowNow().find((s) => s.step === 'security').when, ['src/**']);
});
test('a planted secret is caught whatever the model says, and never leaves with the branch', async () => {
  agents({ code: file('src/double.mjs', `// ${AWS}\n${RIGHT}`), fix: file('src/double.mjs', RIGHT), examiner, review: ACCEPT, security: ACCEPT });
  const t = task(4);
  const r = await go(4, t, ['merge']);
  assert.equal(r.rounds.security, 2); assert.equal(r.accepted.security, true);
  assert.match(seen('.prompt').find((p) => p.includes('THE FIX')), /looks like an AWS key/);
  assert.equal(secured().length, 1, 'the model is only asked once the secret is gone');
  assert.doesNotMatch(sh(host.P.work, 'log', '-p', '--format=%B', t.branch), /AKIA/);
  assert.equal(git('show', 'HEAD:src/double.mjs'), RIGHT); assert.equal(git('merge-base', '--is-ancestor', t.provenAt, 'HEAD'), '');
  assert.deepEqual(r.findings.security, []);
  writeTask(4, { ...r, stage: 'closed' });
});
test('a secret that was already pushed is said, since nothing can take it back', async () => {
  agents({ code: file('src/double.mjs', RIGHT), examiner, review: ACCEPT, security: ACCEPT });
  const t = world(5);
  put(host.P.work, 'src/double.mjs', `// ${AWS}\n`); git('commit', '-qam', 'oops'); put(host.P.work, 'src/double.mjs', spec('x', '')); git('commit', '-qam', 'removed');
  sh(host.P.clone, 'push', '-q', 'origin', `${t.branch}:refs/heads/${t.branch}`); guard(5);
  git('checkout', '-q', t.base, '--', 'src/double.mjs'); git('commit', '-qm', 'back');
  const r = await go(5, t, ['merge']);
  assert.match(r.findings.security[0].text, /already pushed.*revoke/);
});
test('agreements given again on a base that moved do not use up the tries of a review', async () => {
  agents({ code: file('src/double.mjs', RIGHT), examiner, review: REFUSE('once'), security: ACCEPT });
  const { kinds } = await import('../src/pipeline.mjs');
  const known = { ...task(6), stage: 'review', issue: { number: 6, title: 'x', labels: [] }, accepted: {}, rounds: { review: 3 } };
  const r = await kinds.review(known, { step: 'review', agent: 'reviewer' });
  assert.equal(r.stage, 'code'); assert.match(r.feedback, /once/);
  await assert.rejects(kinds.review({ ...known, rounds: { review: 5 }, refusals: { review: 2 } }, { step: 'review', agent: 'reviewer' }), /refuses after 3 refusals/);
});
