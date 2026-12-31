// The atlas of a Linux machine, on a made-up tree: what each file says, what an object is tied to, and what is never
// read nor shown. Nothing of the machine that runs the test is in it.
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { atlas } from '../src/linux/atlas/atlas.mjs';
import { veil } from '../src/linux/atlas/devices.mjs';
import { guards } from '../src/linux/atlas/files.mjs';
import { zonesOf } from '../src/linux/atlas/memory.mjs';
import { told } from '../src/linux/atlas/network.mjs';
import { callOf, familyIn, figures, layoutIn, mountsIn, socketsIn, statIn } from '../src/linux/atlas/proc.mjs';
import { atlas as ofMac } from '../src/mac/atlas/atlas.mjs';
import { machineAt } from '../src/root.mjs';

const stat = (pid, name, { state = 'S', parent = 1, ticks = 0, threads = 1, started = 100 } = {}) => `${pid} (${name}) ${state} ${parent} 1 1 0 -1 0 0 0 0 0 ${ticks} 0 0 0 20 0 ${threads} 0 ${started} 1000 10 0\n`;
const status = ({ uid = 1000, own = 0, all = own, swap = 0, shared = 0 } = {}) => `Name:\tx\nUid:\t${uid}\t${uid}\t${uid}\t${uid}\nVmRSS:\t${all} kB\nRssAnon:\t${own} kB\nRssFile:\t0 kB\nRssShmem:\t${shared} kB\nVmSwap:\t${swap} kB\n`;
const TCP = '  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode\n';
const row = (here, there, state, uid, inode) => `   0: ${here} ${there} ${state} 00000000:00000000 00:00000000 00000000  ${uid}        0 ${inode} 1 0 100 0 0 10 0\n`;
const DISK = 'sys/devices/pci0000:00/0000:00:02.0/virtio1/block/vda'; const NET = 'sys/devices/pci0000:00/0000:00:03.0/virtio2/net/enx0a1b2c3d4e5f';
// `text`: files; `links`: where each one leads, as the kernel writes it.
const MACHINE = {
  text: {
    'etc/passwd': 'root:x:0:0:root:/root:/bin/sh\nana:x:1000:1000::/home/ana:/bin/sh\n', 'proc/uptime': '1000.00 100.00\n', 'proc/self/mountinfo': '22 1 254:1 / / rw,relatime - ext4 /dev/vda1 rw\n23 22 0:21 / /proc rw - proc proc rw\n24 22 0:30 / /srv/far\\040away rw - nfs4 other:/x rw\n25 22 0:31 / /home/ana/fast rw - tmpfs tmpfs rw\n',
    'proc/meminfo': 'MemTotal: 1000 kB\nMemFree: 300 kB\nMemAvailable: 500 kB\nBuffers: 50 kB\nCached: 250 kB\nAnonPages: 200 kB\nShmem: 40 kB\nSReclaimable: 20 kB\nSUnreclaim: 30 kB\nSlab: 50 kB\nKernelStack: 10 kB\nPageTables: 10 kB\nSwapTotal: 100 kB\nSwapFree: 60 kB\n',
    'proc/vmstat': 'pswpin 7\npswpout 9\n', 'proc/swaps': 'Filename Type Size Used Priority\n/dev/vda1 partition 100 40 -2\n', 'proc/pressure/memory': 'some avg10=12.50 avg60=0.00 avg300=0.00 total=0\n',
    'proc/net/dev': 'Inter-| Receive | Transmit\n face |bytes\n    lo: 5 0 0 0 0 0 0 0 5 0 0 0 0 0 0 0\nenx0a1b2c3d4e5f: 900 0 0 0 0 0 0 0 700 0 0 0 0 0 0 0\n',
    'proc/net/tcp': `${TCP}${row('0200000A:CB84', '097100CB:01BB', '01', 1000, 501)}${row('0100007F:1F90', '00000000:0000', '0A', 1000, 502)}${row('00000000:0016', '00000000:0000', '0A', 0, 503)}${row('0200000A:CB85', '097100CB:01BB', '06', 0, 0)}`,
    'proc/1/stat': stat(1, 'systemd', { parent: 0 }), 'proc/1/status': status({ uid: 0, own: 900 }), 'proc/1/cgroup': '0::/init.scope\n',
    'proc/2/stat': stat(2, 'kthreadd', { parent: 0 }), 'proc/2/status': 'Uid:\t0\t0\t0\t0\n', 'proc/9/stat': stat(9, 'kworker/0:1-events', { parent: 2, state: 'I' }), 'proc/9/status': 'Uid:\t0\t0\t0\t0\n',
    'proc/20/stat': stat(20, 'shop (the) best', { ticks: 100, threads: 7 }), 'proc/20/status': status({ own: 5000, all: 9000, swap: 1000, shared: 30 }), 'proc/20/cgroup': '0::/system.slice/shop\\x2dweb.service\n',
    'proc/20/smaps': '5000-6000 r-xp 00000000 fe:01 9    /srv/shop/bin/shop\nRss: 40 kB\nPss: 40 kB\n6000-7000 rw-p 00000000 00:00 0    [heap]\nPss: 300 kB\n7000-8000 r-xp 00000000 fe:01 8    /usr/lib/libssl.so.3\nPss: 20 kB\n8000-9000 rw-p 00000000 00:00 0 \nPss: 100 kB\n',
    'proc/21/stat': stat(21, 'worker', { parent: 20 }), 'proc/21/status': status({ own: 100 }), 'proc/21/cgroup': '0::/system.slice/shop\\x2dweb.service\n',
    // A program may put words of a person in its title: they are there to be seen by a careless reader.
    'proc/30/stat': stat(30, 'npm exec --tok', { parent: 1 }), 'proc/30/status': status({ own: 10 }), 'proc/30/cgroup': `0::/system.slice/docker-${'ab'.repeat(32)}.scope\n`,
    'srv/shop/bin/shop': 'x', 'srv/shop/data/orders.db': 'the secret inside', 'srv/shop/data/big': 'x'.repeat(40_000), 'usr/lib/libssl.so.3': 'x', 'home/ana/note.txt': 'x', 'home/ben/diary': 'x', 'srv/far away/x': 'x', 'home/ana/fast/x': 'x',
    'sys/devices/system/cpu/cpu0/uevent': '', 'sys/devices/pci0000:00/uevent': '', 'sys/devices/pci0000:00/0000:00:02.0/uevent': '', 'sys/devices/pci0000:00/0000:00:02.0/virtio1/uevent': '', 'sys/devices/pci0000:00/0000:00:03.0/uevent': '', 'sys/devices/pci0000:00/0000:00:03.0/virtio2/uevent': '',
    [`${DISK}/uevent`]: 'MAJOR=254\nMINOR=0\nDEVNAME=vda\n', [`${DISK}/dev`]: '254:0\n', [`${DISK}/size`]: '2000\n', [`${DISK}/ro`]: '0\n', [`${DISK}/stat`]: '1 0 10 0 1 0 20 0 0 0 0\n', [`${DISK}/serial`]: 'SERIAL0123456789\n', [`${DISK}/queue/rotational`]: '0\n',
    [`${DISK}/vda1/uevent`]: 'MAJOR=254\nMINOR=1\nDEVNAME=vda1\n', [`${DISK}/vda1/dev`]: '254:1\n', [`${DISK}/vda1/size`]: '1900\n', [`${DISK}/vda1/partition`]: '1\n',
    [`${NET}/uevent`]: 'INTERFACE=enx0a1b2c3d4e5f\n', [`${NET}/address`]: '0a:1b:2c:3d:4e:5f\n', [`${NET}/operstate`]: 'up\n', [`${NET}/statistics/rx_bytes`]: '900\n',
  },
  links: {
    'proc/20/exe': '/srv/shop/bin/shop', 'proc/20/cwd': '/srv/shop', 'proc/20/fd/3': '/srv/shop/data/orders.db', 'proc/20/fd/4': 'socket:[501]', 'proc/20/fd/5': 'socket:[502]', 'proc/20/fd/6': '/dev/vda', 'proc/20/fd/7': '/dev/null',
    'proc/21/exe': '/srv/shop/bin/shop (deleted)', 'srv/shop/now': 'data/orders.db',
    ...Object.fromEntries([['sys/devices/system/cpu/cpu0', 'cpu'], ['sys/devices/pci0000:00/0000:00:02.0', 'pci'], ['sys/devices/pci0000:00/0000:00:03.0', 'pci'], ['sys/devices/pci0000:00/0000:00:02.0/virtio1', 'virtio'], ['sys/devices/pci0000:00/0000:00:03.0/virtio2', 'virtio'], [DISK, 'block'], [`${DISK}/vda1`, 'block'], [NET, 'net']].map(([at, kind]) => [`${at}/subsystem`, `../../bus/${kind}`])),
  },
};
const made = (t, more = {}) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'sonde-atlas-'))); t.after(() => rmSync(root, { recursive: true, force: true })); const put = (at, write) => { const f = join(root, at); mkdirSync(dirname(f), { recursive: true }); rmSync(f, { force: true }); write(f); };
  const file = (at, text) => put(at, (f) => writeFileSync(f, text)); for (const [at, text] of Object.entries(MACHINE.text)) file(at, text); for (const [at, to] of Object.entries(MACHINE.links)) put(at, (f) => symlinkSync(to, f)); mkdirSync(join(root, 'proc/21/fd'), { recursive: true }); mkdirSync(join(root, 'sys/class/net'), { recursive: true }); symlinkSync(`../../../${NET}`, join(root, 'sys/class/net/enx0a1b2c3d4e5f'));
  const clock = { at: 0 }; return { root, file, clock, look: atlas({ m: machineAt(root), home: '/home/ana', first: 0, time: 2000, now: () => clock.at, links: () => ({ enx0a1b2c3d4e5f: [{ address: '10.0.0.2' }, { address: 'fe80::81b:2cff:fe3d:4e5f' }] }), ...more }) };
};
const named = (o, name) => o.doors.find((d) => d.name === name)?.items.map((i) => i.key) ?? []; const fact = (o, id) => o.facts.find((f) => f.id === id)?.value; const parts = (o) => o.parts.map((p) => p.key ?? p.name);
const WAY = 'device:pci0000:00/0000:00:02.0/virtio1/block/vda';

