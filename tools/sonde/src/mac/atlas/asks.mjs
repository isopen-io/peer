// WHAT THE ATLAS ASKS A MAC, and how each answer reads. Programs of macOS that only tell, and that need no right.
//
// A program's words after its name are never asked for (`ps` gives them): people type passwords there.

import { accessSync, constants } from 'node:fs';
import { masked } from '../../atlas/object.mjs';
import { linesIn, words } from '../../telling.mjs';

export { masked };

const WHERE = { ps: '/bin', top: '/usr/bin', lsof: '/usr/sbin', ioreg: '/usr/sbin', footprint: '/usr/bin', vm_stat: '/usr/bin', sysctl: '/usr/sbin', mount: '/sbin', netstat: '/usr/sbin', df: '/bin', arp: '/usr/sbin' };
const find = (name) => { const f = `${WHERE[name]}/${name}`; try { accessSync(f, constants.X_OK); return f; } catch { return undefined; } };
export const PROGRAMS = { first: Object.fromEntries(Object.keys(WHERE).map((k) => [k, []])), at: find, env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', LANG: 'C', LC_ALL: 'C' } };

export const PEOPLE = ['ps', '-axo', 'pid=,ppid=,pcpu=,rss=,state=,etime=,user=,comm=']; export const WEIGHTS = ['top', '-l', '1', '-stats', 'pid,mem,cmprs,th,ports'];
export const OPENED = ['lsof', '-nPw', '-F', 'pcftPTn']; export const VM = ['vm_stat']; export const SWAP = ['sysctl', 'vm.swapusage', 'hw.memsize', 'kern.memorystatus_vm_pressure_level'];
export const MOUNTS = ['mount']; export const ROOM = ['df', '-Pk']; export const TREE = ['ioreg', '-w0', '-p', 'IOService']; export const HOLDERS = ['ioreg', '-w0', '-l', '-d1', '-r', '-k', 'IOUserClientCreator']; export const COUNTS = ['netstat', '-ibn'];
export const ofClass = (name, full = false) => ['ioreg', '-w0', ...(full ? ['-l'] : []), '-d1', '-r', '-c', name];
export const printOf = (pid) => ['footprint', String(pid)];

// The machines of the same network that this one spoke with a moment ago. Their own number (MAC) is left out: it names a person's device.
export const NEARBY = ['arp', '-an']; export const nearbyIn = (text) => linesIn(text).flatMap((l) => { const x = l.match(/^\S+ \(([\d.]+)\) at (\S+) on (\S+)/); return x && x[2] !== '(incomplete)' && !/^ff:/.test(x[2]) ? [{ address: x[1], on: x[3] }] : []; });

const UNITS = { B: 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3, T: 1024 ** 4 };
// "4816K", "67 MB", "1729.00M" → bytes. A program that rounds is only as exact as what it says.
export const bytesIn = (text) => { const [, n, u] = text?.match(/^([\d.]+)\s*([BKMGT])?B?[+-]?$/) ?? []; return n === undefined ? null : Math.round(Number(n) * UNITS[u ?? 'B']); };

// "05:15:58", "2-03:04:05", "12:30" → seconds.
export const secondsIn = (text) => { const [days, rest] = text.includes('-') ? text.split('-') : ['0', text]; return rest.split(':').reduce((s, x) => s * 60 + Number(x), 0) + Number(days) * 86400; };
export const peopleIn = (text) => new Map(linesIn(text).flatMap((l) => {
  const x = l.match(/^(\d+)\s+(\d+)\s+([\d.,]+)\s+(\d+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(.+)$/); if (!x) return [];
  return [[Number(x[1]), { pid: Number(x[1]), parent: Number(x[2]), cpu: Number(x[3].replace(',', '.')), resident: Number(x[4]) * 1024, state: x[5], up: secondsIn(x[6]), user: x[7], path: x[8] }]];
}));
export const weightsIn = (text) => { const all = linesIn(text); return new Map(all.slice(all.findIndex((l) => /^PID\s/.test(l)) + 1).flatMap((l) => { const [pid, mem, squeezed, threads, ports] = words(l); return /^\d+$/.test(pid) ? [[Number(pid), { bytes: bytesIn(mem), squeezed: bytesIn(squeezed), threads: parseInt(threads, 10), ports: parseInt(ports, 10) }]] : []; })); };

// What each process has open → Map(pid → [{ how, type, name, state, protocol }]).
export const openedIn = (text) => {
  const all = new Map(); let list = []; let one = null;
  for (const l of text.split('\n')) {
    const [k, rest] = [l[0], l.slice(1)];
    if (k === 'p') { list = []; all.set(Number(rest), list); one = null; } else if (k === 'f') { one = { how: rest, type: null, name: null, state: null, protocol: null }; list.push(one); } else if (one && k === 't') one.type = rest; else if (one && k === 'n') one.name = rest; else if (one && k === 'P') one.protocol = rest; else if (one && k === 'T' && rest.startsWith('ST=')) one.state = rest.slice(3);
  }
  return all;
};
// "10.0.0.2:52100->1.2.3.4:443" → its two ends. A socket that only listens has no other end.
const end = (text) => { const [, host, port] = text?.match(/^(.*):([^:]*)$/) ?? []; return host === undefined ? null : { host: host.replace(/^\[|\]$/g, '').replace(/%\w+$/, ''), port }; };
export const endsIn = (name) => { const [here, there] = (name ?? '').split('->'); return { here: end(here), there: end(there) }; };

export const vmIn = (text) => { const page = Number(text.match(/page size of (\d+)/)?.[1] ?? 0); const v = Object.fromEntries([...text.matchAll(/^"?([^":\n]+)"?:\s+(\d+)\./gm)].map((x) => [x[1].trim(), Number(x[2])])); return { page, of: (name) => (v[name] ?? 0) * page, times: (name) => v[name] ?? null }; };
export const swapIn = (text) => { const one = (k) => bytesIn(text.match(new RegExp(`${k} = ([\\d.]+[KMGT])`))?.[1]) ?? 0; return { total: one('total'), used: one('used'), memory: Number(text.match(/hw\.memsize: (\d+)/)?.[1] ?? 0), pressure: Number(text.match(/pressure_level: (\d+)/)?.[1] ?? 0) }; };
export const mountsIn = (text) => linesIn(text).flatMap((l) => { const x = l.match(/^(\/dev\/(disk\S+)) on (.+) \(([^()]*)\)$/); return x ? [{ disk: x[2], path: x[3], how: x[4].split(', ') }] : []; });

// How much each mounted volume holds of its own: Map(disk → bytes).
export const roomIn = (text) => new Map(linesIn(text).flatMap((l) => { const x = l.match(/^\/dev\/(\S+)\s+\d+\s+(\d+)\s/); return x ? [[x[1], Number(x[2]) * 1024]] : []; }));

const SIZE = '([\\d.]+ [KMGT]?B)'; const LINE = new RegExp(`^\\s*${SIZE}\\s+${SIZE}\\s+${SIZE}\\s+(\\d+)\\s+(.+?)\\s*$`);
const sized = (t) => bytesIn(t.replace(/ ([KMGT]?)B$/, (_, u) => u || 'B'));
export const printIn = (text) => text.split('\n').flatMap((l) => { const x = l.match(LINE); return x && x[5] !== 'TOTAL' ? [{ bytes: sized(x[1]), clean: sized(x[2]), regions: Number(x[4]), name: x[5] }] : []; });

// --- the registry of the hardware ---
const ENTRY = /^([\s|]*)\+-o (.*?)\s+<class ([\w:<>, ]+?), id (0x[0-9a-f]+)/;
const tidy = (name) => masked(name).replace(/[\p{C}\s]+/gu, ' ').trim();
export const treeIn = (text) => {
  const all = new Map(); const road = [];
  for (const l of text.split('\n')) { const x = l.match(ENTRY); if (!x) continue; const depth = x[1].length / 2; const one = { id: x[4], name: tidy(x[2]), kind: x[3], up: road[depth - 1] ?? null, kids: [] }; road[depth] = one.id; road.length = depth + 1; if (one.up) all.get(one.up)?.kids.push(one.id); all.set(one.id, one); }
  return all;
};
// Entries with their properties → [{ id, name, kind, has: Map(property → text) }].
export const entriesIn = (text) => {
  const all = []; for (const l of text.split('\n')) { const x = l.match(ENTRY); if (x) { all.push({ id: x[4], name: tidy(x[2]), kind: x[3], has: new Map() }); continue; } const p = l.match(/^[\s|]*"([^"]+)" = (.*)$/); if (p) all.at(-1)?.has.set(p[1], p[2]); }
  return all;
};
// → Map(entry → pid of the process that holds it).
export const holdersIn = (text) => new Map(entriesIn(text).flatMap((e) => { const pid = e.has.get('IOUserClientCreator')?.match(/pid (\d+)/)?.[1]; return pid ? [[e.id, Number(pid)]] : []; }));
export const trafficIn = (text) => new Map(linesIn(text).filter((l) => l.includes('<Link#')).map((l) => { const w = words(l); const tail = w.slice(-7).map(Number); return [w[0].replace(/\*$/, ''), { received: tail[2], sent: tail[5] }]; }));
