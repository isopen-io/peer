// THE ATLAS OF A LINUX MACHINE: one question, "what is this object?", for a process, a folder, a part of the memory, a
// device or a machine at the other end, as on a Mac (src/mac/atlas/). The answer names the objects next to it, and each
// can be asked in its turn.
//
// It only reads files, runs no program, and needs no right. What is refused to its user is said to be so.

import { homedir, networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { counter } from '../../atlas/folder.mjs';
import { countOf, door, known, nothing, object, part, thing } from '../../atlas/object.mjs';
import { machineAt } from '../../root.mjs';
import { device, devices, group, treeIn, veil } from './devices.mjs';
import { diskUse, files, guards, path } from './files.mjs';
import { memory, usedOf, zone } from './memory.mjs';
import { host, link, network, port } from './network.mjs';
import { lookAtAll, mountsIn, openedBy, reading, talksIn } from './proc.mjs';
import { busy, familiesOf, family, one, processes, thingOf } from './processes.mjs';

// The way in: five worlds, each drawn small with its own content.
const WORLDS = ['processes', 'memory', 'files', 'devices', 'network']; const KIND_OF = { processes: 'process', memory: 'memory', files: 'folder', devices: 'device', network: 'host' };
const machine = async (ctx) => {
  const [who, { all }, talks, ...worlds] = await Promise.all([ctx.people(), ctx.tree(), ctx.talks(), ...WORLDS.map((w) => PLACES[w](ctx))]); const used = usedOf(ctx.p); const disk = diskUse(ctx); const list = [...who.values()]; const cores = [...all.values()].filter((e) => e.kind === 'cpu' && /\/cpu\d+$/.test(e.at)).length || 1; const cpu = list.reduce((s, p) => s + p.cpu, 0);
  const about = { processes: `${who.size} run now`, memory: used && `${Math.round((used.used / used.total) * 100)} % in use`, files: disk && `${Math.round((disk.free / disk.total) * 100)} % free`, devices: `${(all.size - 1).toLocaleString('en')} parts`, network: countOf(talks.filter((t) => t.there).length, 'connection') };
  return object({
    key: 'machine', name: 'This machine', kind: 'machine', what: 'Five ways in. They all meet.', live: true, ordered: true, measures: [{ id: 'count', name: 'Ways in', unit: null }],
    parts: worlds.map((o, i) => part(WORLDS[i], o.name, KIND_OF[WORLDS[i]], { count: 1 }, about[WORLDS[i]], { inside: o.parts.slice(0, 24).map((p) => ({ name: p.name, weight: p.weights[o.measures[0].id] ?? 0, zone: p.zone })) })),
    facts: [known('memory', 'Memory in use', used?.used, 'memory', { of: used?.total }), known('disk', 'Disk in use', disk && disk.total - disk.free, 'bytes', { of: disk?.total }), known('cpu', 'Processor', Math.min(100, Math.round(cpu / cores)), '%', { of: 100 })],
    doors: [door('Working most now', busy(list).slice(0, 8).map((p) => thingOf(p, `${p.cpu.toFixed(1)} % of a core`))), door('Holding the most memory', list.filter((p) => p.bytes > 0).sort((a, b) => b.bytes - a.bytes).slice(0, 8).map((p) => thingOf(p)))],
  });
};

// By name, whatever it is: nothing is read from the disk for it. A path is gone to at once.
const find = async (ctx, asked) => {
  const text = asked.trim(); if (/^[~/]/.test(text)) return path(ctx, text.replace(/^~(?=\/|$)/, ctx.home)); const key = `find:${asked}`; if (text === '') return nothing(key, 'Type a name, a number of process or a path');
  const [who, { all }, talks] = await Promise.all([ctx.people(), ctx.tree(), ctx.talks()]); const list = [...who.values()]; const low = text.toLowerCase(); const holds = (t) => t?.toLowerCase().includes(low);
  const doors = [
    door('Services and programs', familiesOf(list).filter((f) => f.kind === 'family' && holds(f.name)).map((f) => thing(f.key, f.name, 'family', f.about))), door('Processes', list.filter((p) => holds(p.name) || String(p.pid) === text).map((p) => thingOf(p))),
    door('Devices', [...all.values()].filter((e) => holds(e.name) || holds(e.kind) || holds(e.node)).map((e) => thing(`device:${e.id}`, e.name, 'device', e.node ?? e.kind))), door('Machines at the other end', talks.filter((t) => t.there && holds(t.there.host)).map((t) => thing(`host:${t.there.host}`, t.there.host, 'host'))), door('Ports', talks.filter((t) => t.here.port === text).map(() => thing(`port:${text}`, `Port ${text}`, 'port'))),
  ];
  const n = doors.reduce((s, d) => s + d.count, 0); return object({ key, name: `“${text}”`, kind: 'find', what: n === 0 ? 'Nothing has this name. A file is found by its path, such as /etc or ~/work' : countOf(n, 'object'), road: [{ key: 'machine', name: 'This machine' }], doors });
};

const PLACES = { machine, processes, memory, files, devices, network }; const KINDS = { family, process: one, memory: zone, path, class: group, device, host, port, interface: link, find };
const FORM = { process: /^\d{1,10}$/, device: /^(\/|[^/\0]+(\/[^/\0]+)*)$/, port: /^\d{1,5}$/ };

// `m`: the machine as root.mjs reads it. → look(key): the object, or one that says it is not there.
export const atlas = ({ m = machineAt('/'), home, links, now = Date.now, count, time, first = 250 } = {}) => {
  const p = reading(m); const here = m.base === '/'; const kept = new Map();
  // One answer is shared by all who ask at the same time, and kept `most` milliseconds.
  const keep = (name, most, make) => () => { const had = kept.get(name); if (had && (had.busy || Math.abs(now() - had.at) < most)) return had.is; const mine = { busy: true, at: now() }; kept.set(name, mine); mine.is = Promise.resolve().then(make).then((x) => { mine.busy = false; mine.at = now(); return x; }, (e) => { if (kept.get(name) === mine) kept.delete(name); throw e; }); return mine.is; };
  // What works now is told by two looks: the first one is made at once, and the next ones compare with the last.
  let last = null; const people = keep('people', 2000, async () => { if (!last && first > 0) { last = await lookAtAll(p, null); await new Promise((done) => { setTimeout(done, first); }); } last = await lookAtAll(p, last); return last.all; });
  let held = null; const mounts = () => { if (!held || Math.abs(now() - held.at) > 2000) held = { at: now(), list: mountsIn(p.text('proc/self/mountinfo')) }; return held.list; };
  const own = home ?? (here ? homedir() : '/root'); const on = (at) => join(m.base, at); const guarded = guards(own, mounts); const opened = keep('opened', 5000, async () => openedBy(p, [...(await people()).values()].filter((x) => !x.kernel).map((x) => x.pid)));
  const ctx = { p, m, on, home: own, guarded, mounts, people, opened, veil, tree: keep('tree', 15_000, () => treeIn(p)), talks: keep('talks', 3000, async () => talksIn(p, await people(), await opened())), links: links ?? (here ? networkInterfaces : () => ({})), count: count ?? counter({ guarded, on }), time };
  return async (key) => {
    if (Object.hasOwn(PLACES, key)) return PLACES[key](ctx); const cut = key.indexOf(':'); const [kind, rest] = [key.slice(0, cut), key.slice(cut + 1)];
    if (cut < 1 || !Object.hasOwn(KINDS, kind) || (FORM[kind] && !FORM[kind].test(rest))) return nothing(key.slice(0, 200), 'no object of this kind is known here'); return KINDS[kind](ctx, rest);
  };
};
