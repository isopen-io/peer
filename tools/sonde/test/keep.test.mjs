import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { main } from '../src/cli.mjs';
import { survey } from '../src/domains.mjs';
import { FILES, planKeep, writeKept } from '../src/keep.mjs';
import { JOURNAL } from '../src/journal.mjs';
import { apply, heldOf, plan, settle, told } from '../src/settings.mjs';
import { world } from './help.mjs';

const MTU = 'network.mtu.enp0s31f6'; const CABLE = 'sys/class/net/enp0s31f6/mtu';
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
  apply(ctx, keep('kernel.swappiness', 40)); apply(ctx, keep('kernel.sysrq', 0)); assert.deepEqual(lines(file(SYSCTL)), ['vm.swappiness = 40', 'kernel.sysrq = 0'], 'one line for each key');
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
  const { ctx, clock, there, file, put } = world(t); assert.match(why(plan(ctx, keep('network.radio.rfkill1', true))), /systemd-rfkill/); assert.match(why(plan(ctx, keep('network.mtu.wlan0', 1400, { knows: 'wlan0' }))), /could cut you off/);
  apply(ctx, keep(MTU, 9000)); assert.equal(there(TMPFILES), false); clock.at += 60_000; settle(ctx); assert.deepEqual([there(TMPFILES), file(CABLE)], [false, '1500']);
  const r = apply(ctx, keep(MTU, 9000)); assert.equal(told(apply(ctx, { verb: 'keep', action: r.action })).kept, true); assert.deepEqual(lines(file(TMPFILES)), [`w /${CABLE} - - - - 9000`]);
  apply(ctx, { verb: 'undo', action: r.action }); const undone = apply(ctx, { verb: 'keep', action: heldOf(ctx).action }); assert.equal(undone.refused, undefined); assert.equal(there(TMPFILES), false);
  put('etc/tmpfiles.d/x.conf', `w /${CABLE} - - - - 1500`); const late = told(apply(ctx, { verb: 'keep', action: apply(ctx, keep(MTU, 9000)).action })); assert.deepEqual([late.kept, /x\.conf/.test(late.keptWhy)], [false, true]);
});

test('undoing a kept change without an answer loses nothing: its line only goes with the answer', (t) => {
  const { ctx, clock, there, file } = world(t); const r = apply(ctx, keep(MTU, 9000)); apply(ctx, { verb: 'keep', action: r.action }); const line = file(TMPFILES);
  apply(ctx, { verb: 'undo', action: r.action }); assert.equal(file(CABLE), '1500'); assert.equal(file(TMPFILES), line); clock.at += 60_000; settle(ctx); assert.deepEqual([file(CABLE), file(TMPFILES)], ['9000', line]);
  apply(ctx, { verb: 'undo', action: r.action }); apply(ctx, { verb: 'keep', action: heldOf(ctx).action }); assert.deepEqual([file(CABLE), there(TMPFILES)], ['1500', false]);
});

test('undoing a change that was cut before its end takes its line away too, but never a newer one', (t) => {
  const cut = (w) => w.put(JOURNAL, `${w.file(JOURNAL).split('\n').slice(0, -1).join('\n')}\n`);
  const w = world(t); apply(w.ctx, keep('kernel.swappiness', 30)); cut(w); assert.equal(apply(w.ctx, { verb: 'undo' }).now, 10); assert.equal(w.there(SYSCTL), false);
  const n = world(t); apply(n.ctx, keep('kernel.swappiness', 30)); cut(n); n.put(SYSCTL, n.file(SYSCTL).replace('= 30', '= 45')); apply(n.ctx, { verb: 'undo' }); assert.deepEqual(lines(n.file(SYSCTL)), ['vm.swappiness = 45']);
});

