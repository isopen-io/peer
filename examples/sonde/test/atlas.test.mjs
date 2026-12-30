// The atlas of a Mac, on made-up answers: what each program says, what an object is tied to, and what is never shown.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { bytesIn, endsIn, masked, PEOPLE, peopleIn, printIn, secondsIn, treeIn, vmIn } from '../src/mac/atlas/asks.mjs';
import { atlas } from '../src/mac/atlas/atlas.mjs';
import { factsOf } from '../src/mac/atlas/devices.mjs';
import { counter, guards } from '../src/mac/atlas/files.mjs';
import { zonesOf } from '../src/mac/atlas/memory.mjs';
import { familyOf } from '../src/mac/atlas/processes.mjs';
import { objectText } from '../src/print-object.mjs';
import { handler } from '../src/serve.mjs';
import { world } from './help.mjs';

const TREE = '+-o Root  <class IORegistryEntry, id 0x1, retain 9>\n  +-o J1AP  <class IOPlatformExpertDevice, id 0x2, registered>\n    +-o gpu  <class AGXAcceleratorG15X, id 0x3, registered>\n    | +-o AGXDeviceUserClient  <class AGXDeviceUserClient, id 0x4, !registered>\n    +-o Disk  <class IOBlockStorageDevice, id 0x5, registered>\n      +-o Data@5  <class AppleAPFSVolume, id 0x6, registered>\n';
const said = (file) => ({
  ps: `    1     0   0.0   2048 Ss   02:00:00 root     /sbin/launchd\n   20     1  12.5  40960 S       10:00 ana      /Applications/Notes Plus.app/Contents/MacOS/Notes Plus\n   21    20   1.0   1024 S       09:00 ana      /Applications/Notes Plus.app/Contents/Helpers/Sync.app/Contents/MacOS/Sync\n`,
  top: 'Processes: 3 total\n\nPID MEM CMPRS #TH #PORTS\n1 9M 1M 3 400\n20 200M 50M 12/1 90+\n21 4816K 0B 2 12\n', lsof: `p20\nfcwd\ntDIR\nn/\nf3\ntREG\nn${file}\nf4\ntIPv4\nPTCP\nn10.0.0.2:52100->203.0.113.9:443\nTST=ESTABLISHED\nf5\ntIPv4\nPTCP\nn*:7000\nTST=LISTEN\n`,
  vm_stat: 'Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages free: 100.\nPages wired down: 200.\nPages purgeable: 10.\nFile-backed pages: 300.\nAnonymous pages: 400.\nPages stored in compressor: 900.\nPages occupied by compressor: 250.\nSwapins: 7.\nSwapouts: 8.\n',
  sysctl: 'vm.swapusage: total = 2048.00M  used = 1024.00M  free = 1024.00M  (encrypted)\nhw.memsize: 21299200\nkern.memorystatus_vm_pressure_level: 1\n', mount: '/dev/disk3s5 on / (apfs, local, journaled)\n', df: 'Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/disk3s5 1000 600 400 60% /\n',
  footprint: '  Dirty      Clean  Reclaimable    Regions    Category\n    ---        ---          ---        ---    ---\n  67 MB        0 B          0 B        112    Malloc Small\n 512 KB      16 KB          0 B          3    stack\n  68 MB      16 KB          0 B        115    TOTAL\n', netstat: '',
});
const ioreg = (words) => (words.includes('IOService') ? TREE : words.includes('IOUserClientCreator') ? '+-o AGXDeviceUserClient  <class AGXDeviceUserClient, id 0x4, !registered>\n    {\n      "IOUserClientCreator" = "pid 20, Notes Plus"\n    }\n' : words.at(-1) === 'IOMedia' ? '+-o Data@5  <class AppleAPFSVolume, id 0x6, registered>\n    {\n      "BSD Name" = "disk3s5"\n    }\n' : '');
const made = (t, { silent = [] } = {}) => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'sonde-home-'))); t.after(() => rmSync(home, { recursive: true, force: true })); mkdirSync(join(home, 'work/deep'), { recursive: true }); writeFileSync(join(home, 'work/deep/big'), 'x'.repeat(40_000)); writeFileSync(join(home, 'work/note.txt'), 'the secret inside'); symlinkSync('note.txt', join(home, 'work/link'));
  const asked = []; const texts = said(join(home, 'work/note.txt')); const run = () => { throw new Error('nothing is asked in a way that stops the server'); };
  run.later = async (words) => { asked.push(words); return silent.includes(words[0]) ? { code: 1, out: '', why: 'refused' } : { code: 0, out: words[0] === 'ioreg' ? ioreg(words) : texts[words[0]], why: null }; };
  return { home, asked, look: atlas({ run, home, time: 2000 }) };
};
const named = (o, name) => o.doors.find((d) => d.name === name)?.items.map((i) => i.key) ?? []; const fact = (o, id) => o.facts.find((f) => f.id === id)?.value;

