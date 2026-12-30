// FILES: volumes, folders and files, by the room they take. Names, sizes and dates only: what a file holds is never read.
//
// The size of a folder is counted while someone looks at it, a little at each look, and said to be unfinished until it is.
// macOS guards some folders (Documents, Photos, the data of other applications) and would ask the person at the screen:
// Sonde counts none of them by itself. It goes in when the person opens it.

import { lstatSync, readdirSync, readFileSync, readlinkSync, realpathSync, statfsSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, normalize } from 'node:path';
import { entriesIn, MOUNTS, mountsIn, ofClass, ROOM, roomIn } from './asks.mjs';
import { COUNT, countOf, door, known, nothing, object, part, SPACE, thing } from './object.mjs';
import { openedOf, processesOf, thingOf } from './processes.mjs';

const quietly = (read, otherwise = null) => { try { return read(); } catch { return otherwise; } };
// The same folder has two names on a Mac: the one people know is kept.
export const plain = (path) => { const p = normalize(path).replace(/(.)\/+$/, '$1'); return p.replace(/^\/System\/Volumes\/Data(?=\/(Users|Applications|Library|private|opt|usr)(\/|$))/, ''); };
const GUARDED = ['Desktop', 'Documents', 'Downloads', 'Movies', 'Music', 'Pictures', 'Library', '.Trash'];
const INSIDE = /^(Containers|Group Containers|Daemon Containers|Mail|Messages|Safari|Mobile Documents|CloudStorage|Calendars|Reminders|Photos|Cookies|HomeKit|Suggestions|IdentityServices|Metadata|PersonalizationPortrait|Sharing|Biome|StatusKit|Accounts|Assistant|Autosave Information|DuetExpertCenter|Shortcuts|Trial|IntelligencePlatform)$/;
const OTHERS = /^(AddressBook|CallHistory.*|MobileSync|com\.apple\..*|Knowledge|FileProvider|DifferentialPrivacy|CloudDocs|Dock|iCloud)$/;
export const guards = (home) => (path) => {
  if (/^\/(dev|net|home|Volumes|System\/Volumes)$/.test(path) || /\.photoslibrary$/.test(path)) return true;
  // The home of somebody else is theirs to open.
  if (!path.startsWith(`${home}/`)) return /^\/Users\/[^/]+$/.test(path) && path !== home && path !== '/Users/Shared';
  const way = path.slice(home.length + 1).split('/'); if (way.length === 1) return GUARDED.includes(way[0]);
  return way[0] === 'Library' && ((way.length === 2 && INSIDE.test(way[1])) || (way.length === 3 && way[1] === 'Application Support' && OTHERS.test(way[2])));
};

// --- how much a folder holds ---
const SLICE = 12; const pause = () => new Promise((done) => { setImmediate(done); });
export const counter = ({ guarded, now = () => performance.now(), most = 400 } = {}) => {
  const jobs = new Map();
  const start = (path) => ({ stack: [path], bytes: 0, files: 0, closed: 0, seen: new Set() });
  const step = (job) => {
    const folder = job.stack.pop(); const list = quietly(() => readdirSync(folder, { withFileTypes: true })); if (!list) { job.closed += 1; return; }
    for (const e of list) {
      const path = join(folder, e.name); if (e.isDirectory()) { if (guarded(path)) job.closed += 1; else job.stack.push(path); }
      // A file with several names takes its room once.
      const s = quietly(() => lstatSync(path)); if (!s) continue; if (s.nlink > 1 && !s.isDirectory()) { if (job.seen.has(s.ino)) continue; job.seen.add(s.ino); } job.bytes += s.blocks * 512; if (!e.isDirectory()) job.files += 1;
    }
    if (job.stack.length === 0) job.seen.clear();
  };
  return {
    of: (path) => { const j = jobs.get(path); return j ? { bytes: j.bytes, files: j.files, closed: j.closed, done: j.stack.length === 0 } : null; },
    // Each folder gets its turn, so that all of them take shape together. The server goes on answering in between.
    work: async (paths, time) => {
      for (const p of paths) { const had = jobs.get(p); jobs.delete(p); jobs.set(p, had ?? start(p)); } for (const k of jobs.keys()) { if (jobs.size <= most) break; jobs.delete(k); }
      const until = now() + time; let left = paths.map((p) => jobs.get(p)).filter((j) => j.stack.length > 0);
      while (left.length > 0 && now() < until) { const stop = now() + SLICE; for (let i = 0; now() < stop && left.length > 0; i += 1) { const j = left[i % left.length]; step(j); if (j.stack.length === 0) left = left.filter((x) => x !== j); } await pause(); }
      return left.length === 0;
    },
    forget: (path) => { for (const k of jobs.keys()) if (k === path || k.startsWith(`${path}/`)) jobs.delete(k); },
  };
};

