// What holds Peer back is named, and only what needs GitHub waits for it.
import { ACCEPT, agents, examiner, file, home, host, origin, put, RIGHT, sh, VISIBLE } from './scene.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { hindered, hindrances, modelRemedy, networkDown, noted, observed } = await import('../src/hindrance.mjs');
const { nurseModel, pause, resume, turn } = await import('../src/loop.mjs');
const { Offline } = await import('../src/config.mjs');
const { networkLoss } = await import('../src/rules.mjs');
const { accept, openRequest, requestOf } = await import('../src/requests.mjs');
const { clarify } = await import('../src/clarify.mjs');

const LIMITS = { free_disk_gb: 40, battery_percent: 40 };
const pmset = (batt, therm = 'Note: No thermal warning level has been recorded') => (_, [, what]) => ({ code: 0, output: what === 'batt' ? batt : therm });
const look = (seams) => hindrances(LIMITS, { ask: pmset("Now drawing from 'AC Power'"), free: () => 100e9, isPaused: () => false, ...seams });

test('each cause has its name and its remedy, and only some of them block', () => {
  assert.deepEqual(look({}), []);
  assert.deepEqual(look({ isPaused: () => 'two failures' }).map((h) => [h.cause, h.blocks, h.text]), [['paused', true, 'paused: two failures']]);
  assert.deepEqual(look({ free: () => 1e9 }).map((h) => [h.cause, h.blocks]), [['disk', true]]);
  assert.deepEqual(look({ ask: pmset("Now drawing from 'Battery Power'\n -InternalBattery-0\t12%; discharging") }).map((h) => [h.cause, h.blocks]), [['battery', true]]);
  assert.deepEqual(look({ ask: pmset("Now drawing from 'Battery Power'\n -InternalBattery-0\t80%; discharging") }), []);
  assert.deepEqual(look({ ask: pmset('AC', 'CPU_Speed_Limit \t= 60') }).map((h) => [h.cause, h.blocks]), [['thermal', false]]);
  assert.deepEqual(look({ ask: pmset('AC', 'CPU_Speed_Limit \t= 100') }), []);
});
test('what can be built again leaves before the disk is said to be full', () => {
  let free = 1e9;
  assert.deepEqual(look({ free: () => free, purge: () => { free = 90e9; } }), []);
});
test('silence is told apart from a refusal', () => {
  ["fatal: unable to access 'https://x/': Could not resolve host: github.com", 'error connecting to api.github.com', 'dial tcp: lookup api.github.com: no such host', 'gh: Bad gateway (HTTP 502)', 'spawnSync gh ETIMEDOUT', 'ssh: Could not resolve hostname github.com'].forEach((t) => assert.ok(networkLoss(t), t));
  ['gh: Not Found (HTTP 404)', 'HTTP 401: Bad credentials', '! [rejected] main -> main (non-fast-forward)', 'please run: gh auth login'].forEach((t) => assert.ok(!networkLoss(t), t));
});
test('a model server gets one restart, then a person', () => {
  const m = 60_000;
  assert.equal(modelRemedy({ since: 0, misses: 1 }, 10 * m), 'wait');
  assert.equal(modelRemedy({ since: 0, misses: 3 }, m), 'wait');
  assert.equal(modelRemedy({ since: 0, misses: 3 }, 4 * m), 'restart');
  assert.equal(modelRemedy({ since: 0, restarted: 4 * m, misses: 9 }, 20 * m), 'wait', 'it may still be loading');
  assert.equal(modelRemedy({ since: 0, restarted: 4 * m, misses: 1 }, 900 * m), 'wait', 'this Mac may have slept');
  assert.equal(modelRemedy({ since: 0, restarted: 4 * m, misses: 5 }, 40 * m), 'stop');
});
test('a cause keeps the time it began, and leaves when it is over', () => {
  hindered('network', { text: 'x', remedy: 'y' }); const { since } = noted().network;
  hindered('network', { text: 'x', remedy: 'y' }); assert.equal(noted().network.since, since);
  observed([{ cause: 'thermal', blocks: false, text: 'hot', remedy: 'z' }]);
  assert.deepEqual(Object.keys(noted()).sort(), ['network', 'thermal']);
  observed([{ cause: 'disk', blocks: true, text: 'full', remedy: 'z' }]);
  assert.deepEqual(Object.keys(noted()), ['disk'], 'nobody looks at the rest while the loop is blocked');
  observed([]); assert.deepEqual(noted(), {});
});
test('the reason of a pause is kept until it ends', async () => {
  const { paused } = await import('../src/hindrance.mjs');
  pause('the model server does not answer'); assert.equal(paused(), 'the model server does not answer');
  pause(); assert.equal(paused(), true); resume(); assert.equal(paused(), false);
});

