// One notice when a person is needed, one reminder, and silence.
import { home, host, origin, put } from './scene.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { decide, together, waitingFor } = await import('../src/notify.mjs');
const { notify, pause, remind, resume, retry } = await import('../src/loop.mjs');
const { MACHINE_FILE } = await import('../src/config.mjs');

const HOUR = 3_600_000; const START = 1e12;
// Plays the same loop over time, and returns what a person heard.
const life = (remindAfter = 12 * HOUR) => { let ledger = {}; return (hours, waiting, more) => { const r = decide(waiting, ledger, { at: START + hours * HOUR, remindAfter, ...more }); ledger = r.ledger; return r.send; }; };
const it = (what, key = 'shop #3') => ({ key, what, text: `${key} ${what}` });

test('a stopped task rings once, then once more after remind_after, and never again', () => {
  const at = life();
  assert.deepEqual([0, 0.1, 5, 11.9, 12, 12.1, 40, 400].map((h) => at(h, [it('a')]).length), [1, 0, 0, 0, 1, 0, 0, 0]);
  const never = life(0); never(0, [it('a')]); assert.deepEqual(never(99, [it('a')]), []);
});
test('a task that stops again and again rings at most once an hour, and its last stop is not lost', () => {
  const at = life();
  assert.equal(at(0, [it('a')]).length, 1);
  assert.deepEqual(at(0.2, []), []); assert.deepEqual(at(0.3, [it('b')]), []); assert.deepEqual(at(0.5, [it('c')]), []);
  assert.deepEqual(at(1, [it('c')]), ['shop #3 c']); assert.deepEqual(at(1.1, [it('c')]), []);
});
test('an answer ends it, and another cause is another notice', () => {
  const at = life();
  at(0, [it('a')]); assert.deepEqual(at(13, []), [], 'answered: no reminder');
  assert.deepEqual(at(13.1, [it('b')]), ['shop #3 b']); assert.deepEqual(at(13.2, [it('b'), it('x', 'disk')]), ['disk x']);
});
test('settings that cannot be read forget nobody', () => {
  const at = life(); at(0, [it('a')]);
  assert.deepEqual(at(2, [it('x', 'loop')], { partial: true }), ['loop x']); assert.deepEqual(at(3, [it('a')]), []);
});
test('several at once make one notice', () => { assert.equal(together(['a', 'b']).length, 1); assert.match(together(['a', 'b'])[0], /^2 things wait/); });
test('what needs a person is read from the state of the work; progress and a pull request are not', () => {
  const at = START;
  const projects = [{ name: 'shop', tasks: [{ number: 1, stage: 'code' }, { number: 2, stage: 'open', url: 'u' }, { number: 3, stage: 'code', stopped: { reason: 'why\u001b[2J\nmore', when: 'w' } }, { number: 4, stage: 'closed' }],
    requests: [{ number: 'r1', status: 'asks', questions: [{}], events: [1] }, { number: 'r2', status: 'thinking', events: [1] }, { number: 'r3', kind: 'music', status: 'accepted', proposal: { title: 'Rain' }, events: [], production: { step: 'finished', file: '/t.flac', sha256: 's' } }, { number: 'r4', kind: 'music', status: 'accepted', events: [], proposal: {}, production: { step: 'studio' } }] }];
  const heard = (more) => waitingFor({ projects, hindrances: {}, paused: false, ...more }, at).filter((w) => !w.silent).map((w) => w.text);
  assert.deepEqual(heard().map((t) => t.slice(0, 22)), ['shop #3 stopped: why', 'shop r1 asks you 1 que', 'shop r3 piece of music']);
  const cut = (minutes) => heard({ projects: [], hindrances: { network: { since: at - minutes * 60_000, text: 'network down', remedy: 'wait' }, thermal: { since: 0, text: 'hot', remedy: '' } } });
  assert.deepEqual([cut(2), cut(20)], [[], ['network down: wait']]);
  assert.deepEqual(heard({ projects: [], paused: true }), [], 'whoever paused it knows'); assert.match(heard({ projects: [], paused: 'two failures' })[0], /paused: two failures/);
});
test('from a stop to the screen, through the loop\'s own files', () => {
  origin('notify');
  const HEARD = join(home, 'heard'); writeFileSync(HEARD, '');
  put(home, 'fake/bin/osascript', `#!/bin/sh\nfor last; do :; done\nprintf '%s\\n' "$last" >> ${HEARD}\n`); chmodSync(join(home, 'fake/bin/osascript'), 0o755);
  process.env.PATH = `${home}/fake/bin:${process.env.PATH}`;
  const heard = () => { const t = readFileSync(HEARD, 'utf8').split('\n').filter(Boolean); writeFileSync(HEARD, ''); return t; };
  host.writeTask(5, { stage: 'code', branch: 'peer/5', stopped: { reason: 'no way', when: 'one' } });
  notify(); notify(); assert.deepEqual(heard(), ['demo #5 stopped: no way']);
  pause('two failures in a row'); notify(); notify(); assert.deepEqual(heard(), ['Peer is paused: two failures in a row, then "peer resume"']); resume();
  // Broken settings are said, and the task that was told stays told.
  const good = readFileSync(MACHINE_FILE, 'utf8'); writeFileSync(MACHINE_FILE, 'x: ['); notify(); writeFileSync(MACHINE_FILE, good); notify(); assert.deepEqual(heard(), []);
  host.useProject('demo');
  assert.throws(() => remind(6), /#6 does not wait for you/); assert.throws(() => remind(5, 'soon'), /usage/);
  const due = join(host.P.state, '5/remind');
  remind(5, 2); notify(); assert.deepEqual(heard(), []);
  writeFileSync(due, '1'); notify(); notify(); assert.deepEqual(heard(), ['demo #5 stopped: no way']); assert.ok(!existsSync(due));
  remind(5, 2); writeFileSync(due, '1'); retry(5); notify(); assert.deepEqual(heard(), [], 'it no longer waits');
});
test('a task that stops is told before the next project takes its turn', { timeout: 60_000 }, async () => {
  const at = join(home, 'apart'); const HEARD = join(at, 'heard'); const LATER = join(at, 'later');
  put(at, 'peer.yaml', 'limits: { free_disk_gb: 0, battery_percent: 0 }\nprojects: { a: { repo: me/a, base: main }, b: { repo: me/b, base: main } }\n');
  // Each turn asks GitHub first. During the first one, a task of "a" stops; the second one notes what was heard so far.
  put(at, 'bin/osascript', `#!/bin/sh\nfor last; do :; done\necho "$last" >> ${HEARD}\n`);
  put(at, 'bin/gh', `#!/bin/sh\nif [ -f ${at}/projects/a/state/5/task.json ]; then cat ${HEARD} /dev/null > ${LATER} 2>/dev/null; else mkdir -p ${at}/projects/a/state/5; echo '{"stage":"code","branch":"x","stopped":{"reason":"no way","when":"1"}}' > ${at}/projects/a/state/5/task.json; fi\nexit 1\n`);
  ['osascript', 'gh'].forEach((f) => chmodSync(join(at, 'bin', f), 0o755));
  const child = spawn(process.execPath, ['src/cli.mjs', 'loop'], { env: { ...process.env, PEER_HOME: at, PATH: `${join(at, 'bin')}:${process.env.PATH}` }, stdio: 'ignore' });
  try { for (let i = 0; i < 200 && !existsSync(LATER); i += 1) await host.sleep(200); } finally { child.kill('SIGKILL'); }
  assert.match(readFileSync(LATER, 'utf8'), /a #5 stopped: no way/);
});
