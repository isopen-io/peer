import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { survey } from '../src/domains.mjs';
import { FILES, planKeep, writeKept } from '../src/keep.mjs';
import { apply, heldOf, plan, settle, told } from '../src/settings.mjs';
import { world } from './help.mjs';

const [SYSCTL, TMPFILES] = [FILES.sysctl, FILES.tmpfiles];
const keep = (setting, value, more) => ({ verb: 'set', setting, value, keep: true, ...more });
const why = (r) => r.refused?.join('; ') ?? 'accepted';
const lines = (text) => text.split('\n').slice(1);
const of = (ctx, id) => survey(ctx).settings[id];

test('a kernel parameter and a value of /sys are each kept by one line of a file that is Sonde\'s', (t) => {
  const { ctx, file, there, root } = world(t); const p = told(plan(ctx, keep('kernel.swappiness', 30)));
  assert.deepEqual([p.keep, p.lasts, there(SYSCTL)], [{ asked: true, can: true, why: null, file: `/${SYSCTL}`, lines: ['vm.swappiness = 30'], others: [] }, 'kept', false]);
  const r = told(apply(ctx, keep('kernel.swappiness', 30))); assert.equal(r.kept, true); assert.match(file(SYSCTL), /^# Written by Sonde/); assert.deepEqual(lines(file(SYSCTL)), ['vm.swappiness = 30']); assert.equal(of(ctx, 'kernel.swappiness').lasts, 'kept');
  apply(ctx, keep('power.governor', 'performance')); assert.deepEqual(lines(file(TMPFILES)), [0, 4, 8].map((n) => `w /sys/devices/system/cpu/cpufreq/policy${n}/scaling_governor - - - - performance`));
  apply(ctx, keep('kernel.swappiness', 40)); apply(ctx, keep('kernel.sysrq', 1)); assert.deepEqual(lines(file(SYSCTL)), ['vm.swappiness = 40', 'kernel.sysrq = 1'], 'one line for each key');
  assert.deepEqual(readdirSync(join(root, 'etc/sysctl.d')), ['90-sonde.conf'], 'nothing is left beside it');
});

test('undoing a change takes its line away in the same action, or puts back the one that was there', (t) => {
  const { ctx, file, there, journal } = world(t); apply(ctx, keep('kernel.swappiness', 30)); apply(ctx, keep('kernel.swappiness', 40)); const before = journal().filter((x) => x.verb).length;
  apply(ctx, { verb: 'undo' }); assert.deepEqual([file('proc/sys/vm/swappiness'), lines(file(SYSCTL))], ['30', ['vm.swappiness = 30']]); assert.equal(journal().filter((x) => x.verb).length, before + 1);
  apply(ctx, { verb: 'undo' }); assert.deepEqual([file('proc/sys/vm/swappiness'), there(SYSCTL)], ['10', false]);
  // Keeping what is already there is an action too, noted and undone.
  assert.equal(apply(ctx, keep('kernel.swappiness', 10)).writes.length, 0); assert.deepEqual(lines(file(SYSCTL)), ['vm.swappiness = 10']); apply(ctx, { verb: 'undo' }); assert.deepEqual([there(SYSCTL), file('proc/sys/vm/swappiness')], [false, '10']);
});

test('nothing chosen can add a line, whatever way it comes', (t) => {
  const { ctx, m, there, put } = world(t); const how = { sysctl: 'vm.swappiness' };
  for (const bad of ['1\nkernel.core_pattern = |/bin/x', '1 2', '', 'a'.repeat(65), '%h', '$(id)', '1#', 'é']) { assert.match(planKeep(m, how, [bad]).why, /has not the form/, bad); assert.throws(() => writeKept(m, how, [bad])); }
  for (const bad of ['sys/x y/z', 'sys/../etc/passwd', 'sys/a\nw', 'sys/%b', 'sys//x']) assert.match(planKeep(m, { tmpfiles: [bad] }, ['1']).why, /its name has not the form/, bad);
  put('sys/devices/system/cpu/cpufreq/policy0/scaling_available_governors', 'performance evil;x'); ['policy4', 'policy8'].forEach((p) => put(`sys/devices/system/cpu/cpufreq/${p}/scaling_available_governors`, 'performance evil;x'));
  assert.match(why(apply(ctx, keep('power.governor', 'evil;x'))), /cannot be kept after a restart: this value has not the form/); assert.equal(there(TMPFILES), false);
});

test('a file that is a link, that is somebody else\'s, or a folder that is not there: refused, and the value is not written either', (t) => {
  const link = world(t); writeFileSync(join(link.root, 'prey'), '# Written by Sonde\n'); symlinkSync(join(link.root, 'prey'), join(link.root, SYSCTL));
  assert.match(why(apply(link.ctx, keep('kernel.swappiness', 30))), /is a link/); assert.equal(link.file('prey'), '# Written by Sonde'); assert.equal(link.file('proc/sys/vm/swappiness'), '10'); assert.deepEqual(link.journal(), []);
  const other = world(t); other.put(SYSCTL, 'vm.swappiness = 1\n'); assert.match(why(apply(other.ctx, keep('kernel.swappiness', 30))), /is not Sonde's/); assert.equal(other.file(SYSCTL), 'vm.swappiness = 1');
  const bare = world(t); rmSync(join(bare.root, 'etc/sysctl.d'), { recursive: true }); assert.match(told(plan(bare.ctx, { verb: 'set', setting: 'kernel.swappiness', value: 30 })).keep.why, /sysctl\.d is not there/); assert.equal(of(bare.ctx, 'kernel.swappiness').keepable, false);
  const moved = world(t); rmSync(join(moved.root, 'etc/tmpfiles.d'), { recursive: true }); mkdirSync(join(moved.root, 'away')); symlinkSync(join(moved.root, 'away'), join(moved.root, 'etc/tmpfiles.d')); assert.match(why(plan(moved.ctx, keep('power.sleep', 's2idle'))), /leads elsewhere/);
});

test('a later file that sets the same key is named, and "kept" is not said', (t) => {
  const { ctx, put, file } = world(t); put('usr/lib/sysctl.d/99-late.conf', '# x\n-vm/swappiness = 5\n'); put('etc/sysctl.d/10-early.conf', 'vm.swappiness = 1\n'); put('etc/sysctl.d/99-comment.conf', '# vm.swappiness = 5\n');
  const r = told(apply(ctx, keep('kernel.swappiness', 30))); assert.deepEqual(r.keep.others, ['/usr/lib/sysctl.d/99-late.conf']); assert.equal(r.kept, false); assert.match(r.keptWhy, /99-late\.conf has the last word/); assert.equal(file('proc/sys/vm/swappiness'), '30');
  assert.equal(of(ctx, 'kernel.swappiness').lasts, 'until restart'); assert.match(survey(ctx).domains.find((d) => d.id === 'kernel').attention.map((a) => a.text).join(), /Sonde keeps 30, but \/usr\/lib\/sysctl\.d\/99-late\.conf/);
  // A file of the same name in /etc stands for it; the old single file and a pattern count too.
  put('etc/sysctl.d/99-late.conf', ''); assert.equal(of(ctx, 'kernel.swappiness').lasts, 'kept'); put('etc/sysctl.conf', 'vm.swappiness=3'); assert.equal(of(ctx, 'kernel.swappiness').lasts, 'until restart'); put('etc/sysctl.conf', ''); put('run/sysctl.d/95.conf', 'vm.*pp* = 3'); assert.equal(of(ctx, 'kernel.swappiness').lasts, 'until restart');
  put('usr/lib/tmpfiles.d/a.conf', 'w /sys/power/mem_sleep - - - - deep'); assert.deepEqual(told(plan(ctx, keep('power.sleep', 's2idle'))).keep.others, ['/usr/lib/tmpfiles.d/a.conf']);
  put('usr/lib/udev/rules.d/60-disk.rules', 'ACTION=="add", ATTR{queue/scheduler}="bfq"'); assert.deepEqual(told(plan(ctx, keep('storage.scheduler.nvme0n1', 'bfq'))).keep.others, ['/usr/lib/udev/rules.d/60-disk.rules']);
});

test('where a running service sets the value itself, keeping is absent and names it', (t) => {
  const { ctx, put, root } = world(t); assert.equal(of(ctx, 'power.governor').keepable, true);
  put('run/systemd/units/invocation:power-profiles-daemon.service', ''); assert.equal(of(ctx, 'power.governor').keepable, false); assert.match(why(plan(ctx, keep('power.governor', 'performance'))), /power-profiles-daemon\.service runs and sets it itself/); assert.equal(why(plan(ctx, { ...keep('power.governor', 'performance'), keep: false })), 'accepted');
  mkdirSync(join(root, 'sys/fs/cgroup/system.slice/NetworkManager.service'), { recursive: true }); assert.match(told(plan(ctx, { verb: 'set', setting: 'network.mtu.enp0s31f6', value: 1400 })).keep.why, /NetworkManager/);
});

test('one that can cut a person off is never kept, and one that waits is kept only once it is answered', (t) => {
  const { ctx, clock, there, file, put } = world(t); assert.match(why(plan(ctx, keep('kernel.ipv6_forwarding', true))), /could cut you off again/); assert.match(why(plan(ctx, keep('network.radio.rfkill1', true))), /systemd-rfkill/); assert.match(why(plan(ctx, keep('network.mtu.wlan0', 1400, { knows: 'wlan0' }))), /could cut you off/);
  apply(ctx, keep('kernel.ipv4_forwarding', true)); assert.equal(there(SYSCTL), false); clock.at += 60_000; settle(ctx); assert.deepEqual([there(SYSCTL), file('proc/sys/net/ipv4/ip_forward')], [false, '0']);
  const r = apply(ctx, keep('kernel.ipv4_forwarding', true)); assert.equal(told(apply(ctx, { verb: 'keep', action: r.action })).kept, true); assert.deepEqual(lines(file(SYSCTL)), ['net.ipv4.ip_forward = 1']);
  apply(ctx, { verb: 'undo', action: r.action }); assert.equal(there(SYSCTL), false); const undone = apply(ctx, { verb: 'keep', action: heldOf(ctx).action }); assert.equal(undone.refused, undefined);
  put('etc/sysctl.d/99-x.conf', 'net.ipv4.ip_forward = 0'); const late = told(apply(ctx, { verb: 'keep', action: apply(ctx, keep('kernel.ipv4_forwarding', true)).action })); assert.deepEqual([late.kept, /99-x\.conf/.test(late.keptWhy)], [false, true]);
});