// --- a whole task, with the network cut -------------------------------------------------------------
const CUT = join(home, 'cut');
const gh = () => {
  put(home, 'fake/bin/gh', `#!/bin/sh
echo "$@" >> ${home}/fake/gh.log
[ -f ${CUT} ] && { echo "error connecting to api.github.com" >&2; exit 1; }
case "$1 $2" in "pr list") echo '[]';; "pr create") echo https://x/pull/1;; "api repos/me/demo/issues?state=open"*) cat ${home}/fake/issues.json;; "api repos/me/demo/issues/7") cat ${home}/fake/issue.json;; "api rate_limit") echo '{}';; *) exit 1;; esac
`);
  chmodSync(join(home, 'fake/bin/gh'), 0o755);
  if (!process.env.PATH.startsWith(home)) process.env.PATH = `${home}/fake/bin:${process.env.PATH}`;
};
let from;
const cut = () => { writeFileSync(CUT, ''); sh(host.P.clone, 'remote', 'set-url', 'origin', 'http://127.0.0.1:1/gone'); };
const back = () => { rmSync(CUT, { force: true }); sh(host.P.clone, 'remote', 'set-url', 'origin', from); };
const start = (name, scripts) => { from = origin(name); gh(); rmSync(CUT, { force: true }); agents(scripts, {}); };
const ISSUE = { number: 7, title: 'Double', body: '## Context\nzero\n\n## Done when\n- [ ] double(x) is twice x', state: 'open', author_association: 'OWNER', labels: [{ name: 'peer' }], milestone: null };
const all = { test: file('test/double.test.mjs', VISIBLE), code: file('src/double.mjs', RIGHT), examiner, fair: ACCEPT, review: ACCEPT };

