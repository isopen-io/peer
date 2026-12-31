// WHAT THE ATLAS OF LINUX READS: the files where the kernel says what runs, what is open, and who talks to whom. No
// program is run, and everything is under one root: "/" for this machine, any folder for a test.
//
// The words a program was started with (/proc/<pid>/cmdline, environ) are never opened: people type passwords there. A
// file that is refused is null, so that "not told" is never taken for "nothing".

import { readdirSync, readFileSync, readlinkSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { quietly } from '../../atlas/folder.mjs';
import { masked } from '../../atlas/object.mjs';
import { clean } from '../../root.mjs';

const TICKS = 100; const KB = 1024; const SLICE = 12; const pause = () => new Promise((done) => { setImmediate(done); });
// Thousands of small files: the server answers others in between.
export const each = async (list, f) => { const out = []; let until = performance.now() + SLICE; for (const x of list) { out.push(f(x)); if (performance.now() > until) { await pause(); until = performance.now() + SLICE; } } return out; };

export const reading = (m) => {
  const on = (path) => join(m.base, path);
  return {
    m, text: (path) => quietly(() => readFileSync(on(path), 'utf8')), later: (path) => readFile(on(path), 'utf8').catch(() => null),
    list: (path) => quietly(() => readdirSync(on(path))), points: (path) => quietly(() => readlinkSync(on(path))),
  };
};
const lines = (text) => (text ?? '').split('\n').filter(Boolean);
export const figures = (text) => Object.fromEntries(lines(text).flatMap((l) => { const x = l.match(/^([\w()]+):\s+(\d+)(?: kB)?$/); return x ? [[x[1], Number(x[2]) * (l.endsWith('kB') ? KB : 1)]] : []; }));

// --- one process ---
// Its name stands between parentheses, and may hold some itself.
export const statIn = (text) => {
  const from = text?.indexOf('(') ?? -1; const to = text?.lastIndexOf(')') ?? -1; if (from < 0 || to < from) return null; const f = text.slice(to + 2).trim().split(/\s+/);
  return { called: text.slice(from + 1, to), state: f[0], parent: Number(f[1]), ticks: Number(f[11]) + Number(f[12]), threads: Number(f[17]), started: Number(f[19]) / TICKS };
};
// The unit or the container it runs in; null when that says no more than its name.
const unescaped = (t) => t.replace(/\\x([0-9a-f]{2})/gi, (_, x) => String.fromCharCode(parseInt(x, 16)));
export const familyIn = (cgroup) => {
  const all = lines(cgroup).map((l) => l.split(':')); const path = (all.find((x) => x[0] === '0' && x[2] !== '/') ?? all.find((x) => x[1] === 'name=systemd') ?? all.find((x) => x[1]?.split(',').includes('pids')))?.slice(2).join(':') ?? '';
  const box = path.match(/(?:^|[/-])([0-9a-f]{64})(?:\.scope)?(?:\/|$)/)?.[1]; if (box) return `Container ${box.slice(0, 12)}`;
  const last = path.split('/').filter((x) => /\.(service|scope)$/.test(x) && !/^(user@\d+\.service|session-[^/]*\.scope|init\.scope)$/.test(x)).at(-1); if (!last) return null;
  const name = clean(unescaped(last.replace(/\.(service|scope)$/, ''))).replace(/^app-(?:(?:gnome|KDE|flatpak|dbus)-)?/, '').replace(/@.*$/, '').replace(/-(\d+|[\da-f]{8,})$/i, ''); return masked(name) || null;
};
// A program may give itself another name, with words of a person in it: the file it runs has the last word, and otherwise
// only the first word is kept.
export const callOf = (exe, called) => masked(clean(exe ? basename(exe).replace(/^memfd:/, '') : called.split(' ')[0]).replace(/^-/, '')) || 'unnamed';

const one = (p, pid, users) => {
  const stat = statIn(p.text(`proc/${pid}/stat`)); if (!stat) return null; const status = p.text(`proc/${pid}/status`); const f = figures(status); const uid = status?.match(/^Uid:\s+(\d+)/m)?.[1] ?? null;
  const exe = p.points(`proc/${pid}/exe`)?.replace(/ \(deleted\)$/, '').replace(/^\/memfd:/, 'memfd:') ?? null; const kernel = pid === 2 || stat.parent === 2; const name = kernel ? masked(clean(stat.called)) : callOf(exe, stat.called);
  return {
    pid, parent: stat.parent, state: stat.state, threads: stat.threads, ticks: stat.ticks, started: stat.started, exe, name, kernel, user: uid === null ? null : users.get(uid) ?? `user ${uid}`, family: kernel ? 'Kernel' : familyIn(p.text(`proc/${pid}/cgroup`)) ?? name,
    // What is its own: what it shares with others, such as libraries, would be counted for each of them.
    own: f.RssAnon ?? f.VmRSS ?? 0, swapped: f.VmSwap ?? 0, shared: f.RssShmem ?? 0, bytes: (f.RssAnon ?? f.VmRSS ?? 0) + (f.VmSwap ?? 0), resident: f.VmRSS ?? 0,
  };
};
const upOf = (p) => Number(p.text('proc/uptime')?.split(' ')[0] ?? 0);
const usersOf = (p) => new Map(lines(p.text('etc/passwd')).map((l) => l.split(':')).filter((f) => f.length > 3).map((f) => [f[2], clean(f[0])]));
// The part of a core each one takes is between two looks: `before` is the last one.
export const lookAtAll = async (p, before) => {
  const users = usersOf(p); const at = upOf(p); const pids = (p.list('proc') ?? []).filter((n) => /^\d+$/.test(n)).map(Number).sort((a, b) => a - b);
  const all = new Map((await each(pids, (pid) => one(p, pid, users))).filter(Boolean).map((x) => [x.pid, x])); const passed = before ? at - before.at : 0;
  for (const x of all.values()) { const had = before?.all.get(x.pid); x.up = Math.max(0, at - x.started); x.cpu = had && had.started === x.started && passed > 0 ? Math.round(Math.max(0, x.ticks - had.ticks) / TICKS / passed * 1000) / 10 : 0; }
  return { at, all };
};

// --- what each one has open ---
// → Map(pid → [the names, as the kernel gives them], or null when that is refused). What Sonde itself opens there to answer is not shown.
export const openedBy = async (p, pids) => new Map((await each(pids, (pid) => { const list = p.list(`proc/${pid}/fd`); return [pid, list && list.map((n) => p.points(`proc/${pid}/fd/${n}`)).filter((n) => n && !(pid === process.pid && /^\/proc(\/|$)/.test(n)))]; })));
export const gone = (name) => name.replace(/ \(deleted\)$/, ''); export const isPath = (name) => name.startsWith('/') && !name.startsWith('/memfd:') && !name.startsWith('/dev/');

// How the memory of one is laid out → [{ name, bytes, regions, file }]. Each page that several share counts for its part.
const SORT = [[/^\[heap\]/, 'Heap'], [/^\[stack/, 'Stack'], [/^\[(vdso|vvar|vsyscall)/, 'Given by the kernel'], [/^\[anon:/, 'Its own data'], [/^(\/dev\/shm\/|\/memfd:|\/SYSV|\/dev\/zero)/, 'Shared with others'], [/^\/dev\//, 'Devices'], [/^$/, 'Its own data']];
export const layoutIn = (text, exe) => {
  const all = new Map(); const files = new Set(); let now = null;
  for (const l of (text ?? '').split('\n')) {
    const head = l.match(/^[0-9a-f]+-[0-9a-f]+ \S+ \S+ \S+ \d+\s*(.*)$/); const size = !head && now && l.match(/^Pss:\s+(\d+) kB/);
    if (head) { const file = gone(head[1]); const name = SORT.find(([form]) => form.test(file))?.[1] ?? (file === exe ? 'Its program' : /\.so(\.|$)/.test(file) ? 'Libraries' : 'Files'); if (isPath(file) && file !== exe) files.add(file); now = all.get(name) ?? { name, bytes: 0, regions: 0 }; all.set(name, now); now.regions += 1; } else if (size) now.bytes += Number(size[1]) * KB;
  }
  return { parts: [...all.values()], files: [...files] };
};

// --- connections ---
const STATE = { '01': 'ESTABLISHED', '0A': 'LISTEN' }; const PASSING = ['06', '0C'];
const word = (h) => h.match(/../g).reverse().join('');
const hostIn = (hex) => {
  const four = (h) => word(h).match(/../g).map((b) => parseInt(b, 16)).join('.'); if (hex.length === 8) return four(hex);
  if (/^0{16}0{4}FFFF/i.test(hex.slice(0, 16) + word(hex.slice(16, 24)))) return four(hex.slice(24));
  const g = hex.match(/.{8}/g).map(word).join('').match(/.{4}/g).map((x) => parseInt(x, 16).toString(16)); const runs = [...g.map((x) => (x === '0' ? '0' : '1')).join('').matchAll(/0{2,}/g)].sort((a, b) => b[0].length - a[0].length || a.index - b.index);
  if (runs.length === 0) return g.join(':'); return `${g.slice(0, runs[0].index).join(':')}::${g.slice(runs[0].index + runs[0][0].length).join(':')}`;
};
const endIn = (text) => { const [host, port] = text.split(':'); return { host: hostIn(host), port: String(parseInt(port, 16)) }; };
const EVERY = /^(0\.0\.0\.0|::)$/;
// "0100007F:1F90" → its two ends. A socket without another end waits for whoever calls.
export const socketsIn = (text, protocol) => lines(text).slice(1).flatMap((l) => {
  const f = l.trim().split(/\s+/); if (f.length < 10 || !/^[0-9A-F]+:[0-9A-F]{4}$/i.test(f[1]) || PASSING.includes(f[3])) return []; const [here, there] = [endIn(f[1]), endIn(f[2])]; const alone = there.port === '0';
  return [{ protocol, state: alone ? 'LISTEN' : STATE[f[3]] ?? 'OTHER', here: { ...here, host: EVERY.test(here.host) ? '*' : here.host }, there: alone ? null : there, uid: f[7], socket: f[9] }];
});
const TABLES = [['tcp', 'TCP'], ['tcp6', 'TCP'], ['udp', 'UDP'], ['udp6', 'UDP']];
// A container has a network of its own: each is asked once, through one of its processes.
export const talksIn = async (p, all, opened) => {
  const ways = new Map([['', 'proc/net']]); const mine = p.points('proc/self/ns/net'); for (const { pid, kernel } of all.values()) { const ns = kernel ? null : p.points(`proc/${pid}/ns/net`); if (ns && ns !== mine && !ways.has(ns)) ways.set(ns, `proc/${pid}/net`); }
  const by = new Map(); for (const [pid, list] of opened) for (const n of list ?? []) { const s = n.match(/^socket:\[(\d+)\]$/)?.[1]; if (s && !by.has(s)) by.set(s, pid); }
  const users = usersOf(p); const tables = await Promise.all([...ways.values()].flatMap((at) => TABLES.map(async ([file, protocol]) => socketsIn(await p.later(`${at}/${file}`), protocol))));
  return tables.flat().map((t) => ({ ...t, p: all.get(by.get(t.socket)) ?? null, user: users.get(t.uid) ?? `user ${t.uid}` }));
};

// --- what is mounted ---
const NOT_ROOM = /^(proc|sysfs|devtmpfs|devpts|cgroup2?|pstore|efivarfs|bpf|debugfs|tracefs|securityfs|configfs|fusectl|mqueue|hugetlbfs|binfmt_misc|autofs|rpc_pipefs|nsfs|selinuxfs|fuse\.(portal|gvfsd-fuse))$/;
const FAR = /^(nfs\d?|cifs|smb3?|afs|ceph|9p|fuse\..+|glusterfs|ncpfs)$/; const octal = (t) => t.replace(/\\([0-7]{3})/g, (_, x) => String.fromCharCode(parseInt(x, 8)));
export const mountsIn = (text) => {
  const at = new Map(); for (const l of lines(text)) { const [left, right] = l.split(' - '); const f = left.split(' '); const [type, source] = (right ?? '').split(' '); if (f.length < 6 || !type) continue; at.set(octal(f[4]), { path: octal(f[4]), dev: f[2], from: octal(f[3]), how: f[5].split(','), type, source: octal(source ?? ''), inMemory: ['tmpfs', 'ramfs'].includes(type), system: NOT_ROOM.test(type), far: FAR.test(type) }); }
  return [...at.values()];
};
