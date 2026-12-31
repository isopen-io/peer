import assert from 'node:assert/strict';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tree } from '../src/demo.mjs';
import { CHANGED, DOMAINS, survey } from '../src/domains.mjs';
import { machineAt } from '../src/root.mjs';
import { contextOf } from '../src/settings.mjs';
import { world, withFiles, without } from './help.mjs';

const look = (ctx, only) => { const s = survey(ctx, { only }); const facts = Object.fromEntries(s.domains.flatMap((d) => d.groups.flatMap((g) => g.facts)).map((f) => [f.id, f])); return { ...s, facts, wants: s.domains.flatMap((d) => d.attention.map((a) => a.text)).join('\n') }; };

test('every domain is there, has the plan\'s shape, and wants something looked at on the made-up laptop', (t) => {
  const { ctx } = world(t, { past: true }); const { domains, settings } = survey(ctx, { may: (id) => id === 'power' });
  assert.deepEqual(domains.map((d) => d.id), DOMAINS.map((d) => d.id)); assert.ok(CHANGED.every((id) => domains.some((d) => d.id === id)));
  for (const d of domains.filter((x) => x.id !== 'explore')) { // the way into the atlas says nothing by itself
    assert.deepEqual(Object.keys(d), ['id', 'name', 'summary', 'attention', 'may', 'groups']); assert.equal(d.may, d.id === 'power'); assert.ok(d.attention.length > 0, d.id);
    d.attention.forEach((a) => assert.ok(typeof a.text === 'string' && 'setting' in a)); assert.ok(d.groups.length > 0, d.id);
    for (const f of d.groups.flatMap((g) => g.facts)) { assert.deepEqual(Object.keys(f), ['id', 'name', 'value', 'unit', 'kind', 'max', 'state', 'detail']); assert.ok(['text', 'gauge', 'bar', 'state', 'list'].includes(f.kind), f.id); assert.ok([null, 'good', 'warn', 'bad'].includes(f.state), f.id); }
    d.groups.flatMap((g) => g.settings).forEach((id) => assert.equal(settings[id].domain, d.id));
  }
  for (const [id, s] of Object.entries(settings)) { assert.deepEqual(Object.keys(s), ['id', 'domain', 'group', 'name', 'help', 'kind', 'value', 'values', 'boot', 'writable', 'why', 'lasts', 'keepable', 'risk', 'holds', 'runs', 'source']); assert.equal(s.id, id); assert.ok(s.source.startsWith('/')); }
  assert.deepEqual([...new Set(Object.values(settings).map((s) => s.kind))].sort(), ['choice', 'number', 'toggle']);
});

test('kernel: only the named parameters can be set, every other one is shown, and a secret never is', (t) => {
  const { ctx, put } = world(t); put('proc/sys/kernel/only_root', 'hidden', 0o600);
  const { settings, facts } = look(ctx, 'kernel');
  assert.deepEqual(Object.keys(settings).map((x) => x.slice(7)).sort(), ['cache_pressure', 'congestion_control', 'dirty_background_ratio', 'dirty_ratio', 'dmesg_restrict', 'file_handles', 'inotify_instances', 'inotify_watches', 'kptr_restrict', 'perf_event_paranoid', 'queue_discipline', 'swappiness', 'sysrq']);
  assert.deepEqual([facts.ipv4_forwarding.value, facts.ipv6_forwarding.value], ['off', 'off']); assert.match(facts.ipv4_forwarding.detail, /Shown only: the kernel does not give back/);
  assert.equal(facts['parameter.vm/max_map_count'].value, '1048576'); assert.equal(facts['parameter.vm/swappiness'].name, 'vm.swappiness'); assert.deepEqual(facts['module.i915'].value, ['enable_psr = -1']);
  for (const hidden of ['net/ipv6/conf/wlan0/stable_secret', 'net/ipv4/tcp_fastopen_key', 'kernel/only_root']) assert.equal(facts[`parameter.${hidden}`], undefined, hidden);
  // Even when the kernel would let anyone read them.
  put('proc/sys/net/ipv6/conf/wlan0/stable_secret', 'x', 0o644); assert.equal(look(ctx, 'kernel').facts['parameter.net/ipv6/conf/wlan0/stable_secret'], undefined);
  assert.equal(facts.taint.value, 'a module from outside the kernel'); assert.match(facts.command_line.value, /quiet splash/);
  assert.deepEqual(settings['kernel.congestion_control'].values, ['reno', 'cubic', 'bbr']); assert.deepEqual(settings['kernel.queue_discipline'].values, ['fq_codel', 'fq', 'pfifo_fast'], 'one that would load a module is not offered');
  put('proc/sys/vm/dirty_bytes', '1000'); assert.match(look(ctx, 'kernel').settings['kernel.dirty_ratio'].why, /dirty_bytes is used in its place/);
});

test('power: one governor for all processors, the bracketed sleep, thresholds, and never a fan or a trip point', (t) => {
  const { ctx, put } = world(t); const { settings, facts, wants } = look(ctx, 'power');
  assert.deepEqual([settings['power.governor'].value, settings['power.governor'].values, settings['power.sleep'].value, settings['power.sleep'].values, settings['power.turbo'].value], ['powersave', ['performance', 'powersave'], 'deep', ['s2idle', 'deep'], true]);
  assert.equal(settings['power.backlight.intel_backlight'].values.min, 1); assert.equal(facts['fan.hwmon4.1'].value, 3180); assert.equal(facts['battery.BAT0.health'].value, 76);
  assert.match(wants, /stopping at 80 %/); assert.match(wants, /nouveau is at 94 °C/);
  assert.ok(Object.values(settings).every((s) => !/pwm|fan|thermal|power\/state/.test(s.source)));
  put('sys/devices/system/cpu/cpufreq/policy4/scaling_governor', 'performance'); assert.equal(look(ctx, 'power').settings['power.governor'].value, null, 'the processors do not agree');
});