test('what each file of the kernel says is read as it is', () => {
  assert.deepEqual((({ called, state, parent, ticks, threads, started }) => [called, state, parent, ticks, threads, started])(statIn(stat(5, 'a) R (b', { ticks: 42, threads: 3, started: 250 }))), ['a) R (b', 'S', 1, 42, 3, 2.5]); assert.equal(statIn('nothing'), null); assert.equal(statIn(null), null);
  assert.deepEqual(figures('MemTotal:  10 kB\nHugePages_Total:   3\nName:\tx\n'), { MemTotal: 10_240, HugePages_Total: 3 });
  assert.deepEqual(mountsIn(MACHINE.text['proc/self/mountinfo']).map((m) => [m.path, m.dev, m.system, m.far, m.inMemory]), [['/', '254:1', false, false, false], ['/proc', '0:21', true, false, false], ['/srv/far away', '0:30', false, true, false], ['/home/ana/fast', '0:31', false, false, true]]);
  const six = (here, there) => socketsIn(TCP + row(here, there, '01', 0, 9), 'TCP')[0]; assert.equal(six('B80D0120000000000000000001000000:01BB', '0000000000000000FFFF00000100007F:0050').here.host, '2001:db8::1'); assert.deepEqual(six('00000000000000000000000001000000:01BB', '0000000000000000FFFF00000100007F:0050').there, { host: '127.0.0.1', port: '80' });
  assert.deepEqual(layoutIn(MACHINE.text['proc/20/smaps'], '/srv/shop/bin/shop'), { parts: [['Its program', 40], ['Heap', 300], ['Libraries', 20], ['Its own data', 100]].map(([name, kb]) => ({ name, bytes: kb * 1024, regions: 1 })), files: ['/usr/lib/libssl.so.3'] });
});

