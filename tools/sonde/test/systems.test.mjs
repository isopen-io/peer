import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { keeping } from '../src/asked.mjs';
import { main } from '../src/cli.mjs';
import { runner } from '../src/run.mjs';
import { savedState, stateOf } from '../src/state.mjs';
import { changedOf, LINUX, MACOS, systemAt, tongueOf, WINDOWS } from '../src/systems.mjs';
import { telling } from '../src/telling.mjs';
import { PROGRAMS as OF_MAC } from '../src/mac/system.mjs';
import { play } from './machines/play.mjs';

const folder = (t) => { const f = mkdtempSync(join(tmpdir(), 'sonde-')); t.after(() => rmSync(f, { recursive: true, force: true })); return f; };
const soon = () => new Promise((done) => { setImmediate(done); });

test('the machine itself is read as what it runs, and a folder only as the copy of a Linux one', (t) => {
  const copy = folder(t); const empty = folder(t); mkdirSync(join(copy, 'sys/bus'), { recursive: true });
  // This test runs on Linux and on a Mac: "/" holds sys/bus on the first alone.
  if (process.platform === 'darwin') assert.deepEqual([systemAt('/', 'darwin'), systemAt('/', 'win32'), systemAt('/', 'aix')], [MACOS, WINDOWS, null]);
  for (const platform of ['linux', 'darwin', 'win32']) assert.deepEqual([systemAt(copy, platform), systemAt(empty, platform)], [LINUX, null]);
});

test('each system has the same parts, in the same order, and says which of them may change something', () => {
  for (const s of [LINUX, MACOS, WINDOWS]) { assert.ok(s.atlas, s.id); assert.deepEqual(s.domains.map((d) => d.id), ['overview', 'explore', 'devices', 'kernel', 'power', 'storage', 'network', 'services', 'identity', 'history']); }
  assert.deepEqual([changedOf(MACOS), changedOf(WINDOWS)], [['kernel', 'power', 'network', 'identity'], ['power', 'network']]); assert.deepEqual(changedOf(LINUX), ['devices', 'kernel', 'power', 'storage', 'network', 'services']);
  // What was saved before Sonde read others is of Linux.
  assert.deepEqual([tongueOf('mac').system, tongueOf('windows').binds ?? false, tongueOf(undefined).id, tongueOf('other').binds], ['macOS', false, 'linux', true]);
  for (const s of [LINUX, MACOS, WINDOWS]) for (const word of ['system', 'buses', 'short', 'manager', 'taker', 'parameters', 'modules', 'root', 'driverless', 'failed', 'starts']) assert.ok(s.words[word], `${s.id}: ${word}`);
});

// A program that says how many times it was asked; `answers` holds those that wait for their end.
const counting = () => { const asked = []; const waits = []; const run = (words) => { asked.push(words.join(' ')); return { code: 0, out: `${words[0]} ${asked.length}`, why: null }; }; run.later = (words) => new Promise((done) => { asked.push(`later ${words.join(' ')}`); waits.push((r) => done(r ?? { code: 0, out: `${words[0]} ${asked.length}`, why: null })); }); return { run, asked, waits }; };

test('what is old is given at once, and asked again beside; what is young is not asked', async () => {
  const { run, asked, waits } = counting(); const clock = { at: 0 }; const tell = keeping(run, [{ words: ['a'], every: 100 }], { now: () => clock.at });
  assert.deepEqual([tell(['a']).out, tell(['a']).out, asked], ['a 1', 'a 1', ['a']]);
  clock.at = 100; assert.equal(tell(['a']).out, 'a 1'); assert.equal(tell(['a']).out, 'a 1'); assert.deepEqual(asked, ['a', 'later a']);
  waits[0](); await soon(); assert.equal(tell(['a']).out, 'a 2');
  // One question that gets no answer takes away nothing of what is known, and the next one tries again.
  clock.at = 200; tell(['a']); waits[1]({ code: null, out: '', why: 'late' }); await soon(); assert.equal(tell(['a']).out, 'a 2'); clock.at = 300; tell(['a']); assert.equal(asked.length, 4);
});

test('after a change, what its program says is asked anew, and an answer from before it is thrown away', async () => {
  const { run, asked, waits } = counting(); const clock = { at: 0 }; const tell = keeping(run, [{ words: ['net', 'show'], every: 100 }, { words: ['report'], every: 100, tells: ['net'] }, { words: ['other'], every: 100 }], { now: () => clock.at });
  for (const w of [['net', 'show'], ['report'], ['other']]) tell(w); clock.at = 100; tell(['net', 'show']); assert.equal(asked.at(-1), 'later net show');
  assert.equal(tell(['net', 'set', 'x']).code, 0); waits[0](); await soon();
  asked.length = 0; for (const w of [['net', 'show'], ['report'], ['other']]) tell(w); assert.deepEqual(asked, ['net show', 'report', 'later other']);
});

test('everything is asked at once before the first look', async () => {
  const { run, asked, waits } = counting(); const tell = keeping(run, [{ words: ['a'], every: 1 }, { words: ['b'], every: 1 }], { now: () => 0 }); const all = tell.warm(); assert.deepEqual(asked, ['later a', 'later b']); for (const w of waits) w(); await all; assert.equal(tell(['a']).out.startsWith('a'), true); assert.equal(asked.length, 2);
});

