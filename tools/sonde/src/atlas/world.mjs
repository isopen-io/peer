// THE WAY INTO AN ATLAS, and the search by name: the same for every system whose atlas gives `ctx`.
//
//   people() talks() tree()        its processes, its connections, its devices, each a promise
//   used() disk() cores(devices)   the memory and the disk in use, how many cores
//   ways() linkOf(address)         its interfaces, and the one that has an address
//   path home example              how a file is told, the person's own folder, a path as an example

import { cpus } from 'node:os';
import { countOf, door, known, nothing, object, part, thing } from './object.mjs';
import { busy, familiesOf, thingOf } from './processes.mjs';

// The way in: five worlds, each drawn small with its own content.
const WORLDS = ['processes', 'memory', 'files', 'devices', 'network']; const KIND_OF = { processes: 'process', memory: 'memory', files: 'folder', devices: 'device', network: 'host' };
export const machine = (places) => async (ctx) => {
  const [who, { all }, talks, ...worlds] = await Promise.all([ctx.people(), ctx.tree(), ctx.talks(), ...WORLDS.map((w) => places[w](ctx))]); const used = await ctx.used(); const disk = ctx.disk(); const list = [...who.values()]; const cores = ctx.cores(all) || 1; const cpu = list.reduce((s, p) => s + p.cpu, 0);
  const about = { processes: `${who.size} run now`, memory: used && `${Math.round((used.used / used.total) * 100)} % in use`, files: disk && `${Math.round((disk.free / disk.total) * 100)} % free`, devices: `${(all.size - (all.has('/') ? 1 : 0)).toLocaleString('en')} parts`, network: countOf(talks.filter((t) => t.there).length, 'connection') };
  return object({
    key: 'machine', name: 'This machine', kind: 'machine', what: 'Five ways in. They all meet.', live: true, ordered: true, measures: [{ id: 'count', name: 'Ways in', unit: null }],
    parts: worlds.map((o, i) => part(WORLDS[i], o.name, KIND_OF[WORLDS[i]], { count: 1 }, about[WORLDS[i]], { inside: o.parts.slice(0, 24).map((p) => ({ name: p.name, weight: p.weights[o.measures[0].id] ?? 0, zone: p.zone })) })),
    facts: [known('memory', 'Memory in use', used?.used, 'memory', { of: used?.total }), known('disk', 'Disk in use', disk && disk.total - disk.free, 'bytes', { of: disk?.total }), known('cpu', 'Processor', Math.min(100, Math.round(cpu / cores)), '%', { of: 100 })],
    doors: [door('Working most now', busy(list).slice(0, 8).map((p) => thingOf(p, `${p.cpu.toFixed(1)} % of a core`))), door('Holding the most memory', list.filter((p) => p.bytes > 0).sort((a, b) => b.bytes - a.bytes).slice(0, 8).map((p) => thingOf(p)))],
  });
};

// By name, whatever it is: nothing is read from the disk for it. A path is gone to at once.
export const find = async (ctx, asked) => {
  const text = asked.trim(); if (/^([~/]|[A-Z]:[\\/])/i.test(text)) return ctx.path(ctx, text.replace(/^~(?=[\\/]|$)/, ctx.home)); const key = `find:${asked}`; if (text === '') return nothing(key, 'Type a name, a number of process or a path');
  const [who, { all }, talks] = await Promise.all([ctx.people(), ctx.tree(), ctx.talks()]); const list = [...who.values()]; const low = text.toLowerCase(); const holds = (t) => t?.toLowerCase().includes(low);
  const doors = [
    door('Services and programs', familiesOf(list).filter((f) => f.kind === 'family' && holds(f.name)).map((f) => thing(f.key, f.name, 'family', f.about))), door('Processes', list.filter((p) => holds(p.name) || String(p.pid) === text).map((p) => thingOf(p))),
    door('Devices', [...all.values()].filter((e) => holds(e.name) || holds(e.kind) || holds(e.node)).map((e) => thing(`device:${e.id}`, e.name, 'device', e.node ?? e.kind))), door('Machines at the other end', talks.filter((t) => t.there && holds(t.there.host)).map((t) => thing(`host:${t.there.host}`, t.there.host, 'host'))), door('Ports', talks.filter((t) => t.here.port === text).map(() => thing(`port:${text}`, `Port ${text}`, 'port'))),
  ];
  const n = doors.reduce((s, d) => s + d.count, 0); return object({ key, name: `“${text}”`, kind: 'find', what: n === 0 ? `Nothing has this name. A file is found by its path, such as ${ctx.example}` : countOf(n, 'object'), road: [{ key: 'machine', name: 'This machine' }], doors });
};


export const coresHere = () => cpus().length;
// One answer is shared by all who ask at the same time, and kept `most` milliseconds.
export const keeper = (now = Date.now) => { const kept = new Map(); return (name, most, make) => () => { const had = kept.get(name); if (had && (had.busy || Math.abs(now() - had.at) < most)) return had.is; const mine = { busy: true, at: now() }; kept.set(name, mine); mine.is = Promise.resolve().then(make).then((x) => { mine.busy = false; mine.at = now(); return x; }, (e) => { if (kept.get(name) === mine) kept.delete(name); throw e; }); return mine.is; }; };
// → look(key): the object, or one that says it is not there. `form`: what the rest of a key may be, by kind.
// `look.seen()`: one look at all that may come and go (src/watch.mjs).
export const looking = (what, ctx) => Object.assign(lookingAt(what, ctx), { seen: async () => {
  const [who, talks, { all }, files] = await Promise.all([ctx.people(), ctx.talks(), ctx.tree(), ctx.opened?.()]); const isFile = (f) => f.startsWith('/') && !/^\/(dev|proc|memfd:)/.test(f);
  return { programs: [...who.values()], talks, files: files && new Map([...files].map(([pid, list]) => [pid, (list ?? []).filter(isFile)])), devices: [...all.values()].filter((d) => d.id !== '/'), neighbours: ctx.neighbours?.() ?? null };
} });
const lookingAt = ({ places, kinds, form }, ctx) => async (key) => {
  if (Object.hasOwn(places, key)) return places[key](ctx); const cut = key.indexOf(':'); const [kind, rest] = [key.slice(0, cut), key.slice(cut + 1)];
  if (cut < 1 || !Object.hasOwn(kinds, kind) || (form[kind] && !form[kind].test(rest))) return nothing(key.slice(0, 200), 'no object of this kind is known here'); return kinds[kind](ctx, rest);
};