// --- the volumes ---
const mediaOf = async (ask) => new Map((await ask(ofClass('IOMedia', true), 10_000, entriesIn)).map((e) => [e.has.get('BSD Name')?.replaceAll('"', ''), e]));
export const mountsOf = (ask) => ask(MOUNTS, 5000, mountsIn);
const roomOf = (path) => quietly(() => { const s = statfsSync(path); return { total: s.blocks * s.bsize, free: s.bavail * s.bsize }; });
const VOLUME = { '/': ['macOS', 'The system itself, sealed: nobody writes there'], '/System/Volumes/Data': ['Your files and applications', 'What you, your applications and the system write'], '/System/Volumes/VM': ['Swap files', 'Memory moved to the disk'], '/System/Volumes/Preboot': ['Preboot', 'What starts the Mac'], '/System/Volumes/Update': ['Updates', 'Updates being prepared'] };
// macOS shows two volumes as one: these folders of the first are on the second, and only this list says so.
const DATA = '/System/Volumes/Data'; const joined = (() => { let list = null; return () => { list ??= (quietly(() => readFileSync('/usr/share/firmlinks', 'utf8'), '')).split('\n').map((l) => l.split('\t')[0]).filter(Boolean); return list; }; })();
export const volumeOf = async (ask, path, dev) => {
  const mounts = await mountsOf(ask); const own = mounts.filter((m) => quietly(() => lstatSync(m.path).dev) === dev); if (own.length <= 1) return own[0] ?? null;
  const at = path.startsWith(`${DATA}/`) || path === DATA || joined().some((l) => path === l || path.startsWith(`${l}/`)) ? DATA : '/'; return own.find((m) => m.path === at) ?? own[0];
};
export const diskUse = () => roomOf('/System/Volumes/Data') ?? roomOf('/');
const ROAD = [{ key: 'machine', name: 'This Mac' }, { key: 'files', name: 'Files' }];

export const files = async ({ ask, home = homedir() }) => {
  const [list, rooms] = await Promise.all([mountsOf(ask), ask(ROOM, 5000, roomIn)]); const mounts = list.map((m) => ({ ...m, used: rooms.get(m.disk) ?? 0, whole: m.disk.match(/^disk\d+/)?.[0] })); const start = mounts.find((m) => m.path === '/'); const all = roomOf('/');
  // The volumes of one APFS disk share its free room: it is there once.
  const own = mounts.filter((m) => m.whole === start?.whole && (m.path === '/' || m.path.startsWith('/System/Volumes/'))); const used = own.reduce((s, m) => s + m.used, 0); const others = mounts.filter((m) => m.path.startsWith('/Volumes/'));
  const free = all.free; const rest = Math.max(0, all.total - used - free);
  return object({
    key: 'files', name: 'Files', kind: 'world', what: 'The startup disk, by what fills it', road: ROAD.slice(0, 1), measures: [SPACE],
    parts: [...own.map((m) => part(`path:${m.path}`, VOLUME[m.path]?.[0] ?? basename(m.path), 'volume', { bytes: m.used }, VOLUME[m.path]?.[1] ?? m.path)), part(null, 'Free', 'free', { bytes: free }, 'Shared by all of them', { zone: 'free' }), ...(rest > 0 ? [part(null, 'Not told', 'free', { bytes: rest }, 'Snapshots, recovery and what macOS keeps aside', { zone: 'other' })] : [])],
    facts: [known('total', 'Room of the disk', all.total, 'bytes'), known('free', 'Free', free, 'bytes'), known('volumes', 'Volumes in use', mounts.length)],
    doors: [door('Start from', [[home, 'Your home'], ['/Applications', 'Applications'], [join(home, 'Library'), 'Your library'], ['/Library', 'Library of the machine'], ['/System', 'System'], ['/private/tmp', 'Temporary files'], ['/usr', 'Unix programs']].map(([p, name]) => thing(`path:${p}`, name, 'folder', p))), door('Other volumes', others.map((m) => thing(`path:${m.path}`, basename(m.path), 'volume', m.path))), door('Images mounted by the system', mounts.filter((m) => !own.includes(m) && !others.includes(m)).map((m) => thing(`path:${m.path}`, basename(m.path), 'volume', m.path)))],
  });
};

// --- a folder, a file ---
const KIND = (s) => (s.isDirectory() ? 'folder' : s.isSymbolicLink() ? 'link' : s.isFile() ? 'file' : 'device-file'); const WORD = { folder: 'Folder', link: 'Link', file: 'File', 'device-file': 'Not a file: a way to a device or a program' };
const roadTo = (path, home) => { const list = []; for (let p = dirname(path); p !== path; path = p, p = dirname(p)) list.unshift({ key: `path:${p}`, name: p === home ? 'Your home' : basename(p) || 'macOS disk' }); return [...ROAD, ...list]; };
const bits = (mode) => 'rwxrwxrwx'.replace(/./g, (c, i) => ((mode >> (8 - i)) & 1 ? c : '-'));
const factsOf = (s) => [known('modified', 'Changed', s.mtime.toISOString(), 'date'), known('made', 'Made', s.birthtime.toISOString(), 'date'), known('mode', 'Rights', bits(s.mode)), known('owner', 'Owner', s.uid === 0 ? 'root' : s.uid === process.getuid?.() ? 'you' : `user ${s.uid}`)];