test('after a long while nobody is shown the hour before, and what a change is judged on is asked again', async () => {
  const { run, asked, waits } = counting(); const clock = { at: 0 }; const tell = keeping(run, [{ words: ['a'], every: 100, sure: true }, { words: ['b'], every: Infinity }, { words: ['c'], every: Infinity }], { now: () => clock.at }); for (const w of ['a', 'b', 'c']) tell([w]);
  clock.at = 60_000; await tell.warm(); assert.equal(asked.length, 3); clock.at = 60_001; const all = tell.warm(); assert.deepEqual(asked.slice(3), ['later a']); waits[0](); await all; assert.equal(tell(['a']).out, 'a 4');
  // A clock set back is no reason to believe an answer for longer.
  clock.at = 0; tell.warm(); assert.equal(asked.at(-1), 'later a'); tell.forget(); tell(['a']); tell(['b']); assert.deepEqual(asked.slice(5), ['a']);
  // What never changes is asked again all the same when it gave no answer.
  const code = null; const seen = []; const again = keeping(Object.assign((w) => { seen.push(w[0]); return { code, out: '' }; }, { later: async (w) => { seen.push(`later ${w[0]}`); return { code: 0, out: 'said' }; } }), [{ words: ['x'], every: Infinity }], { now: () => clock.at });
  again(['x']); clock.at = 9999; again(['x']); assert.deepEqual(seen, ['x']); clock.at = 10_000; again(['x']); await soon(); clock.at = 90_000; assert.equal(again(['x']).out, 'said'); assert.deepEqual(seen, ['x', 'later x']);
});

test('an answer is understood once, and a value nobody names is no value', () => {
  let out = 'one'; let times = 0; const understand = (text) => { times += 1; return text; }; const m = telling({ still: () => ({ copy: true }) }, { run: () => ({ out }), who: 'x', journal: 'y', boot: (say) => say(['b'], understand), values: { say: (say, name) => (name === 'it' ? say(['a'], understand) : undefined) } });
  assert.deepEqual([m.text('say/it'), m.text('say/it'), times], ['one', 'one', 1]); out = 'two'; assert.deepEqual([m.text('say/it'), times], ['two', 2]);
  assert.deepEqual([m.text('say/other'), m.text('nothing/here'), m.text('constructor/x'), m.text('')], [null, null, null, null]); assert.deepEqual([m.still().copy, m.still().text('say/it'), m.who], [true, 'two', 'x']);
});

test('a program is run by its whole path, never through a shell, and is stopped when it says nothing', async () => {
  const ran = []; const start = (file, words, options, done) => { ran.push([file, words, options.shell, options.timeout, options.env.PATH]); const what = words.at(-1); done(...(what === 'slow' ? [Object.assign(new Error('x'), { killed: true }), 'part', ''] : what === 'bad' ? [Object.assign(new Error('x'), { code: 3 }), '', 'no such\nthing'] : what === 'gone' ? [Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT' }), '', ''] : [null, 'yes', ''])); return { stdin: { end() {} } }; };
  const run = runner({ start, programs: OF_MAC, where: (name) => `/usr/sbin/${name}` });
  assert.deepEqual(await run.later(['pmset', '-g']), { code: 0, out: 'yes', why: null }); assert.deepEqual(ran[0], ['/usr/sbin/pmset', ['-g'], false, 60_000, '/usr/bin:/bin:/usr/sbin:/sbin']);
  assert.deepEqual([(await run.later(['pmset', 'slow'])).pending, (await run.later(['pmset', 'bad'])).why, (await run.later(['pmset', 'gone'])).code], [true, 'no such thing', null]);
  // Of the program that can also erase a disk, only its list.
  await run.later(['diskutil', '-plist', 'physical']); assert.deepEqual(ran.at(-1)[1], ['list', '-plist', 'physical']); await run.later(['diskutil', 'eraseDisk', 'x']); assert.equal(ran.at(-1)[1][0], 'list');
  const count = ran.length; assert.match((await run.later(['rm', '-rf', '/'])).why, /not a command Sonde runs/); assert.equal((await runner({ start, demo: true }).later(['ip'])).apart, true); assert.equal(ran.length, count);
});

test('a folder that is no machine is refused with what can be read, and the made-up one is named', async (t) => {
  const said = []; const code = await main(['scan', '--root', folder(t)], { print: (x) => said.push(x), env: {} }); assert.equal(code, 1); assert.match(said.join('\n'), /Linux, macOS or Windows machine it runs on/); assert.match(said.join('\n'), /--demo/);
});

test('a state saved on another system is shown in the words of that system', async (t) => {
  const { ctx } = await play(t, 'windows-laptop.txt'); const s = savedState(JSON.stringify(stateOf(ctx, { allow: ['power'] })));
  assert.deepEqual([s.saved, s.system.system, s.system.buses.board, s.settings['power.plan'].value], [true, 'Windows', 'Parts of the board', 'balanced']); assert.ok(s.domains.every((d) => !d.may));
  // Its words are Sonde's own, whatever the file says.
  assert.equal(savedState(JSON.stringify({ ...s, system: { id: 'windows', system: 'Something else' } })).system.system, 'Windows');
});

test('whoever has a machine explores it with what goes with it, on each system', async (t) => {
  // As Peer, the application and the command line ask: what the domains are read through is given, and is never what the atlas runs.
  const run = () => { throw new Error('the atlas asked through the domains'); }; run.warm = async () => {}; const said = async () => ({ code: 0, out: 'x', why: null }); said.later = said;
  const mac = MACOS.atlas({ m: {}, run, home: '/none', time: 1 }); assert.equal((await mac('other:x')).kind, 'none'); const o = await mac('files').catch((e) => e); assert.doesNotMatch(String(o.message ?? ''), /later|through the domains/);
  for (const file of ['mac-laptop.txt', 'windows-laptop.txt']) { const { m, ctx } = await play(t, file); const look = ctx.system.atlas({ m, run: ctx.run }); assert.equal((await look('nothing')).kind, 'none'); const w = await look('processes').catch((e) => e); assert.doesNotMatch(String(w.message ?? ''), /is not a function|through the domains/, file); }
});
