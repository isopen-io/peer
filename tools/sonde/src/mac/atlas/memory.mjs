// MEMORY: every byte of it, by what it is used for. What macOS counts nowhere is said to be so.

import { MOUNTS, mountsIn, ROOM, roomIn, SWAP, swapIn, VM, vmIn } from './asks.mjs';
import { BYTES, CPU, door, known, nothing, object, part, sum, thing } from '../../atlas/object.mjs';
import { deviceName } from './names.mjs';
import { familiesOf, processesOf, thingOf } from './processes.mjs';

const HERE = [{ key: 'machine', name: 'This Mac' }]; const ROAD = [...HERE, { key: 'memory', name: 'Memory' }]; const PRESSURE = { 1: 'Normal', 2: 'High', 4: 'Critical' };
// The same division as Activity Monitor: programs, the kernel's own, what is compressed, copies of files, and free.
const ZONES = {
  apps: ['Programs', 'What programs keep as it is, not compressed'], squeezed: ['Compressed', 'Memory of programs made smaller, so that more fits'], wired: ['Wired', 'Held by the kernel and its drivers: it can neither move nor be compressed'],
  cached: ['Copies of files', 'Files read before, kept in case they are asked again: given back as soon as a program needs room'], free: ['Free', 'Used by nothing now'], other: ['Not told', 'What macOS counts in none of the others, such as what the machine kept for itself at startup'],
};
export const zonesOf = (vm, total) => {
  const loose = vm.of('Pages purgeable'); const z = { apps: Math.max(0, vm.of('Anonymous pages') - loose), squeezed: vm.of('Pages occupied by compressor'), wired: vm.of('Pages wired down'), cached: vm.of('File-backed pages') + loose, free: vm.of('Pages free') };
  return { ...z, other: Math.max(0, total - sum(Object.values(z), (x) => x)) };
};
const read = async (ask) => { const [vm, swap] = await Promise.all([ask(VM, 1500, vmIn), ask(SWAP, 1500, swapIn)]); return { vm, swap, zones: zonesOf(vm, swap.memory) }; };
export const usedOf = async (ask) => { const { zones: z, swap } = await read(ask); return { used: z.apps + z.squeezed + z.wired, total: swap.memory }; };

export const memory = async ({ ask }) => {
  const [{ vm, swap, zones }, all, mounts, rooms] = await Promise.all([read(ask), processesOf(ask), ask(MOUNTS, 5000, mountsIn), ask(ROOM, 5000, roomIn)]); const list = [...all.values()]; const room = rooms.get(mounts.find((m) => m.path === '/System/Volumes/VM')?.disk);
  return object({
    key: 'memory', name: 'Memory', kind: 'world', what: 'Every byte of it, by what it is used for', road: HERE, live: true, measures: [BYTES],
    parts: Object.entries(ZONES).filter(([id]) => zones[id] > 0).map(([id, [name, about]]) => part(`memory:${id}`, name, 'memory', { bytes: zones[id] }, about, { zone: id })),
    facts: [
      known('total', 'Memory of the machine', swap.memory, 'memory'), known('pressure', 'Pressure', PRESSURE[swap.pressure] ?? null, null, { state: swap.pressure > 1 ? 'warn' : 'good' }), known('stored', 'Would take without being compressed', vm.of('Pages stored in compressor'), 'memory'),
      known('swap', 'Moved to the disk', swap.used, 'memory', { of: swap.total }), known('files', 'Room kept for it on the disk', room, 'bytes'), known('ins', 'Pages read back from the disk since startup', vm.times('Swapins')), known('outs', 'Pages moved to the disk since startup', vm.times('Swapouts')), known('page', 'One page', vm.page, 'memory'),
    ],
    doors: [door('Who holds the most', list.sort((a, b) => b.bytes - a.bytes).slice(0, 15).map((p) => thingOf(p, `${Math.round(p.bytes / 1024 ** 2).toLocaleString('en')} MiB`))), door('Where it goes on the disk', [thing('path:/System/Volumes/VM', 'Swap files', 'folder', '/System/Volumes/VM')])],
  });
};

export const zone = async ({ ask, classOf }, id) => {
  if (!Object.hasOwn(ZONES, id)) return nothing(`memory:${id}`, 'There is no such part of the memory'); const [name, what] = ZONES[id]; const { zones, swap } = await read(ask); const base = { key: `memory:${id}`, name, kind: 'memory', what, road: ROAD, live: true };
  const facts = [known('bytes', 'Now', zones[id], 'memory'), known('part', 'Of the memory', Math.round((zones[id] / swap.memory) * 1000) / 10, '%')];
  if (id === 'apps' || id === 'squeezed') {
    const list = [...(await processesOf(ask)).values()]; const weigh = id === 'apps' ? (p) => Math.max(0, p.bytes - (p.squeezed ?? 0)) : (p) => p.squeezed;
    return object({ ...base, measures: [BYTES, CPU], parts: familiesOf(list, weigh).filter((x) => x.weights.bytes > 0), facts, notes: [id === 'squeezed' ? 'What each one had before it was compressed or moved to the disk: more than the room it takes now.' : 'What two processes share may be counted for each.'] });
  }
  if (id === 'wired') return object({ ...base, facts, doors: [door('Devices whose drivers live there', (await classOf('graphics', 'storage', 'screens')).map((e) => thing(`device:${e.id}`, deviceName(e), 'device', e.kind)))] });
  return object({ ...base, facts, doors: id === 'cached' ? [door('Where these files are', [thing('files', 'Files', 'world')])] : [] });
};
