// What a second review found: the ways a change that waits could lose its way back, or be said to be back when it is not.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { main } from '../src/cli.mjs';
import { kernel, madeUp } from '../src/demo.mjs';
import { HOLD } from '../src/hold.mjs';
import { actionsOf, JOURNAL } from '../src/journal.mjs';
import { minute } from '../src/minute.mjs';
import { serve } from '../src/serve.mjs';
import { apply, contextOf, domainOf, heldId, heldOf, plan, settle } from '../src/settings.mjs';
import { world } from './help.mjs';

const MTU = 'network.mtu.enp0s31f6'; const CABLE = 'sys/class/net/enp0s31f6/mtu'; const RADIO = 'network.radio.rfkill1'; const SOFT = 'sys/class/rfkill/rfkill1/soft'; const LONG_AGO = '2020-01-01T00:00:00.000Z';
const SONDE = fileURLToPath(new URL('../', import.meta.url));
const set = (value, more) => ({ verb: 'set', setting: MTU, value, ...more }); const radio = { verb: 'set', setting: RADIO, value: true }; const stop = { verb: 'service', do: 'stop', unit: 'cups.service' };
const why = (r) => r.refused?.join('; ') ?? 'accepted';
const run = async (w, argv, more = {}) => { const said = []; const code = await main([...argv, '--root', w.root], { print: (x) => said.push(x), env: {}, width: 160, guard: () => {}, ...more }); return { code, text: said.join('\n'), last: said.at(-1).split('\n').at(-1) }; };
const passing = (w) => async (ms) => { w.clock.at += ms; };
const lose = (w) => unlinkSync(join(w.root, JOURNAL));
const lines = (w, ...all) => w.put(JOURNAL, `${all.map((x) => JSON.stringify(x)).join('\n')}\n`);
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const until = async (test, ms = 10_000) => { const end = Date.now() + ms; while (!test()) { if (Date.now() > end) return false; await new Promise((r) => { setTimeout(r, 20); }); } return true; };

// --- 1. one change waits at a time ---------------------------------------------------------------------------
test('two changes planned at the same moment: the first line in the actions file waits, the other is refused and writes nothing', (t) => {
  const { ctx, file, guarded, heard } = world(t);
  // The other one goes all the way between the plan of this one and its line.
  for (const [mine, untouched] of [[radio, () => file(SOFT) === '1'], [stop, () => !heard.some((x) => x[1] === 'stop')]]) {
    let other = null; const late = { ...ctx, up: () => { if (!other) { other = {}; other = apply(ctx, set(9000)); } return ctx.up(); } };
    const r = apply(late, mine); assert.match(why(r), /enp0s31f6: MTU still waits for "Keep it\?": answer it first$/); assert.ok(untouched()); assert.equal(file(CABLE), '9000');
    assert.equal(heldOf(ctx).action, other.action); assert.equal(actionsOf(ctx.m).at(-1).state, 'failed'); assert.equal(guarded.at(-1).action, other.action, 'the refused one starts no guard'); apply(ctx, { verb: 'undo', action: other.action });
  }
});

test('two real commands at the same moment never both wait', async (t) => {
  const child = `const { machineAt } = await import('${SONDE}src/root.mjs'); const { apply, contextOf } = await import('${SONDE}src/settings.mjs'); const [root, setting, value, when] = process.argv.slice(1);
    const ctx = contextOf(machineAt(root), { guard: () => {} }); while (Date.now() < Number(when)); console.log(apply(ctx, { verb: 'set', setting, value }).refused ? 'refused' : 'done');`;
  const go = (...a) => new Promise((ok) => { let said = ''; const p = spawn(process.execPath, ['--input-type=module', '-e', child, ...a], { stdio: ['ignore', 'pipe', 'inherit'] }); p.stdout.on('data', (d) => { said += d; }); p.on('close', () => ok(said.trim())); });
  for (let i = 0; i < 6; i += 1) {
    const w = world(t); const when = String(Date.now() + 500); const said = await Promise.all([go(w.root, MTU, '9000', when), go(w.root, RADIO, 'on', when)]);
    assert.deepEqual(said.toSorted(), ['done', 'refused']); assert.equal(actionsOf(w.m).filter((a) => a.until && a.state !== 'failed').length, 1); assert.notEqual(w.file(CABLE) === '9000', w.file(SOFT) === '0');
  }
});

