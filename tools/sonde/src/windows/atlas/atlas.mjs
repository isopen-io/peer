// THE ATLAS OF A WINDOWS MACHINE: the same objects and the same keys as on Linux and macOS. It asks Windows through its own
// management classes, only looks, and needs no right.
//
// Windows tells nobody which files a program has open, nor what hangs from what among its devices, without a program of
// its own: that is said, and not guessed.

import { lstatSync, readdirSync, readlinkSync } from 'node:fs';
import { networkInterfaces, homedir, totalmem, freemem } from 'node:os';
import { win32 } from 'node:path';
import { counter, factsOf, KIND, quietly, WORD } from '../../atlas/folder.mjs';
import { byProgram, host, hosts, network, notes, port, ROAD as NET, told } from '../../atlas/network.mjs';
import { BYTES, COUNT, countOf, CPU, door, known, masked, nothing, object, part, SPACE, sum, thing } from '../../atlas/object.mjs';
import { familiesOf, family, HERE, processes, thingOf } from '../../atlas/processes.mjs';
import { coresHere, find, keeper, looking, machine } from '../../atlas/world.mjs';
import { devicesOf, disksOf, networksOf, storageOf, tidy } from '../scan.mjs';
import { MEMORY, memoryIn, PEOPLE, peopleIn, TALKS, talksIn } from './asks.mjs';

const { basename, dirname, join, normalize } = win32; const ROOT = /^[A-Z]:\\$/i; const TOP = { key: 'machine', name: 'This machine' };

// --- one process ---
const one = async ({ people, talks }, text) => {
  const pid = Number(text); const all = await people(); const it = all.get(pid); if (!it) return nothing(`process:${text}`, 'This process has ended'); const own = (await talks()).filter((t) => t.p?.pid === pid);
  // A number serves again: whoever started later is not the parent.
  const up = all.get(it.parent); const parent = up && (up.born === null || it.born === null || up.born <= it.born) ? up : null;
  return object({
    key: `process:${pid}`, name: it.name, kind: 'process', what: `Process ${pid}`, road: [...HERE, { key: `family:${it.family}`, name: it.family }], live: true,
    facts: [known('bytes', 'Memory of its own', it.bytes, 'memory'), known('resident', 'In memory now, what it shares included', it.resident, 'memory'), known('cpu', 'Processor', it.cpu, '%'), known('threads', 'Threads', it.threads), known('handles', 'Handles to files, keys and the like', it.handles), known('up', 'Runs for', it.up, 'seconds')],
    doors: [
      door('Its program', it.exe ? [thing(`path:${it.exe}`, basename(it.exe), 'file', it.exe)] : []), door('Started by', parent ? [thingOf(parent)] : []), door('Started', [...all.values()].filter((x) => x.parent === pid && x.pid !== pid && (x.born === null || it.born === null || x.born >= it.born)).map((x) => thingOf(x))),
      door('Talks to', own.filter((t) => t.there).map((t) => thing(`host:${t.there.host}`, t.there.host, 'host', `${t.protocol} port ${t.there.port}`))), door('Waits for calls on', own.filter((t) => t.state === 'LISTEN').map((t) => thing(`port:${t.here.port}`, `Port ${t.here.port}`, 'port', t.here.host === '*' ? 'from any machine' : `from ${t.here.host}`))),
    ],
    notes: [!it.exe && 'Where its program is, is only told to its own user, or to an administrator.', 'Windows does not say which files a program has open.'],
  });
};

