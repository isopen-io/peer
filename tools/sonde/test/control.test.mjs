import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { main } from '../src/cli.mjs';
import { actionsOf, apply, JOURNAL, lastAction, plan, reverse } from '../src/control.mjs';
import { kernel, laptop, tree } from '../src/demo.mjs';
import { machineAt } from '../src/root.mjs';

const [DISK, READER, GPU, WIFI, SCREEN] = ['0000:04:00.0', '0000:08:00.0', '0000:01:00.0', '0000:00:14.3', '0000:00:02.0'];
const world = (t, change = (x) => x) => {
  const root = tree(change(laptop())); t.after(() => rmSync(root, { recursive: true, force: true }));
  const m = machineAt(root);
  return { root, m, file: (driver, verb, bus = 'pci') => readFileSync(join(root, `sys/bus/${bus}/drivers/${driver}/${verb}`), 'utf8'), driver: (id, bus = 'pci') => m.linked(`sys/bus/${bus}/devices/${id}/driver`), played: kernel(m.base) };
};
const pci = (verb, id, more) => ({ verb, bus: 'pci', id, ...more });
const without = (...keys) => (l) => ({ ...l, files: Object.fromEntries(Object.entries(l.files).filter(([k]) => !keys.includes(k))) });
const withFiles = (files) => (l) => ({ ...l, files: { ...l.files, ...files } });

test('it says what it would write, and writes nothing until told', async (t) => {
  const { m, root, file, driver } = world(t);
  assert.deepEqual(plan(m, pci('bind', READER)).write, { file: '/sys/bus/pci/drivers/rtsx_pci/bind', text: READER });
  const said = []; const run = (...a) => main([...a, '--root', root], { print: (x) => said.push(x), env: {} });
  assert.equal(await run('unbind', 'pci', GPU), 0); assert.match(said.join('\n'), /Would write "0000:01:00\.0" in \/sys\/bus\/pci\/drivers\/nouveau\/unbind, under \/.*\nNothing was changed/);
  assert.equal(file('nouveau', 'unbind'), ''); assert.equal(existsSync(join(root, JOURNAL)), false);
  assert.equal(await run('unbind', 'pci', GPU, '--apply'), 0); assert.equal(file('nouveau', 'unbind'), GPU); assert.equal(driver(GPU), 'nouveau', 'these files have no kernel behind them');
});

test('the disk of the system, the way to the network and the display are kept, with every bridge on the way', (t) => {
  const { m, file } = world(t);
  for (const [id, why] of [[DISK, /the disk of the system/], ['0000:00:06.0', /lets nobody/], [WIFI, /the way to the network \(wlan0\)/], [SCREEN, /the display/]]) assert.match(plan(m, pci('unbind', id)).refused.join(), why, id);
  assert.match(plan(m, pci('unbind', DISK, { knows: WIFI })).refused[0], /you confirmed "0000:00:14\.3", and the device is 0000:04:00\.0/);
  assert.equal(apply(m, pci('unbind', DISK)).risky, true); assert.equal(file('nvme', 'unbind'), '');
  assert.equal(apply(m, pci('unbind', DISK, { knows: DISK })).refused, undefined); assert.equal(file('nvme', 'unbind'), DISK);
});

test('a system on LUKS and LVM, a swap, and a second drive are followed to their devices', (t) => {
  const nvme = 'sys/devices/pci0000:00/0000:00:06.0/0000:04:00.0/nvme/nvme0/nvme0n1';
  const { m } = world(t, (l) => ({ ...withFiles({ 'proc/self/mountinfo': '29 1 254:1 / / rw - ext4 /dev/mapper/vg-root rw' })(l), links: { ...l.links, 'sys/dev/block/254:1': 'sys/devices/virtual/block/dm-1', 'sys/devices/virtual/block/dm-1/slaves/dm-0': 'sys/devices/virtual/block/dm-0', 'sys/devices/virtual/block/dm-0/slaves/nvme0n1p2': `${nvme}/nvme0n1p2` } }));
  assert.match(plan(m, pci('unbind', DISK)).refused[0], /the disk of the system/); assert.equal(plan(m, pci('unbind', GPU)).refused, undefined);
  const usb = 'sys/devices/pci0000:00/0000:00:14.0/usb1/1-4/1-4:1.0/host0/block/sda';
  const swap = world(t, (l) => ({ ...withFiles({ 'proc/swaps': 'Filename Type\n/dev/sda1 partition 1 0 -2', [`${usb}/sda1/partition`]: '1' })(l), links: { ...l.links, 'sys/class/block/sda1': `${usb}/sda1` } }));
  assert.match(plan(swap.m, { verb: 'unbind', bus: 'usb', id: '1-4:1.0' }).refused[0], /swap/); assert.match(plan(swap.m, pci('unbind', '0000:00:14.0')).refused[0], /swap/);
});

