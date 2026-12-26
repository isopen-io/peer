// Read-only work beside the task under way: it takes nothing from it, and never has the model changed.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { ACCEPT, agents, file, home, host, put, RIGHT, seen, sh, world } from './scene.mjs';

const { investigate, keepsBack, reviewBranch } = await import('../src/beside.mjs');
const { designProject } = await import('../src/pipeline.mjs');
const { investigatorsFor } = await import('../src/tiers.mjs');

test('what holds an investigator back: memory lent, a model that leaves, a hot, unplugged or full machine, no answer', () => {
  const free = { lent: false, changing: false, found: [], answers: true };
  assert.equal(keepsBack(free), null);
  assert.match(keepsBack({ ...free, lent: true }), /generator/); assert.match(keepsBack({ ...free, changing: true }), /model/);
  ['thermal', 'battery', 'disk'].forEach((cause) => assert.equal(keepsBack({ ...free, found: [{ cause, text: `said ${cause}` }] }), `said ${cause}`));
  assert.match(keepsBack({ ...free, answers: false }), /busy or not loaded/);
  assert.deepEqual([24, 48, 96, 128].map(investigatorsFor), [0, 1, 1, 1]);
});

// A task under way: another program holds the lock, under the name that Peer gives its own.
const busy = [];
const taskUnderWay = async () => {
  put(home, 'src/cli.mjs', "process.stdout.write('ready'); setInterval(() => {}, 1000);");
  const p = spawn(process.execPath, [join(home, 'src/cli.mjs')]); busy.push(p);
  await new Promise((done) => p.stdout.once('data', done));
  writeFileSync(join(home, 'busy.pid'), String(p.pid)); writeFileSync(join(home, 'now.json'), JSON.stringify({ pid: p.pid, number: 31, stage: 'code' }));
  return p;
};
after(() => busy.forEach((p) => p.kill('SIGKILL')));
const DESIGN = file('.peer-task/product.md', 'a product') + file('.peer-task/issue-01.md', '# First\n\n## Context\nx\n\n## Done when\n- [ ] y');
const read = (f) => readFileSync(join(home, f), 'utf8');
const said = async (work) => { const kept = console.log; const lines = []; console.log = (...a) => lines.push(a.join(' ')); try { await work(); } finally { console.log = kept; } return lines.join('\n'); };

test('alone, it leaves the tree of a stopped task as it is', async () => {
  world(31); agents({ design: DESIGN });
  writeFileSync(join(host.P.work, 'src/double.mjs'), 'half written');
  await investigate(() => designProject('a calculator'));
  assert.equal(readFileSync(join(host.P.work, 'src/double.mjs'), 'utf8'), 'half written');
  assert.ok(existsSync(join(host.P.root, 'look'))); assert.ok(!existsSync(join(home, 'busy.pid')), 'the lock is given back');
  assert.ok(readdirSync(host.P.state).some((f) => f.startsWith('design-')));
});

test('a small machine does one thing at a time', async () => {
  const p = await taskUnderWay(); agents({ design: DESIGN }, { extra: 'tier: 24' });
  await assert.rejects(investigate(() => assert.fail('it must not start')), /profile 24.*one thing at a time/);
  p.kill();
});

