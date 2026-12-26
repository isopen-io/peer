import assert from 'node:assert/strict';
import { mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { main } from '../src/cli.mjs';
import { laptop, tree } from '../src/demo.mjs';
import { machineAt } from '../src/root.mjs';
import { scan } from '../src/scan.mjs';

const world = (t, spec) => { const root = tree(spec); t.after(() => rmSync(root, { recursive: true, force: true })); return root; };
const run = async (...argv) => { const said = []; const code = await main(argv, { print: (x) => said.push(x), env: {}, width: 120 }); return { code, text: said.join('\n') }; };

test('a laptop: names, drivers, what could take a device, and what to look at', (t) => {
  const s = scan(machineAt(world(t, laptop()))); const at = (bus, id) => s.devices.find((d) => d.bus === bus && d.id === id);
  const disk = at('pci', '0000:04:00.0');
  assert.deepEqual([disk.name, disk.maker, disk.driver, disk.module, disk.kind, disk.numbers], ['NVMe SSD Controller PM9A1/PM9A3/980PRO', 'Samsung Electronics Co Ltd', 'nvme', 'nvme', 'storage', '144d:a80a']);
  const reader = at('pci', '0000:08:00.0');
  assert.deepEqual([reader.driver, reader.takers], [null, ['rtsx_pci']]);
  assert.deepEqual([at('usb', '1-3').name, at('usb', '1-3:1.0').name, at('usb', '1-3:1.0').driver], ['G815 Keyboard', 'G815 Keyboard, input', 'usbhid']);
  assert.deepEqual(s.drivers.find((d) => d.name === 'rtsx_pci'), { bus: 'pci', name: 'rtsx_pci', module: 'rtsx_pci', free: true, holds: [], could: ['0000:08:00.0'] });
  assert.deepEqual(s.findings.map((f) => [f.level, f.device ?? f.about]), [['serious', 'nouveau'], ['warning', 'pci 0000:08:00.0'], ['note', 'usb 1-7:1.0'], ['note', 'pci 0000:01:00.0'], ['note', 'Modules from outside the kernel']]);
  assert.deepEqual(s.temperatures.map((x) => [x.name, x.now, x.limit]), [['coretemp · Package', 58, 100], ['nvme', 41.85, 84.85], ['nouveau', 94, 100], ['acpitz', 47, 105]]);
  assert.deepEqual([s.disks[0].driver, s.networks[0].driver, s.networks[0].wireless, s.machine.cores, s.machine.up], ['nvme', 'iwlwifi', true, 12, 193580]);
  assert.deepEqual(s.modules.find((x) => x.name === 'nvme_core'), { name: 'nvme_core', bytes: 245760, uses: 4, by: ['nvme'], state: 'Live', outside: false, closed: false });
});

test('without pci.ids, without a driver, without anything, it still answers', async (t) => {
  const bare = world(t, { devices: [{ bus: 'pci', id: '0000:03:00.0', files: { vendor: '0x8086', device: '0x1234', class: '0x020000' } }, { bus: 'usb', id: '2-1', files: { idVendor: '1234', idProduct: 'abcd' } }] });
  const [card, key] = scan(machineAt(bare)).devices;
  assert.deepEqual([card.name, card.maker, card.driver, card.kind], ['Network 0000:03:00.0', null, null, 'network']); assert.equal(key.name, 'USB device 2-1');
  const empty = world(t, {}); mkdirSync(join(empty, 'sys/bus'), { recursive: true });
  const r = await run('scan', '--root', empty);
  assert.equal(r.code, 0); assert.match(r.text, /This machine[\s\S]*Devices\n {2}none/);
  assert.equal((await run('scan', '--root', join(empty, 'sys'))).code, 1);
});

test('what a device says of itself cannot write in the terminal, and a link out of the tree is not followed', (t) => {
  const root = world(t, { devices: [{ bus: 'usb', id: '1-1', files: { product: 'Key\u001b[2J\u202e\nfake line' } }] });
  assert.equal(scan(machineAt(root)).devices[0].name, 'Key [2J fake line');
  mkdirSync(join(root, 'sys/bus/pci/devices'), { recursive: true }); symlinkSync('/etc', join(root, 'sys/bus/pci/devices/0000:00:01.0'));
  const m = machineAt(root); assert.equal(m.real('sys/bus/pci/devices/0000:00:01.0'), null);
  assert.deepEqual(scan(m).devices[0].keeps, ['its place in the machine cannot be read']);
});

test('a virtual disk does not turn, whatever it says', (t) => {
  const at = 'sys/devices/pci0000:00/virtio1/block/vda'; const files = { [`${at}/size`]: '2048', [`${at}/queue/rotational`]: '1' };
  const root = world(t, { files, links: { 'sys/block/vda': at }, drivers: [{ bus: 'virtio', name: 'virtio_blk' }], devices: [{ bus: 'virtio', id: 'virtio1', under: 'sys/devices/pci0000:00', driver: 'virtio_blk', files: { device: '0x0002' } }] });
  assert.deepEqual(scan(machineAt(root)).disks, [{ id: 'vda', name: null, bytes: 1048576, turns: false, driver: 'virtio_blk' }]);
});

test('sensors that lie are left out', (t) => {
  const zone = (n, temp) => ({ [`sys/class/thermal/thermal_zone${n}/type`]: `z${n}`, [`sys/class/thermal/thermal_zone${n}/temp`]: temp });
  const root = world(t, { files: { ...zone(0, '-274000'), ...zone(1, '50000'), ...zone(2, '999000'), ...zone(3, 'x') } });
  assert.deepEqual(scan(machineAt(root)).temperatures, [{ id: 'thermal_zone1', name: 'z1', now: 50, limit: null }]);
});

test('the command line says what it does not know, and speaks JSON', async () => {
  assert.equal((await run()).code, 2); assert.equal((await run('--help')).code, 0);
  for (const wrong of [['scna'], ['scan', 'more'], ['bind', 'pci'], ['scan', '--nope'], ['serve', '--port', '99999'], ['scan', '--demo', '--root', '/']]) assert.equal((await run(...wrong)).code, 2, wrong.join(' '));
  const r = await run('scan', '--demo', '--json'); assert.equal(r.code, 0); assert.equal(JSON.parse(r.text).machine.name, 'demo-laptop');
  assert.match((await run('drivers', '--demo')).text, /rtsx_pci +rtsx_pci +- +0000:08:00\.0/);
});

test('the kernel\'s own list of built-in drivers counts too', (t) => {
  const root = world(t, { files: { 'proc/sys/kernel/osrelease': '6.1.0' }, devices: [{ bus: 'virtio', id: 'virtio0', files: { device: '0x0001', modalias: 'virtio:d00000001v00001AF4' } }] });
  mkdirSync(join(root, 'usr/lib/modules/6.1.0'), { recursive: true }); writeFileSync(join(root, 'usr/lib/modules/6.1.0/modules.builtin.modinfo'), 'virtio_net.alias=virtio:d00000001v*\0virtio_net.license=GPL\0');
  assert.deepEqual(scan(machineAt(root)).devices[0].takers, ['virtio_net']);
});