export const path = async ({ ask, count, guarded, home = homedir(), time }, asked) => {
  if (!asked.startsWith('/') || asked.includes('\0')) return nothing(`path:${asked}`, 'A path starts with a slash');
  const at = plain(asked); const s = quietly(() => lstatSync(at)); if (!s) return nothing(`path:${at}`, 'There is no such file, or macOS does not let this program see it');
  const kind = KIND(s); const isApp = kind === 'folder' && at.endsWith('.app'); const base = { key: `path:${at}`, name: at === home ? 'Your home' : basename(at) || 'macOS disk', kind, road: roadTo(at, home) };
  const [people, opened, volume, media] = await Promise.all([processesOf(ask), openedOf(ask), volumeOf(ask, quietly(() => realpathSync(at), at), s.dev), mediaOf(ask)]); const inside = (p) => p === at || (kind === 'folder' && at !== '/' && p?.startsWith(`${at}/`));
  const runs = [...people.values()].filter((p) => inside(p.path)); const holds = [...opened].flatMap(([pid, list]) => { const n = list.filter((f) => f.how !== 'txt' && ['REG', 'DIR'].includes(f.type) && inside(f.name && plain(f.name))).length; const p = people.get(pid); return n && p ? [{ ...p, n }] : []; }).sort((a, b) => b.n - a.n);
  const disk = volume && media.get(volume.disk); const doors = [
    door(kind === 'folder' ? 'Programs that run from here' : 'Runs as', runs.map((p) => thingOf(p))), door(kind === 'folder' ? 'Has files open here' : 'Open in', holds.map((p) => thingOf(p, kind === 'folder' ? countOf(p.n, 'file') : `process ${p.pid}`))),
    door('Leads to', kind === 'link' ? [quietly(() => readlinkSync(at))].filter(Boolean).map((to) => { const full = to.startsWith('/') ? to : join(dirname(at), to); return thing(`path:${full}`, to, 'file', full); }) : []), door('Lives on', disk ? [thing(`device:${disk.id}`, VOLUME[volume.path]?.[0] ?? basename(volume.path), 'device', volume.disk)] : []),
  ];
  const told = 'Only the files of your own processes are told: another user may have it open too.';
  if (kind !== 'folder') return object({ ...base, what: WORD[kind], facts: [known('size', 'Size', s.size, 'bytes'), known('blocks', 'Room it takes', s.blocks * 512, 'bytes'), ...factsOf(s), known('names', 'Names it has', s.nlink > 1 ? s.nlink : null)], doors, notes: [told] });
  const list = quietly(() => readdirSync(at, { withFileTypes: true })); if (!list) return object({ ...base, what: 'A closed folder', facts: factsOf(s), doors, notes: ['macOS does not let Sonde look inside. Its own user or an administrator may, or you may give this right to the terminal that runs Sonde: System Settings, Privacy & Security, Files and Folders.'] });
  const folders = list.filter((e) => e.isDirectory()).map((e) => join(at, e.name)); const open = folders.filter((p) => !guarded(p)); const first = open.every((p) => !count.of(p));
  // The first look is quick, to have something to show; the next ones count for longer.
  const done = await count.work(open, time ?? (first ? 180 : 1000)); let bytes = 0; let number = 0; let closed = 0;
  const parts = list.map((e) => {
    const p = join(at, e.name); const one = quietly(() => lstatSync(p)); const own = (one?.blocks ?? 0) * 512; if (!e.isDirectory()) { bytes += own; number += 1; return part(`path:${p}`, e.name, one ? KIND(one) : 'file', { bytes: own, count: 1 }); }
    const c = count.of(p); if (!c) { closed += 1; return part(`path:${p}`, e.name, 'folder', { bytes: 0, count: 0 }, 'Not counted: open it to count it', { shut: true }); }
    bytes += c.bytes + own; number += c.files; closed += c.closed; return part(`path:${p}`, e.name, 'folder', { bytes: c.bytes + own, count: c.files }, `${countOf(c.files, 'file')}${c.done ? '' : ', still counting'}`, { counting: !c.done });
  });
  return object({
    ...base, what: isApp ? 'Application' : at === '/' ? 'The first folder of all' : 'Folder', measures: [SPACE, COUNT('Files')], parts, counting: !done, doors,
    facts: [known('bytes', done ? 'Room it takes' : 'Room counted so far', bytes, 'bytes'), known('files', done ? 'Files, those of its folders included' : 'Files counted so far', number), known('direct', 'Directly in it', list.length), ...factsOf(s)],
    notes: [closed > 0 && `${countOf(closed, 'folder')} not counted here: macOS guards them, or they belong to another user. Open one to count it: macOS may then ask you.`, 'Copies that share their room on the disk are counted each time.'],
  });
};
