// Several machines on one repository: who takes a task, who never does, and which model answers where.
import { ACCEPT, agents, file, home, host, origin, put, RIGHT, sh, VISIBLE } from './scene.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const { doctorLines, fleetText, helpers, mayClaim, me, serves } = await import('../src/fleet.mjs');
const { checkText, MACHINE_FILE } = await import('../src/config.mjs');
const { runHere } = await import('../src/lanes.mjs');
const { turn } = await import('../src/loop.mjs');
const here = (f) => fileURLToPath(new URL(f, import.meta.url));
const FLEET = (name) => `fleet:
  name: ${name}
  machines:
    desk: { role: writer, os: macos }
    box: { role: writer, os: linux }
    old: { role: bench }
    big: { role: model, model: me/large, url: "http://10.0.0.9:8010", context: 65536 }
`;

test('a machine that serves a model is a name of the catalogue for the others', () => {
  const m = checkText('machine', `${FLEET('desk')}use: { text: big }\n`);
  assert.deepEqual(m.models.big, { kind: 'text', model: 'me/large', url: 'http://10.0.0.9:8010', context: 65536 });
  assert.equal(checkText('machine', FLEET('big')).models.big, undefined, 'on that machine, it is the engine');
  assert.equal(checkText('machine', '').fleet, undefined);
});
test('a mistake in the fleet names its key', () => {
  const bad = (text, why) => assert.throws(() => checkText('machine', text), why);
  bad(FLEET('nobody'), /fleet\.name: "nobody" is not one of fleet\.machines/);
  bad('fleet: { name: a, machines: { a: { role: boss } } }', /fleet\.machines\.a\.role: "boss" is not one of writer, bench, model/);
  bad('fleet: { name: a, machines: { a: { role: writer }, b: { role: model, model: x } } }', /fleet\.machines\.b\.url: missing/);
  bad('fleet: { name: a, machines: { a: { role: writer }, b: { role: model, model: x, url: "file:///etc" } } }', /b\.url: expected an address/);
  bad('fleet: { name: a, machines: { a: { role: writer }, qwen4-35b: { role: model, model: x, url: "http://b" } } }', /already has this name/);
  bad('fleet: { name: A b, machines: { A b: { role: writer } } }', /use lower-case letters/);
  bad('fleet: { machines: { a: { role: writer } } }', /fleet\.name: missing/);
});
test('only a writer takes tasks and plays for another system, and one without a fleet works as always', async () => {
  const of = (name) => checkText('machine', FLEET(name));
  assert.deepEqual(['desk', 'box', 'old', 'big'].map((n) => mayClaim(of(n))), [true, true, false, false]); assert.equal(mayClaim(checkText('machine', '')), true);
  assert.deepEqual(helpers(of('desk'), 'linux'), ['box']); assert.deepEqual(helpers(of('box'), 'linux'), [], 'not itself');
  assert.equal(serves({ role: 'model', os: 'linux' }, 'linux'), false); assert.equal(me(of('box')).os, 'linux');
  assert.match(fleetText(of('desk')), /▸ desk +writer[\s\S]*big +model +takes no task, serves me\/large at http:\/\/10\.0\.0\.9:8010, named "big"/);
  assert.match(fleetText(checkText('machine', '')), /works alone/);
  const lines = await doctorLines(of('desk'), { os: 'linux', reach: async () => false });
  assert.deepEqual(lines.map((l) => l.ok), [true, false, true, true, false]);
  assert.match(lines.at(-1).bad, /big does not answer/); assert.match(lines[1].bad, /says macos, and this is linux/);
  assert.deepEqual(await doctorLines(checkText('machine', '')), []);
});
test('a machine that serves a model or benches never claims, by the loop or by hand', async () => {
  origin('server'); agents({}, { extra: FLEET('big') });
  assert.equal(await turn(), 10); await assert.rejects(runHere(1), /takes no task/);
  assert.equal(sh(host.P.clone, 'ls-remote', '--heads', 'origin').split('\n').length, 1);
});