test('a process belongs to its service, its application or its container, and its title is not its name', () => {
  assert.deepEqual(['0::/system.slice/nginx.service', '0::/system.slice/my-cafe.service', '0::/system.slice/system-getty.slice/getty@tty1.service', '0::/user.slice/user-1000.slice/user@1000.service/app.slice/app-gnome-firefox-1234.scope', '0::/user.slice/user-1000.slice/session-2.scope', '9:name=systemd:/system.slice/cron.service\n0::/', '0::/', `4:pids:/docker/${'cd'.repeat(32)}`, null].map(familyIn), ['nginx', 'my-cafe', 'getty', 'firefox', null, 'cron', null, 'Container cdcdcdcdcdcd', null]);
  assert.deepEqual([callOf('/usr/bin/node', 'npm exec x'), callOf(null, 'npm exec --token=abc'), callOf(null, '-bash'), callOf('/a/\u001b[2J', 'x')], ['node', 'npm', 'bash', '[2J']);
});

test('the memory is told whole: its zones make its size', async (t) => {
  const z = zonesOf(figures(MACHINE.text['proc/meminfo'])); assert.equal(Object.values(z).reduce((a, b) => a + b, 0), 1000 * 1024); assert.deepEqual([z.apps, z.shared, z.cached, z.kernel, z.free, z.other].map((x) => x / 1024), [200, 40, 260, 70, 300, 130]);
  const { look } = made(t); const m = await look('memory'); assert.deepEqual([fact(m, 'pressure'), m.facts.find((f) => f.id === 'pressure').state, fact(m, 'swap'), fact(m, 'ins')], [12.5, 'warn', 40 * 1024, 7]); assert.deepEqual(named(m, 'Where swap goes'), [`${WAY}/vda1`]); assert.deepEqual((await look('memory:kernel')).parts.length, 4); assert.deepEqual((await look('memory:apps')).parts[0].key, 'family:shop-web');
});

