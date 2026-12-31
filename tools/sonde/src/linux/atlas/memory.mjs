// MEMORY: every byte of it, by what it is used for. What the kernel counts in none of the others is said to be so.

import { BYTES, CPU, door, known, nothing, object, part, sum, thing } from '../../atlas/object.mjs';
import { figures } from './proc.mjs';
import { familiesOf, thingOf } from '../../atlas/processes.mjs';

const HERE = [{ key: 'machine', name: 'This machine' }]; const ROAD = [...HERE, { key: 'memory', name: 'Memory' }];
const ZONES = {
  apps: ['Programs', 'What programs keep for themselves'], shared: ['Shared', 'Files that live in memory, and what programs share with each other'], kernel: ['Kernel', 'What the kernel and its drivers keep, its lists of files included'], huge: ['Huge pages', 'Kept aside for the programs that ask for them'],
  cached: ['Copies of files', 'Files read before, kept in case they are asked again: given back as soon as a program needs room'], free: ['Free', 'Used by nothing now'], other: ['Not told', 'What the kernel counts in none of the others, such as what drivers took by themselves'],
};
const KERNEL = [['SReclaimable', 'Lists it can give back', 'names of files and folders seen before'], ['SUnreclaim', 'Lists it cannot give back', 'what the kernel works with'], ['PageTables', 'Maps of the memory', 'where the pages of each program are'], ['SecPageTables', 'Maps for virtual machines', null], ['KernelStack', 'Stacks', 'one for each thread'], ['Percpu', 'One copy for each core', null]];
export const zonesOf = (f) => {
  const shared = f.Shmem ?? 0; const z = { apps: f.AnonPages ?? 0, shared, cached: Math.max(0, (f.Cached ?? 0) + (f.Buffers ?? 0) + (f.SwapCached ?? 0) - shared), kernel: sum(KERNEL, ([k]) => f[k] ?? (k === 'SUnreclaim' && f.SReclaimable === undefined ? f.Slab : 0)), huge: f.Hugetlb ?? 0, free: f.MemFree ?? 0 };
  return { ...z, other: Math.max(0, (f.MemTotal ?? 0) - sum(Object.values(z), (x) => x)) };
};
const read = (p) => { const f = figures(p.text('proc/meminfo')); return { f, zones: zonesOf(f) }; };
export const usedOf = (p) => { const { f } = read(p); return f.MemTotal ? { used: f.MemTotal - (f.MemAvailable ?? f.MemFree ?? 0), total: f.MemTotal } : null; };
// How much of the last ten seconds something waited for memory; null when this kernel does not count it.
const waitedIn = (text) => { const n = text?.match(/^some avg10=([\d.]+)/m)?.[1]; return n === undefined ? null : Number(n); };
const swapsOf = (p) => (p.text('proc/swaps') ?? '').split('\n').slice(1).filter(Boolean).map((l) => l.split(/\s+/)[0].replaceAll('\\040', ' '));

export const memory = async ({ p, people, tree }) => {
  const { f, zones } = read(p); const [all, { nodes }] = await Promise.all([people(), tree()]); const waited = waitedIn(p.text('proc/pressure/memory')); const times = Object.fromEntries((p.text('proc/vmstat') ?? '').split('\n').map((l) => l.split(' ')).filter((x) => x.length === 2).map(([k, v]) => [k, Number(v)]));
  const swaps = swapsOf(p).map((at) => { const d = nodes.get(at); return d ? thing(`device:${d.id}`, d.name, 'device', at) : thing(`path:${at}`, at, 'file', at); });
  return object({
    key: 'memory', name: 'Memory', kind: 'world', what: 'Every byte of it, by what it is used for', road: HERE, live: true, measures: [BYTES],
    parts: Object.entries(ZONES).filter(([id]) => zones[id] > 0).map(([id, [name, about]]) => part(`memory:${id}`, name, 'memory', { bytes: zones[id] }, about, { zone: id })),
    facts: [
      known('total', 'Memory of the machine', f.MemTotal, 'memory'), known('ready', 'Ready for programs, copies of files given back', f.MemAvailable, 'memory', { of: f.MemTotal }), known('pressure', 'Time spent waiting for memory, in the last 10 seconds', waited, '%', { of: 100, state: waited > 10 ? 'warn' : 'good' }),
      ...(f.SwapTotal > 0 ? [known('swap', 'Moved to swap', f.SwapTotal - f.SwapFree, 'memory', { of: f.SwapTotal }), known('ins', 'Pages read back from swap since startup', times.pswpin), known('outs', 'Pages moved to swap since startup', times.pswpout)] : [known('swap', 'Swap', 'none')]),
    ],
    doors: [door('Who holds the most', [...all.values()].filter((x) => x.bytes > 0).sort((a, b) => b.bytes - a.bytes).slice(0, 15).map((x) => thingOf(x, `${Math.round(x.bytes / 1024 ** 2).toLocaleString('en')} MiB`))), door('Where swap goes', swaps)],
  });
};

export const zone = async ({ p, people }, id) => {
  if (!Object.hasOwn(ZONES, id)) return nothing(`memory:${id}`, 'There is no such part of the memory'); const [name, what] = ZONES[id]; const { f, zones } = read(p); const base = { key: `memory:${id}`, name, kind: 'memory', what, road: ROAD, live: true };
  const facts = [known('bytes', 'Now', zones[id], 'memory'), known('part', 'Of the memory', f.MemTotal ? Math.round((zones[id] / f.MemTotal) * 1000) / 10 : null, '%')];
  if (id === 'apps' || id === 'shared') {
    const parts = familiesOf([...(await people()).values()], id === 'apps' ? (x) => x.own : (x) => x.shared).filter((x) => x.weights.bytes > 0);
    return object({ ...base, measures: parts.length > 0 ? [BYTES, CPU] : [], parts, facts, notes: [id === 'apps' ? 'What two processes still share, right after one started the other, may be counted for each.' : 'What several processes share is counted for each. What no process has open now is a file in a folder that lives in memory, such as /dev/shm.'] });
  }
  if (id === 'kernel') return object({ ...base, measures: [BYTES], parts: KERNEL.filter(([k]) => f[k] > 0).map(([k, word, about]) => part(null, word, 'memory', { bytes: f[k] }, about)), facts });
  return object({ ...base, facts, doors: id === 'cached' ? [door('Where these files are', [thing('files', 'Files', 'world')])] : [] });
};