// --- two machines, one bare repository --------------------------------------------------------------
const second = realpathSync(mkdtempSync(join(homedir(), '.peer-test-'))); const running = new Set();
after(() => { running.forEach((p) => { try { process.kill(-p.pid, 'SIGKILL'); } catch { /* ended */ } }); rmSync(second, { recursive: true, force: true }); });
const turnOn = (machine) => new Promise((done) => {
  const p = spawn(process.execPath, ['--import', here('open-sandbox.mjs'), here('../src/cli.mjs'), 'turn', 'demo'], { env: { ...process.env, PEER_HOME: machine, WHO: machine === home ? 'desk' : 'box' }, detached: true }); running.add(p);
  let text = ''; [p.stdout, p.stderr].forEach((s) => s.on('data', (b) => { text += b; })); p.on('close', (code) => { running.delete(p); done({ code, text }); });
});
test('two machines that want the same issue at the same instant: one has it, the other takes the next', { timeout: 180_000 }, async () => {
  const from = origin('race'); const bare = join(home, 'race.git'); sh(home, 'clone', '-q', '--bare', from, bare); sh(host.P.clone, 'remote', 'set-url', 'origin', bare);
  // Both have seen that nobody holds it, and wait for each other before they push.
  const meet = `case "$1" in 1) touch ${home}/met-$WHO; for i in $(seq 100); do [ -f ${home}/met-desk ] && [ -f ${home}/met-box ] && break; sleep 0.1; done;; esac; exit 0`;
  put(home, 'fake/meet.sh', meet);
  put(host.P.clone, '.peer/project.yaml', `claim: { check: "sh ${home}/fake/meet.sh {issue}" }\n${readFileSync(join(host.P.clone, '.peer/project.yaml'), 'utf8')}`);
  sh(host.P.clone, 'commit', '-qam', 'meet'); sh(host.P.clone, 'push', '-q', 'origin', 'HEAD:main');
  const issue = (number) => ({ number, title: `Double ${number}`, body: '## Context\nx\n\n## Done when\n- [ ] y', state: 'open', author_association: 'OWNER', labels: [{ name: 'peer' }], milestone: null });
  [1, 2].forEach((n) => put(home, `fake/issue-${n}.json`, JSON.stringify(issue(n)))); put(home, 'fake/issues.json', JSON.stringify([issue(1), issue(2)]));
  put(home, 'fake/bin/gh', `#!/bin/sh
case "$1 $2" in "pr list") echo '[]';; "pr create") echo https://x/pull/1;; "api rate_limit") echo '{}';; "api repos/me/demo/issues?state=open"*) cat ${home}/fake/issues.json;; "api repos/me/demo/commits/"*) date -u +%Y-%m-%dT%H:%M:%SZ;; "api repos/me/demo/issues/"*) cat ${home}/fake/issue-$(basename "$2").json;; *) exit 1;; esac
`); chmodSync(join(home, 'fake/bin/gh'), 0o755); process.env.PATH = `${home}/fake/bin:${process.env.PATH}`;
  const n = `n=$(printf '%s' "$1" | sed -n 's/^# Issue #\\([0-9]*\\).*/\\1/p' | head -1)`;
  agents({ test: file('test/double.test.mjs', VISIBLE), code: `${n}; echo "$n" >> ${home}/coded; ${file('src/double.mjs', RIGHT)}`, review: ACCEPT }, { extra: FLEET('desk') });
  const settings = readFileSync(MACHINE_FILE, 'utf8').replace(/ {2}- \{ step: hidden.*\n/, ''); writeFileSync(MACHINE_FILE, settings);
  mkdirSync(join(second, 'projects/demo/state'), { recursive: true }); writeFileSync(join(second, 'peer.yaml'), settings.replace('name: desk', 'name: box'));
  const clone = join(second, 'projects/demo/repo'); sh(second, 'clone', '-q', bare, clone); sh(clone, 'config', 'user.name', 't'); sh(clone, 'config', 'user.email', 't@t');
  let said = '';
  const work = async (machine) => { for (let i = 0; i < 3; i += 1) { const r = await turnOn(machine); said += `--- ${machine === home ? 'desk' : 'box'}: ${r.code}\n${r.text}`; } };
  await Promise.all([work(home), work(second)]);
  const states = [home, second].map((m) => [1, 2].map((i) => { const f = join(m, `projects/demo/state/${i}/task.json`); return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {}; }));
  const holders = [0, 1].map((i) => states.filter((s) => s[i].stage === 'open').length);
  assert.deepEqual(holders, [1, 1], said);
  assert.deepEqual(readFileSync(join(home, 'coded'), 'utf8').trim().split('\n').sort(), ['1', '2'], 'nobody wrote the same thing twice');
  assert.match(said, /#1 belongs to another machine: someone else has just taken this task/);
  assert.ok(states.flat().every((t) => !t.stopped), 'nobody is told of a race that settled itself');
  assert.equal(sh(bare, 'for-each-ref', '--format=%(refname)', 'refs/heads/peer').split('\n').length, 2);
});