test('one goes from a process to its file, then to the disk, and back to the process', async (t) => {
  const { look } = made(t); const p = await look('process:20'); assert.deepEqual([p.name, fact(p, 'bytes'), fact(p, 'swapped'), fact(p, 'threads'), fact(p, 'user'), fact(p, 'open')], ['shop', 6000 * 1024, 1000 * 1024, 7, 'ana', 1]); assert.deepEqual(p.parts.map((x) => x.name), ['Heap', 'Its own data', 'Its program', 'Libraries']);
  assert.deepEqual(['Its program', 'Works in', 'Started', 'Files it has open', 'Talks to', 'Waits for calls on', 'Devices it uses', 'Libraries and files in its memory'].map((d) => named(p, d)), [['path:/srv/shop/bin/shop'], ['path:/srv/shop'], ['process:21'], ['path:/srv/shop/data/orders.db'], ['host:203.0.113.9'], ['port:8080'], [WAY], ['path:/usr/lib/libssl.so.3']]);
  const file = await look('path:/srv/shop/data/orders.db'); assert.deepEqual([file.kind, named(file, 'Open in'), named(file, 'Lives on')], ['file', ['process:20'], [`${WAY}/vda1`]]); assert.deepEqual(named(await look('path:/srv/shop/bin/shop'), 'Runs as'), ['process:20', 'process:21'], 'a program that was replaced is still named');
  const volume = await look(`${WAY}/vda1`); assert.deepEqual([named(volume, 'Its files'), named(volume, 'Part of')], [['path:/'], [WAY]]); const disk = await look(WAY); assert.deepEqual([named(disk, 'Used by'), fact(disk, 'size'), fact(disk, 'read'), fact(disk, 'written')], [['process:20'], 1_024_000, 5120, 10_240]);
  assert.deepEqual((await look('processes')).parts.map((x) => [x.key, x.weights.bytes / 1024]), [['family:shop-web', 6100], ['process:1', 900], ['process:30', 10], ['family:Kernel', 0]]); assert.deepEqual(parts(await look('machine')), ['processes', 'memory', 'files', 'devices', 'network']); assert.deepEqual(parts(await look('family:Kernel')).sort(), ['process:2', 'process:9']);
  assert.deepEqual([named(await look('find:shop'), 'Services and programs'), named(await look('find:20'), 'Processes'), (await look('find:~/note.txt')).key], [['family:shop-web'], ['process:20'], 'path:/home/ana/note.txt']);
});

