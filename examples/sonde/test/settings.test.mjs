import assert from 'node:assert/strict';
import { rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { main } from '../src/cli.mjs';
import { survey } from '../src/domains.mjs';
import { actionsOf } from '../src/journal.mjs';
import { apply, heldOf, plan, settle, told } from '../src/settings.mjs';
import { withFiles, world } from './help.mjs';

const SWAP = 'proc/sys/vm/swappiness'; const CABLE = 'sys/class/net/enp0s31f6/mtu'; const WIFI = 'sys/class/net/wlan0/mtu';
const set = (setting, value, more) => ({ verb: 'set', setting, value, ...more });
const why = (r) => r.refused?.join('; ') ?? 'accepted';

test('plan says what would be written, and writes nothing', (t) => {
  const { ctx, file, journal } = world(t); const p = told(plan(ctx, set('kernel.swappiness', 30)));
  assert.deepEqual([p.writes, p.was, p.value, p.undoable, p.holds, p.lasts, p.command], [[{ file: `/${SWAP}`, text: '30' }], 10, 30, true, null, 'until restart', null]);
  assert.equal(file(SWAP), '10'); assert.deepEqual(journal(), []); assert.equal(JSON.stringify(p).includes('texts'), false);
});

test('apply notes the action first, writes, and reads back; when it cannot be noted, nothing is written', (t) => {
  const { ctx, file, journal } = world(t); let noted; const r = apply({ ...ctx, played: () => { noted = journal(); } }, set('kernel.swappiness', '30'));
  assert.deepEqual([noted.length, noted[0].was, noted[0].now, noted[0].setting, noted[0].end], [1, 10, 30, 'kernel.swappiness', undefined]); assert.deepEqual([r.now, file(SWAP), journal().length, journal()[1].state], [30, '30', 2, 'done']);
  const shut = world(t); writeFileSync(join(shut.root, 'var'), 'a file in the way'); assert.match(why(apply(shut.ctx, set('kernel.swappiness', 30))), /cannot be noted, so nothing is done/); assert.equal(shut.file(SWAP), '10');
});

test('what the kernel really took is what is said', (t) => {
  const { ctx, put } = world(t); const r = apply({ ...ctx, played: () => put(SWAP, '25') }, set('kernel.swappiness', 30)); assert.equal(r.now, 25); assert.equal(actionsOf(ctx.m)[0].now, 25);
  assert.equal(apply(ctx, { verb: 'undo' }).now, 10, 'and the way back starts from there');
  assert.match(why(apply({ ...ctx, played: () => put(SWAP, '10') }, set('kernel.swappiness', 30))), /the kernel refused: it is still 10/); assert.equal(actionsOf(ctx.m).at(-1).state, 'failed');
});

test('a choice for every processor is written to each, a bracketed one is read back, and turbo turned over', (t) => {
  const { ctx, file } = world(t); const at = 'sys/devices/system/cpu/cpufreq'; assert.equal(apply(ctx, set('power.governor', 'performance')).writes.length, 3);
  assert.deepEqual([0, 4, 8].map((n) => file(`${at}/policy${n}/scaling_governor`)), ['performance', 'performance', 'performance']);
  assert.equal(apply(ctx, set('storage.scheduler.nvme0n1', 'bfq')).now, 'bfq'); assert.equal(file('sys/block/nvme0n1/queue/scheduler'), 'none mq-deadline kyber [bfq]');
  assert.equal(apply(ctx, set('power.turbo', false)).now, false); assert.equal(file('sys/devices/system/cpu/intel_pstate/no_turbo'), '1');
  // One that fails halfway leaves none changed.
  const last = world(t); const two = plan(last.ctx, set('power.governor', 'performance')); rmSync(join(last.base, `${at}/policy8/scaling_governor`));
  assert.throws(() => two.act()); assert.equal(last.file(`${at}/policy0/scaling_governor`), 'powersave');
});

test('undo is a new plan: it goes back, once, and never over a newer value', (t) => {
  const { ctx, file, put } = world(t); const a = apply(ctx, set('kernel.swappiness', 30)); const p = plan(ctx, { verb: 'undo' });
  assert.deepEqual([p.verb, p.undoes, p.value, file(SWAP)], ['set', a.action, 10, '30']);
  put(SWAP, '77'); assert.match(why(apply(ctx, { verb: 'undo', action: a.action })), /is 77 now, and not the 30 Sonde left: someone changed it since/); assert.equal(file(SWAP), '77');
  put(SWAP, '30'); const back = apply(ctx, { verb: 'undo', action: a.action }); assert.equal(file(SWAP), '10');
  assert.match(why(plan(ctx, { verb: 'undo', action: a.action })), /undone already/); assert.match(why(plan(ctx, { verb: 'undo', action: back.action })), /itself an undo/);
  assert.match(why(plan(ctx, { verb: 'undo' })), /nothing to undo/); assert.match(why(plan(ctx, { verb: 'undo', action: 'x' })), /no action "x"/);
  // What the journal says was there is written back as it is, but never what has not the form of a value.
  const b = apply(ctx, set('kernel.swappiness', 40)); const text = file('var/lib/sonde/actions.jsonl'); put('var/lib/sonde/actions.jsonl', text.replaceAll('"was":"10"', '"was":"10; x"')); assert.match(why(apply(ctx, { verb: 'undo', action: b.action })), /is not something Sonde can write back/);
});

test('a change of the network waits for an answer: none in 60 seconds, and what was there comes back', (t) => {
  const { ctx, clock, file, journal } = world(t); const r = apply(ctx, set('network.mtu.enp0s31f6', 9000));
  assert.equal(told(r).holds, 60); assert.deepEqual(r.held, { action: r.action, setting: 'network.mtu.enp0s31f6', until: new Date(clock.at + 60_000).toISOString(), by: 'terminal' }); assert.deepEqual(heldOf(ctx), r.held);
  assert.match(why(apply(ctx, set('network.radio.rfkill1', true))), /still waits for "Keep it\?"/); assert.equal(why(plan(ctx, set('kernel.swappiness', 30))), 'accepted');
  clock.at += 59_999; assert.equal(settle(ctx), null); assert.equal(file(CABLE), '9000');
  clock.at += 1; assert.equal(settle(ctx).now, 1500); assert.equal(file(CABLE), '1500'); assert.equal(heldOf(ctx), null); assert.equal(settle(ctx), null);
  const back = journal().find((x) => x.undoes); assert.deepEqual([back.undoes, back.by, back.was, back.now], [r.action, 'clock', 9000, 1500]);
});

test('answered, it stays; and its undo waits for an answer too', (t) => {
  const { ctx, clock, file } = world(t); const r = apply(ctx, set('network.mtu.enp0s31f6', 9000)); assert.match(why(apply(ctx, { verb: 'keep', action: 'another' })), /another change waits/);
  assert.equal(apply(ctx, { verb: 'keep', action: r.action }).now, 9000); clock.at += 100_000; assert.equal(settle(ctx), null); assert.equal(file(CABLE), '9000'); assert.match(why(apply(ctx, { verb: 'keep', action: r.action })), /no change waits/);
  const back = apply(ctx, { verb: 'undo', action: r.action }); assert.equal(back.held.action, back.action); clock.at += 60_000; settle(ctx); assert.equal(file(CABLE), '9000'); assert.equal(actionsOf(ctx.m)[0].undone, false, 'its undo was itself taken back');
});

test('while it waits, going back needs no name; when someone changed it since, it stops waiting and says why', (t) => {
  const { ctx, clock, file, put } = world(t); const asked = set('network.mtu.wlan0', 1400, { knows: 'wlan0' });
  const a = apply(ctx, asked); assert.equal(apply(ctx, { verb: 'undo', action: a.action }).held, null); assert.equal(file(WIFI), '1500');
  const b = apply(ctx, asked); put(WIFI, '1300'); clock.at += 60_000; assert.match(why(settle(ctx)), /someone changed it since/); assert.equal(file(WIFI), '1300'); assert.equal(heldOf(ctx), null); assert.match(actionsOf(ctx.m).find((x) => x.id === b.action).why, /not put back/);
});

test('what is refused, whatever is asked', (t) => {
  const { ctx, root, journal, put } = world(t); const no = (setting, value, more) => why(apply(ctx, set(setting, value, more)));
  for (const id of ['kernel.max_map_count', 'vm.swappiness', 'power.fan', '../swappiness', '__proto__', 'constructor.x', '', undefined, 7, { a: 1 }]) assert.match(no(id, 1), /no setting/, String(id));
  for (const v of [201, -1, '1e1', '10.5', ' 5', '5\n6', 'x', '', null, undefined, {}, [], 'a'.repeat(100), Number.NaN]) assert.match(no('kernel.swappiness', v), /not a whole number|takes one value/, String(v));
  assert.match(no('power.governor', 'userspace'), /not one of performance, powersave/); assert.match(no('kernel.sysrq', 512), /0 to 511/); assert.match(no('kernel.dmesg_restrict', 'maybe'), /neither on nor off/); assert.match(no('kernel.ipv4_forwarding', true), /no setting/); assert.match(no('storage.read_ahead.nvme0n1', 129), /not a multiple of 4/);
  assert.match(no('power.backlight.intel_backlight', 0), /from 1 to 1060/); assert.match(no('power.battery.BAT0.end', 0), /from 1 to 100/); assert.match(no('kernel.swappiness', 10), /already 10/);
  assert.match(no('network.mtu.enp0s31f6', 575), /from 576/); assert.match(no('network.mtu.wlan0', 1279, { knows: 'wlan0' }), /from 1280/);
  assert.match(no('network.radio.rfkill0', false), /carries the way to the network \(wlan0\)/); assert.match(no('network.radio.rfkill0', false, { knows: 'wlan0' }), /asks for no name|carries/);
  const mtu = apply(ctx, set('network.mtu.wlan0', 1400)); assert.deepEqual([mtu.risky, mtu.confirm], [true, 'wlan0']); assert.match(no('network.mtu.wlan0', 1400, { knows: 'eth0' }), /you confirmed "eth0"/);
  put('sys/devices/system/cpu/intel_pstate/no_turbo', '0', 0o444); assert.match(no('power.turbo', false), /lets nobody write it/);
  put('sys/class/power_supply/BAT0/charge_control_start_threshold', '40'); assert.match(no('power.battery.BAT0.end', 40), /above the start, 40/);
  // A file that is a link is not the kernel's own.
  writeFileSync(join(root, 'prey'), '10\n'); rmSync(join(root, SWAP)); symlinkSync(join(root, 'prey'), join(root, SWAP)); assert.match(no('kernel.swappiness', 30), /leads elsewhere, to prey/);
  assert.deepEqual(journal(), [], 'a refusal is not an action');
});

test('a radio nobody can tell from the one in use is taken for it, and another card\'s is not', (t) => {
  const at = 'sys/devices/platform/board/rfkill/rfkill2'; const other = 'sys/devices/pci0000:00/0000:00:1d.0/ieee80211/phy1/rfkill3'; const files = (x) => ({ [`${x}/type`]: 'wlan', [`${x}/name`]: 'any', [`${x}/soft`]: '0', [`${x}/hard`]: '0' });
  const { ctx } = world(t, { change: (l) => { const l2 = withFiles({ ...files(at), ...files(other) })(l); return { ...l2, links: { ...l2.links, 'sys/class/rfkill/rfkill2': at, 'sys/class/rfkill/rfkill3': other } }; } });
  assert.match(why(plan(ctx, set('network.radio.rfkill2', false))), /carries the way/); assert.equal(why(plan(ctx, set('network.radio.rfkill3', false))), 'accepted');
});

test('the largest number the kernel gives comes back as it was', (t) => {
  const { ctx, file } = world(t); assert.equal(survey(ctx).settings['kernel.file_handles'].value, '9223372036854775807'); apply(ctx, set('kernel.file_handles', 100_000)); assert.equal(file('proc/sys/fs/file-max'), '100000');
  apply(ctx, { verb: 'undo' }); assert.equal(file('proc/sys/fs/file-max'), '9223372036854775807');
});

test('the lines of the first Sonde still read, beside the new ones, and a device goes back the same way', (t) => {
  const { ctx, m } = world(t, { past: true }); assert.deepEqual(actionsOf(m).map((a) => [a.verb, a.domain, a.state, a.undone]), [['bind', 'devices', 'done', true], ['unbind', 'devices', 'done', false], ['set', 'storage', 'interrupted', false], ['set', 'kernel', 'done', false]]);
  const r = apply(ctx, { verb: 'bind', bus: 'pci', id: '0000:08:00.0' }); assert.equal(r.now, 'rtsx_pci'); assert.equal(apply(ctx, { verb: 'undo' }).now, null); assert.equal(plan(ctx, { verb: 'undo' }).setting, 'kernel.swappiness');
});

const run = async (root, argv, ask) => { const said = []; const code = await main([...argv, '--root', root], { print: (x) => said.push(x), env: {}, width: 160, ask, guard: () => {} }); return { code, text: said.join('\n') }; };
test('the command line: settings, get, set, undo; without --apply nothing is written', async (t) => {
  const { root, file, there } = world(t);
  assert.match((await run(root, ['settings', 'power'])).text, /power\.governor +powersave/); assert.equal(JSON.parse((await run(root, ['settings', 'power', '--json'])).text)['power.governor'].value, 'powersave');
  assert.match((await run(root, ['get', 'kernel.swappiness'])).text, /^10\n/); assert.equal((await run(root, ['get', 'kernel.nothing'])).code, 1);
  const would = await run(root, ['set', 'kernel.swappiness', '30']); assert.equal(would.code, 0); assert.match(would.text, /Would write "30" in \/proc\/sys\/vm\/swappiness, under \/.*\nNothing was changed/); assert.equal(file(SWAP), '10'); assert.equal(there('var/lib/sonde/actions.jsonl'), false);
  assert.match((await run(root, ['set', 'kernel.swappiness', '30', '--apply'])).text, /It is 30 now, and was 10\. To go back/); assert.equal(file(SWAP), '30');
  assert.match((await run(root, ['actions'])).text, /kernel\.swappiness +10 to 30 +done/);
  assert.equal((await run(root, ['undo', 'zzzz', '--apply'])).code, 1); assert.equal((await run(root, ['undo', '--apply'])).code, 0); assert.equal(file(SWAP), '10');
  assert.match((await run(root, ['set', 'kernel.perf_event_paranoid', '-1', '--i-know', 'kernel.perf_event_paranoid'])).text, /From 2 to -1/); assert.equal((await run(root, ['set', 'kernel.swappiness', '900'])).code, 1);
  for (const wrong of [['set', 'kernel.swappiness'], ['get'], ['settings', 'nothing'], ['scan', '--keep'], ['get', 'x', '--apply'], ['serve', '--allow', 'overview'], ['serve', '--allow', ''], ['scan', '--allow', 'kernel']]) assert.equal((await run(root, wrong)).code, 2, wrong.join(' '));
});
test('the command line asks "Keep it?", and without a yes puts it back', async (t) => {
  const { root, file } = world(t); let waited; const go = (yes) => run(root, ['set', 'network.mtu.enp0s31f6', '9000', '--apply'], async ({ wait }) => { waited = wait; assert.equal(file(CABLE), '9000'); return yes; });
  const no = await go(false); assert.equal(no.code, 1); assert.match(no.text, /what was there is back/); assert.equal(file(CABLE), '1500'); assert.ok(waited > 50_000 && waited <= 60_000);
  const yes = await go(true); assert.equal(yes.code, 0); assert.equal(file(CABLE), '9000');
});

test('what was there comes back exactly, even where Sonde itself would not go; what cannot come back is said before', (t) => {
  const { ctx, put, file } = world(t); put('proc/sys/vm/vfs_cache_pressure', '5000'); assert.equal(plan(ctx, set('kernel.cache_pressure', 100)).undoable, true); apply(ctx, set('kernel.cache_pressure', 100)); assert.equal(apply(ctx, { verb: 'undo' }).now, 5000); assert.match(why(plan(ctx, set('kernel.cache_pressure', 5000))), /already 5000|not a whole number/);
  // An interface that gains IPv6 with its new MTU still gets its old one back.
  const w = world(t); w.put(CABLE, '1000'); apply({ ...w.ctx, played: () => w.put('proc/sys/net/ipv6/conf/enp0s31f6/disable_ipv6', '0') }, set('network.mtu.enp0s31f6', 9000)); assert.match(why(plan(w.ctx, set('network.mtu.enp0s31f6', 1000))), /from 1280/);
  w.clock.at += 60_000; assert.equal(settle(w.ctx).now, 1000); assert.equal(w.file(CABLE), '1000');
  // One that no undo could write is not promised one.
  put('sys/class/power_supply/BAT0/charge_control_start_threshold', '90'); put('sys/class/power_supply/BAT0/charge_control_end_threshold', '80'); const p = plan(ctx, set('power.battery.BAT0.start', 40)); assert.equal(p.undoable, false); assert.match(p.undoWhy, /under the end, 80/);
  apply(ctx, set('power.battery.BAT0.start', 40)); assert.match(why(plan(ctx, { verb: 'undo', action: actionsOf(ctx.m).at(-1).id })), /BAT0: charge again under cannot be undone/); assert.equal(file('sys/class/power_supply/BAT0/charge_control_start_threshold'), '40');
});

test('the limit of open files stays above what is open now, with a margin', (t) => {
  const { ctx, put } = world(t); put('proc/sys/fs/file-nr', '200000\t0\t9223372036854775807', 0o444); const { min } = survey(ctx).settings['kernel.file_handles'].values; assert.ok(min >= 250_000 && min < 300_000, String(min)); assert.match(why(plan(ctx, set('kernel.file_handles', 200_001))), /not a whole number from/);
});

test('each level the way out goes through asks for its name: a bridge, the bond under it, the card under that', (t) => {
  const at = 'sys/devices/virtual/net'; const { ctx } = world(t, { change: (l) => ({ ...withFiles({ ...Object.fromEntries(['br0', 'bond0'].flatMap((n) => [[`${at}/${n}/mtu`, '1500'], [`${at}/${n}/operstate`, 'up']])), [`${at}/br0/lower_bond0/x`]: '', [`${at}/bond0/lower_wlan0/x`]: '', 'proc/net/route': l.files['proc/net/route'].replace('wlan0', 'br0') })(l), links: { ...l.links, 'sys/class/net/br0': `${at}/br0`, 'sys/class/net/bond0': `${at}/bond0` } }) });
  for (const n of ['br0', 'bond0', 'wlan0']) assert.equal(plan(ctx, set(`network.mtu.${n}`, 1400)).confirm, n, n); assert.equal(plan(ctx, set('network.mtu.enp0s31f6', 1400)).confirm, undefined);
});

test('a file is named as the machine names it, and the root is said apart', (t) => {
  const { ctx, base } = world(t); const p = plan(ctx, set('kernel.swappiness', 30)); const x = told(p, base); assert.deepEqual([x.writes[0].file, x.root, x.needs], [`/${SWAP}`, base, null]); assert.equal('root' in told(p), false);
  const d = told(plan(ctx, { verb: 'bind', bus: 'pci', id: '0000:08:00.0' }), base); assert.deepEqual([d.writes[0].file, d.root], ['/sys/bus/pci/drivers/rtsx_pci/bind', base]); assert.equal(JSON.stringify(x.writes).includes(base), false);
});
