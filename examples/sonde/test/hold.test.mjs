// The 60 seconds of "Keep it?": who counts them, how, and what happens when the server, the terminal or the disk goes away.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { renameSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { main } from '../src/cli.mjs';
import { kernel, madeUp } from '../src/demo.mjs';
import { HOLD, leftOf, starter } from '../src/hold.mjs';
import { actionsOf, JOURNAL } from '../src/journal.mjs';
import { minute } from '../src/minute.mjs';
import { handler, serve } from '../src/serve.mjs';
import { apply, contextOf, heldOf, plan, settle } from '../src/settings.mjs';
import { world } from './help.mjs';

const MTU = 'network.mtu.enp0s31f6'; const CABLE = 'sys/class/net/enp0s31f6/mtu'; const BOOT = 'proc/sys/kernel/random/boot_id';
const set = (value, more) => ({ verb: 'set', setting: MTU, value, ...more });
const why = (r) => r.refused?.join('; ') ?? 'accepted';
// The actions file still reads, and can no longer be written.
const shut = (w) => { renameSync(join(w.root, JOURNAL), join(w.root, 'elsewhere')); symlinkSync(join(w.root, 'elsewhere'), join(w.root, JOURNAL)); };
const open = (w) => { rmSync(join(w.root, JOURNAL)); renameSync(join(w.root, 'elsewhere'), join(w.root, JOURNAL)); };
const run = async (w, argv, more = {}) => { const said = []; const code = await main([...argv, '--root', w.root], { print: (x) => said.push(x), env: {}, width: 160, guard: (g) => w.guarded.push(g), ...more }); return { code, text: said.join('\n') }; };
// As if it had been made two minutes ago, whatever the machine these tests run on.
const old = (w) => w.put(JOURNAL, `${w.file(JOURNAL).replace(/,"up":-?\d+/g, '').replace(/"until":"[^"]+"/g, '"until":"2020-01-01T00:00:00.000Z"')}\n`);

test('a guard of its own is started with each change that waits, before the write; without it nothing is written', (t) => {
  const { ctx, base, file, guarded, journal } = world(t); const r = apply({ ...ctx, guard: (g) => { guarded.push([g, file(CABLE), journal().length]); } }, set(9000)); assert.deepEqual(guarded, [[{ root: base, action: r.action }, '1500', 1]]);
  apply(ctx, { verb: 'undo', action: r.action }); apply(ctx, { verb: 'set', setting: 'kernel.swappiness', value: 30 }); assert.equal(guarded.length, 1, 'what does not wait has none');
  const none = world(t); assert.match(why(apply({ ...none.ctx, guard: (g) => starter(g, () => ({ on: () => {}, unref: () => {} })) }, set(9000))), /cannot start, so nothing is done/); assert.equal(none.file(CABLE), '1500'); assert.equal(heldOf(none.ctx), null);
});

test('it is a process apart from the terminal and the session, given the root and the action as words', () => {
  let given; let left = 0; starter({ root: '/a tree', action: 'x' }, (...a) => { given = a; return { pid: 7, on: () => {}, unref: () => { left += 1; } }; });
  assert.deepEqual([given[0], given[1].slice(1), given[2], left], [process.execPath, ['/a tree', 'x'], { detached: true, stdio: 'ignore', cwd: '/', env: {}, windowsHide: true }, 1]); assert.match(given[1][0], /bin\/minute\.mjs$/);
});

test('that process puts back what nobody answered, 60 seconds later, with no server and no terminal; answered, it ends', async (t) => {
  const { ctx, clock, file } = world(t); const r = apply(ctx, set(9000)); let looks = 0; const sleep = async (ms) => { looks += 1; clock.at += ms; if (looks === 5) throw new Error('never'); };
  await assert.rejects(minute(ctx, r.action, { sleep })); assert.equal(file(CABLE), '9000');
  assert.equal(await minute(ctx, r.action, { sleep }), 'put back'); assert.deepEqual([file(CABLE), looks, actionsOf(ctx.m).at(-1).by], ['1500', 60, 'clock']);
  const b = apply(ctx, set(9000)); apply(ctx, { verb: 'keep', action: b.action }); assert.equal(await minute(ctx, b.action, { sleep }), 'answered'); assert.equal(file(CABLE), '9000');
  // One look that fails does not end it.
  const c = apply(ctx, set(1400)); let broken = 2; const shaky = { ...ctx, up: () => { if (broken > 0) { broken -= 1; throw new Error('x'); } return ctx.up(); } }; clock.at += HOLD; assert.equal(await minute(shaky, c.action, { sleep: async () => {} }), 'put back'); assert.equal(file(CABLE), '9000');
});

test('the program itself starts, reads the tree it is given, and ends when nothing waits', (t) => {
  const w = world(t); const r = apply(w.ctx, set(9000)); const go = () => spawnSync(process.execPath, [fileURLToPath(new URL('../bin/minute.mjs', import.meta.url)), w.root, r.action], { timeout: 10_000, encoding: 'utf8' });
  old(w); const p = go(); assert.deepEqual([p.status, p.stderr, w.file(CABLE)], [0, '', '1500']); assert.equal(go().status, 0);
});

