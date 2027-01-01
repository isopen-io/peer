// THE ATLAS OF A MAC: one question, "what is this object?", for a process, a folder, a part of the memory, a device or
// a machine at the other end. The answer names the objects next to it, and each can be asked in its turn.
//
// It only reads. An answer is kept a few seconds, and programs run only while someone looks.

import { cpus, homedir } from 'node:os';
import { runner } from '../../run.mjs';
import { NEARBY, nearbyIn, PROGRAMS } from './asks.mjs';
import { device, devices, group, memberOf, treeOf } from './devices.mjs';
import { counter, diskUse, files, guards, path } from './files.mjs';
import { memory, usedOf, zone } from './memory.mjs';
import { host, link, network, port, talksOf } from './network.mjs';
import { deviceName } from './names.mjs';
import { countOf, door, known, nothing, object, part, thing } from '../../atlas/object.mjs';
import { familiesOf, family, nameOf, one, openedOf, processes, processesOf, thingOf } from './processes.mjs';

// The way in: five worlds, each drawn small with its own content.
const WORLDS = ['processes', 'memory', 'files', 'devices', 'network']; const KIND_OF = { processes: 'process', memory: 'memory', files: 'folder', devices: 'device', network: 'host' };
const machine = async (ctx) => {
  const { ask } = ctx; const [people, used, tree, talks, ...worlds] = await Promise.all([processesOf(ask), usedOf(ask), treeOf(ask), talksOf(ask), ...WORLDS.map((w) => PLACES[w](ctx))]); const disk = diskUse(); const cpu = [...people.values()].reduce((s, p) => s + p.cpu, 0);
  const about = { processes: `${people.size} run now`, memory: `${Math.round((used.used / used.total) * 100)} % in use`, files: disk ? `${Math.round((disk.free / disk.total) * 100)} % free` : null, devices: `${tree.size.toLocaleString('en')} parts`, network: countOf(talks.filter((t) => t.there).length, 'connection') };
  return object({
    key: 'machine', name: 'This Mac', kind: 'machine', what: 'Five ways in. They all meet.', live: true, ordered: true, measures: [{ id: 'count', name: 'Ways in', unit: null }],
    parts: worlds.map((o, i) => part(WORLDS[i], o.name, KIND_OF[WORLDS[i]], { count: 1 }, about[WORLDS[i]], { inside: o.parts.slice(0, 24).map((p) => ({ name: p.name, weight: p.weights[o.measures[0].id] ?? 0, zone: p.zone })) })),
    facts: [known('memory', 'Memory in use', used.used, 'memory', { of: used.total }), known('disk', 'Disk in use', disk && disk.total - disk.free, 'bytes', { of: disk?.total }), known('cpu', 'Processor', Math.round(cpu / cpus().length), '%', { of: 100 })],
    doors: [door('Working most now', [...people.values()].sort((a, b) => b.cpu - a.cpu).slice(0, 8).map((p) => thingOf(p, `${p.cpu.toFixed(1)} % of a core`))), door('Holding the most memory', [...people.values()].sort((a, b) => b.bytes - a.bytes).slice(0, 8).map((p) => thingOf(p, `process ${p.pid}`)))],
  });
};