test('an NVMe drive seen through several paths leads to its controllers', (t) => {
  const many = 'sys/devices/virtual/nvme-subsystem/nvme-subsys0';
  const { m } = world(t, (l) => ({ ...l, links: { ...l.links, 'sys/dev/block/259:2': `${many}/nvme0n1/nvme0n1p2`, [`${many}/nvme0`]: 'sys/devices/pci0000:00/0000:00:06.0/0000:04:00.0/nvme/nvme0' }, files: { ...l.files, [`${many}/nvme0n1/nvme0n1p2/partition`]: '2' } }));
  assert.match(plan(m, pci('unbind', DISK)).refused[0], /the disk of the system/);
});

test('when it cannot tell which disk holds the system, no storage may go', (t) => {
  for (const change of [without('proc/self/mountinfo'), withFiles({ 'proc/self/mountinfo': '29 1 0:40 / / rw - overlay overlay rw' }), withFiles({ 'proc/self/mountinfo': '29 1 0:40 / / rw - zfs rpool/root rw' })]) {
    assert.match(plan(world(t, change).m, pci('unbind', DISK)).refused[0], /cannot tell which disk/);
  }
});

test('one mount that leads to no device is enough to keep every storage, and what has no disk is not one', (t) => {
  const root = '29 1 259:2 / / rw - ext4 /dev/nvme0n1p2 rw'; const usb = 'sys/devices/pci0000:00/0000:00:14.0/usb1/1-4/1-4:1.0/host0/block/sda';
  const seen = (more, links = {}, files = {}) => plan(world(t, (l) => ({ ...withFiles({ 'proc/self/mountinfo': `${root}\n${more}`, ...files })({ ...l, links: { ...l.links, 'sys/class/block/sda': usb, ...links } }) })).m, pci('unbind', '0000:00:14.0')).refused?.join() ?? 'accepted';
  for (const mount of ['40 29 0:50 / /tank rw - zfs tank rw', '40 29 0:51 / /b rw - bcachefs /dev/sda:/dev/sdb rw', '40 29 0:52 / /v rw - btrfs /dev/gone rw', '40 29 9:9 / /x rw - ext4 /dev/gone rw', '40 29 0:53 / /n rw - newfs any rw']) assert.match(seen(mount), /cannot tell which disk/, mount);
  const volume = { 'sys/class/block/sdb': `${usb}2`, 'sys/fs/btrfs/u/devices/sda': usb };
  assert.match(seen('40 29 0:52 / /v rw - btrfs /dev/sda rw', { 'sys/class/block/sdb': `${usb}2` }), /cannot tell which disk/); assert.doesNotMatch(seen('40 29 0:52 / /v rw - btrfs /dev/sda rw', volume), /cannot tell/);
  // A mapped device whose disks are not told, and a pool with a part that is missing.
  assert.match(seen('40 29 254:3 / /m rw - xfs /dev/mapper/m rw', { 'sys/dev/block/254:3': 'sys/devices/virtual/block/dm-3' }), /cannot tell which disk/);
  assert.match(seen('', {}, { 'proc/swaps': 'Filename Type\n/dev/gone partition 1 0 -2' }), /cannot tell which disk/);
  assert.equal(seen('30 29 0:5 / /proc rw - proc proc rw\n31 29 0:60 / /home rw - nfs4 nas:/home rw\n32 29 0:61 / /run rw,nosuid shared:3 - tmpfs tmpfs rw\n33 29 7:1 / /snap rw - squashfs /dev/loop1 ro\n34 29 0:62 / /k rw - fuse.sshfs a:/ rw', { 'sys/dev/block/7:1': 'sys/devices/virtual/block/loop1' }), 'accepted');
});

