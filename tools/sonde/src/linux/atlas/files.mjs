// FILES: volumes, folders and files, by the room they take. Names, sizes and dates only: what a file holds is never read.
//
// The size of a folder is counted while someone looks at it, a little at each look, and said to be unfinished until it is.
// What belongs to another person, what the kernel makes up (/proc, /sys, /dev) and the other volumes are not counted by
// themselves: Sonde goes in when the person opens them. A volume that is on another machine may never answer, and its room
// is not asked for.

import { lstatSync, readdirSync, readlinkSync, statfsSync } from 'node:fs';
import { basename, dirname, join, normalize } from 'node:path';
import { factsOf, KIND, quietly, WORD } from '../../atlas/folder.mjs';
import { COUNT, countOf, door, known, nothing, object, part, SPACE, sum, thing } from '../../atlas/object.mjs';
import { gone, isPath } from './proc.mjs';
import { thingOf } from '../../atlas/processes.mjs';

const plain = (path) => normalize(path).replace(/(.)\/+$/, '$1'); const under = (path, folder) => path === folder || path.startsWith(folder === '/' ? '/' : `${folder}/`);
const MADE_UP = ['/proc', '/sys', '/dev'];
export const guards = (home, mounts) => (path) => MADE_UP.some((f) => under(path, f)) || (/^(\/home\/[^/]+|\/root)$/.test(path) && path !== home) || mounts().some((m) => m.path === path);
const room = (on) => (m) => (m.far ? null : quietly(() => { const s = statfsSync(on(m.path)); const total = s.blocks * s.bsize; return total > 0 ? { total, free: s.bavail * s.bsize, used: total - s.bfree * s.bsize } : null; }));
// A volume may be mounted in several places: it takes its room once, at the first of them.
const volumesOf = (mounts, on) => { const seen = new Set(); return mounts.filter((m) => !m.system && !m.inMemory).sort((a, b) => a.path.length - b.path.length).flatMap((m) => { const own = m.source.startsWith('/') ? m.source : m.dev; if (seen.has(own)) return []; const r = room(on)(m); if (r || m.far) seen.add(own); return r || m.far ? [{ ...m, ...r }] : []; }); };
const calledVolume = (m) => (m.path === '/' ? 'System' : m.path);
export const diskUse = ({ mounts, on }) => { const m = mounts().find((x) => x.path === '/'); return m ? room(on)(m) : null; };
const ROAD = [{ key: 'machine', name: 'This machine' }, { key: 'files', name: 'Files' }]; const nameOf = (path, home) => (path === home ? 'Your home' : basename(path) || 'System disk');
const START = [['/etc', 'Settings of the machine'], ['/var/log', 'Journals'], ['/var/lib', 'What services keep'], ['/tmp', 'Temporary files'], ['/usr', 'Programs of the system'], ['/opt', 'Programs added by hand']];

export const files = async ({ mounts, on, home }) => {
  const list = mounts(); const own = volumesOf(list, on); const near = own.filter((m) => m.total); const free = sum(near, (m) => m.free); const total = sum(near, (m) => m.total); const kept = Math.max(0, total - free - sum(near, (m) => m.used)); const memory = list.filter((m) => m.inMemory); const there = (path) => quietly(() => lstatSync(on(path)).isDirectory(), false); const tell = (m) => thing(`path:${m.path}`, m.path, 'volume', m.type);
  return object({
    key: 'files', name: 'Files', kind: 'world', what: near.length > 1 ? 'The volumes of the machine, by what fills them' : 'The disk, by what fills it', road: ROAD.slice(0, 1), measures: [SPACE],
    parts: [...near.map((m) => part(`path:${m.path}`, calledVolume(m), 'volume', { bytes: m.used }, `${m.path}, ${m.type}${m.how.includes('ro') ? ', only read' : ''}`)), ...(free > 0 ? [part(null, 'Free', 'free', { bytes: free }, near.length > 1 ? 'On all of them' : null, { zone: 'free' })] : []), ...(kept > 0 ? [part(null, 'Kept aside', 'free', { bytes: kept }, 'For the administrator, so that a full disk can still be repaired', { zone: 'other' })] : [])],
    facts: [known('total', near.length > 1 ? 'Room of all of them' : 'Room of the disk', total, 'bytes'), known('free', 'Free', free, 'bytes'), known('volumes', 'Volumes in use', own.length)],
    doors: [door('Start from', [...(home && there(home) ? [[home, 'Your home']] : []), ['/', 'The first folder of all'], ...START.filter(([f]) => there(f))].map(([f, name]) => thing(`path:${f}`, name, 'folder', f))), door('On another machine', own.filter((m) => m.far).map(tell)), door('Folders that live in memory', memory.map(tell))],
    notes: [own.some((m) => m.far) && 'The room of a volume on another machine is not asked for: that machine may never answer.'],
  });
};

