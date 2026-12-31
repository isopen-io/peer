// PROCESSES: grouped by the service, the container or the program they belong to. What one of them touches is told by its
// system: `one`, in the atlas of each.

import { basename } from 'node:path';
import { BYTES, countOf, CPU, door, known, nothing, object, part, sum, thing } from './object.mjs';

export const tileOf = (p, about = p.user) => part(`process:${p.pid}`, p.name, 'process', { bytes: p.bytes, cpu: p.cpu, count: 1 }, about);
export const thingOf = (p, about = `process ${p.pid}`) => thing(`process:${p.pid}`, p.name, 'process', about);
export const familiesOf = (list, weigh = (p) => p.bytes) => [...Map.groupBy(list, (p) => p.family)].map(([name, own]) => {
  const [first] = own; const alone = own.length === 1 && !first.kernel; return part(alone ? `process:${first.pid}` : `family:${name}`, alone ? first.name : name, alone ? 'process' : 'family', { bytes: sum(own, weigh), cpu: sum(own, (p) => p.cpu), count: own.length }, countOf(own.length, 'process', 'processes'));
});
export const HERE = [{ key: 'machine', name: 'This machine' }, { key: 'processes', name: 'Processes' }]; const live = { measures: [BYTES, CPU], live: true };
export const busy = (list, least = 0) => list.filter((p) => p.cpu > least).sort((a, b) => b.cpu - a.cpu); const share = (p) => `${p.cpu.toFixed(1)} % of a core`;

export const processes = async ({ people }) => {
  const list = [...(await people()).values()];
  return object({
    key: 'processes', name: 'Processes', kind: 'world', what: `${countOf(list.length, 'process', 'processes')}, by the service or the program they belong to`, road: HERE.slice(0, 1), ...live, parts: familiesOf(list),
    facts: [known('count', 'Processes', list.length), known('threads', 'Threads', sum(list, (p) => p.threads)), known('cpu', 'Processor', Math.round(sum(list, (p) => p.cpu)), '%', { about: '100 % is one core at work' })],
    doors: [door('Working now', busy(list, 1).map((p) => thingOf(p, share(p)))), door('Started last', list.filter((p) => !p.kernel).sort((a, b) => a.up - b.up).slice(0, 12).map((p) => thingOf(p)))],
    notes: ['The size is the memory that is its own, what was moved to swap included. What it shares with others, such as libraries, is not counted here.'],
  });
};

export const family = async ({ people }, name) => {
  const list = [...(await people()).values()].filter((p) => p.family === name); if (list.length === 0) return nothing(`family:${name}`, 'None of its processes runs now'); const programs = list.map((p) => p.exe).filter((f) => /^(\/|[A-Z]:\\)/.test(f ?? ''));
  return object({
    key: `family:${name}`, name, kind: 'family', what: name === 'Kernel' ? `${countOf(list.length, 'thread')} of the kernel itself` : countOf(list.length, 'process', 'processes'), road: HERE, ...live, parts: list.map((p) => tileOf(p, `process ${p.pid}, ${p.user}`)),
    facts: [known('bytes', 'Memory', sum(list, (p) => p.bytes), 'memory'), known('cpu', 'Processor', Math.round(sum(list, (p) => p.cpu) * 10) / 10, '%'), known('threads', 'Threads', sum(list, (p) => p.threads))],
    doors: [door('Its programs', programs.map((f) => thing(`path:${f}`, basename(f), 'file', f)))],
    notes: [name === 'Kernel' && 'The memory of the kernel is counted in Memory, not for each of its threads.'],
  });
};