test('without a default route, or through a tunnel, every network in use is kept', (t) => {
  assert.match(plan(world(t, without('proc/net/route')).m, pci('unbind', WIFI)).refused[0], /a network in use \(wlan0\)/);
  const { m } = world(t, (l) => { const l2 = withFiles({ 'proc/net/route': 'Iface\ntun0 00000000 0 1 0 0 0 00000000 0 0 0' })(l); return { ...l2, links: { ...l2.links, 'sys/class/net/tun0': 'sys/devices/virtual/net/tun0' } }; });
  assert.match(plan(m, pci('unbind', WIFI)).refused[0], /a network in use/);
  const bridge = world(t, (l) => { const l2 = withFiles({ 'proc/net/route': 'Iface\nbr0 00000000 0 1 0 0 0 00000000 0 0 0' })(l); return { ...l2, links: { ...l2.links, 'sys/class/net/br0': 'sys/devices/virtual/net/br0', 'sys/devices/virtual/net/br0/lower_wlan0': l2.links['sys/class/net/wlan0'] } }; });
  assert.match(plan(bridge.m, pci('unbind', WIFI)).refused[0], /the way to the network/);
});

test('a name that is not one, a device or a driver that is not there, are refused before any path is made', (t) => {
  const { m } = world(t); const why = (asked) => plan(m, asked).refused?.[0] ?? 'accepted';
  for (const id of ['../../../../etc', '0000:08:00.0/../0000:01:00.0', '0000:08:00.0\n', '0000:08:00.8', '', undefined, 7, '__proto__']) assert.match(why(pci('unbind', id)), /is not the name of a pci device/, String(id));
  for (const id of ['../x', 'a/../b', '..', '.hidden', 'a..b', '-x']) assert.match(why({ verb: 'unbind', bus: 'platform', id }), /is not the name/, id);
  assert.match(why({ verb: 'unbind', bus: '../pci', id: READER }), /is not one of pci/); assert.match(why({ verb: 'unbind', bus: '__proto__', id: READER }), /is not one of/);
  assert.match(why({ verb: 'remove', bus: 'pci', id: READER }), /neither bind nor unbind/); assert.match(why(pci('unbind', '0000:09:00.0')), /no device/);
  assert.match(why(pci('bind', READER, { driver: '../nvme' })), /no driver "\.\.\/nvme"/); assert.match(why(pci('unbind', GPU, { driver: 'nvidia' })), /nouveau holds it, not nvidia/);
  assert.match(why(pci('bind', GPU)), /already holds it/); assert.match(why(pci('unbind', READER)), /no driver holds it/);
  assert.match(why({ verb: 'bind', bus: 'usb', id: '1-7:1.0' }), /no driver here says/);
});

test('a bind file that leads elsewhere is not written to', (t) => {
  const { m, root } = world(t); const at = join(root, 'sys/bus/pci/drivers/rtsx_pci/bind'); const prey = join(root, 'prey'); writeFileSync(prey, '');
  rmSync(at); symlinkSync(prey, at);
  assert.match(apply(m, pci('bind', READER)).refused[0], /leads elsewhere, to prey/); assert.equal(readFileSync(prey, 'utf8'), '');
});

test('an action is noted before it is done; when it cannot be, nothing is done', (t) => {
  const { m, root, file } = world(t); mkdirSync(join(root, 'var/lib'), { recursive: true }); writeFileSync(join(root, 'var/lib/sonde'), 'a file in the way');
  assert.match(apply(m, pci('bind', READER)).refused[0], /cannot be noted, so nothing is done/); assert.equal(file('rtsx_pci', 'bind'), '');
});