test('a terminal that is closed ends the server as a person does', async (t) => {
  const w = world(t); const said = []; let port; const ended = serve(w.m, { port: 0, allow: ['network'], played: kernel(w.base), ...madeUp(), guard: () => {}, close: () => {}, print: (x) => { said.push(x); port ??= x.match(/^http:\/\/127\.0\.0\.1:(\d+)\/#(.+)$/)?.slice(1); } });
  while (!port) await new Promise((r) => setTimeout(r, 5));
  await fetch(`http://127.0.0.1:${port[0]}/api/action`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${port[1]}` }, body: JSON.stringify(set(9000, { apply: true })) }); assert.equal(w.file(CABLE), '9000');
  process.emit('SIGHUP'); assert.equal(await ended, 0); assert.equal(w.file(CABLE), '1500'); assert.match(said.join('\n'), /was put back/); assert.equal(process.listenerCount('SIGHUP'), 0);
});

test('every command first settles what is overdue, and says so, but not in the middle of what a program reads', async (t) => {
  for (const argv of [['scan'], ['actions'], ['get', 'kernel.swappiness'], ['settings', '--json'], ['keep']]) {
    const w = world(t); apply(w.ctx, set(9000)); old(w); const { code, text } = await run(w, argv); assert.equal(w.file(CABLE), '1500', argv[0]); assert.equal(code, argv[0] === 'keep' ? 1 : 0);
    if (argv.includes('--json')) JSON.parse(text); else assert.match(text, /^enp0s31f6: MTU waited for "Keep it\?" and nobody answered: what was there was put back\./);
  }
});

test('"sonde keep" answers yes from a terminal, to the change that waits or to the one named', async (t) => {
  const w = world(t); const ctx = contextOf(w.m, { guard: () => {} }); const a = apply(ctx, set(9000)); assert.equal((await run(w, ['keep', 'zzzz'])).code, 1); assert.equal((await run(w, ['keep', 'ab'])).code, 1); assert.notEqual(heldOf(ctx), null);
  const yes = await run(w, ['keep']); assert.equal(yes.code, 0); assert.match(yes.text, /MTU: it stays, 9000/); assert.deepEqual([heldOf(ctx), w.file(CABLE)], [null, '9000']); const none = await run(w, ['keep']); assert.equal(none.code, 1); assert.match(none.text, /No change waits/);
  const b = apply(ctx, set(1400, { keep: true })); assert.match((await run(w, ['keep', a.action.slice(0, 8)])).text, /another change waits/); assert.match((await run(w, ['keep', b.action.slice(0, 8)])).text, /Kept after a restart/);
});

test('answered elsewhere while a terminal asks, it is not said to be back', async (t) => {
  const w = world(t); const ctx = contextOf(w.m, { guard: () => {} }); const r = await run(w, ['set', MTU, '9000', '--apply'], { ask: async () => { apply(ctx, { verb: 'keep', action: heldOf(ctx).action }); return false; } });
  assert.equal(r.code, 0); assert.match(r.text, /answered elsewhere: it stays/); assert.equal(w.file(CABLE), '9000');
});

test('whoever stops asking ends its own wait, never the one of a change made since', async (t) => {
  // Found on a real machine: a terminal whose change was kept elsewhere closed, and put back the change another one had just made.
  const w = world(t); const ctx = contextOf(w.m, { guard: () => {} });
  const r = await run(w, ['set', MTU, '9000', '--apply'], { ask: async () => { apply(ctx, { verb: 'keep', action: heldOf(ctx).action }); apply(ctx, set(1400)); return false; } });
  assert.equal(r.code, 0); assert.match(r.text, /answered elsewhere: it stays/); assert.equal(w.file(CABLE), '1400'); const other = heldOf(ctx).action;
  assert.equal(settle(ctx, { now: true, action: 'another one' }), null); assert.equal(settle(ctx, { now: true, by: 'page' }), null); assert.equal(heldOf(ctx).action, other, 'it goes on to its own time');
  assert.equal(settle(ctx, { now: true, action: other, by: 'terminal' }).now, 9000); assert.equal(w.file(CABLE), '9000');
});

test('a real terminal that asks learns within seconds that the answer was given elsewhere, and stops asking', async (t) => {
  const w = world(t); const ctx = contextOf(w.m, { guard: () => {} }); let said = '';
  const asks = spawn(process.execPath, [fileURLToPath(new URL('../bin/sonde.mjs', import.meta.url)), 'set', MTU, '9000', '--apply', '--root', w.root], { stdio: ['pipe', 'pipe', 'inherit'] });
  t.after(() => asks.kill('SIGKILL')); asks.stdout.on('data', (d) => { said += d; }); const ended = new Promise((r) => { asks.on('exit', r); });
  while (!/Keep it\?/.test(said)) await new Promise((r) => setTimeout(r, 20));
  const started = Date.now(); apply(ctx, { verb: 'keep', action: heldOf(ctx).action }); assert.equal(await ended, 0); assert.ok(Date.now() - started < 10_000);
  assert.match(said, /answered elsewhere: it stays/); assert.equal(w.file(CABLE), '9000');
});

test('a server that ends puts back what its page asked, and leaves to its own time what a terminal asked', async (t) => {
  const w = world(t); const ctx = contextOf(w.m, { guard: () => {} }); const page = contextOf(w.m, { guard: () => {}, by: 'page' });
  const served = () => { const said = []; let up; const ready = new Promise((r) => { up = r; }); return { said, ready, ended: serve(w.m, { port: 0, allow: ['network'], played: kernel(w.base), ...madeUp(), guard: () => {}, close: () => {}, print: (x) => { said.push(x); if (/Ctrl/.test(x)) up(); } }) }; };
  const first = served(); await first.ready; apply(ctx, set(9000)); process.emit('SIGTERM'); assert.equal(await first.ended, 0);
  assert.equal(w.file(CABLE), '9000'); assert.notEqual(heldOf(ctx), null); assert.doesNotMatch(first.said.join('\n'), /was put back/);
  apply(ctx, { verb: 'keep', action: heldOf(ctx).action }); const second = served(); await second.ready; apply(page, set(1400)); process.emit('SIGTERM'); assert.equal(await second.ended, 0);
  assert.equal(w.file(CABLE), '9000', 'what the page asked is back with its server'); assert.equal(heldOf(ctx), null); assert.match(second.said.join('\n'), /was put back/);
});

test('the time that passes is what counts, wherever the clock on the wall jumps', (t) => {
  const { ctx, clock, file } = world(t); apply(ctx, set(9000)); clock.wrong = -3_600_000; clock.at += 59_000; assert.equal(settle(ctx), null); assert.equal(Date.parse(heldOf(ctx).until) - ctx.now(), 1000, 'the page counts down the time that is left');
  clock.at += 1000; assert.equal(settle(ctx).now, 1500); apply(ctx, set(9000)); clock.wrong = 3_600_000; assert.equal(settle(ctx), null); assert.equal(file(CABLE), '9000');
  assert.equal(leftOf({ until: 'x' }, { up: 0, now: 0, boot: null }), 0); assert.equal(leftOf({ up: 10, until: 'x' }, { up: 5, now: 0, boot: null }), null);
});

test('a machine that restarted holds nothing any more: nothing is written back, and it is said', async (t) => {
  const w = world(t); const { ctx, clock, file, put } = w; const r = apply(ctx, set(9000)); put(BOOT, 'another'); assert.equal(heldOf(ctx), null); clock.at += HOLD;
  assert.match(why(settle(ctx)), /the machine restarted since: nothing was put back/); assert.equal(file(CABLE), '9000'); assert.match(actionsOf(ctx.m).find((x) => x.id === r.action).why, /restarted since/); assert.equal(settle(ctx), null);
  const b = world(t); apply(b.ctx, set(9000)); b.put(BOOT, 'another'); assert.match((await run(b, ['scan'])).text, /and the machine restarted since/); assert.equal(b.file(CABLE), '9000');
});

test('when the way back cannot be noted, it is taken all the same, once, and said', (t) => {
  const w = world(t); const { ctx, clock, file } = w; const r = apply(ctx, set(9000)); shut(w); clock.at += HOLD; const back = settle(ctx); assert.equal(back.refused, undefined); assert.equal(file(CABLE), '1500'); assert.match(back.unnoted, /it is a link/);
  assert.match(why(settle(ctx)), /already 1500, as it was before/); open(w); settle(ctx); assert.equal(actionsOf(ctx.m).find((x) => x.id === r.action).why, 'it is as it was before'); assert.equal(heldOf(ctx), null);
  // A person's own undo, or any other change, is still refused when it cannot be noted.
  apply(ctx, set(9000)); shut(w); assert.match(why(apply(ctx, { verb: 'undo' })), /cannot be noted, so nothing is done/); assert.equal(file(CABLE), '9000');
});

test('a line that waits and does not say what was there is refused, and a look that throws does not end the server', (t) => {
  for (const texts of [undefined, null, [], 'x', { [CABLE]: null }]) {
    const { ctx, put, file } = world(t); put(JOURNAL, `${JSON.stringify({ at: 'x', id: 'q', verb: 'set', domain: 'network', setting: MTU, texts, until: '2020-01-01T00:00:00Z' })}\n`);
    assert.match(why(plan(ctx, { verb: 'undo', action: 'q' })), /does not say what was there|someone changed it since/); assert.ok(settle(ctx).refused); assert.equal(heldOf(ctx), null); assert.equal(file(CABLE), '1500');
  }
  const w = world(t); apply(w.ctx, set(9000)); const { tick } = handler(w.m, { token: 'x', allow: ['network'], ...w.clocks, up: () => { throw new Error('x'); } }); assert.equal(tick(), null);
});

test('the change says who asked it', (t) => { const { ctx } = world(t); apply({ ...ctx, by: 'page' }, set(9000)); assert.equal(heldOf(ctx).by, 'page'); });
