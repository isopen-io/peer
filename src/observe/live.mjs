// A PROGRAM THAT RUNS: what it does to the system while it works. It is started in the sandbox, and a program of the system (strace, on
// Linux) writes down each thing it asks of the kernel: whom it calls and what it says in clear, the ports it opens, the files it reads,
// writes and looks for, the programs it starts, the libraries it loads on the way, the devices it opens.
//
// What is seen is a clue and no proof: the program is hostile until proven otherwise, it may do something else when it is watched, and it
// could write in the notes taken about it. What it did not do this time, it may do with other words.

import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { CODE_BOX, inFolder, inSandbox, P, run } from '../host.mjs';
import { visible } from '../rules.mjs';
import { taken } from '../scripts.mjs';
import { contractOf } from './contract.mjs';
import { hide } from './hide.mjs';
import { namesAsked, streamSays, talksOf } from './traffic.mjs';

export const SECONDS = 20; export const LONGEST = 600; const TRACE = 48 * 1024 ** 2; const LIST = 200; const SIDE = 4 * 1024 ** 2;

// --- the notes of strace ----------------------------------------------------------------------------
const ESC = { n: 10, r: 13, t: 9, v: 11, f: 12, a: 7, b: 8, '"': 34, '\\': 92 };
const bytesOf = (s) => { const out = []; for (let i = 0; i < s.length; i += 1) { if (s[i] !== '\\') { out.push(s.charCodeAt(i) & 255); continue; } const o = /^[0-7]{1,3}/.exec(s.slice(i + 1, i + 4)); if (o) { out.push(parseInt(o[0], 8) & 255); i += o[0].length; } else { i += 1; out.push(ESC[s[i]] ?? 63); } } return Buffer.from(out); };
const textOf = (s) => bytesOf(s).toString('utf8').replace(/[\p{C}]/gu, '?').slice(0, 400);
const QUOTED = /"((?:[^"\\]|\\.)*)"(\.\.\.)?/g;
// One line for each call, its two halves put together when another thread spoke between them.
const callsIn = function* (text) {
  const open = new Map();
  for (const line of text.split('\n')) {
    const m = /^(\d+)\s+([\d.]+) (.*)$/.exec(line); if (!m) continue; const [, pid, at, rest] = m; const cut = / <unfinished \.\.\.>$/.exec(rest); if (cut) { if (open.size < 10_000) open.set(pid, rest.slice(0, cut.index)); continue; }
    const again = /^<\.\.\. (\w+) resumed>\s?(.*)$/.exec(rest); let whole = rest; if (again) { const first = open.get(pid); open.delete(pid); if (!first) continue; whole = first + again[2]; }
    const c = /^(\w+)\((.*)\)\s+= (-?\d+|\?|0x[0-9a-f]+)(.*)$/.exec(whole); if (c) yield { pid, at: Number(at), name: c[1], args: c[2], result: Number(c[3]), more: c[4] };
  }
};
const ENDS = /^\d+<(TCP|UDP)(?:v6)?:\[(.+?)->(.+?)\]>/; const split = (a) => { const i = a.lastIndexOf(':'); return [a.slice(0, i).replace(/^\[|\]$/g, ''), Number(a.slice(i + 1))]; };
const addressIn = (args) => { const v4 = /sin_port=htons\((\d+)\), sin_addr=inet_addr\("([\d.]+)"\)/.exec(args); if (v4) return { to: v4[2], port: Number(v4[1]) }; const v6 = /sin6_port=htons\((\d+)\).*?inet_pton\(AF_INET6, "([^"]+)"/.exec(args); if (v6) return { to: v6[2], port: Number(v6[1]) }; const file = /sun_path=(@?)"((?:[^"\\]|\\.)*)"/.exec(args); return file ? { file: file[1] + textOf(file[2]) } : null; };
// What a call carried, at its full length: what was cut is filled, so that the next one is still read at its place.
const carried = (args, count) => { const pieces = []; let left = count; const all = [...args.matchAll(QUOTED)].filter((m) => !/(?:sin6?_addr=inet_addr\(|inet_pton\(AF_INET6, |sun_path=@?)$/.test(args.slice(Math.max(0, m.index - 30), m.index))); all.forEach((m, i) => { const b = bytesOf(m[1]); const long = Number(/^, iov_len=(\d+)/.exec(args.slice(m.index + m[0].length, m.index + m[0].length + 24))?.[1] ?? (i === all.length - 1 ? left : b.length)); const n = Math.min(left, Math.max(0, long)); pieces.push(n <= b.length ? b.subarray(0, n) : Buffer.concat([b, Buffer.alloc(n - b.length, 32)])); left -= n; }); return Buffer.concat(pieces); };
const SENDS = new Set(['write', 'writev', 'sendto', 'sendmsg', 'sendmmsg']); const TAKES = new Set(['read', 'readv', 'recvfrom', 'recvmsg', 'recvmmsg']); const WRITES = /O_WRONLY|O_RDWR|O_CREAT|O_TRUNC|O_APPEND/;
const NOISE = /^\/(?:proc\/(?:self|\d+|sys|meminfo|cpuinfo|stat|version_signature|filesystems)|sys\/(?:devices\/system\/(?:cpu|node)|fs\/cgroup|kernel\/mm)|usr\/(?:share\/(?:locale|zoneinfo|icu)|lib\/(?:locale|x86_64-linux-gnu\/gconv))|etc\/(?:ld\.so|localtime|nsswitch|host\.conf|passwd|group|gai\.conf))|^\/$|\.pyc$|\/__pycache__/; const PLAIN = /^\/dev\/(?:(?:null|zero|full|u?random|tty\d*|ptmx|std(?:in|out|err))$|(?:pts|shm|fd)(?:\/|$))/;

// → what the notes say. `shown(path)`: how a path of the sandbox is named to whoever reads.
export const readTrace = (text, { shown = (p) => p, skip = 0 } = {}) => {
  const views = new Map(); const waits = new Map(); const bound = new Map(); const names = new Map(); const sockets = new Map(); const failed = []; const programs = []; const files = { read: new Set(), written: new Set(), removed: new Set(), missing: new Set() }; const libraries = new Set(); const devices = new Set(); let first = null; let last = 0; let left = skip;
  const keep = (set, p) => { if (set.size < LIST * 5) set.add(shown(p)); };
  for (const c of callsIn(text)) {
    first ??= c.at; last = c.at; const { name, args, result, more } = c; const why = result === -1 ? /^\s*(E\w+)/.exec(more)?.[1] : null;
    if (name === 'execve' || name === 'execveat') { if (result !== 0) continue; if (left > 0) { left -= 1; continue; } const words = [...args.slice(args.indexOf('[')).matchAll(QUOTED)].map((m) => textOf(m[1])); if (programs.length < LIST) programs.push(hide(words.join(' ')).text.slice(0, 300)); continue; }
    if (name === 'connect') { const a = addressIn(args); if (!a) continue; if (a.file) { if (!/nscd/.test(a.file)) sockets.set(shown(a.file), why ?? 'reached'); continue; } if (a.port === 0) continue; if (why && !['EINPROGRESS', 'EINTR', 'EALREADY', 'EISCONN'].includes(why) && failed.length < LIST * 5) failed.push({ ...a, protocol: /^\d+<UDP/.test(args) ? 'udp' : 'tcp', sent: 0, received: 0, speaks: null, name: null, refused: true }); continue; }
    if (name === 'bind') { const a = addressIn(args); const id = /:\[(\d+)\]>/.exec(args)?.[1]; if (a?.port && result === 0) bound.set(id, { ...a, protocol: /^\d+<UDP/.test(args) ? 'udp' : 'tcp' }); if (a?.file && result === 0) sockets.set(shown(a.file), 'opened by it'); continue; }
    if (name === 'listen' && result === 0) { const a = bound.get(/:\[(\d+)\]>/.exec(args)?.[1]); const named = /<TCP(?:v6)?:\[(.+?)\]>/.exec(args)?.[1]; const at = a ?? (named?.includes(':') ? { to: split(named)[0], port: split(named)[1] } : null); if (at) waits.set(at.port, at.to); continue; }
    const ends = ENDS.exec(args);
    if (SENDS.has(name) || TAKES.has(name)) {
      const out = SENDS.has(name); if (result <= 0 && !(out && why && /^\d+<UDP/.test(args))) continue; const other = !ends && /^\d+<UDP/.test(args) ? addressIn(args) : null; if (!ends && !other?.port) continue; const [, protocol, mine, theirs] = ends ?? [null, 'UDP', '', '']; const [to, port] = ends ? split(theirs) : [other.to, other.port]; const key = `${protocol} ${mine}>${to}:${port}`;
      if (!views.has(key)) { if (views.size > 5000) continue; views.set(key, { protocol: protocol.toLowerCase(), mine, to, port, sent: 0, received: 0, out: [], back: [] }); } const v = views.get(key); const many = name.endsWith('mmsg'); const data = carried(args, many ? 65_536 : Math.max(result, 0)); const n = many ? data.length : Math.max(result, 0);
      if (protocol === 'UDP' && port === 53 && out) { const asked = namesAsked(data); asked?.names.forEach((x) => names.set(x, (names.get(x) ?? 0) + 1)); if (many) [...args.matchAll(QUOTED)].slice(1).forEach((m) => namesAsked(bytesOf(m[1]))?.names.forEach((x) => { if (!names.has(x)) names.set(x, 1); })); }
      if (out ? v.sent < SIDE : v.received < SIDE) (out ? v.out : v.back).push(data); v[out ? 'sent' : 'received'] += n; continue;
    }
    if (['open', 'openat', 'openat2', 'creat'].includes(name)) {
      const given = /"((?:[^"\\]|\\.)*)"/.exec(args)?.[1]; if (given === undefined) continue; const real = result >= 0 ? /^<(.+?)(?:<(?:char|block).*>)?>/.exec(more)?.[1] : null; const folder = /^(?:AT_FDCWD|\d+)<([^>]*)>/.exec(args)?.[1]; const asked = textOf(given); const path = real ? textOf(real).replace(/<(?:char|block) .*$/, '') : asked.startsWith('/') || !folder ? asked : `${textOf(folder)}/${asked}`;
      if (path.startsWith('/dev/')) { if (!PLAIN.test(path)) devices.add(`${path}${why ? ` (${why})` : ''}`); continue; } if (/\.(?:so(?:\.[\d.]+)?|dylib|node)$/.test(path)) { if (result >= 0) keep(libraries, path); continue; } if (NOISE.test(path)) continue;
      if (why === 'ENOENT') keep(files.missing, path); else if (result >= 0 && !/O_DIRECTORY/.test(args)) keep(WRITES.test(args) || name === 'creat' ? files.written : files.read, path); continue;
    }
    if (['unlink', 'unlinkat', 'rmdir'].includes(name) && result === 0) { const g = /"((?:[^"\\]|\\.)*)"/.exec(args)?.[1]; if (g) keep(files.removed, textOf(g)); }
    if (['rename', 'renameat', 'renameat2'].includes(name) && result === 0) { const g = [...args.matchAll(QUOTED)][1]?.[1]; if (g) keep(files.written, textOf(g)); }
  }
  // Both ends of an exchange may be here, when it calls itself: it is told once, by the one that called.
  const calls = []; const received = []; const flows = [...failed]; for (const v of views.values()) {
    const [host, own] = split(v.mine || ':0'); const asked = v.protocol === 'tcp' && waits.has(own); if (asked && [...views.values()].some((x) => x !== v && x.to === host && x.port === own && x.mine === `${v.to}:${v.port}`)) continue; const [out, back] = [Buffer.concat(v.out), Buffer.concat(v.back)];
    const said = v.protocol !== 'tcp' ? { speaks: v.port === 53 ? 'names (DNS)' : v.port === 443 ? 'encrypted (QUIC)' : null, name: null, calls: [] } : asked ? streamSays({ to: host, port: own, out: back, back: out }) : streamSays({ to: v.to, port: v.port, out, back }); (asked ? received : calls).push(...said.calls);
    if (!asked) flows.push({ protocol: v.protocol, to: v.to, port: v.port, sent: v.sent, received: v.received, speaks: said.speaks, name: said.name });
  }
  // What is its own comes first, what belongs to the system last.
  const far = (p) => (!p.startsWith('/') ? 0 : /^\/(usr|lib\w*|etc|opt|System|Library)\//.test(p) ? 2 : 1);
  const list = (s) => [...s].sort((a, b) => far(a) - far(b) || (a < b ? -1 : 1)).slice(0, LIST);
  return { kind: 'run', seconds: first === null ? 0 : Math.round((last - first) * 10) / 10, programs, names: [...names].map(([n, times]) => ({ name: n, times })), talks: talksOf(flows), contract: contractOf(calls), received: contractOf(received), waits: [...waits].map(([port, host]) => ({ port, host })), sockets: [...sockets].slice(0, LIST).map(([path, how]) => ({ path, how })), files: Object.fromEntries(Object.entries({ ...files, missing: new Set([...files.missing].filter((p) => !files.read.has(p) && !files.written.has(p))) }).map(([k, s]) => [k, list(s)])), libraries: list(libraries), devices: list(devices) };
};