test('what each program says is read as it is', () => {
  assert.deepEqual([bytesIn('4816K'), bytesIn('200M+'), bytesIn('0B'), bytesIn('?')], [4_931_584, 209_715_200, 0, null]); assert.deepEqual([secondsIn('12:30'), secondsIn('05:15:58'), secondsIn('2-03:04:05')], [750, 18_958, 183_845]);
  assert.equal(peopleIn(said('/x').ps).get(20).path, '/Applications/Notes Plus.app/Contents/MacOS/Notes Plus'); assert.deepEqual(printIn(said('/x').footprint).map((r) => [r.name, r.bytes, r.regions]), [['Malloc Small', 70_254_592, 112], ['stack', 524_288, 3]]);
  assert.deepEqual(endsIn('[fe80::1%en0]:52->[::1]:443'), { here: { host: 'fe80::1', port: '52' }, there: { host: '::1', port: '443' } }); assert.equal(treeIn(TREE).get('0x6').up, '0x5'); assert.deepEqual(treeIn(TREE).get('0x2').kids, ['0x3', '0x5']);
});

test('the memory is told whole: its zones make its size', () => {
  const vm = vmIn(said('/x').vm_stat); const zones = zonesOf(vm, 1300 * 16_384); assert.equal(Object.values(zones).reduce((a, b) => a + b, 0), 1300 * 16_384); assert.deepEqual([zones.apps, zones.cached, zones.other].map((x) => x / 16_384), [390, 310, 50]);
});

test('a helper belongs to the application around it, and a title that a program gives itself is not its path', () => {
  assert.deepEqual(['/Applications/A.app/Contents/Helpers/B.app/Contents/MacOS/B', '/usr/libexec/logd', '/opt/x/bin/node', '-zsh', 'npm exec thing --token=abc', '(vm_stat)'].map(familyOf), ['A', 'macOS', 'node', 'zsh', 'npm', 'vm_stat']);
});

test('one goes from a file to the process that holds it, then to its device, its connection and its memory', async (t) => {
  const { look, home } = made(t); const file = await look(`path:${home}/work/note.txt`); assert.equal(file.kind, 'file'); assert.deepEqual(named(file, 'Open in'), ['process:20']);
  const p = await look('process:20'); assert.deepEqual([fact(p, 'bytes'), fact(p, 'threads'), fact(p, 'user')], [209_715_200, 12, 'ana']); assert.deepEqual(p.parts.map((x) => x.name), ['Malloc Small', 'stack']);
  assert.deepEqual([named(p, 'Devices it uses'), named(p, 'Talks to'), named(p, 'Waits for calls on'), named(p, 'Started'), named(p, 'Started by'), named(p, 'Files it has open')], [['device:0x3'], ['host:203.0.113.9'], ['port:7000'], ['process:21'], ['process:1'], [`path:${home}/work/note.txt`]]);
  const gpu = await look('device:0x3'); assert.deepEqual(named(gpu, 'Used by'), ['process:20']); assert.equal(gpu.parts.length, 0, 'the way a program opened is not a part of the device'); assert.deepEqual((await look('host:203.0.113.9')).parts.map((x) => x.key), ['process:20']);
  assert.deepEqual((await look('processes')).parts.map((x) => [x.key, x.weights.bytes]), [['family:Notes Plus', 209_715_200 + 4_931_584], ['process:1', 9_437_184]]); assert.deepEqual((await look('machine')).parts.map((x) => x.key), ['processes', 'memory', 'files', 'devices', 'network']);
  assert.deepEqual(named(await look('find:notes'), 'Processes'), ['process:20']); assert.equal((await look('find:~/work')).key, `path:${home}/work`);
});

test('a folder is counted, all of it, and a link is not followed', async (t) => {
  const { look, home } = made(t); const o = await look(`path:${home}/work`); assert.equal(o.counting, false); assert.deepEqual(o.parts.map((p) => [p.name, p.kind]).sort(), [['deep', 'folder'], ['link', 'link'], ['note.txt', 'file']]);
  assert.equal(fact(o, 'files'), 3); assert.ok(o.parts.find((p) => p.name === 'deep').weights.bytes >= 40_000); assert.deepEqual(named(await look(`path:${home}/work/link`), 'Leads to'), [`path:${home}/work/note.txt`]);
});

test('counting stops when its time is over, says so, and goes on from there', async (t) => {
  const { home } = made(t); let clock = 0; const c = counter({ guarded: () => false, now: () => { clock += 5; return clock; } }); assert.equal(await c.work([`${home}/work`], 3), false); assert.equal(c.of(`${home}/work`).done, false);
  while (!await c.work([`${home}/work`], 100)); assert.deepEqual([c.of(`${home}/work`).done, c.of(`${home}/work`).files], [true, 3]);
});