test('what protects less asks for its name, and never lasts, in one step or in two; what protects more asks nothing', (t) => {
  for (const [id, high, low, file] of [['kptr_restrict', 2, 0, 'kptr_restrict'], ['perf_event_paranoid', 2, -1, 'perf_event_paranoid'], ['dmesg_restrict', true, false, 'dmesg_restrict'], ['sysrq', 16, 1, 'sysrq'], ['sysrq', 16, 144, 'sysrq'], ['sysrq', 144, 24, 'sysrq']]) {
    const w = world(t); const { ctx } = w; w.put(`proc/sys/kernel/${file}`, String(Number(high))); const setting = `kernel.${id}`; const asked = { verb: 'set', setting, value: low };
    const no = plan(ctx, asked); assert.deepEqual([no.risky, no.confirm], [true, setting]); assert.match(no.refused[0], /it lowers a protection: /); assert.match(why(plan(ctx, { ...asked, keep: true, knows: setting })), /cannot be kept after a restart: it protects less/);
    assert.equal(why(apply(ctx, { ...asked, knows: setting })), 'accepted'); assert.match(why(plan(ctx, keep(setting, low))), /cannot be kept/, 'nor afterwards'); assert.equal(of(ctx, setting).keepable, false); assert.equal(w.there(SYSCTL), false);
    // Two sums that each allow something the other does not: each way asks.
    if (high === 144) { assert.equal(plan(ctx, { verb: 'undo' }).confirm, setting); continue; }
    const back = plan(ctx, { verb: 'undo' }); assert.deepEqual([back.refused, back.leans], [undefined, []]); apply(ctx, { verb: 'undo' });
  }
  const { ctx } = world(t); assert.equal(why(apply(ctx, keep('kernel.kptr_restrict', 2))), 'accepted'); assert.equal(why(plan(ctx, keep('kernel.sysrq', 0))), 'accepted'); assert.equal(plan(ctx, { verb: 'undo' }).confirm, 'kernel.kptr_restrict', 'an undo that protects less asks too');
});

test('a service that sets a value of memory or of sleep when it starts is named, and "kept" is not said', (t) => {
  const { ctx, put } = world(t); for (const unit of ['tuned', 'tlp']) put(`run/systemd/units/invocation:${unit}.service`, '');
  for (const [id, value, by] of [['kernel.swappiness', 30, 'tuned'], ['kernel.dirty_ratio', 30, 'tuned'], ['kernel.dirty_background_ratio', 5, 'tuned'], ['kernel.cache_pressure', 50, 'tuned'], ['power.sleep', 's2idle', 'tlp']]) { assert.match(why(plan(ctx, keep(id, value))), new RegExp(`${by}\\.service runs and sets it itself`), id); assert.equal(of(ctx, id).keepable, false); }
});

test('a value that went back another way: undo still takes away the line Sonde kept, and says so', async (t) => {
  const w = world(t); const { ctx, file, there, put } = w; const SWAP = 'proc/sys/vm/swappiness'; const run = async (...argv) => { const said = []; const code = await main([...argv, '--root', w.root], { print: (x) => said.push(x), env: {}, width: 160, guard: () => {} }); return { code, text: said.join('\n') }; };
  apply(ctx, keep('kernel.swappiness', 30)); put(SWAP, '10');
  const would = await run('undo'); assert.equal(would.code, 0); assert.match(would.text, /already 10[\s\S]*Would take away "vm\.swappiness = 30" from \/etc\/sysctl\.d\/90-sonde\.conf\nNothing was changed/); assert.equal(there(SYSCTL), true);
  const done = await run('undo', '--apply'); assert.equal(done.code, 0); assert.match(done.text, /Taken away: "vm\.swappiness = 30", from \/etc\/sysctl\.d\/90-sonde\.conf\nIt was already 10: only the line for the next start changed\.$/); assert.deepEqual([there(SYSCTL), file(SWAP)], [false, '10']); assert.match((await run('undo', '--apply')).text, /Nothing to undo/);
  // The line it replaced comes back, and a line that is not the one of this change is left alone.
  apply(ctx, keep('kernel.swappiness', 30)); apply(ctx, keep('kernel.swappiness', 40)); put(SWAP, '30'); const back = await run('undo', '--apply'); assert.match(back.text, /Taken away: "vm\.swappiness = 40"[\s\S]*"vm\.swappiness = 30" is there again/); assert.deepEqual(lines(file(SYSCTL)), ['vm.swappiness = 30']);
  put(SWAP, '10'); put(SYSCTL, '# Written by Sonde\nvm.swappiness = 55\n'); assert.match(why(apply(ctx, { verb: 'undo' })), /already 10, as it was before/); assert.deepEqual(lines(file(SYSCTL)), ['vm.swappiness = 55']);
});