test('what works now is the time taken between two looks, and a number that serves again is another process', async (t) => {
  const { look, file, clock } = made(t); assert.equal(fact(await look('process:20'), 'cpu'), 0); file('proc/uptime', '1010.00 100.00\n'); file('proc/20/stat', stat(20, 'shop', { ticks: 600 })); file('proc/21/stat', stat(21, 'worker', { ticks: 900, started: 5000 })); clock.at = 5000; assert.equal(fact(await look('process:20'), 'cpu'), 50); assert.equal(fact(await look('process:21'), 'cpu'), 0);
});

test('the network says who talks, and what it cannot say; a connection that is over is not one', async (t) => {
  const { look } = made(t); const n = await look('network'); assert.deepEqual([parts(n), fact(n, 'talks'), fact(n, 'waits'), fact(n, 'open')], [['process:20'], 1, 2, 1]); assert.match(n.notes.join(), /only told to its own user/);
  const ssh = await look('port:22'); assert.deepEqual([ssh.parts[0].key, ssh.parts[0].name, ssh.what], [null, 'Not told, root', 'Waits for calls, from other machines too']); assert.equal((await look('port:8080')).what, 'Waits for calls, from this machine only'); const [way] = named(await look('host:203.0.113.9'), 'Goes through'); assert.equal(way, `interface:${veil('enx0a1b2c3d4e5f')}`);
  const link = await look(way); assert.deepEqual([fact(link, 'received'), fact(link, 'sent'), fact(link, 'state'), parts(link)], [900, 700, 'up', ['process:20']]); assert.equal((await look(named(link, 'Its device')[0])).kind, 'device');
});

test('a folder is counted, all of it; that of another person, another volume and what the kernel makes up are not, until opened', async (t) => {
  const { look } = made(t); const o = await look('path:/srv'); assert.equal(o.counting, false); assert.ok(o.parts.find((p) => p.name === 'shop').weights.bytes >= 40_000); const shop = await look('path:/srv/shop'); assert.deepEqual([fact(shop, 'files'), shop.parts.find((p) => p.name === 'now').kind], [4, 'link']); assert.deepEqual(named(await look('path:/srv/shop/now'), 'Leads to'), ['path:/srv/shop/data/orders.db']);
  const homes = await look('path:/home'); assert.deepEqual(homes.parts.map((p) => [p.name, p.shut ?? false]), [['ana', false], ['ben', true]]); assert.equal((await look('path:/home/ben')).parts[0].name, 'diary'); assert.deepEqual((await look('path:/')).parts.filter((p) => p.shut).map((p) => p.name).sort(), ['proc', 'sys']);
  const g = guards('/home/ana', () => mountsIn(MACHINE.text['proc/self/mountinfo'])); assert.deepEqual(['/proc', '/proc/1', '/sys/devices', '/dev', '/root', '/home/ben', '/srv/far away', '/home/ana/fast'].map(g), Array(8).fill(true)); assert.deepEqual(['/home', '/home/ana', '/home/ana/work', '/etc', '/processes'].map(g), Array(5).fill(false));
});