// --- starting it ------------------------------------------------------------------------------------
let tracer; export const canTrace = () => { tracer ??= process.platform === 'linux' && run('strace', ['--version'], { timeout: 10_000 }).code === 0; return tracer ? null : process.platform === 'linux' ? 'strace is missing on this computer: install it with the manager of the system (apt install strace)' : 'a program is only watched while it runs on Linux, with strace. Here, look at one that already runs: peer observe <its name or number>'; };
// What a read or a write says of a file is left out as it is written: only the exchanges are wanted.
const KEPT = `awk 'length($0) < 400000 && ($3 !~ /^(read|write|readv|writev)[(]/ || $3 ~ /<(TCP|UDP)/)' | { head -c ${TRACE}; cat > /dev/null; }`;
const quoted = (t) => `'${t.replaceAll("'", "'\\''")}'`;
// `folder`: an empty folder of its own, without network, for a person's trial; without it, the work tree of the task, with the network
// that its checks have.
export const watchRun = async (words, { seconds = SECONDS, folder = null, read = [], network = false } = {}) => {
  const wrong = canTrace(); if (wrong) return { problem: wrong }; const wait = Math.min(LONGEST, Math.max(1, Math.round(seconds))); const name = `observed-${process.pid}-${Date.now()}`; const at = join(CODE_BOX, 'tmp'); const file = join(at, name);
  // The one outside ends the watch when a program that was left behind would hold it.
  const cmd = ['timeout', '-k', '2', String(wait + 3), 'strace', '-f', '-qq', '-yy', '-ttt', '-s', '65536', '-e', 'trace=%network,%file,execve,execveat,read,write,readv,writev', '-e', 'signal=none', '-o', `|${KEPT} > ${quoted(file)}`, 'timeout', '-k', '2', String(wait), ...words]; const how = { minutes: Math.ceil((wait + 20) / 60) + 1 };
  try {
    const r = folder ? await inFolder(cmd, { work: folder, read, offline: !network, ...how }) : await inSandbox(cmd, how); const notes = taken(at, name); if (!notes || notes.length === 0) return { problem: `it could not be watched: ${visible(r.output ?? '').trim().slice(-300) || 'nothing was noted'}` };
    const mine = [[folder ?? P.work, ''], [CODE_BOX, '<home>']]; const shown = (p) => mine.reduce((x, [from, to]) => (from && (x === from || x.startsWith(`${from}/`)) ? (to + x.slice(from.length)).replace(/^\//, '') || '.' : x), p);
    const text = hide(visible(r.output ?? '')).text.trim(); return { ...readTrace(notes.toString('latin1'), { shown, skip: 1 }), command: hide(words.join(' ')).text, asked: wait, code: r.code, stopped: r.code === 124 || r.code === 137, offline: Boolean(folder && !network), said: text.length > 3000 ? `…${text.slice(-3000)}` : text, whole: notes.length < TRACE };
  } finally { rmSync(file, { recursive: true, force: true }); }
};