// By name, whatever it is: nothing is read from the disk for it. A path is gone to at once.
const find = async (ctx, asked) => {
  const text = asked.trim(); if (/^[~/]/.test(text)) return path(ctx, text.replace(/^~(?=\/|$)/, ctx.home)); const key = `find:${asked}`; if (text === '') return nothing(key, 'Type a name, a number of process or a path');
  const { ask } = ctx; const [people, tree, talks] = await Promise.all([processesOf(ask), treeOf(ask), talksOf(ask)]); const list = [...people.values()]; const low = text.toLowerCase(); const holds = (t) => t.toLowerCase().includes(low);
  const doors = [
    door('Applications', familiesOf(list).filter((f) => f.kind === 'family' && holds(f.name)).map((f) => thing(f.key, f.name, 'family', f.about))), door('Processes', list.filter((p) => holds(nameOf(p)) || String(p.pid) === text).map((p) => thingOf(p))),
    door('Devices', [...tree.values()].filter((e) => !/UserClient/.test(e.kind) && (holds(deviceName(e)) || holds(e.kind))).map((e) => thing(`device:${e.id}`, deviceName(e), 'device', e.kind))), door('Machines at the other end', talks.filter((t) => t.there && holds(t.there.host)).map((t) => thing(`host:${t.there.host}`, t.there.host, 'host'))), door('Ports', talks.filter((t) => t.here.port === text).map((t) => thing(`port:${text}`, `Port ${text}`, 'port'))),
  ];
  const n = doors.reduce((s, d) => s + d.count, 0); return object({ key, name: `“${text}”`, kind: 'find', what: n === 0 ? 'Nothing has this name. A file is found by its path, such as /Applications or ~/Downloads' : countOf(n, 'object'), road: [{ key: 'machine', name: 'This Mac' }], doors });
};

const PLACES = { machine, processes, memory, files, devices, network }; const KINDS = { family, process: one, memory: zone, path, class: group, device, host, port, interface: link, find };
const FORM = { process: /^\d{1,10}$/, device: /^0x[0-9a-f]{1,16}$/, port: /^(\d{1,5}|\*)$/ };

// → look(key): the object, or one that says it is not there.
export const atlas = ({ run = runner({ programs: PROGRAMS }), home = homedir(), now = Date.now, count, time } = {}) => {
  const said = new Map();
  // One answer is shared by all who ask at the same time, and kept `most` milliseconds.
  const ask = (words, most, understand) => {
    const key = words.join('\0'); const had = said.get(key); if (had && (had.busy || Math.abs(now() - had.at) < most)) return had.is;
    for (const [k, x] of said) if (!x.busy && Math.abs(now() - x.at) > 30_000) said.delete(k);
    const mine = { busy: true, at: now() }; said.set(key, mine); mine.is = run.later(words, 20).then((r) => { mine.busy = false; mine.at = now(); if (r.code === null && r.out === '') throw new Error(r.why ?? `${words[0]} gave no answer`); return understand(r.out); }).catch((e) => { if (said.get(key) === mine) said.delete(key); throw e; }); return mine.is;
  };
  const guarded = guards(home); const ctx = { ask, home, guarded, count: count ?? counter({ guarded }), tree: () => treeOf(ask), classOf: undefined, time };
  const members = memberOf(ask); ctx.classOf = members;
  // One look at all that may come and go (src/watch.mjs). The doors that programs open on a device are not parts of it.
  const seen = async () => { const [people, talks, tree, files, neighbours] = await Promise.all([processesOf(ask), talksOf(ask), treeOf(ask), openedOf(ask), ask(NEARBY, 2000, nearbyIn).catch(() => null)]); return { programs: [...people.values()].map((p) => ({ ...p, name: nameOf(p) })), talks, files: new Map([...files].map(([pid, list]) => [pid, list.filter((f) => f.type === 'REG' && f.name).map((f) => f.name)])), devices: [...tree.values()].filter((e) => e.up && !/UserClient/.test(e.kind)).map((e) => ({ ...e, name: deviceName(e) })), neighbours }; };
  const look = async (key) => {
    if (Object.hasOwn(PLACES, key)) return PLACES[key](ctx); const cut = key.indexOf(':'); const [kind, rest] = [key.slice(0, cut), key.slice(cut + 1)];
    if (cut < 1 || !Object.hasOwn(KINDS, kind) || (FORM[kind] && !FORM[kind].test(rest))) return nothing(key.slice(0, 200), 'no object of this kind is known here'); return KINDS[kind](ctx, rest);
  };
  return Object.assign(look, { seen });
};
