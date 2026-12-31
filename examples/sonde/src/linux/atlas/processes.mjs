// PROCESSES: grouped by the service, the container or the program they belong to, then one by one, with all that each
// one touches.

import { basename } from 'node:path';
import { BYTES, countOf, CPU, door, known, nothing, object, part, sum, thing } from '../../atlas/object.mjs';
import { gone, isPath, layoutIn } from './proc.mjs';

export const tileOf = (p, about = p.user) => part(`process:${p.pid}`, p.name, 'process', { bytes: p.bytes, cpu: p.cpu, count: 1 }, about);
export const thingOf = (p, about = `process ${p.pid}`) => thing(`process:${p.pid}`, p.name, 'process', about);
export const familiesOf = (list, weigh = (p) => p.bytes) => [...Map.groupBy(list, (p) => p.family)].map(([name, own]) => {
  const [first] = own; const alone = own.length === 1 && !first.kernel; return part(alone ? `process:${first.pid}` : `family:${name}`, alone ? first.name : name, alone ? 'process' : 'family', { bytes: sum(own, weigh), cpu: sum(own, (p) => p.cpu), count: own.length }, countOf(own.length, 'process', 'processes'));
});
const HERE = [{ key: 'machine', name: 'This machine' }, { key: 'processes', name: 'Processes' }]; const live = { measures: [BYTES, CPU], live: true };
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
  const list = [...(await people()).values()].filter((p) => p.family === name); if (list.length === 0) return nothing(`family:${name}`, 'None of its processes runs now'); const programs = list.map((p) => p.exe).filter((f) => f?.startsWith('/'));
  return object({
    key: `family:${name}`, name, kind: 'family', what: name === 'Kernel' ? `${countOf(list.length, 'thread')} of the kernel itself` : countOf(list.length, 'process', 'processes'), road: HERE, ...live, parts: list.map((p) => tileOf(p, `process ${p.pid}, ${p.user}`)),
    facts: [known('bytes', 'Memory', sum(list, (p) => p.bytes), 'memory'), known('cpu', 'Processor', Math.round(sum(list, (p) => p.cpu) * 10) / 10, '%'), known('threads', 'Threads', sum(list, (p) => p.threads))],
    doors: [door('Its programs', programs.map((f) => thing(`path:${f}`, basename(f), 'file', f)))],
    notes: [name === 'Kernel' && 'The memory of the kernel is counted in Memory, not for each of its threads.'],
  });
};

const STATES = { R: 'running', S: 'asleep', D: 'waits for a disk or a device', I: 'asleep', T: 'stopped', t: 'stopped by another program', Z: 'ended, not yet cleared', X: 'ended' };
export const one = async ({ p, people, opened, talks, tree }, text) => {
  const pid = Number(text); const all = await people(); const it = all.get(pid); if (!it) return nothing(`process:${text}`, 'This process has ended');
  const [fds, connections, { nodes }, laid] = await Promise.all([opened(), talks(), tree(), it.kernel ? null : p.later(`proc/${pid}/smaps`)]);
  const mine = it.kernel ? [] : fds.get(pid); const files = (mine ?? []).filter(isPath).map(gone); const cwd = it.kernel ? null : p.points(`proc/${pid}/cwd`); const own = connections.filter((t) => t.p?.pid === pid); const parent = all.get(it.parent);
  const { parts, files: loaded } = layoutIn(laid, it.exe); const held = parts.filter((x) => x.bytes > 0); const used = (mine ?? []).map((n) => nodes.get(n)).filter(Boolean);
  const file = (f) => thing(`path:${f}`, basename(f) || '/', 'file', f);
  return object({
    key: `process:${pid}`, name: it.name, kind: 'process', what: `Process ${pid}, ${STATES[it.state] ?? it.state}`, road: [...HERE, { key: `family:${it.family}`, name: it.family }], live: true,
    measures: held.length > 0 ? [BYTES] : [], parts: held.map((r) => part(null, r.name, 'memory', { bytes: r.bytes }, countOf(r.regions, 'region'))),
    facts: [
      ...(it.kernel ? [] : [known('bytes', 'Memory of its own', it.bytes, 'memory'), known('swapped', 'Of it, moved to swap', it.swapped || null, 'memory'), known('resident', 'In memory now, what it shares included', it.resident, 'memory')]), known('cpu', 'Processor', it.cpu, '%'), known('threads', 'Threads', it.threads),
      known('up', 'Runs for', it.up, 'seconds'), known('user', 'Runs as', it.user), known('open', 'Files open', mine ? files.length : null),
    ],
    doors: [
      door('Its program', it.exe?.startsWith('/') ? [file(it.exe)] : []), door('Works in', cwd ? [thing(`path:${gone(cwd)}`, basename(gone(cwd)) || '/', 'folder', gone(cwd))] : []), door('Started by', parent ? [thingOf(parent)] : []), door('Started', pid === 1 || pid === 2 ? [] : [...all.values()].filter((x) => x.parent === pid).map((x) => thingOf(x))),
      door('Files it has open', files.map(file)), door('Talks to', own.filter((t) => t.there).map((t) => thing(`host:${t.there.host}`, t.there.host, 'host', `${t.protocol} port ${t.there.port}`))), door('Waits for calls on', own.filter((t) => t.state === 'LISTEN').map((t) => thing(`port:${t.here.port}`, `Port ${t.here.port}`, 'port', t.here.host === '*' ? 'from any machine' : `from ${t.here.host}`))),
      door('Devices it uses', used.map((d) => thing(`device:${d.id}`, d.name, 'device', d.node))), door('Libraries and files in its memory', loaded.map(file)),
    ],
    notes: [it.kernel && 'A thread of the kernel: it runs no file, and its memory is that of the kernel.', !mine && 'Its files, its devices and its connections are only told to its own user, or to an administrator.', !it.kernel && laid === null && 'How its memory is laid out is only told to its own user, or to an administrator.'],
  });
};
