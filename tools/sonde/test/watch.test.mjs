// What comes and what goes while somebody looks, from looks made by hand, and through the atlas of each system.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { neighboursIn } from '../src/linux/atlas/network.mjs';
import { atlas as ofMac } from '../src/mac/atlas/atlas.mjs';
import { nearbyIn } from '../src/mac/atlas/asks.mjs';
import { wantedOf, watch, watchText } from '../src/watch.mjs';

const shell = { pid: 10, parent: 1, name: 'shell' }; const shop = { pid: 20, parent: 10, name: 'shop' }; const work = { pid: 21, parent: 20, name: 'worker' }; const other = { pid: 30, parent: 1, name: 'mail' };
const talk = (p, port, there) => ({ p, protocol: 'TCP', state: there ? 'ESTABLISHED' : 'LISTEN', here: { host: '127.0.0.1', port }, there: there ? { host: there, port: '443' } : null });
const BOARD = { id: 'usb', name: 'USB', kind: 'pci', up: '/' }; const KEY = [{ id: 'usb/1', name: 'A key', kind: 'usb', up: 'usb' }, { id: 'usb/1/0', name: 'its disk', kind: 'block', up: 'usb/1' }, { id: 'usb/1/0/1', name: 'its part', kind: 'block', up: 'usb/1/0' }];
const looks = [
  { programs: [shell, shop, other], talks: [talk(shop, '3000')], devices: [BOARD], files: new Map([[20, ['/srv/a']], [30, ['/home/mail']]]), neighbours: [] },
  { programs: [shell, shop, work, other], talks: [talk(shop, '3000'), talk(work, '5001', '203.0.113.9'), talk(other, '5002', '203.0.113.7')], devices: [BOARD, ...KEY], files: new Map([[20, ['/srv/a']], [21, ['/srv/b']]]), neighbours: [{ address: '192.0.2.4', on: 'eth0' }] },
  null, { programs: [shell, shop, other], talks: [talk(shop, '3000')], devices: [BOARD], files: new Map([[20, ['/srv/a']]]), neighbours: [] },
];
const over = (object) => { let n = -1; let at = 0; return watch({ object, seconds: 3, now: () => at, rest: async (ms) => { at += ms; }, see: async () => { n += 1; const l = looks[Math.min(n, 3)]; if (!l) throw new Error('no answer'); return l; } }); };

test('the whole machine: a device comes once with its parts, and a look that fails is counted', async () => {
  const r = await over('machine'); assert.equal(r.lost, 1); assert.equal(r.counts.device, 1);
  assert.deepEqual(r.events.filter((e) => e.kind === 'device').map((e) => [e.what, e.name, e.parts]), [['came', 'A key', 2], ['left', 'A key', 2]]); assert.ok(r.events.some((e) => e.kind === 'machine nearby' && e.name === '192.0.2.4')); assert.ok(r.events.some((e) => e.what === 'came' && e.kind === 'connection' && e.name === '203.0.113.9:443' && e.of === 'worker (21)')); assert.ok(!r.events.some((e) => e.kind === 'file'));
  assert.match(watchText(r), /\+ device {2}A key, usb, with 2 parts[\s\S]*not seen/);
});
test('one program, by its name, its number or its port, with what it starts and nothing of the others', async () => {
  for (const object of ['shop', '20', 'process:20', 'port:3000']) { const r = await over(object); assert.ok(r.found, object); assert.deepEqual(r.start.door?.map((d) => d.name), ['127.0.0.1:3000'], object); assert.deepEqual(r.ends, ['203.0.113.9:443'], object); assert.ok(r.events.some((e) => e.kind === 'file' && e.name === '/srv/b'), object); assert.doesNotMatch(JSON.stringify(r), /mail|203\.0\.113\.7|A key/, object); }
  const none = await over('nobody'); assert.equal(none.found, false); assert.match(watchText(none), /Nothing here is called "nobody"/); assert.equal(wantedOf(' ').all, true);
});
test('machines nearby are told by their address alone, and never by the number of their card', () => {
  assert.deepEqual(neighboursIn('IP address HW type Flags HW address Mask Device\n192.0.2.1 0x1 0x2 02:00:00:00:00:01 * eth0\n192.0.2.9 0x1 0x0 00:00:00:00:00:00 * eth0\n'), [{ address: '192.0.2.1', on: 'eth0' }]);
  assert.deepEqual(nearbyIn('? (192.0.2.1) at 2:0:0:0:0:1 on en0 ifscope [ethernet]\n? (192.0.2.7) at (incomplete) on en0 ifscope [ethernet]\n? (192.0.2.255) at ff:ff:ff:ff:ff:ff on en0 ifscope [ethernet]\n'), [{ address: '192.0.2.1', on: 'en0' }]);
});
test('a Mac gives the same look', async () => {
  const says = { ps: '   20     1   0.0  1024 S 01:00 ana /Applications/Shop.app/Contents/MacOS/Shop\n', lsof: 'p20\nf3\ntIPv4\nPTCP\nn127.0.0.1:3000\nTST=LISTEN\nf4\ntREG\nn/srv/a\n', ioreg: '+-o Root  <class IORegistryEntry, id 0x100000100, retain 9>\n  +-o USB  <class AppleUSBHostController, id 0x100000200, registered, matched, active, busy 0 (0 ms), retain 9>\n', arp: '? (192.0.2.1) at 2:0:0:0:0:1 on en0 ifscope [ethernet]\n', top: 'PID MEM CMPRS #TH #PORTS\n20 1M 0B 1 1\n' };
  const look = ofMac({ run: { later: async ([name]) => (says[name] === undefined ? { code: null, out: '', why: 'none' } : { code: 0, out: says[name] }) } }); const s = await look.seen(); assert.deepEqual(s.programs.map((p) => p.pid), [20]); assert.deepEqual(s.files.get(20), ['/srv/a']); assert.deepEqual(s.neighbours, [{ address: '192.0.2.1', on: 'en0' }]); assert.equal(s.talks[0].here.port, '3000'); assert.equal(s.devices.length, 1);
});
test('the command refuses what it cannot do, and watches this machine', { timeout: 30_000 }, () => {
  const sonde = (...words) => spawnSync(process.execPath, ['--input-type=module', '-e', `process.exitCode = await (await import(${JSON.stringify(new URL('../index.mjs', import.meta.url).href)})).main(${JSON.stringify(words)})`], { encoding: 'utf8', cwd: fileURLToPath(new URL('.', import.meta.url)) });
  assert.match(sonde('watch', '--demo').stdout, /a real machine/); assert.match(sonde('watch', '--seconds', '0').stdout, /between 1 and/); assert.match(sonde('scan', '--seconds', '3').stdout, /--seconds goes with watch/);
  const r = sonde('watch', `process:${process.pid}`, '--seconds', '1', '--json'); assert.equal(r.status, 0, r.stdout + r.stderr); assert.ok(JSON.parse(r.stdout).start.program.length >= 1);
});