test('no word a program was started with, no content of a file, no serial number and no address of the hardware', async (t) => {
  // They are never opened, whatever is asked: no file of the atlas names them.
  const folder = fileURLToPath(new URL('../src/linux/atlas/', import.meta.url)); for (const f of readdirSync(folder)) { const code = readFileSync(join(folder, f), 'utf8').replace(/^\s*\/\/.*$/gm, ''); assert.doesNotMatch(code, /cmdline|environ|serial|wwid|\/address|spawn|execFile|child_process/, f); }
  const { look, file } = made(t); file('proc/20/cmdline', 'shop\0--password=hunter2\0'); file('proc/20/environ', 'KEY=hunter2\0'); const seen = new Set(); const all = [];
  const walk = async (key) => { if (!key || seen.has(key)) return; seen.add(key); const o = await look(key); all.push(o); if (key.startsWith('path:/proc') || key.startsWith('path:/sys')) return; for (const n of [...o.road, ...o.parts, ...o.doors.flatMap((d) => d.items)]) await walk(n.key); }; await walk('machine'); const text = JSON.stringify(all.filter((o) => !/^path:\/(proc|sys)/.test(o.key)));
  assert.ok(seen.size > 40, String(seen.size)); assert.deepEqual(all.filter((o) => o.kind === 'none').map((o) => o.key), [], 'each thing that is named can be asked for'); assert.doesNotMatch(text, /hunter2|secret inside|SERIAL|--tok|0a1b2c3d4e5f|0a:1b:2c/); assert.match(told('fe80::81b:2cff:fe3d:4e5f'), /^fe80:+•••$/); assert.equal(told('2001:db8::1'), '2001:db8::1');
});

test('what is not there, or not told, is said to be so', async (t) => {
  const { look, root } = made(t); for (const key of ['process:99', 'process:1;ls', 'device:pci0000:00/../../etc', 'device:x', 'device:', 'nothing', 'constructor', 'path:relative', 'path:/no/such/file', 'path:/a\0b', 'memory:none', 'memory:constructor', 'class:none', 'host:8.8.8.8', 'port:1', 'family:None', 'interface:none', 'find: ']) assert.equal((await look(key)).kind, 'none', key);
  const p = await look('process:1'); assert.equal(p.parts.length, 0); assert.equal(p.notes.length, 2, 'its files, then its memory'); const k = await look('process:9'); assert.deepEqual([k.notes.length, fact(k, 'bytes')], [1, undefined]);
  // A tree that somebody made may lead out of itself: what is there is not of this machine.
  symlinkSync('/etc', join(root, 'srv/out')); assert.equal((await look('path:/srv/out')).kind, 'link'); assert.equal((await look('path:/srv/out/passwd')).kind, 'none');
  if (process.getuid?.() !== 0) { chmodSync(join(root, 'home/ben'), 0); assert.equal((await look('path:/home/ben')).what, 'A closed folder'); chmodSync(join(root, 'home/ben'), 0o755); }
});

test('the ways in and the kinds of objects are those of a Mac', async (t) => {
  const run = () => { throw new Error('no'); }; run.later = async () => ({ code: 0, out: 'x', why: null }); const mac = ofMac({ run, home: '/none', time: 1 }); const { look } = made(t); const none = 'no object of this kind is known here';
  for (const key of ['process:0', 'family:x', 'memory:x', 'path:x', 'class:x', 'device:0x1', 'host:x', 'port:1', 'interface:x', 'find:x']) assert.notEqual((await look(key)).what, none, key); for (const f of [look, mac]) assert.equal((await f('other:x')).what, none);
});

test('the machine that runs this test is read without blocking for long, when it is a Linux one', { skip: !existsSync('/proc/self/stat') }, async () => {
  const look = atlas({ first: 20, time: 50 }); let longest = 0; let last = performance.now(); const beat = setInterval(() => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; }, 5); try { for (const key of ['machine', `process:${process.pid}`, 'path:/', 'path:/usr', 'devices', 'network']) assert.notEqual((await look(key)).kind, 'none', key); } finally { clearInterval(beat); }
  assert.equal((await look(`process:${process.pid}`)).name, 'node'); assert.ok(longest < 1500, `${longest} ms`);
});
