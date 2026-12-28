// A message about work under way: Peer says which task, the person accepts, and only then is it stopped or given another text.
import { ACCEPT, agents, examiner, file, go, home, host, issueOf, put, RIGHT, seen, VISIBLE, world } from './scene.mjs';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { setValue } = await import('../src/config.mjs');
const { clarify } = await import('../src/clarify.mjs');
const { hashOf, isSteered, noteLeft, readAbout, taskAt, underWay } = await import('../src/change.mjs');
const { retry, turn } = await import('../src/loop.mjs');
const { reopened, runTask } = await import('../src/pipeline.mjs');
const { accept, answer, note, openRequest, requestIssue, requestOf } = await import('../src/requests.mjs');
const { holdTask, walkHere } = await import('../src/steer.mjs');
const { git, readTask, taskFolder, writeTask } = host;

const flow = (steps) => setValue('flow', `[${steps}]`);
const PLANNED = '{ step: plan, agent: builder }, { step: test, agent: builder }, { step: code, agent: builder, tries: 4 }, { step: hidden, agent: examiner }, { step: review, agent: reviewer }';
const FORMER = '## Context\ndouble(x) is twice x\n\n## Done when\n- [ ] it doubles'; const NEW = '## Context\ndouble(x) is twice x\n\n## Done when\n- [ ] it doubles\n- [ ] it says so in a comment';
const scripts = { plan: file('.peer-task/plan.md', 'Change src/double.mjs'), test: file('test/double.test.mjs', VISIBLE), code: file('src/double.mjs', RIGHT), examiner, review: ACCEPT };
const about = (task, what, body = NEW) => file('.peer-task/about.json', JSON.stringify({ task, do: what, why: 'they said so' })) + (what === 'change' ? file('.peer-task/request.md', `# Double\n\n${body}`) : '');
const prompts = (words) => seen('.prompt').filter((p) => p.includes(words));
const task = (n, body = FORMER) => { const { tests, provenAt, red, ...t } = world(n); git('reset', '-q', '--hard', t.base); writeTask(n, { ...t, stage: 'plan' }); writeFileSync(join(taskFolder(n), 'issue.json'), JSON.stringify({ ...issueOf(n), body, authorAssociation: 'OWNER', milestone: {} })); return readTask(n); };
// GitHub holds one issue; an edit is kept, and written in a log.
const github = (n, body = FORMER) => {
  put(home, 'fake/issue.json', JSON.stringify({ number: n, title: 'Double', body, state: 'open', author_association: 'OWNER', labels: [] })); put(home, 'fake/gh.log', '');
  put(home, 'fake/edit.mjs', `import { readFileSync, writeFileSync } from 'node:fs'; const a = process.argv; const f = '${home}/fake/issue.json'; const at = (k) => a[a.indexOf(k) + 1]; writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, 'utf8')), title: at('--title'), body: readFileSync(at('--body-file'), 'utf8') }));`);
  put(home, 'fake/bin/gh', `#!/bin/sh\necho "$1 $2 $3" >> ${home}/fake/gh.log\ncase "$1 $2" in "issue edit") exec "${process.execPath}" ${home}/fake/edit.mjs "$@";; "api "*) cat ${home}/fake/issue.json;; *) exit 1;; esac\n`); chmodSync(join(home, 'fake/bin/gh'), 0o755);
  if (!process.env.PATH.startsWith(home)) process.env.PATH = `${home}/fake/bin:${process.env.PATH}`;
};
const log = () => readFileSync(join(home, 'fake/gh.log'), 'utf8');
const until = async (done) => { for (let i = 0; i < 300 && !done(); i += 1) await new Promise((r) => setTimeout(r, 100)); assert.ok(done()); };
const talk = async (words, more) => clarify(openRequest('demo', words, undefined, more).number);

