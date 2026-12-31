// The application: what its icon is told, what it may ask, and the word that opens the page once. The icon is a made-up program,
// except in the last test, where that of this system is really shown.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { app, glanceOf, HOSTS } from '../src/app.mjs';
import { tickets } from '../src/serve.mjs';
import { stateOf } from '../src/tool.mjs';
import { world } from '../../../tools/sonde/test/help.mjs';

test('the icon is told a few gauges and what to look at, and no more', (t) => {
  const g = glanceOf(stateOf(world(t).ctx)); assert.deepEqual(Object.keys(g), ['name', 'gauges', 'looks', 'more', 'waits']); assert.ok(g.gauges.length >= 3 && g.gauges.every((x) => x.part === null || (x.part >= 0 && x.part <= 1)) && g.looks.length <= 5); assert.match(g.gauges.find((x) => x.name === 'Memory used').text, /^\d+ %$/);
});
test('a word opens the page once, for a minute, and says nothing of the key', () => {
  let now = 0; const w = tickets('the-key', () => now); const one = w.give('explore'); assert.ok(!one.includes('the-key')); assert.equal(w.take('other'), null); assert.equal(w.take(one), '/?part=explore#the-key'); assert.equal(w.take(one), null); const late = w.give('overview'); now = 61_000; assert.equal(w.take(late), null); assert.equal(w.take(null), null);
});
test('"open" gives the browser a word that serves once, "quit" ends everything, and any other word does nothing', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'sonde-app-')); t.after(() => rmSync(folder, { recursive: true, force: true })); const heard = join(folder, 'heard'); const opened = []; let whole = null;
  const icon = `const fs = require('fs'); let n = 0; process.stdin.on('data', (d) => { fs.appendFileSync(${JSON.stringify(heard)}, d); n += 1; if (n === 1) { console.log('evil http://x'); console.log('open'); } if (n === 2) console.log('quit'); });`;
  const start = async (words, options) => { if (words[0] !== 'browser') return new Promise((done) => { const p = spawn(words[0], words.slice(1), options); p.once('spawn', () => done(p)); }); opened.push(words[1]); const r = await fetch(words[1], { redirect: 'manual' }); whole = [r.status, r.headers.get('location'), (await fetch(words[1])).status]; return null; };
  const said = []; const code = await app(['--demo', '--widget'], { print: (x) => said.push(x), platform: 'x', hosts: { x: { icon: () => [process.execPath, '-e', icon], browser: (url) => ['browser', url] } }, start }); assert.equal(code, 0);
  assert.equal(opened.length, 1); assert.match(opened[0], /^http:\/\/127\.0\.0\.1:\d+\/enter\?once=[\w-]{24}$/); assert.deepEqual([whole[0], whole[2]], [302, 404]); assert.match(whole[1], /^\/\?part=overview#/); assert.equal(JSON.parse(readFileSync(heard, 'utf8').split('\n')[0]).name, 'demo-laptop'); assert.deepEqual(readFileSync(heard, 'utf8').trim().split('\n').map((l) => JSON.parse(l).widget ?? false), [true, false], 'the widget is shown once: closed, it stays closed'); assert.doesNotMatch(readFileSync(heard, 'utf8'), /http|127\.0\.0\.1/); assert.doesNotMatch(said.join('\n'), /#/, 'its key is not printed');
});
test('without the program that shows it, it says so and ends', async () => {
  const said = []; const none = { print: (x) => said.push(x), platform: 'x', hosts: { x: { icon: () => ['/no/such/program'], browser: () => [] } } }; assert.equal(await app(['--demo'], none), 0); assert.match(said.join('\n'), /cannot be shown here/); assert.equal(await app([], { ...none, platform: 'aix' }), 1);
});

// A desktop is needed: that of a Mac or of Windows is always there, and SONDE_SHOW says that a Linux one is.
const shows = ['darwin', 'win32'].includes(process.platform) || process.env.SONDE_SHOW;
test('the icon of this system is shown, takes what it is told, and goes with who started it', { skip: !shows, timeout: 60_000 }, async (t) => {
  const [program, ...words] = HOSTS[process.platform].icon(); const p = spawn(program, words, { stdio: ['pipe', 'pipe', 'pipe'] }); let why = ''; p.stderr.on('data', (d) => { why += d; }); t.after(() => p.kill('SIGKILL')); const ended = new Promise((done) => { p.on('exit', done); }); const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
  const state = { name: 'demo', gauges: [{ name: 'Memory used', text: '38 %', part: 0.38, tone: 'good', detail: '' }, { name: 'Load', text: '0.8', part: null, tone: 'calm', detail: '' }], looks: ['A disk is nearly full'], more: 0, waits: false }; await wait(process.platform === 'win32' ? 6000 : 2500); assert.equal(p.exitCode, null, why); for (let i = 0; i < 3; i += 1) { p.stdin.write(`${JSON.stringify({ ...state, more: i, widget: i === 1 })}\n`); await wait(700); } assert.equal(p.exitCode, null, why); p.stdin.end(); assert.equal(await ended, 0, why); assert.doesNotMatch(why, /Traceback|Exception|execution error|CategoryInfo/);
});