// --- the memory ---
const ZONES = {
  apps: ['Programs', 'What programs have in memory, and what Windows counts in none of the others'], kernel: ['Kernel', 'What Windows and its drivers keep'], modified: ['To be written', 'Changed, and written to the disk before it serves again'],
  cached: ['Copies of files', 'Files read before, kept in case they are asked again: given back as soon as a program needs room'], free: ['Free', 'Used by nothing now'],
};
const zonesOf = (m, total) => { const z = { kernel: m.of('PoolNonpagedBytes', 'PoolPagedResidentBytes', 'SystemCodeResidentBytes', 'SystemDriverResidentBytes'), modified: m.of('ModifiedPageListBytes'), cached: m.of('StandbyCacheCoreBytes', 'StandbyCacheNormalPriorityBytes', 'StandbyCacheReserveBytes'), free: m.of('FreeAndZeroPageListBytes') }; return { apps: Math.max(0, total - sum(Object.values(z), (x) => x)), ...z }; };
const memory = async ({ asked, people, total }) => {
  const [m, all] = await Promise.all([asked(), people()]); const zones = zonesOf(m, total); const limit = m.of('CommitLimit'); const moved = sum(m.swap, (x) => x.used);
  return object({
    key: 'memory', name: 'Memory', kind: 'world', what: 'Every byte of it, by what it is used for', road: [TOP], live: true, measures: [BYTES], parts: m.told ? Object.entries(ZONES).filter(([id]) => zones[id] > 0).map(([id, [name, about]]) => part(`memory:${id}`, name, 'memory', { bytes: zones[id] }, about, { zone: id })) : [],
    facts: [known('total', 'Memory of the machine', total, 'memory'), known('promised', 'Promised to programs', limit ? m.of('CommittedBytes') : null, 'memory', { of: limit, state: m.of('CommittedBytes') > limit * 0.9 ? 'warn' : 'good' }), known('swap', 'Moved to the disk', m.swap.length > 0 ? moved : null, 'memory', { of: sum(m.swap, (x) => x.total) })],
    doors: [door('Who holds the most', [...all.values()].sort((a, b) => b.bytes - a.bytes).slice(0, 15).map((x) => thingOf(x, `${Math.round(x.bytes / 1024 ** 2).toLocaleString('en')} MiB`))), door('Where it goes on the disk', m.swap.filter((x) => typeof x.path === 'string').map((x) => thing(`path:${x.path}`, basename(x.path), 'file', x.path)))], notes: [!m.told && 'Windows does not say how it is shared out.'],
  });
};
const zone = async ({ asked, people, total }, id) => {
  if (!Object.hasOwn(ZONES, id)) return nothing(`memory:${id}`, 'There is no such part of the memory'); const [name, what] = ZONES[id]; const bytes = zonesOf(await asked(), total)[id]; const parts = id === 'apps' ? familiesOf([...(await people()).values()], (x) => x.resident).filter((x) => x.weights.bytes > 0) : [];
  return object({ key: `memory:${id}`, name, kind: 'memory', what, road: [TOP, { key: 'memory', name: 'Memory' }], live: true, measures: parts.length > 0 ? [BYTES, CPU] : [], parts, facts: [known('bytes', 'Now', bytes, 'memory'), known('part', 'Of the memory', Math.round((bytes / total) * 1000) / 10, '%')], doors: id === 'cached' ? [door('Where these files are', [thing('files', 'Files', 'world')])] : [], notes: [parts.length > 0 && 'What several processes share is counted for each.'] });
};