test('a folder that macOS guards is not counted until it is opened', async (t) => {
  const { look, home } = made(t); mkdirSync(join(home, 'Documents')); writeFileSync(join(home, 'Documents/letter'), 'x'); const o = await look(`path:${home}`); const shut = o.parts.find((p) => p.name === 'Documents'); assert.deepEqual([shut.shut, shut.weights.bytes], [true, 0]); assert.match(o.notes.join(' '), /1 folder not counted/); assert.equal((await look(`path:${home}/Documents`)).parts[0].name, 'letter');
  const g = guards('/Users/ana'); assert.deepEqual(['/Users/ana/Documents', '/Users/ana/Library', '/Users/ana/Library/Containers', '/Users/ana/Library/Application Support/AddressBook', '/Users/ben', '/Volumes'].map(g), [true, true, true, true, true, true]); assert.deepEqual(['/Users/ana', '/Users/ana/work', '/Users/ana/Library/Caches', '/Applications', '/Users/Shared'].map(g), [false, false, false, false, false]);
});

test('no word a program was started with, no content of a file, no serial number and no address of the hardware', async (t) => {
  assert.ok(!PEOPLE.join(' ').match(/args|command/)); const { look, home, asked } = made(t); const all = JSON.stringify(await Promise.all([`path:${home}/work/note.txt`, 'process:20', 'devices'].map(look))); assert.doesNotMatch(all, /secret/); assert.ok(asked.every((w) => !w.includes('-E') && !w.join(' ').includes('eww')));
  assert.deepEqual([masked('en0 a4:83:e7:01:02:03'), masked('Disk C02XK1JZJG5H'), masked('AppleSDXCBlockStorageDevice')], ['en0 •••', 'Disk •••', 'AppleSDXCBlockStorageDevice']);
  const facts = factsOf(new Map([['IOPlatformSerialNumber', '"C02XK1JZJG5H"'], ['Serial', '"F8Y"'], ['CycleCount', '720'], ['CurrentCapacity', '97'], ['Voltage', '12000'], ['Amperage', '18446744073709550616'], ['IsCharging', 'No'], ['TimeRemaining', '65535'], ['Device Characteristics', '{"Product Name"="SSD","Serial Number"="0ba01"}']]));
  assert.doesNotMatch(JSON.stringify(facts), /C02|F8Y|0ba01/); assert.deepEqual(['cycles', 'watts', 'left', 'product'].map((id) => facts.find((f) => f.id === id)?.value), [720, 12, undefined, 'SSD']);
});

test('what is not there, or not told, is said to be so', async (t) => {
  const { look } = made(t); for (const key of ['process:99', 'process:1;ls', 'device:0x99', 'device:x', 'nothing', 'constructor', 'path:relative', 'path:/no/such/file', 'memory:none', 'class:none', 'host:8.8.8.8', 'port:1', 'family:None', 'interface:none']) assert.equal((await look(key)).kind, 'none', key);
  const quiet = made(t, { silent: ['footprint'] }); const p = await quiet.look('process:1'); assert.equal(p.parts.length, 0); assert.equal(p.notes.length, 2);
});

test('the same question asked twice at once runs one program', async (t) => { const { look, asked } = made(t); await Promise.all([look('processes'), look('processes'), look('memory')]); assert.equal(asked.filter((w) => w[0] === 'ps').length, 1); });

test('in a terminal, a name cannot move the cursor, and each thing says how to go to it', async (t) => { const { look } = made(t); const text = objectText(await look('processes'), 100); assert.match(text, /204\.7 MiB|204\.6 MiB|20[45]\.\d MiB/); assert.match(text, /→ family:Notes Plus/); assert.doesNotMatch(objectText({ ...await look('processes'), name: 'a\u001b[2Jb' }), /\u001b/); });

test('the page gets an object only with the key, and with the key alone changes nothing', async (t) => {
  const { m } = world(t); const token = 'a-token-of-the-right-size'; const start = async (more) => { const s = createServer(handler(m, more)); await new Promise((done) => { s.listen(0, '127.0.0.1', done); }); t.after(() => { s.close(); s.closeAllConnections(); }); return (path, options = {}) => fetch(`http://127.0.0.1:${s.address().port}${path}`, options); };
  const { look } = made(t); const own = { authorization: `Bearer ${token}` }; const get = await start({ token, allow: [], atlas: look });
  assert.equal((await get('/api/object?key=processes')).status, 401); const r = await get('/api/object?key=processes', { headers: own }); assert.deepEqual([r.status, (await r.json()).kind], [200, 'world']); const s = await (await get('/api/state', { headers: own })).json(); assert.deepEqual([s.explore, s.may], [true, false]);
  assert.equal((await get('/api/action', { method: 'POST', headers: { ...own, 'content-type': 'application/json' }, body: '{"verb":"undo"}' })).status, 403);
  const open = await start({ token: null }); assert.equal((await open('/api/object?key=processes')).status, 403); assert.equal((await (await open('/api/state')).json()).explore, false); const bare = await start({ token: null, atlas: look }); assert.equal((await bare('/api/object')).status, 403);
});
