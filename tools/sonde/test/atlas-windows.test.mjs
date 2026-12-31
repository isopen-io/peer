// The atlas of a Windows machine, on what a real one answered for its devices and its disks, and made-up answers for what
// runs. The paths are those of Windows, whatever the system this test runs on.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { atlas, guards } from '../src/windows/atlas/atlas.mjs';
import { MEMORY, PEOPLE, TALKS } from '../src/windows/atlas/asks.mjs';
import { play } from './machines/play.mjs';

const T = 1_800_000_000_000; const date = (s) => `/Date(${T - s * 1000})/`; const MB = 1024 ** 2; const HOME = 'C:\\Users\\ana';
const program = (ProcessId, Name, more = {}) => ({ ProcessId, ParentProcessId: 4, Name, ExecutablePath: null, WorkingSetSize: 20 * MB, PrivatePageCount: 10 * MB, ThreadCount: 3, HandleCount: 9, CreationDate: date(100), KernelModeTime: 0, UserModeTime: 0, ...more });
const PROGRAMS = [program(0, 'System Idle Process'), program(4, 'System', { ParentProcessId: 0, PrivatePageCount: 40_000 }), program(20, 'shop.exe', { ExecutablePath: 'C:\\Shop\\shop.exe', PrivatePageCount: 300 * MB, UserModeTime: 5e7 }), program(21, 'shop.exe', { ParentProcessId: 20, ExecutablePath: 'C:\\Shop\\shop.exe', CreationDate: date(50) }), program(30, 'old.exe', { ParentProcessId: 21, CreationDate: date(90) })];
const SAID = {
  tcp: [{ LocalAddress: '10.0.0.2', LocalPort: 52100, RemoteAddress: '203.0.113.9', RemotePort: 443, State: 5, OwningProcess: 20 }, { LocalAddress: '::', LocalPort: 8080, RemoteAddress: '::', RemotePort: 0, State: 2, OwningProcess: 20 }, { LocalAddress: '10.0.0.2', LocalPort: 1, RemoteAddress: '203.0.113.9', RemotePort: 443, State: 11, OwningProcess: 0 }], udp: { LocalAddress: '127.0.0.1', LocalPort: 53, OwningProcess: 999 },
  perf: { FreeAndZeroPageListBytes: 100 * MB, StandbyCacheCoreBytes: 0, StandbyCacheNormalPriorityBytes: 200 * MB, StandbyCacheReserveBytes: 50 * MB, ModifiedPageListBytes: 10 * MB, PoolNonpagedBytes: 40 * MB, PoolPagedResidentBytes: 30 * MB, SystemCodeResidentBytes: 5 * MB, SystemDriverResidentBytes: 5 * MB, CommittedBytes: 900 * MB, CommitLimit: 1000 * MB }, swap: { Name: 'C:\\pagefile.sys', AllocatedBaseSize: 512, CurrentUsage: 128 },
};
const made = async (t, { programs = PROGRAMS, silent = [] } = {}) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'sonde-win-'))); t.after(() => rmSync(root, { recursive: true, force: true })); const on = (p) => join(root, p[0], ...p.slice(2).split('\\')); const file = (p, text) => { mkdirSync(join(on(p), '..'), { recursive: true }); writeFileSync(on(p), text); };
  file('C:\\Shop\\shop.exe', 'x'); file('C:\\Shop\\data\\big', 'x'.repeat(40_000)); file(`${HOME}\\note.txt`, 'the secret inside'); file('C:\\Users\\ben\\diary', 'x'); const { m, run } = await play(t, 'windows-server.txt').then(({ m, ctx }) => ({ m, run: ctx.run })); const asked = []; const clock = { at: T }; const all = { programs };
  const ask = async (words) => { asked.push(words); if (silent.includes(words)) return { code: 1, out: '', why: 'Access denied' }; return { code: 0, out: JSON.stringify(words === PEOPLE ? { all: all.programs } : words === TALKS ? { tcp: SAID.tcp, udp: SAID.udp } : { perf: SAID.perf, swap: SAID.swap }), why: null }; };
  return { asked, clock, all, look: atlas({ m, run, ask, home: HOME, on, now: () => clock.at, total: 1000 * MB, free: () => 350 * MB, time: 2000, links: () => ({ Ethernet: [{ address: '10.0.0.2' }] }) }) };
};
const named = (o, name) => o.doors.find((d) => d.name === name)?.items.map((i) => i.key) ?? []; const fact = (o, id) => o.facts.find((f) => f.id === id)?.value; const parts = (o) => o.parts.map((p) => p.key ?? p.name);