test('beside a task it waits for the machine, claims nothing, writes in a tree of its own and never asks for a model', async () => {
  rmSync(join(home, 'model-wanted.json'), { force: true });
  await taskUnderWay(); agents({ design: DESIGN, review: `ls -a > "$TMPDIR/../listed"\necho 'VERDICT: {"accepted":true,"findings":[{"severity":"minor","where":"src/double.mjs:1","text":"a name"}]}'` }, { extra: 'tier: 48' });
  const before = [read('busy.pid'), read('now.json')]; const refs = sh(host.P.clone, 'for-each-ref', 'refs/heads');
  const reasons = ['this machine is hot', 'this machine is hot', null, null]; const waited = [];
  const text = await said(() => investigate((again) => designProject('a calculator', { again }), { why: async () => reasons.shift() ?? null, nap: async (ms) => { waited.push(ms); } }));
  assert.equal(waited.length, 2); assert.equal(text.match(/this machine is hot/g).length, 1, 'said once');
  assert.deepEqual([read('busy.pid'), read('now.json')], before, 'the lock and the status of the task are left alone');
  assert.equal(sh(host.P.clone, 'for-each-ref', 'refs/heads'), refs, 'nothing is claimed');
  assert.ok(!existsSync(join(home, 'model-wanted.json')), 'no model was asked for');
  assert.ok(existsSync(join(host.P.root, 'look-beside'))); assert.equal(readFileSync(join(host.P.work, 'src/double.mjs'), 'utf8'), 'half written');
  assert.match(host.AGENT_BOX, /look-agent$/); assert.ok(!existsSync(join(home, 'look.pid')));
});

test('once the task has ended, the model still belongs to the loop', async () => {
  const [now, lock] = ['now.json', 'busy.pid'].map((f) => join(home, f)); const kept = readFileSync(lock); rmSync(lock);
  assert.equal(await host.serve(host.agentNamed()), true);
  assert.ok(!existsSync(join(home, 'model-wanted.json')), 'the loop chooses the model, never what works beside it');
  writeFileSync(lock, kept); assert.ok(existsSync(now));
});

test('a second one waits for no place: it is refused', async () => {
  writeFileSync(join(home, 'look.pid'), String(busy.at(-1).pid));
  await assert.rejects(investigate(() => assert.fail()), /one at a time/);
  rmSync(join(home, 'look.pid'));
});

test('a call lost because the task changed the model starts again; any other failure is told', async () => {
  let calls = 0; let model = 1; const why = async () => null;
  assert.equal(await investigate(async () => { calls += 1; if (calls === 1) { model = 2; throw new Error('cut'); } return 'done'; }, { why, model: () => model }), 'done');
  assert.equal(calls, 2);
  await assert.rejects(investigate(async () => { throw new Error('its own fault'); }, { why, model: () => model }), /its own fault/);
  await assert.rejects(investigate(async () => { model += 1; throw new Error('always'); }, { why, model: () => model }), /always/, 'three times at most');
});

test('a review asked by hand reads a branch of the project, and changes nothing there', async () => {
  const from = sh(host.P.clone, 'remote', 'get-url', 'origin');
  sh(from, 'switch', '-qc', 'theirs'); put(from, 'src/double.mjs', RIGHT); sh(from, 'commit', '-qam', 'Double at last'); const theirs = sh(from, 'rev-parse', 'HEAD'); sh(from, 'switch', '-q', 'main');
  const why = async () => null; const text = await said(() => investigate(() => reviewBranch('theirs'), { why }));
  assert.match(text, /accepted[\s\S]*minor\s+src\/double\.mjs:1\s+a name/);
  const prompt = seen('.prompt').at(-1); assert.match(prompt, /THE REVIEW/); assert.match(prompt, /Double at last/); assert.doesNotMatch(prompt, /__BASE__/);
  assert.equal(sh(join(host.P.root, 'look-beside'), 'rev-parse', 'HEAD'), theirs); assert.equal(sh(from, 'rev-parse', 'theirs'), theirs);
  agents({ review: ACCEPT.replace('true', 'false') }, { extra: 'tier: 48' }); assert.match(await said(() => investigate(() => reviewBranch('theirs'), { why })), /refused/);
  agents({ review: 'echo I like it' }, { extra: 'tier: 48' }); await assert.rejects(investigate(() => reviewBranch('theirs'), { why }), /no readable verdict/);
  for (const bad of ['--upload-pack=x', 'a..b', '', undefined, 'main']) await assert.rejects(investigate(() => reviewBranch(bad), { why }), /peer review <branch>|the base itself/, String(bad));
  await assert.rejects(investigate(() => reviewBranch('nowhere'), { why }), /no branch "nowhere"/);
});
