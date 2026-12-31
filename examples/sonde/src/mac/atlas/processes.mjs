// PROCESSES: grouped by the application they belong to, then one by one, with all that each one touches.

import { basename } from 'node:path';
import { endsIn, HOLDERS, holdersIn, OPENED, openedIn, PEOPLE, peopleIn, printIn, printOf, WEIGHTS, weightsIn } from './asks.mjs';
import { BYTES, countOf, CPU, door, known, nothing, object, part, sum, thing } from '../../atlas/object.mjs';

const OWN = /^\/(System|usr\/(libexec|sbin|bin)|sbin|bin|Library\/Apple)\//;
// The application is the outermost one: the helpers of a browser are the browser.
// A process may give itself a title, with words typed by a person in it: only the first one is its name.
const called = (path) => (path.startsWith('/') ? path : /^\(.*\)$/.test(path) ? path.slice(1, -1) : path.split(' ')[0]);
export const familyOf = (path) => path.match(/\/([^/]+)\.app(\/|$)/)?.[1] ?? (path.includes('/CoreSimulator/') ? 'Simulators' : OWN.test(path) ? 'macOS' : basename(called(path)).replace(/^-/, ''));
export const nameOf = (p) => basename(called(p.path)).replace(/^-/, '');

export const processesOf = async (ask) => {
  const [people, weights] = await Promise.all([ask(PEOPLE, 2000, peopleIn), ask(WEIGHTS, 4000, weightsIn)]);
  // What each one weighs is what macOS holds against it; without that answer, what it has in memory.
  // The programs that Sonde itself runs to answer are not shown.
  return new Map([...people].filter(([, p]) => p.parent !== process.pid).map(([pid, p]) => [pid, { ...p, family: familyOf(p.path), ...(weights.get(pid) ?? { bytes: p.resident, squeezed: null, threads: null, ports: null }) }]));
};
export const openedOf = (ask) => ask(OPENED, 5000, openedIn);
export const tileOf = (p, about = p.user) => part(`process:${p.pid}`, nameOf(p), 'process', { bytes: p.bytes ?? 0, cpu: p.cpu, count: 1 }, about);
export const thingOf = (p, about = `process ${p.pid}`) => thing(`process:${p.pid}`, nameOf(p), 'process', about);
export const familiesOf = (list, weigh = (p) => p.bytes) => {
  const all = Map.groupBy(list, (p) => p.family);
  return [...all].map(([name, own]) => part(own.length === 1 ? `process:${own[0].pid}` : `family:${name}`, own.length === 1 ? nameOf(own[0]) : name, own.length === 1 ? 'process' : 'family', { bytes: sum(own, weigh), cpu: sum(own, (p) => p.cpu), count: own.length }, countOf(own.length, 'process', 'processes')));
};
const HERE = [{ key: 'machine', name: 'This Mac' }, { key: 'processes', name: 'Processes' }];
const live = { measures: [BYTES, CPU], live: true };

export const processes = async ({ ask }) => {
  const list = [...(await processesOf(ask)).values()];
  return object({
    key: 'processes', name: 'Processes', kind: 'world', what: `${countOf(list.length, 'process', 'processes')}, by the application they belong to`, road: HERE.slice(0, 1), ...live, parts: familiesOf(list),
    facts: [known('count', 'Processes', list.length), known('threads', 'Threads', sum(list, (p) => p.threads)), known('cpu', 'Processor', Math.round(sum(list, (p) => p.cpu)), '%', { about: '100 % is one core at work' })],
    doors: [door('Working now', list.filter((p) => p.cpu >= 1).sort((a, b) => b.cpu - a.cpu).map((p) => thingOf(p, `${p.cpu.toFixed(1)} % of a core`))), door('Started last', [...list].sort((a, b) => a.up - b.up).slice(0, 12).map((p) => thingOf(p)))],
    notes: ['The size is what macOS holds against each process, what is compressed or moved to the disk included: together they are more than the memory in use.'],
  });
};