test('the network lost during a task does not stop the work on this machine, and costs the task nothing', { timeout: 90_000 }, async () => {
  put(home, 'fake/issues.json', JSON.stringify([ISSUE])); put(home, 'fake/issue.json', JSON.stringify(ISSUE));
  // The cable is pulled while the first test is being written.
  const pull = `touch ${CUT}; git config --file ${home}/projects/demo/repo/.git/config remote.origin.url http://127.0.0.1:1/gone`;
  start('unplugged', { ...all, test: `${pull}\n${all.test}` });
  assert.equal(await turn(), 11, 'it is tried again later');
  const task = host.readTask(7);
  assert.equal(task.stage, 'merge', 'tested, coded and reviewed without the network');
  assert.equal(task.stopped, undefined); assert.equal(task.retries ?? 0, 0);
  assert.match(noted().network.text, /^network down — GitHub steps deferred$/);
  const calls = () => readFileSync(join(home, 'fake/gh.log'), 'utf8').split('\n').length; const before = calls();
  for (let i = 0; i < 4; i += 1) assert.equal(await turn(), 11);
  assert.equal(calls() - before, 4, 'one question a turn, and nothing prepared for nothing');
  assert.equal(host.readTask(7).stopped, undefined, 'however long it lasts');
  back();
  assert.equal(await turn(), 0);
  assert.equal(host.readTask(7).url, 'https://x/pull/1'); assert.equal(noted().network, undefined);
  assert.equal(sh(from, 'rev-parse', host.readTask(7).branch), host.git('rev-parse', 'HEAD'), 'what was not pushed then is pushed now');
});
test('a request made here starts and goes on without the network; an issue is not taken', { timeout: 90_000 }, async () => {
  start('local', { ...all, clarify: file('.peer-task/request.md', '# Any number is doubled\n\n## Context\nzero\n\n## Done when\n- [ ] double(x) is twice x') });
  cut();
  assert.equal(await turn(), 11, 'no issue can be read');
  const { number } = openRequest('demo', 'double'); accept('demo', number, (await clarify(number)).proposal.revision);
  assert.equal(await turn(), 11);
  assert.equal(host.readTask(number).stage, 'merge');
  back();
  assert.equal(await turn(), 0); assert.equal(host.readTask(number).stage, 'open');
  assert.equal(requestOf('demo', number).status, 'accepted');
});
test('an issue whose claim was cut is claimed again before anything is written', { timeout: 60_000 }, async () => {
  put(home, 'fake/issues.json', JSON.stringify([ISSUE])); put(home, 'fake/issue.json', JSON.stringify(ISSUE));
  start('claim', all);
  sh(host.P.clone, 'remote', 'set-url', '--push', 'origin', 'http://127.0.0.1:1/gone');
  await turn();
  assert.equal(host.readTask(7).stage, 'ready');
  // Meanwhile another machine takes it.
  const branch = host.git('symbolic-ref', '--short', 'HEAD');
  assert.match(branch, /^peer\/7/);
  sh(from, 'branch', branch, 'main'); sh(from, 'switch', '-q', branch); sh(from, 'commit', '-q', '--allow-empty', '-m', 'theirs'); sh(from, 'switch', '-q', 'main');
  sh(host.P.clone, 'config', '--unset', 'remote.origin.pushurl');
  await turn();
  assert.match(host.readTask(7).stopped.reason, /someone else has just taken this task/);
});
test('a dead model server is started again once, then Peer pauses and says why', async () => {
  start('dead', all);
  const log = join(home, 'launchctl.log'); writeFileSync(log, '');
  put(home, 'fake/bin/launchctl', `#!/bin/sh\necho "$@" >> ${log}\necho 'state = running'\n`); chmodSync(join(home, 'fake/bin/launchctl'), 0o755);
  const restarts = () => readFileSync(log, 'utf8').split('\n').filter((l) => l.startsWith('kickstart')).length;
  const settings = readFileSync(join(home, 'peer.yaml'), 'utf8'); writeFileSync(join(home, 'peer.yaml'), settings.replace(/port: \d+/, 'port: 1'));
  const later = (minutes) => nurseModel({ worked: false, at: Date.now() + minutes * 60_000 });
  for (let i = 0; i < 3; i += 1) { assert.equal(await turn(), 12); assert.equal(later(0), 'wait'); }
  assert.equal(noted().model.misses, 3); assert.equal(later(4), 'wait'); assert.equal(restarts(), 1);
  for (let i = 0; i < 6; i += 1) { await turn(); assert.equal(later(20), 'wait'); }
  assert.match(noted().model.text, /was started again/);
  assert.equal(nurseModel({ worked: true, at: Date.now() + 40 * 60_000 }), 'wait', 'the studio still works');
  assert.equal(later(40), 'stop'); assert.equal(restarts(), 1);
  assert.match(readFileSync(join(home, 'paused'), 'utf8'), /does not answer/); resume();
  await turn(); assert.equal(noted().model.misses, 1, 'after "peer resume" it has its chances again');
  writeFileSync(join(home, 'peer.yaml'), settings); put(home, 'fake/issues.json', '[]');
  assert.equal(await turn(), 10); assert.equal(noted().model, undefined);
});
test('a turn that cannot be played says why until it can', async () => {
  start('broken', all); const own = join(host.P.root, 'project.yaml');
  const { waitingFor } = await import('../src/notify.mjs');
  const heard = () => waitingFor({ projects: [], hindrances: noted(), paused: false }).map((w) => w.text);
  writeFileSync(own, 'zones: ['); put(home, 'fake/issues.json', JSON.stringify([ISSUE]));
  await turn().catch(() => {}); assert.match(heard()[0], /not valid YAML.*correct it/);
  const { since } = noted()['turn of demo']; await turn().catch(() => {}); assert.equal(noted()['turn of demo'].since, since);
  rmSync(own); put(home, 'fake/issues.json', 'no json');
  await turn().catch(() => {}); assert.deepEqual(heard(), [], 'tried again before anybody is told');
  put(home, 'fake/issues.json', '[]'); assert.equal(await turn(), 10); assert.deepEqual(noted(), {});
});
test('a server that closed an old connection is not taken for dead', { timeout: 60_000 }, async () => {
  start('kept', all);
  assert.ok(await host.engineReady()); spawnSync('sleep', ['6']); assert.ok(await host.engineReady());
});
test('a refusal of GitHub is still a failure', () => {
  start('refusal', all);
  assert.equal(networkDown(), false);
  assert.throws(() => host.gh('api', 'nothing'), (e) => !(e instanceof Offline));
  cut(); assert.throws(() => host.gh('api', 'nothing'), Offline); assert.throws(() => host.fetchBase(), Offline);
  assert.ok(networkDown()); back();
  assert.ok(existsSync(join(home, 'hindrances.json')));
});