test('a message about a task is recognised, and nothing moves before the person accepts it', async () => {
  task(1); agents({ ...scripts, clarify: about('#1', 'change') }); const before = readFileSync(join(taskFolder(1), 'task.json'), 'utf8');
  const r = await talk('it should also say so in a comment');
  const [asked] = prompts('CLARIFY THE REQUEST'); assert.match(asked, /Work already under way[\s\S]*#1 "Double" \(at work, at "plan"\): `\.peer-task\/task-1\.md`/);
  assert.deepEqual([r.status, r.proposal.about.number, r.proposal.about.do, r.proposal.about.hash], ['proposed', 1, 'change', hashOf({ title: 'Double', body: FORMER })]);
  assert.match(r.proposal.body, /^> \*\*Changes #1\*\*, under way: "Double"\. Accepting stops the session at work\. This text replaces the one of the issue on GitHub/);
  assert.equal(isSteered(host.P.state, 1), false); assert.equal(readFileSync(join(taskFolder(1), 'task.json'), 'utf8'), before);
  // "No, something new": the task is not even shown any more.
  agents({ ...scripts, clarify: file('.peer-task/request.md', `# Another\n\n${NEW}`) }); answer('demo', r.number, 'no, something new', { apart: true });
  const apart = await clarify(r.number); assert.equal(apart.proposal.about, undefined); assert.doesNotMatch(prompts('CLARIFY')[0], /The whole text of each/);
});
test('accepted while its code is written, the session is cut, the issue is rewritten, and the work starts again from the new text', async () => {
  github(2); task(2); flow(PLANNED); const started = join(home, 'started-2');
  agents({ ...scripts, code: `[ -f ${started} ] && { ${file('src/double.mjs', RIGHT)}true; } || { echo half > src/half.mjs; touch ${started}; exec sleep 120; }`, clarify: about('2', 'change') }); flow(PLANNED);
  const r = await talk('also in a comment'); const began = Date.now(); const work = runTask(2); work.catch(() => {}); await until(() => existsSync(started));
  const done = accept('demo', r.number, 1); assert.deepEqual([done.status, done.over], ['cancelled', '#2 takes this text']); assert.deepEqual(accept('demo', r.number, 1).status, 'cancelled', 'said twice, done once');
  // The scripted GitHub has no pull request: the work goes as far as it can.
  await assert.rejects(work); assert.ok(Date.now() - began < 90_000, 'the session that slept was not waited for');
  assert.match(log(), /^issue edit 2$/m); assert.equal(JSON.parse(readFileSync(join(home, 'fake/issue.json'), 'utf8')).body.trim(), NEW, 'the line of Peer is not part of the issue');
  assert.deepEqual(walkHere(2).moves.find((m) => m.by === 'amend'), { from: 'code', to: 'plan', by: 'amend', times: 1 }); assert.equal(readTask(2).asked.revision, 2);
  assert.ok(prompts('Step: THE PLAN')[1].includes('says so in a comment')); assert.ok(!git('ls-files').includes('half.mjs')); assert.equal(noteLeft(host.P.state, 2, 'change'), null);
});
test('stopped in the middle of a session, a task keeps its work, and goes on from it', async () => {
  task(3); github(3); const started = join(home, 'started-3');
  agents({ ...scripts, code: `${file('src/double.mjs', RIGHT)}[ -f ${started} ] || { touch ${started}; exec sleep 120; }`, clarify: about('#3', 'stop') }); flow(PLANNED);
  const r = await talk('stop working on the double'); assert.equal(r.proposal.title, 'Stop #3'); assert.match(r.proposal.body, /^> \*\*Stops #3\*\*[\s\S]*they said so$/);
  const began = Date.now(); const work = go(3, readTask(3), ['hidden']); work.catch(() => {}); await until(() => existsSync(started)); accept('demo', r.number, 1);
  await assert.rejects(work, /you stopped it: they said so/); assert.ok(Date.now() - began < 90_000);
  assert.equal(readTask(3).stopped.reason, 'you stopped it: they said so'); assert.equal(isSteered(host.P.state, 3), false); assert.throws(() => holdTask(3, ''), /already stopped/);
  retry(3); assert.equal((await go(3, readTask(3), ['hidden'])).stage, 'hidden'); assert.equal(git('show', 'HEAD:src/double.mjs'), RIGHT);
});
test('a judge that is cut leaves the tree to the task, and its verdict is for nobody', async () => {
  task(4); github(4); const started = join(home, 'started-4');
  agents({ ...scripts, review: `[ -f ${started} ] || { touch ${started}; echo x > src/double.mjs; exec sleep 120; }; ${ACCEPT}`, clarify: about('#4', 'change') }); flow(PLANNED);
  const r = await talk('a comment too'); const latest = () => { const i = JSON.parse(readFileSync(join(home, 'fake/issue.json'), 'utf8')); return { ...issueOf(4), body: i.body }; };
  const work = go(4, readTask(4), ['merge'], { issue: latest(), latest }); work.catch(() => {}); await until(() => existsSync(started)); accept('demo', r.number, 1);
  const end = await work; assert.deepEqual([end.stage, end.asked.revision, end.accepted], ['merge', 2, { review: true }]); assert.equal(git('show', 'HEAD:src/double.mjs'), RIGHT);
  assert.equal(walkHere(4).moves.find((m) => m.by === 'amend').from, 'review');
});
test('an issue that somebody rewrote meanwhile is not written over: the task stops and says so', async () => {
  task(5); github(5); agents({ ...scripts, clarify: about('#5', 'change') }); flow(PLANNED); const r = await talk('a comment');
  github(5, `${FORMER}\n- [ ] somebody else's`); accept('demo', r.number, 1); await assert.rejects(runTask(5), /its text changed while you were accepting another one/);
  assert.doesNotMatch(log(), /issue edit/); assert.match(readTask(5).stopped.reason, /peer talk --about 5/); assert.equal(isSteered(host.P.state, 5), false);
});
test('a request under way takes the new text in its own conversation', async () => {
  task(6); agents({ ...scripts, clarify: file('.peer-task/request.md', `# Double\n\n${FORMER}\n\nLoops: x`) }); flow(PLANNED);
  const first = await talk('double it, at most 8 reviews of the integration', {}); const id = first.number; answer('demo', id, 'something new', { apart: true }); await clarify(id); accept('demo', id, 2);
  assert.equal(taskAt(host.P.state, id).stage, 'ready', 'accepted and not started, it can already be changed'); assert.ok(underWay(host.P.state).some((t) => t.number === id));
  const { branch, base } = readTask(6); writeTask(id, { stage: 'plan', branch, base });
  agents({ ...scripts, clarify: about(id, 'change') }); flow(PLANNED); const r = await talk('a comment', { about: id });
  assert.match(prompts('CLARIFY')[0], /says that their message is about this task/); assert.match(r.proposal.body, /replaces the one you accepted[\s\S]*Loops: merge 8$/, 'the limits asked before stay');
  assert.throws(() => requestIssue('demo', r.number), /not accepted/); accept('demo', r.number, 1); assert.equal(reopened(id), true);
  await assert.rejects(runTask(id)); const { title, body } = requestIssue('demo', id); assert.deepEqual([title, body], ['Double', `${NEW}\n\nLoops: merge 8`]);
  assert.equal(readTask(id).asked.revision, 2); assert.equal(requestOf('demo', id).status, 'accepted');
});
test('limits alone do not cut a session, nor throw work away', async () => {
  task(7); github(7); agents({ ...scripts, clarify: about('#7', 'change', FORMER) }); flow(PLANNED); const first = await go(7, readTask(7), ['code'], { issue: { ...issueOf(7), body: FORMER } });
  const r = await talk('at most 5 reviews of the code for the double'); assert.match(r.proposal.body, /Only the limits of its loops change[\s\S]*Loops: review 5$/);
  accept('demo', r.number, 1); assert.equal(isSteered(host.P.state, 7), false);
  const latest = () => ({ ...issueOf(7), body: JSON.parse(readFileSync(join(home, 'fake/issue.json'), 'utf8')).body }); const end = await go(7, first, ['hidden'], { issue: latest(), latest });
  assert.deepEqual([end.asked.revision, end.shape.limits.review], [1, 5]);
});
test('what the model says is only believed about a task it was shown, and that can still move', async () => {
  const tasks = [{ number: 1, stage: 'code' }, { number: 'r2', stage: 'open' }]; const said = (o) => readAbout(JSON.stringify(o), tasks);
  assert.match(said({ task: '#9', do: 'stop' }).problem, /names no task under way: #1, r2/); assert.match(said({ task: '#1', do: 'delete' }).problem, /"change" or "stop"/); assert.match(said({ task: 'r2', do: 'stop' }).problem, /cannot be stopped/); assert.match(readAbout('{', tasks).problem, /not JSON/); assert.equal(readAbout('null', tasks).task, undefined);
  assert.deepEqual([said({ task: 1, do: 'stop' }).task.number, said({ task: 'r2', do: 'change' }).what], [1, 'change']);
  task(8); writeTask(8, { ...readTask(8), stage: 'open' }); assert.throws(() => holdTask(8, ''), /its pull request waits for you/); writeTask(8, { ...readTask(8), stage: 'closed' }); assert.throws(() => openRequest('demo', 'x', undefined, { about: 8 }), /not under way here/); assert.equal(taskAt(host.P.state, 8), null);
  // The model that gives back the same text has not understood the message.
  task(9); agents({ ...scripts, clarify: about('#9', 'change', FORMER) }); assert.equal((await talk('a comment')).status, 'failed'); assert.match(prompts('CLARIFY')[1], /says the same as the one it has/);
});
test('cut between the acceptance and its note, a change is never developed as a task of its own', async () => {
  task(10); agents({ ...scripts, clarify: about('#10', 'stop') }); const r = await talk('stop it'); note('demo', r.number, { type: 'accepted', revision: 1 });
  assert.throws(() => requestIssue('demo', r.number), /is about #10, not a task of its own/); assert.ok(!underWay(host.P.state).some((t) => t.number === r.number));
  accept('demo', r.number, 1); assert.equal(requestOf('demo', r.number).status, 'cancelled'); assert.equal(noteLeft(host.P.state, 10, 'hold').words, 'they said so');
  // Nobody works on it: the loop writes the stop down by itself.
  assert.equal(reopened(10), false); assert.equal(readTask(10).stopped.reason, 'you stopped it: they said so'); assert.equal(typeof turn, 'function');
});