test('one goes from a process to its program, its folder and its connections; a number that serves again is not a parent', async (t) => {
  const { look } = await made(t); const p = await look('process:20'); assert.deepEqual([p.name, fact(p, 'bytes'), fact(p, 'threads'), fact(p, 'up')], ['shop', 300 * MB, 3, 100]); assert.deepEqual(['Its program', 'Started by', 'Started', 'Talks to', 'Waits for calls on'].map((d) => named(p, d)), [['path:C:\\Shop\\shop.exe'], ['process:4'], ['process:21'], ['host:203.0.113.9'], ['port:8080']]);
  assert.deepEqual([named(await look('process:30'), 'Started by'), named(await look('process:21'), 'Started')], [[], []]); assert.deepEqual(named(await look('path:C:\\Shop\\shop.exe'), 'Runs as'), ['process:20', 'process:21']); assert.deepEqual(parts(await look('processes')), ['family:shop', 'family:Windows']);
  assert.deepEqual(parts(await look('machine')), ['processes', 'memory', 'files', 'devices', 'network']); assert.deepEqual([(await look('port:53')).parts[0].name, (await look('host:203.0.113.9')).parts[0].key, named(await look('host:203.0.113.9'), 'Goes through')], ['Not told, another user', 'process:20', ['interface:Ethernet']]);
});
test('what works now is what was spent since the last look', async (t) => { const { look, clock, all } = await made(t); assert.equal(fact(await look('process:20'), 'cpu'), 0); clock.at += 10_000; all.programs = PROGRAMS.map((p) => (p.ProcessId === 20 ? { ...p, UserModeTime: 10e7 } : p)); assert.equal(fact(await look('process:20'), 'cpu'), 50); });
test('the memory is told whole', async (t) => { const { look } = await made(t); const m = await look('memory'); assert.equal(m.parts.reduce((s, p) => s + p.weights.bytes, 0), 1000 * MB); assert.deepEqual(Object.fromEntries(m.parts.map((p) => [p.key.slice(7), p.weights.bytes / MB])), { apps: 560, cached: 250, free: 100, kernel: 80, modified: 10 }); assert.deepEqual([fact(m, 'swap') / MB, named(m, 'Where it goes on the disk')], [128, ['path:C:\\pagefile.sys']]); assert.equal((await look('memory:kernel')).kind, 'memory'); });
test('a folder is counted, and that of another person is not, until opened', async (t) => {
  const { look } = await made(t); const o = await look('path:c:/Shop/'); assert.deepEqual([o.key, fact(o, 'files'), o.counting], ['path:C:\\Shop', 2, false]); assert.ok(o.parts.find((p) => p.name === 'data').weights.bytes >= 40_000); assert.deepEqual((await look('path:C:\\Users')).parts.map((p) => [p.name, p.shut ?? false]).sort(), [['ana', false], ['ben', true]]); assert.equal((await look('path:C:\\Users\\ben')).parts[0].name, 'diary'); assert.equal((await look('find:~\\note.txt')).key, `path:${HOME}\\note.txt`);
  const g = guards(HOME); assert.deepEqual(['C:\\Users\\ben', 'C:\\System Volume Information', 'D:\\'].map(g), [true, true, true]); assert.deepEqual([HOME, 'C:\\Users\\Public', 'C:\\Windows', 'C:\\Users'].map(g), Array(4).fill(false));
});
test('the devices, the volumes and the interfaces are those of the machine, each a press away', async (t) => { const { look } = await made(t); const d = await look('devices'); assert.ok(d.parts.length > 3); const seen = []; for (const p of d.parts) for (const x of (await look(p.key)).parts) seen.push(await look(x.key)); assert.ok(seen.length > 10 && seen.every((x) => x.kind === 'device')); for (const w of named(await look('network'), 'Ways out')) assert.equal((await look(w)).kind, 'interface'); assert.ok((await look('files')).parts.some((p) => p.key === 'path:C:\\')); });
test('no word a program was started with is asked for, and what is not there or not told is said to be so', async (t) => {
  for (const words of [PEOPLE, TALKS, MEMORY]) assert.doesNotMatch(Buffer.from(words[2], 'base64').toString('utf16le'), /CommandLine|SerialNumber|MACAddress|PermanentAddress/i); const { look } = await made(t); assert.doesNotMatch(JSON.stringify(await look(`path:${HOME}\\note.txt`)), /secret/);
  for (const key of ['process:99', 'process:0', 'device:x', 'path:relative', 'path:C:\\no', 'path:\\\\server\\share', 'path:C:\\a:b', 'path:C:\\..\\..\\x?', 'memory:none', 'class:constructor', 'port:1', 'host:x', 'interface:none', 'family:None', 'nothing']) assert.equal((await look(key)).kind, 'none', key);
  const quiet = await made(t, { silent: [PEOPLE] }); await assert.rejects(quiet.look('processes'), /Access denied/);
});