test('when two lines wait all the same, each has its guard, neither is forgotten, and each is answered by its name', async (t) => {
  const two = (w) => { const { ctx } = w; const a = apply(ctx, set(9000)); const first = w.file(JOURNAL); lose(w); w.clock.at += 1000; const b = apply(ctx, radio); w.put(JOURNAL, `${first}\n${w.file(JOURNAL)}\n`); return [a.action, b.action]; };
  const w = world(t); const [a, b] = two(w); assert.equal(heldId(w.ctx), a, 'the oldest is the one that is asked about'); const sleep = passing(w);
  assert.equal(await minute(w.ctx, a, { sleep }), 'put back'); assert.deepEqual([w.file(CABLE), w.file(SOFT), heldId(w.ctx)], ['1500', '0', b]); assert.equal(await minute(w.ctx, b, { sleep }), 'put back'); assert.equal(w.file(SOFT), '1'); assert.equal(heldId(w.ctx), null);
  const x = world(t); const [, younger] = two(x); assert.equal(why(apply(x.ctx, { verb: 'keep', action: younger })), 'accepted'); x.clock.at += HOLD; assert.equal(settle(x.ctx).now, 1500); assert.deepEqual([x.file(CABLE), x.file(SOFT)], ['1500', '0']);
  // One command settles all that is overdue, and says each.
  const y = world(t); two(y); y.put(JOURNAL, `${y.file(JOURNAL).replace(/,"up":-?\d+/g, '').replace(/"until":"[^"]+"/g, `"until":"${LONG_AGO}"`)}\n`); const r = await run(y, ['actions']); assert.deepEqual([y.file(CABLE), y.file(SOFT)], ['1500', '1']); assert.equal(r.text.match(/what was there was put back\./g).length, 2);
});

// --- 2. the actions file goes away during a hold ---------------------------------------------------------------
test('an actions file that goes away is not an answer: the guard still puts back, at its time', async (t) => {
  for (const gone of [lose, (w) => w.put(JOURNAL, ''), (w) => w.put(JOURNAL, '{"at":"x"')]) {
    const w = world(t); const r = apply(w.ctx, set(9000)); let looks = 0;
    const sleep = async (ms) => { looks += 1; if (looks === 5) gone(w); w.clock.at += ms; }; assert.equal(await minute(w.ctx, r.action, { sleep }), 'put back'); assert.deepEqual([w.file(CABLE), looks], ['1500', 60]); assert.equal(actionsOf(w.m).at(-1).undoes, r.action, 'and notes it again as soon as it can');
  }
  const s = world(t); const r = apply(s.ctx, stop); let first = true; assert.equal(await minute(s.ctx, r.action, { sleep: async (ms) => { if (first) lose(s); first = false; s.clock.at += ms; } }), 'put back'); assert.deepEqual(s.heard.findLast((x) => ['start', 'stop'].includes(x[1])), ['systemctl', 'start', '--', 'cups.service']);
  // Back in time with its answer, it is an answer again.
  const w = world(t); const a = apply(w.ctx, set(9000)); let n = 0; const sleep = async (ms) => { n += 1; w.clock.at += ms; if (n === 3) { apply(w.ctx, { verb: 'keep', action: a.action }); const text = w.file(JOURNAL); lose(w); w.kept = text; } if (n === 4) w.put(JOURNAL, `${w.kept}\n`); };
  // Look 3 to 4 sees nothing; look 4 sees the yes.
  assert.equal(await minute(w.ctx, a.action, { sleep }), 'answered'); assert.equal(w.file(CABLE), '9000');
});

test('a guard that never saw its action ends, and one whose whole tree is gone ends at its time and makes no new one', async (t) => {
  const none = world(t); assert.equal(await minute(none.ctx, 'nothing', { sleep: async () => {} }), 'nothing to hold');
  const w = world(t); const r = apply(w.ctx, set(9000)); let first = true; const sleep = async (ms) => { if (first) rmSync(w.root, { recursive: true }); first = false; w.clock.at += ms; }; assert.equal(await minute(w.ctx, r.action, { sleep }), 'not put back'); assert.equal(w.there(''), false);
});

test('a terminal whose actions file goes away puts back itself, and a yes that cannot be noted says what comes', async (t) => {
  const w = world(t); const no = await run(w, ['set', MTU, '9000', '--apply'], { ask: async ({ elsewhere }) => { lose(w); assert.equal(elsewhere(), false, 'it goes on asking'); return false; } });
  assert.deepEqual([no.code, no.last, w.file(CABLE)], [1, 'No yes: what was there is back.', '1500']);
  const x = world(t); const yes = await run(x, ['set', MTU, '9000', '--apply'], { ask: async () => { lose(x); return true; } }); assert.equal(yes.code, 1); assert.match(yes.last, /what was there comes back when the 60 seconds are over/); assert.equal(x.file(CABLE), '9000');
});