export const family = async ({ ask }, name) => {
  const list = [...(await processesOf(ask)).values()].filter((p) => p.family === name); if (list.length === 0) return nothing(`family:${name}`, 'None of its processes runs now');
  const app = list.map((p) => p.path.match(/^(.*?\/[^/]+\.app)(\/|$)/)?.[1]).find(Boolean);
  return object({
    key: `family:${name}`, name, kind: 'family', what: countOf(list.length, 'process', 'processes'), road: HERE, ...live, parts: list.map((p) => tileOf(p, `process ${p.pid}, ${p.user}`)),
    facts: [known('bytes', 'Memory', sum(list, (p) => p.bytes), 'memory'), known('cpu', 'Processor', Math.round(sum(list, (p) => p.cpu) * 10) / 10, '%'), known('threads', 'Threads', sum(list, (p) => p.threads))],
    doors: [door('Its application', app ? [thing(`path:${app}`, basename(app), 'folder')] : [])],
  });
};

const STATES = { R: 'Running', S: 'Asleep', I: 'Asleep for long', U: 'Waits for the disk or a device', T: 'Stopped', Z: 'Ended, not yet cleared' };
export const one = async ({ ask, tree }, text) => {
  const pid = Number(text); const all = await processesOf(ask); const p = all.get(pid); if (!p) return nothing(`process:${text}`, 'This process has ended');
  const [opened, holders, registry, printed] = await Promise.all([openedOf(ask), ask(HOLDERS, 5000, holdersIn), tree(), ask(printOf(pid), 5000, printIn).catch(() => [])]);
  const mine = opened.get(pid); const files = (mine ?? []).filter((f) => ['REG', 'DIR'].includes(f.type) && f.name?.startsWith('/')); const used = files.filter((f) => f.how !== 'txt' && f.how !== 'cwd'); const loaded = files.filter((f) => f.how === 'txt' && f.name !== p.path);
  const talks = (mine ?? []).filter((f) => /^IPv[46]$/.test(f.type)).map((f) => ({ ...f, ...endsIn(f.name) })); const parent = all.get(p.parent); const from = all.get(1);
  const held = [...holders].filter(([, by]) => by === pid).map(([id]) => registry.get(registry.get(id)?.up)).filter(Boolean);
  const file = (f) => thing(`path:${f.name}`, basename(f.name) || '/', f.type === 'DIR' ? 'folder' : 'file', f.name);
  return object({
    key: `process:${pid}`, name: nameOf(p), kind: 'process', what: `Process ${pid}, ${STATES[p.state[0]]?.toLowerCase() ?? p.state}`, road: [...HERE, { key: `family:${p.family}`, name: p.family }], live: true,
    measures: printed.length > 0 ? [BYTES] : [], parts: printed.filter((r) => r.bytes > 0).map((r) => part(null, r.name, 'memory', { bytes: r.bytes }, countOf(r.regions, 'region'))),
    facts: [
      known('bytes', 'Memory', p.bytes, 'memory'), known('squeezed', 'Of it, compressed or on the disk', p.squeezed, 'memory'), known('resident', 'In memory now, what it shares included', p.resident, 'memory'), known('cpu', 'Processor', p.cpu, '%'), known('threads', 'Threads', p.threads), known('ports', 'Ports to other processes', p.ports),
      known('up', 'Runs for', p.up, 'seconds'), known('user', 'Runs as', p.user), known('open', 'Files open', mine ? used.length : null),
    ],
    doors: [
      door('Its program', p.path.startsWith('/') ? [thing(`path:${p.path}`, nameOf(p), 'file', p.path)] : []), door('Works in', files.filter((f) => f.how === 'cwd').map(file)), door('Started by', parent ? [thingOf(parent)] : []), door('Started', pid === from?.pid ? [] : [...all.values()].filter((x) => x.parent === pid).map((x) => thingOf(x))),
      door('Files it has open', used.map(file)), door('Talks to', talks.filter((t) => t.there).map((t) => thing(`host:${t.there.host}`, t.there.host, 'host', `${t.protocol} port ${t.there.port}`))), door('Waits for calls on', talks.filter((t) => t.state === 'LISTEN').map((t) => thing(`port:${t.here.port}`, `Port ${t.here.port}`, 'port', t.here.host === '*' ? 'from any machine' : `from ${t.here.host}`))),
      door('Devices it uses', held.map((d) => thing(`device:${d.id}`, d.name, 'device', d.kind))), door('Libraries and files in its memory', loaded.map(file)),
    ],
    notes: [!mine && 'Its files and its connections are only told to its own user, or to an administrator.', printed.length === 0 && 'How its memory is laid out is only told to its own user, or to an administrator.'],
  });
};