test('undo plays the last action backwards, once', (t) => {
  const { m, driver, played, root } = world(t); const undo = () => { const b = reverse(m); return b && apply(m, b.asked, { undoes: b.undoes, played }); };
  apply(m, pci('bind', READER), { played }); apply(m, pci('unbind', GPU), { played });
  assert.deepEqual([driver(READER), driver(GPU)], ['rtsx_pci', null]); assert.equal(lastAction(m).device, GPU);
  assert.equal(undo().now, 'nouveau'); assert.deepEqual([driver(READER), driver(GPU)], ['rtsx_pci', 'nouveau']);
  assert.equal(undo().now, null); assert.equal(driver(READER), null); assert.equal(undo(), null);
  assert.deepEqual(actionsOf(m).map((a) => [a.verb, a.state, a.undone]), [['bind', 'done', true], ['unbind', 'done', true], ['bind', 'done', false], ['unbind', 'done', false]]);
  // A line cut by a power failure, and an action whose end was never written.
  writeFileSync(join(root, JOURNAL), `{"id":"x","verb":"bind","bus":"pci","device":"${READER}","driver":"rtsx_pci","at":"2026-01-01T00:00:00Z"}\n{"id":`);
  assert.equal(actionsOf(m)[0].state, 'interrupted');
});

test('what the kernel refuses is said, noted, and not undone', (t) => {
  const { m } = world(t); const r = apply(m, pci('bind', READER), { played: () => { throw Object.assign(new Error('x'), { code: 'ENODEV' }); } });
  assert.match(r.refused[0], /the kernel refused: the driver does not take this device/); assert.equal(actionsOf(m)[0].state, 'failed'); assert.equal(reverse(m), null);
});

// A keyboard has every key of the first row up to S: this is what the kernel shows of one.
const KEYS = '1000000000007 ff9f207ac14057ff febeffdfffefffff fffffffffffffffe'; const HUB = 'sys/devices/pci0000:00/0000:00:14.0/usb1';
const typed = (...at) => (l) => ({ ...withFiles(Object.fromEntries(at.flatMap(([path, keys, bus = '0003']) => [[`${path}/capabilities/key`, keys], [`${path}/id/bustype`, bus]])))(l), links: { ...l.links, ...Object.fromEntries(at.map(([path], i) => [`sys/class/input/input${i + 3}`, path])) } });
const usb = (id) => ({ verb: 'unbind', bus: 'usb', id });

test('a keyboard, and every hub and controller on the way to it, ask for their name; a mouse and a button do not', (t) => {
  const { m } = world(t, typed([`${HUB}/1-3/1-3:1.0/0003:046D:C33F.0001/input/input3`, KEYS], [`${HUB}/1-4/1-4:1.0/0003:046D:C077.0002/input/input4`, '1f0000 0 0 0 0'], ['sys/devices/platform/rtc_cmos/input/input5', '10000000000000 0']));
  for (const asked of [usb('1-3:1.0'), usb('1-3'), pci('unbind', '0000:00:14.0')]) { const p = plan(m, asked); assert.deepEqual([p.refused, p.risky], [['it holds a keyboard'], true], asked.id); assert.equal(plan(m, { ...asked, knows: asked.id }).refused, undefined); }
  assert.equal(plan(m, usb('1-4:1.0')).refused, undefined); assert.equal(plan(m, { verb: 'unbind', bus: 'platform', id: 'rtc_cmos' }).refused, undefined);
});

test('the keyboard of a laptop is found on its board, on 32 bits too; one that only a program makes is no device', (t) => {
  const { m } = world(t, typed(['sys/devices/platform/thinkpad_acpi/serio0/input/input3', '20000 ffffffff fffffffe'], ['sys/devices/virtual/input/input4', KEYS, '0006'])); assert.deepEqual(plan(m, { verb: 'unbind', bus: 'platform', id: 'thinkpad_acpi' }).refused, ['it holds a keyboard']);
  assert.equal(plan(m, usb('1-10:1.0')).refused, undefined);
});

test('a Bluetooth keyboard does not say which adapter it came through: each one is kept', (t) => {
  const { m } = world(t, (l) => { const l2 = typed(['sys/devices/virtual/misc/uhid/0005:046D:B342.0004/input/input3', KEYS, '0005'])(l); return { ...l2, links: { ...l2.links, 'sys/class/bluetooth/hci0': `${HUB}/1-10/1-10:1.0/bluetooth/hci0` } }; });
  assert.match(plan(m, usb('1-10:1.0')).refused[0], /the way to a Bluetooth keyboard/); assert.equal(plan(m, usb('1-3:1.0')).refused, undefined);
});