// --- 3. what is said when nobody said yes ------------------------------------------------------------------------
test('"what was there is back" is only said when it is', async (t) => {
  const asked = async (meanwhile, more) => { const w = world(t); const ctx = contextOf(w.m, { guard: () => {}, ...more }); return { w, ...await run(w, ['set', MTU, '9000', '--apply'], { ask: async () => { meanwhile(w, ctx); return false; } }) }; };
  const other = await asked((w, ctx) => { w.put(CABLE, '1400'); settle(ctx, { now: true }); }); assert.match(other.last, /not put back: enp0s31f6: MTU is 1400 now, and not the 9000 Sonde left/); assert.doesNotMatch(other.last, /is back/); assert.equal(other.code, 1);
  const same = await asked((w, ctx) => { w.put(CABLE, '1500'); settle(ctx, { now: true }); }); assert.deepEqual([same.last, same.code], ['No yes: it is as it was before.', 1]);
  const clock = await asked((w, ctx) => settle(ctx, { now: true })); assert.deepEqual([clock.last, clock.code], ['No yes: what was there is back.', 1]);
  // The kernel took another value on the way back, under the guard and under this terminal.
  const near = await asked((w, ctx) => settle({ ...ctx, played: () => w.put(CABLE, '1492') }, { now: true })); assert.match(near.last, /^No yes: it is 1492 now, and was 1500 before\.$/);
  const half = await asked((w, ctx) => { settle(ctx, { now: true }); w.put(JOURNAL, `${w.file(JOURNAL).split('\n').slice(0, -1).join('\n')}\n`); }); assert.match(half.last, /being put back/);
});

test('a service whose end was not seen, then kept elsewhere, is not said to be back; nor is one whose way back was not seen', async (t) => {
  const w = world(t); let on = null; const real = w.ctx.run;
  // The made-up systemctl takes too long to stop, and later too long to start.
  const slow = (x) => { const r = real(x); if (x[1] === 'stop' || x[1] === 'start') { on = x[1] === 'stop' ? 'deactivating' : 'activating'; return { code: null, out: '', why: 'systemctl gave no answer in 20 seconds', pending: true }; } return x[1] === 'show' && on ? { ...r, out: r.out.replace(/ActiveState=\w+/, `ActiveState=${on}`) } : r; };
  const ctx = { ...w.ctx, run: slow }; const { fateOf } = await import('../src/journal.mjs'); const { fateText, settledText } = await import('../src/print.mjs');
  const a = apply(ctx, stop); assert.equal(a.state, 'unknown'); apply(ctx, { verb: 'keep', action: a.action }); assert.equal(fateText(fateOf(w.m, a.action)), 'It was answered elsewhere: it stays');
  on = null; real(['systemctl', 'start', '--', 'cups.service']); const b = apply(ctx, stop); on = 'inactive'; w.clock.at += HOLD; const r = settle(ctx); assert.equal(r.state, 'unknown'); assert.match(settledText(r), /did not see how it ended/); assert.doesNotMatch(settledText(r), /was put back/); assert.match(fateText(fateOf(w.m, b.action)), /did not see how it ended/);
});