// --- a folder, a file ---
const roadTo = (path, home) => { const list = []; for (let up = dirname(path); up !== path; path = up, up = dirname(up)) list.unshift({ key: `path:${up}`, name: nameOf(up, home) }); return [...ROAD, ...list]; };
export const path = async ({ p, people, opened, tree, mounts, count, guarded, on, home, time }, asked) => {
  if (!asked.startsWith('/') || asked.includes('\0')) return nothing(`path:${asked}`, 'A path starts with a slash');
  const at = plain(asked); const above = p.m.real(dirname(at).slice(1)); const s = above === null ? null : quietly(() => lstatSync(on(at))); if (!s) return nothing(`path:${at}`, 'There is no such file, or this user may not see it');
  const kind = KIND(s); const real = kind === 'link' ? join('/', above, basename(at)) : join('/', p.m.real(at.slice(1)) ?? at); const [who, fds, { all, nodes }] = await Promise.all([people(), opened(), tree()]); const inside = (f) => f === real || (kind === 'folder' && at !== '/' && f?.startsWith(`${real}/`));
  const runs = [...who.values()].filter((x) => inside(x.exe)); const holds = [...fds].flatMap(([pid, list]) => { const n = (list ?? []).filter((f) => isPath(f) && inside(gone(f))).length; const x = who.get(pid); return n && x ? [{ ...x, n }] : []; }).sort((a, b) => b.n - a.n);
  const volume = mounts().filter((m) => under(real, m.path)).sort((a, b) => b.path.length - a.path.length)[0]; const disk = volume && (nodes.get(volume.source) ?? [...all.values()].find((e) => e.kind === 'block' && e.dev === volume.dev)); const itself = nodes.get(at); const base = { key: `path:${at}`, name: nameOf(at, home), kind, road: roadTo(at, home) };
  const doors = [
    door(kind === 'folder' ? 'Programs that run from here' : 'Runs as', runs.map((x) => thingOf(x))), door(kind === 'folder' ? 'Has files open here' : 'Open in', holds.map((x) => thingOf(x, kind === 'folder' ? countOf(x.n, 'file') : `process ${x.pid}`))),
    door('Leads to', kind === 'link' ? [quietly(() => readlinkSync(on(at)))].filter((to) => to?.match(/^(?!\w+:\[)/)).map((to) => { const full = to.startsWith('/') ? plain(to) : join(dirname(at), to); return thing(`path:${full}`, to, 'file', full); }) : []), door('Is the way to', itself ? [thing(`device:${itself.id}`, itself.name, 'device', itself.kind)] : []), door('Lives on', disk ? [thing(`device:${disk.id}`, disk.name, 'device', disk.node)] : []),
  ];
  const where = known('volume', 'Volume', volume && `${volume.path}, ${volume.type}${volume.inMemory ? ', in memory' : ''}`); const some = [...fds.values()].some((x) => x === null) && 'Only the files of the processes this user may see are told: another user may have it open too.';
  if (kind !== 'folder') return object({ ...base, what: WORD[kind], facts: [known('size', 'Size', kind === 'device-file' ? null : s.size, 'bytes'), known('blocks', 'Room it takes', s.blocks * 512, 'bytes'), ...factsOf(s), known('names', 'Names it has', s.nlink > 1 ? s.nlink : null), where], doors, notes: [some] });
  const list = quietly(() => readdirSync(on(at), { withFileTypes: true })); if (!list) return object({ ...base, what: 'A closed folder', facts: [...factsOf(s), where], doors, notes: ['The user that runs Sonde may not look inside. Its own user or an administrator may.'] });
  const folders = list.filter((e) => e.isDirectory()).map((e) => join(at, e.name)); const open = folders.filter((f) => !guarded(f)); const first = open.every((f) => !count.of(f));
  // The first look is quick, to have something to show; the next ones count for longer.
  const done = await count.work(open, time ?? (first ? 180 : 1000)); let bytes = 0; let number = 0; let closed = 0; const unreal = MADE_UP.slice(0, 2).some((f) => under(at, f));
  const parts = list.map((e) => {
    const f = join(at, e.name); const it = quietly(() => lstatSync(on(f))); const own = (it?.blocks ?? 0) * 512; if (!e.isDirectory()) { bytes += own; number += 1; return part(`path:${f}`, e.name, it ? KIND(it) : 'file', { bytes: own, count: 1 }); }
    const c = guarded(f) ? null : count.of(f); if (!c) { closed += 1; return part(`path:${f}`, e.name, 'folder', { bytes: 0, count: 0 }, 'Not counted: open it to count it', { shut: true }); }
    bytes += c.bytes + own; number += c.files; closed += c.closed; return part(`path:${f}`, e.name, 'folder', { bytes: c.bytes + own, count: c.files }, `${countOf(c.files, 'file')}${c.done ? '' : ', still counting'}`, { counting: !c.done });
  });
  return object({
    ...base, what: at === '/' ? 'The first folder of all' : 'Folder', measures: [SPACE, COUNT('Files')], parts, counting: !done, doors,
    facts: [known('bytes', done ? 'Room it takes' : 'Room counted so far', bytes, 'bytes'), known('files', done ? 'Files, those of its folders included' : 'Files counted so far', number), known('direct', 'Directly in it', list.length), ...factsOf(s), where],
    notes: [unreal && 'The kernel makes these files up when they are read: they take no room.', !unreal && closed > 0 && `${countOf(closed, 'folder')} not counted here: they are of another user, of another volume, or made up by the kernel. Open one to count it.`, some],
  });
};