test('storage: how full, the partitions, the scheduler; what is read-only is not "full"', (t) => {
  const { ctx } = world(t); const { settings, facts, wants } = look(ctx, 'storage');
  assert.deepEqual([facts['mount./home'].value, facts['mount./home'].state, facts['mount./'].state], [94, 'warn', 'good']); assert.match(wants, /\/home is 94 % full: 49\.0 GB left/);
  assert.deepEqual(facts['disk.nvme0n1.parts'].value.length, 3); assert.deepEqual([settings['storage.scheduler.nvme0n1'].value, settings['storage.read_ahead.nvme0n1'].value], ['none', 128]);
  const one = world(t, { change: withFiles({ 'proc/self/mountinfo': '1 0 259:3 / /home ro - ext4 /dev/nvme0n1p3 ro' }) }); assert.doesNotMatch(look(one.ctx, 'storage').wants, /full/);
});

test('network: the way out, addresses, the MTU\'s range, and the radios', (t) => {
  const { ctx } = world(t); const { settings, facts, wants } = look(ctx, 'network');
  assert.equal(facts.route.value, '10.0.0.1 through wlan0'); assert.deepEqual(facts.servers.value, ['10.0.0.1', '2606:4700:4700::1111']); assert.deepEqual(facts['interface.wlan0.addresses'].value[0], '10.0.0.42/24');
  assert.deepEqual([settings['network.mtu.wlan0'].values.min, settings['network.mtu.wlan0'].risk, settings['network.mtu.enp0s31f6'].values.min, settings['network.mtu.enp0s31f6'].values.max, settings['network.mtu.enp0s31f6'].risk], [1280, 'careful', 576, 9000, null]);
  assert.deepEqual([settings['network.radio.rfkill0'].value, settings['network.radio.rfkill1'].value], [true, false]); assert.ok(Object.values(settings).every((s) => s.holds)); assert.match(wants, /enp0s31f6 counted 1284 errors/);
  const locked = world(t, { change: withFiles({ 'sys/devices/pci0000:00/0000:00:14.3/ieee80211/phy0/rfkill0/hard': '1' }) }); assert.match(look(locked.ctx, 'network').settings['network.radio.rfkill0'].why, /a switch or a key/);
});

test('identity only reads; the overview puts every domain\'s wants in one list, and history tells what was done', (t) => {
  const { ctx } = world(t, { past: true }); const id = look(ctx, 'identity');
  assert.deepEqual([id.facts.zone.value, id.facts.secure_boot.value, id.facts.system.value, Object.keys(id.settings).length], ['Europe/Paris', 'off', 'Example Linux 42', 0]);
  const all = survey(ctx); const first = all.domains[0]; assert.equal(first.id, 'overview');
  assert.equal(first.attention.length, all.domains.slice(1).reduce((n, d) => n + d.attention.length, 0)); assert.equal(first.attention[0].domain, 'power');
  assert.ok(['memory', 'load', 'heat'].every((x) => first.groups.find((g) => g.id === 'live').facts.some((f) => f.id === x)));
  const done = look(ctx, 'history'); assert.match(done.wants, /stopped before the end of a change/); assert.equal(done.domains[0].groups[0].facts[0].name, 'Swappiness: 60 to 10'); assert.equal(done.domains[0].groups[0].facts[0].detail.endsWith('from the page'), true);
});

test('a value is measured against the one of startup, and a new startup forgets it', (t) => {
  const { ctx, put } = world(t, { past: true }); const s = look(ctx, 'kernel');
  assert.deepEqual([s.settings['kernel.swappiness'].value, s.settings['kernel.swappiness'].boot], [10, 60]); assert.match(s.wants, /Swappiness is 10, and was 60 at startup/);
  put('proc/sys/kernel/random/boot_id', 'another'); const next = look({ ...ctx, first: new Map() }, 'kernel'); assert.equal(next.settings['kernel.swappiness'].boot, 10); assert.doesNotMatch(next.wants, /at startup/);
});

test('a machine that has nothing of this still answers, and one domain that fails leaves the others', (t) => {
  const root = tree({}); t.after(() => rmSync(root, { recursive: true, force: true })); mkdirSync(join(root, 'sys/bus'), { recursive: true });
  const s = survey(contextOf(machineAt(root))); assert.equal(s.domains.length, DOMAINS.length); assert.deepEqual(s.settings, {}); assert.deepEqual(s.services, []);
  const { ctx } = world(t, { change: without('proc/cpuinfo') }); const broken = survey({ ...ctx, room: () => { throw new Error('no answer'); } });
  assert.match(broken.domains.find((d) => d.id === 'storage').attention[0].text, /cannot be read: no answer/); assert.ok(broken.settings['kernel.swappiness']);
});

test('a made-up machine has nothing to explore, and does not show the way in', (t) => { const { ctx } = world(t); const ids = (more) => survey({ ...ctx, ...more }).domains.map((d) => d.id); assert.ok(ids({}).includes('explore')); assert.ok(!ids({ demo: true }).includes('explore')); });