// --- 4. a made-up line ---------------------------------------------------------------------------------------------
test('a made-up line that waits makes no command write what Sonde never holds', async (t) => {
  const line = (more) => ({ at: LONG_AGO, id: 'aaaa1', until: LONG_AGO, ...more }); const kptr = 'proc/sys/kernel/kptr_restrict'; const most = 'proc/sys/fs/file-max'; const disk = '0000:04:00.0';
  const forged = [
    [kptr, '2', { verb: 'set', domain: 'kernel', setting: 'kernel.kptr_restrict', confirm: 'kernel.kptr_restrict', texts: { [kptr]: { was: '0', now: '2' } } }],
    [kptr, '2', { verb: 'set', domain: 'network', setting: 'kernel.kptr_restrict', confirm: 'kernel.kptr_restrict', texts: { [kptr]: { was: '0', now: '2' } } }],
    [most, '500000', { verb: 'set', domain: 'kernel', setting: 'kernel.file_handles', texts: { [most]: { was: '0', now: '500000' } } }],
    ['sys/bus/pci/drivers/nvme/unbind', '', { verb: 'bind', domain: 'devices', bus: 'pci', device: disk, driver: 'nvme', confirm: disk }],
  ];
  for (const [path, now, more] of forged) for (const argv of [['actions'], ['scan'], ['keep']]) {
    const w = world(t); w.put(path, now); lines(w, line(more)); const r = await run(w, argv); assert.equal(w.file(path), now, `${path} ${argv}`); assert.match(r.text, /It was not put back: it is not a change that waits for an answer/); assert.equal(settle(w.ctx), null, 'said once');
    // Nor does one that still has its time look like a question, or let its name go unsaid.
    const x = world(t); x.put(path, now); lines(x, line({ ...more, up: x.ctx.up() })); assert.equal(heldOf(x.ctx), null); assert.equal(heldId(x.ctx), null); assert.match(why(plan(x.ctx, { verb: 'keep', action: 'aaaa1' })), /no change waits/); assert.equal(why(plan(x.ctx, set(9000))), 'accepted');
    if (more.confirm) assert.equal(plan(x.ctx, { verb: 'undo', action: 'aaaa1' }).confirm, more.confirm);
  }
  // A radio that carries the way out, and a service Sonde never touches: refused as to a person.
  // The line names the radio where Sonde itself would: under its device, not under the number the kernel gave it.
  const w = world(t); const wifi = 'sys/devices/pci0000:00/0000:00:14.3/ieee80211/phy0/rfkill0/soft'; lines(w, line({ verb: 'set', domain: 'network', setting: 'network.radio.rfkill0', texts: { [wifi]: { was: '1', now: '0' } } })); assert.match(why(settle(w.ctx)), /carries the way/); assert.equal(w.file(wifi), '0');
  const named = world(t); const byNumber = 'sys/class/rfkill/rfkill0/soft'; lines(named, line({ verb: 'set', domain: 'network', setting: 'network.radio.rfkill0', texts: { [byNumber]: { was: '1', now: '0' } } })); assert.ok(settle(named.ctx).refused); assert.equal(named.file(byNumber), '0');
  for (const [doing, unit] of [['start', 'firewalld.service'], ['start', 'man-db-cache-update.service'], ['restart', 'cups.service'], ['mask', 'cups.service']]) { const x = world(t); lines(x, line({ verb: 'service', domain: 'devices', do: doing, unit, was: 'inactive', now: 'active', confirm: unit, state: 'unknown' })); assert.ok(settle(x.ctx).refused, unit); assert.deepEqual(x.heard.filter((c) => ['start', 'stop', 'restart'].includes(c[1])), []); }
});

test('what must be repeated comes from the plan of now: a change that waits goes back whatever its line says of it', (t) => {
  for (const confirm of ['', ',"confirm":"other"']) { const w = world(t); apply(w.ctx, { verb: 'set', setting: 'network.mtu.wlan0', value: 1400, knows: 'wlan0' }); w.put(JOURNAL, `${w.file(JOURNAL).replace(',"confirm":"wlan0"', confirm)}\n`); w.clock.at += HOLD; assert.equal(settle(w.ctx).now, 1500); }
  const { ctx, m } = world(t); apply(ctx, { ...stop, unit: 'NetworkManager.service', knows: 'NetworkManager.service' }); assert.equal(apply(ctx, { verb: 'undo' }).now, 'active');
  // And the domain a token is judged on comes from what the line does, not from what it says.
  const x = world(t); lines(x, { at: 'x', id: 'q', verb: 'set', domain: 'kernel', setting: MTU }, { at: 'x', id: 'r', verb: 'service', domain: 'kernel', do: 'stop', unit: 'cups.service' }); assert.deepEqual(['q', 'r'].map((action) => domainOf(x.ctx, { verb: 'undo', action })), ['network', 'services']); assert.ok(m);
});

