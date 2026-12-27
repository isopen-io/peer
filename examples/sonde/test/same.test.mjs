// A number the kernel gave (rfkill1, sda, eth0, 1-3) may name another device later: an undo is for the one that was changed.
import assert from 'node:assert/strict';
import { rmSync, symlinkSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';
import { survey } from '../src/domains.mjs';
import { apply, plan } from '../src/settings.mjs';
import { withFiles, world } from './help.mjs';

const why = (r) => r.refused?.join('; ') ?? 'accepted';
const set = (setting, value, more) => ({ verb: 'set', setting, value, ...more });
const PCI = 'sys/devices/pci0000:00'; const CABLE = `${PCI}/0000:00:1f.6/net/enp0s31f6`;
const lead = (w, from, to) => { const at = join(w.root, from); rmSync(at, { force: true }); symlinkSync(relative(dirname(at), join(w.root, to)), at); };
const restart = (w) => w.put('proc/sys/kernel/random/boot_id', 'another');
const kept = (w, asked) => { const r = apply(w.ctx, asked); assert.equal(why(r), 'accepted'); if (r.held) apply(w.ctx, { verb: 'keep', action: r.action }); return r; };
const radio = (type, name) => ({ type, name, soft: '0', hard: '0', state: '1' });
const radioAt = (w, at, files) => Object.entries(files).forEach(([f, text]) => w.put(`${at}/${f}`, text));
// The way out is the cable, so that no radio is refused for carrying it.
const cable = (l) => ({ ...l, files: { ...l.files, 'proc/net/route': l.files['proc/net/route'].replaceAll('wlan0', 'enp0s31f6') } });

test('undo after a restart that numbered the radios the other way writes to neither', (t) => {
  const w = world(t, { change: cable }); kept(w, set('network.radio.rfkill1', true)); restart(w); const [wifi, blue] = [`${PCI}/0000:00:14.3/ieee80211/phy0`, `${PCI}/0000:00:14.0/usb1/1-10/1-10:1.0/bluetooth/hci0`];
  rmSync(join(w.root, wifi, 'rfkill0'), { recursive: true }); rmSync(join(w.root, blue, 'rfkill1'), { recursive: true }); radioAt(w, `${wifi}/rfkill1`, radio('wlan', 'phy0')); radioAt(w, `${blue}/rfkill0`, radio('bluetooth', 'hci0')); lead(w, 'sys/class/rfkill/rfkill1', `${wifi}/rfkill1`); lead(w, 'sys/class/rfkill/rfkill0', `${blue}/rfkill0`);
  assert.equal(survey(w.ctx).settings['network.radio.rfkill1'].name, 'Wi-Fi (phy0)'); assert.match(why(apply(w.ctx, { verb: 'undo' })), /^Wi-Fi \(phy0\) is on now, and not/); assert.deepEqual([w.file(`${wifi}/rfkill1/soft`), w.file(`${blue}/rfkill0/soft`)], ['0', '0']);
});

test('two radios of one kind that swapped are told apart too, and the same one still goes back', (t) => {
  const other = `${PCI}/0000:00:1d.0/ieee80211`; const w = world(t, { change: (l) => { const l2 = withFiles(Object.fromEntries(Object.entries({ ...radio('wlan', 'phy1'), soft: '1' }).map(([f, x]) => [`${other}/phy1/rfkill2/${f}`, x])))(cable(l)); return { ...l2, links: { ...l2.links, 'sys/class/rfkill/rfkill2': `${other}/phy1/rfkill2` } }; } });
  const a = kept(w, set('network.radio.rfkill2', true)); restart(w); assert.equal(plan(w.ctx, { verb: 'undo', action: a.action }).value, false, 'nothing moved');
  radioAt(w, `${PCI}/0000:00:14.3/ieee80211/phy1/rfkill2`, radio('wlan', 'phy1')); lead(w, 'sys/class/rfkill/rfkill2', `${PCI}/0000:00:14.3/ieee80211/phy1/rfkill2`); assert.match(why(plan(w.ctx, { verb: 'undo', action: a.action })), /and not the on Sonde left/);
});

test('where the way to a radio cannot be written down, its kind and its name still tell it', (t) => {
  const board = 'sys/devices/platform/soc@0/mmc1'; const at = `${board}/ieee80211/phy1/rfkill2`; const w = world(t, { change: (l) => { const l2 = withFiles(Object.fromEntries(Object.entries({ ...radio('wlan', 'phy1'), soft: '1' }).map(([f, x]) => [`${at}/${f}`, x])))(cable(l)); return { ...l2, links: { ...l2.links, 'sys/class/rfkill/rfkill2': at, 'sys/class/ieee80211/phy1': `${board}/ieee80211/phy1` } }; } });
  const p = plan(w.ctx, set('network.radio.rfkill2', true)); assert.deepEqual(p.writes, [{ file: '/sys/class/ieee80211/phy1/rfkill2/soft', text: '0' }]); assert.equal(survey(w.ctx).settings['network.radio.rfkill2'].source, '/sys/class/rfkill/rfkill2/soft');
});

test('an interface or a disk whose name went to another one is left alone', (t) => {
  const w = world(t); const cases = [['network.mtu.enp0s31f6', 9000, 'sys/class/net/enp0s31f6', `${PCI}/0000:00:1c.0/net/enp0s31f6`, { mtu: '9000', operstate: 'up' }], ['storage.read_ahead.nvme0n1', 256, 'sys/block/nvme0n1', `${PCI}/0000:00:1d.0/nvme/nvme0/nvme0n1`, { 'queue/read_ahead_kb': '256', size: '1000' }]];
  for (const [setting, value, name, now, files] of cases) { const a = kept(w, set(setting, value)); assert.equal(why(plan(w.ctx, { verb: 'undo', action: a.action })), 'accepted'); radioAt(w, now, files); lead(w, name, now); assert.match(why(plan(w.ctx, { verb: 'undo', action: a.action })), /someone changed it since/, setting); }
  assert.equal(w.file(`${CABLE}/mtu`), '9000');
});

test('a device under the same address is only bound or unbound again when it is still that one', (t) => {
  const w = world(t); const free = { verb: 'unbind', bus: 'usb', id: '1-4:1.0' }; const a = apply(w.ctx, free); assert.equal(a.now, null); assert.equal(why(plan(w.ctx, { verb: 'undo' })), 'accepted');
  const one = `${PCI}/0000:00:14.0/usb1/1-4`; w.put(`${one}/idVendor`, '0781'); w.put(`${one}/product`, 'A disk'); assert.match(why(plan(w.ctx, { verb: 'undo' })), /1-4:1\.0 was 04f2:b7b6, and is 0781:b7b6 now: another device has its name/);
  // The bus itself was numbered another way: the same numbers, somewhere else.
  w.put(`${one}/idVendor`, '04f2'); assert.equal(why(plan(w.ctx, { verb: 'undo' })), 'accepted'); const moved = `${PCI}/0000:00:0d.0/usb1/1-4`; for (const f of ['idVendor', 'idProduct']) w.put(`${moved}/${f}`, w.file(`${one}/${f}`)); w.put(`${moved}/1-4:1.0/bInterfaceClass`, '0e'); lead(w, 'sys/bus/usb/devices/1-4:1.0', `${moved}/1-4:1.0`); assert.match(why(plan(w.ctx, { verb: 'undo' })), /1-4:1\.0 is somewhere else in the machine now: another device has its name/);
  // The lines of before say neither.
  w.put('var/lib/sonde/actions.jsonl', '{"id":"x","verb":"unbind","bus":"usb","device":"1-4:1.0","driver":"uvcvideo"}\n{"end":"x","state":"done"}\n'); assert.equal(why(plan(w.ctx, { verb: 'undo' })), 'accepted');
});