// --- the files ---
const FILES = [TOP, { key: 'files', name: 'Files' }]; const letterOf = (v) => (v.DriveLetter ? `${typeof v.DriveLetter === 'number' ? String.fromCharCode(v.DriveLetter) : v.DriveLetter}`.toUpperCase() : null); const plain = (path) => { const p = normalize(path.replaceAll('/', '\\')); const at = `${p[0].toUpperCase()}${p.slice(1)}`; return ROOT.test(at) ? at : at.replace(/\\+$/, ''); };
const volumesOf = (m) => (storageOf(m).volumes ?? []).filter((v) => Number(v.Size) > 0).map((v) => ({ letter: letterOf(v), label: tidy(v.FileSystemLabel), type: v.FileSystem, total: Number(v.Size), free: Number(v.SizeRemaining) || 0 })); const calledVolume = (v) => (v.letter ? `${v.label ?? 'Disk'} (${v.letter}:)` : v.label ?? 'Kept aside by Windows');
export const guards = (home) => (path) => ROOT.test(path) || /^[A-Z]:\\(System Volume Information|\$Recycle\.Bin|Recovery|Config\.Msi)$/i.test(path) || (/^[A-Z]:\\Users\\[^\\]+$/i.test(path) && path.toLowerCase() !== home.toLowerCase() && !/\\Public$/i.test(path));
const files = async ({ m, home, on, warm }) => {
  await warm(); const all = volumesOf(m); const free = sum(all, (v) => v.free); const there = (p) => quietly(() => lstatSync(on(p)).isDirectory(), false); const drive = home.slice(0, 3); const START = [[home, 'Your home'], [drive, 'The first folder of all'], [`${drive}Program Files`, 'Programs'], [`${drive}ProgramData`, 'What programs keep'], [`${drive}Windows`, 'Windows'], [`${drive}Users`, 'People']];
  return object({
    key: 'files', name: 'Files', kind: 'world', what: 'The volumes of the machine, by what fills them', road: [TOP], measures: [SPACE], parts: [...all.map((v) => part(v.letter ? `path:${v.letter}:\\` : null, calledVolume(v), 'volume', { bytes: v.total - v.free }, v.type)), ...(free > 0 ? [part(null, 'Free', 'free', { bytes: free }, 'On all of them', { zone: 'free' })] : [])],
    facts: [known('total', 'Room of all of them', sum(all, (v) => v.total), 'bytes'), known('free', 'Free', free, 'bytes'), known('volumes', 'Volumes', all.length)], doors: [door('Start from', START.filter(([p]) => there(p)).map(([p, name]) => thing(`path:${p}`, name, 'folder', p)))],
  });
};
const roadTo = (path, home) => { const list = []; for (let up = dirname(path); up !== path; path = up, up = dirname(up)) list.unshift({ key: `path:${up}`, name: up === home ? 'Your home' : basename(up) || up }); return [...FILES, ...list]; };
const ownFacts = (s) => factsOf(s).filter((f) => f && !['mode', 'owner'].includes(f.id));
const path = async ({ m, people, count, guarded, home, on, time, warm }, asked) => {
  if (!/^[A-Z]:[\\/]/i.test(asked) || /[\0*?"<>|]|:.*:/.test(asked)) return nothing(`path:${asked}`, 'A path starts with the letter of a disk, such as C:\\'); const at = plain(asked); const s = quietly(() => lstatSync(on(at))); if (!s) return nothing(`path:${at}`, 'There is no such file, or this user may not see it');
  const kind = KIND(s); const [who] = await Promise.all([people(), warm()]); const low = at.toLowerCase(); const inside = (f) => f && (f.toLowerCase() === low || (kind === 'folder' && !ROOT.test(at) && f.toLowerCase().startsWith(`${low}\\`))); const v = volumesOf(m).find((x) => x.letter === at[0].toUpperCase());
  const base = { key: `path:${at}`, name: at === home ? 'Your home' : basename(at) || at, kind, road: roadTo(at, home) }; const where = known('volume', 'Volume', v && `${calledVolume(v)}, ${v.type}`); const doors = [door(kind === 'folder' ? 'Programs that run from here' : 'Runs as', [...who.values()].filter((x) => inside(x.exe)).map((x) => thingOf(x))), door('Leads to', kind === 'link' ? [quietly(() => readlinkSync(on(at)))].filter(Boolean).map((to) => { const full = plain(/^[A-Z]:/i.test(to) ? to : join(dirname(at), to)); return thing(`path:${full}`, to, 'file', full); }) : [])];
  if (kind !== 'folder') return object({ ...base, what: WORD[kind], facts: [known('size', 'Size', s.size, 'bytes'), known('blocks', 'Room it takes', s.blocks * 512, 'bytes'), ...ownFacts(s), where], doors });
  const list = quietly(() => readdirSync(on(at), { withFileTypes: true })); if (!list) return object({ ...base, what: 'A closed folder', facts: [...ownFacts(s), where], doors, notes: ['The user that runs Sonde may not look inside. Its own user or an administrator may.'] });
  const open = list.filter((e) => e.isDirectory()).map((e) => join(at, e.name)).filter((f) => !guarded(f)); const first = open.every((f) => !count.of(f)); const done = await count.work(open, time ?? (first ? 180 : 1000)); let [bytes, number, closed] = [0, 0, 0];
  const parts = list.map((e) => {
    const f = join(at, e.name); const it = quietly(() => lstatSync(on(f))); const own = (it?.blocks ?? 0) * 512; if (!e.isDirectory()) { bytes += own; number += 1; return part(`path:${f}`, e.name, it ? KIND(it) : 'file', { bytes: own, count: 1 }); }
    const c = guarded(f) ? null : count.of(f); if (!c) { closed += 1; return part(`path:${f}`, e.name, 'folder', { bytes: 0, count: 0 }, 'Not counted: open it to count it', { shut: true }); }
    bytes += c.bytes + own; number += c.files; closed += c.closed; return part(`path:${f}`, e.name, 'folder', { bytes: c.bytes + own, count: c.files }, `${countOf(c.files, 'file')}${c.done ? '' : ', still counting'}`, { counting: !c.done });
  });
  return object({ ...base, what: ROOT.test(at) ? 'The first folder of this disk' : 'Folder', measures: [SPACE, COUNT('Files')], parts, counting: !done, doors, facts: [known('bytes', done ? 'Room it takes' : 'Room counted so far', bytes, 'bytes'), known('files', done ? 'Files, those of its folders included' : 'Files counted so far', number), known('direct', 'Directly in it', list.length), ...ownFacts(s), where], notes: [closed > 0 && `${countOf(closed, 'folder')} not counted here: they are of another person, or of Windows itself. Open one to count it.`] });
};

// --- the devices ---
const CLASSES = { storage: 'Disks and volumes', display: 'Graphics and screens', network: 'Network', audio: 'Sound', input: 'Keyboards, mice and the like', camera: 'Cameras', printer: 'Printers', port: 'Ports', hub: 'USB', processor: 'Processor cores', security: 'Security', sensor: 'Sensors', accelerator: 'Accelerators', system: 'Parts of the board', other: 'Others' }; const DEVICES = [TOP, { key: 'devices', name: 'Devices' }];
const groupOf = (d) => (Object.hasOwn(CLASSES, d.kind) ? d.kind : 'other'); const tile = (d) => part(`device:${d.id}`, masked(d.name), 'device', { count: 1 }, d.maker ?? d.what);
const devices = async ({ tree }) => { const all = [...(await tree()).all.values()]; const by = Map.groupBy(all, groupOf); return object({ key: 'devices', name: 'Devices', kind: 'world', what: 'What this machine is made of, by what it does', road: [TOP], measures: [COUNT('Devices')], parts: Object.entries(CLASSES).filter(([id]) => by.has(id)).map(([id, name]) => part(`class:${id}`, name, 'device', { count: by.get(id).length }, countOf(by.get(id).length, 'device'), { group: id })), facts: [known('entries', 'Devices that Windows knows', all.length), known('wrong', 'Of them, with a problem', all.filter((d) => d.wrong).length)] }); };
const group = async ({ tree }, id) => { if (!Object.hasOwn(CLASSES, id)) return nothing(`class:${id}`, 'There is no such kind of device'); const list = [...(await tree()).all.values()].filter((d) => groupOf(d) === id); return object({ key: `class:${id}`, name: CLASSES[id], kind: 'device', what: countOf(list.length, 'device'), road: DEVICES, measures: [COUNT('Devices')], parts: list.map(tile) }); };
const device = async ({ tree, m }, id) => {
  const d = (await tree()).all.get(id); if (!d) return nothing(`device:${id}`, 'It was unplugged, or the machine restarted'); const net = d.kind === 'network' ? networksOf(m).find((n) => n.about === d.name) : null; const disk = d.kind === 'storage' ? disksOf(m).find((x) => x.name && d.name.includes(x.name)) : null;
  return object({ key: `device:${id}`, name: masked(d.name), kind: 'device', what: d.what, road: [...DEVICES, { key: `class:${groupOf(d)}`, name: CLASSES[groupOf(d)] }], facts: [known('maker', 'Maker', d.maker), known('numbers', 'Numbers', d.numbers), known('driver', 'Driver', d.driver), known('version', 'Version of its driver', d.about), known('size', 'Size', disk?.bytes, 'bytes'), known('medium', 'Medium', disk?.type), known('wrong', 'Problem', d.wrong ? `code ${d.wrong}` : null)], doors: [door('Its connections', net ? [thing(`interface:${net.id}`, net.id, 'interface')] : []), door('Its files', d.kind === 'storage' ? [thing('files', 'Volumes', 'world')] : [])], notes: ['Windows does not say, without a program of its own, what hangs from what.'] });
};
const link = async ({ m, talks, links, tree, warm }, name) => {
  await warm(); const n = networksOf(m).find((x) => x.id === name); if (!n) return nothing(`interface:${name}`, 'There is no such interface'); const own = links()[name]; const mine = (await talks()).filter((t) => t.there && own?.some((a) => a.address === t.here.host)); const d = [...(await tree()).all.values()].find((x) => x.kind === 'network' && x.name === n.about);
  return object({ key: `interface:${name}`, name, kind: 'interface', what: n.about ?? 'Network interface', road: NET, live: true, measures: [COUNT('Connections')], parts: byProgram(mine), facts: [known('address', 'Addresses', own?.map((a) => told(a.address)).join(', ')), known('state', 'State', n.state), known('speed', 'Speed', n.megabits, 'Mbit/s'), known('received', 'Received since startup', n.received, 'bytes'), known('sent', 'Sent since startup', n.sent, 'bytes'), known('count', 'Connections', mine.length)], doors: [door('Its device', d ? [thing(`device:${d.id}`, masked(d.name), 'device', d.what)] : []), door('The other end', hosts(mine).map(({ host: h, n: many }) => thing(`host:${h}`, h, 'host', countOf(many, 'connection'))))], notes: notes(mine) });
};

const PLACES = { processes, memory, files, devices, network }; PLACES.machine = machine(PLACES); const WHAT = { places: PLACES, kinds: { family, process: one, memory: zone, path, class: group, device, host, port, interface: link, find }, form: { process: /^\d{1,10}$/, port: /^\d{1,5}$/ } };
// `m` and `run`: what the system answers with (system.mjs), and `ask` puts a question of its own without waiting in line.
export const atlas = ({ m, run, ask, home = homedir(), links = networkInterfaces, now = Date.now, total = totalmem(), free = freemem, on = (p) => p, count, time } = {}) => {
  const keep = keeper(now); const put = async (words) => { const r = await ask(words); if (r.code === null || r.out === '') throw new Error(r.why ?? 'Windows gave no answer'); return r.out; };
  // What works now is what was spent since the last look.
  let last = null; const people = keep('people', 3000, async () => { const at = now(); const all = peopleIn(await put(PEOPLE), at); if (last) for (const p of all.values()) { const had = last.all.get(p.pid); if (had && had.born === p.born && at > last.at) p.cpu = Math.round(Math.max(0, p.spent - had.spent) / ((at - last.at) / 1000) * 1000) / 10; } last = { at, all }; return all; });
  const guarded = guards(home); const warm = async () => { await run?.warm?.(); };
  const ctx = {
    m, home, on, path, warm, total, example: 'C:\\Windows or ~\\Documents', guarded, people, time, links, talks: keep('talks', 4000, async () => talksIn(await put(TALKS), await people())), asked: keep('memory', 3000, async () => memoryIn(await put(MEMORY))), count: count ?? counter({ guarded, on, joined: join }),
    tree: keep('tree', 15_000, async () => { await warm(); return { all: new Map(devicesOf(m).map((d) => [d.id, d])) }; }), used: () => ({ used: total - free(), total }), disk: () => { const v = volumesOf(m).find((x) => x.letter === home[0]?.toUpperCase()); return v ? { total: v.total, free: v.free } : null; }, cores: coresHere,
    ways: () => networksOf(m).map((n) => n.id), linkOf: (address) => Object.entries(links()).find(([, list]) => list.some((a) => a.address === address))?.[0] ?? null,
  };
  return looking(WHAT, ctx);
};