// --- 5. two servers ------------------------------------------------------------------------------------------------
test('a server that ends puts back what its own page asked, never what another server\'s page did', async (t) => {
  const w = world(t); const up = async () => { let at; const before = new Set(process.listeners('SIGTERM')); const ended = serve(w.m, { port: 0, allow: ['network'], played: kernel(w.base), ...madeUp(), guard: () => {}, close: () => {}, print: (x) => { at ??= x.match(/:(\d+)\/#(.+)$/); } }); assert.ok(await until(() => process.listeners('SIGTERM').some((f) => !before.has(f)))); const end = process.listeners('SIGTERM').find((f) => !before.has(f)); return { at, end: () => { end(); return ended; } }; };
  const one = await up(); const two = await up(); const r = await fetch(`http://127.0.0.1:${one.at[1]}/api/action`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${one.at[2]}` }, body: JSON.stringify(set(9000, { apply: true })) }); assert.equal(r.status, 200);
  assert.deepEqual([(await r.json()).held.by, actionsOf(w.m)[0].by], ['page', 'page']); await two.end(); assert.equal(w.file(CABLE), '9000'); assert.notEqual(heldOf(w.ctx), null); await one.end(); assert.equal(w.file(CABLE), '1500');
});

// --- 6. the guard says that it holds --------------------------------------------------------------------------------
test('the real guard signs before anything is written, and ends with the answer', async (t) => {
  const w = world(t); let signed; const ctx = contextOf(w.m, { played: () => { signed = w.journal().find((x) => x.guard); } }); const r = apply(ctx, set(9000));
  t.after(() => { if (signed && alive(signed.pid)) process.kill(signed.pid); });
  assert.equal(r.refused, undefined); assert.equal(signed.guard, r.action); assert.ok(alive(signed.pid)); assert.equal(actionsOf(w.m).length, 1, 'its line is not an action'); apply(ctx, { verb: 'keep', action: r.action }); assert.ok(await until(() => !alive(signed.pid))); assert.equal(w.file(CABLE), '9000');
});

test('a guard whose program is gone, or that never says it holds, is no guard: nothing is written', async (t) => {
  const copy = mkdtempSync(join(tmpdir(), 'sonde-copy-')); t.after(() => rmSync(copy, { recursive: true, force: true })); cpSync(SONDE, copy, { recursive: true }); rmSync(join(copy, 'bin/minute.mjs')); const moved = await import(join(copy, 'src/settings.mjs'));
  for (const broken of [() => {}, () => writeFileSync(join(copy, 'bin/minute.mjs'), 'process.exit(0)')]) { broken(); const w = world(t); assert.match(why(moved.apply(moved.contextOf(w.m), set(9000))), /the process that would put it back does not say that it holds this change, so nothing is done/); assert.equal(w.file(CABLE), '1500'); assert.equal(heldOf(w.ctx), null); }
  const { signed } = await import('../src/hold.mjs'); const w = world(t); const started = Date.now(); assert.throws(() => signed({ root: w.root, action: 'x' }, process.pid, 200), /does not say/); assert.ok(Date.now() - started < 3000, 'one that runs and says nothing is not waited for longer');
});

// --- what the two lots of the second review left to each other ----------------------------------------------
test('a setting that cannot be found at second 60 goes on waiting: it goes back once it is there again, and stops waiting after an hour', (t) => {
  const w = world(t); const { ctx, clock, file } = w; const at = join(w.root, 'sys/class/net/enp0s31f6'); const away = join(w.root, 'sys/class/net/away');
  const r = apply(ctx, set(9000)); renameSync(at, away); clock.at += HOLD; const first = settle(ctx);
  assert.deepEqual([first.later, heldOf(ctx)?.action], [true, r.action], 'an interface that is not there for a moment is not the end of the way back');
  renameSync(away, at); assert.equal(settle(ctx).now, 1500); assert.equal(file(CABLE), '1500'); assert.equal(heldOf(ctx), null);
  const again = apply(ctx, set(9000)); renameSync(at, away); clock.at += HOLD + 3_600_000; const last = settle(ctx);
  assert.deepEqual([last.later, heldOf(ctx), why(last)], [undefined, null, why(last)]); assert.match(why(last), /no setting/); assert.match(actionsOf(ctx.m).find((x) => x.id === again.action).why, /not put back/);
});

test('undo of a setting that is no longer the one that was changed says that another one has its number', (t) => {
  const w = world(t); const { ctx } = w; const r = apply(ctx, radio); assert.equal(why(r), 'accepted'); apply(ctx, { verb: 'keep', action: r.action });
  const noted = actionsOf(ctx.m).find((x) => x.id === r.action).about; w.put(JOURNAL, w.file(JOURNAL).replaceAll(JSON.stringify(noted), JSON.stringify('Another radio (phy9)')));
  assert.match(why(plan(ctx, { verb: 'undo', action: r.action })), /was Another radio \(phy9\), and is .* now: another one has its number/);
});
