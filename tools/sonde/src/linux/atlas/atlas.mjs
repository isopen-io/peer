// THE ATLAS OF A LINUX MACHINE: one question, "what is this object?", for a process, a folder, a part of the memory, a
// device or a machine at the other end, as on a Mac (src/mac/atlas/) and on Windows (src/windows/atlas/). The answer names the
// objects next to it, and each can be asked in its turn.
//
// It only reads files, runs no program, and needs no right. What is refused to its user is said to be so.

import { homedir, networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { counter } from '../../atlas/folder.mjs';
import { host, network, port } from '../../atlas/network.mjs';
import { family, processes } from '../../atlas/processes.mjs';
import { find, keeper, looking, machine } from '../../atlas/world.mjs';
import { machineAt } from '../../root.mjs';
import { device, devices, group, treeIn, veil } from './devices.mjs';
import { diskUse, files, guards, path } from './files.mjs';
import { memory, usedOf, zone } from './memory.mjs';
import { link, linksIn, neighboursIn } from './network.mjs';
import { lookAtAll, mountsIn, openedBy, reading, talksIn } from './proc.mjs';
import { one } from './processes.mjs';

const PLACES = { processes, memory, files, devices, network }; PLACES.machine = machine(PLACES);
const WHAT = { places: PLACES, kinds: { family, process: one, memory: zone, path, class: group, device, host, port, interface: link, find }, form: { process: /^\d{1,10}$/, device: /^(\/|[^/\0]+(\/[^/\0]+)*)$/, port: /^\d{1,5}$/ } };

// `m`: the machine as root.mjs reads it.
export const atlas = ({ m = machineAt('/'), home, links, now = Date.now, count, time, first = 250 } = {}) => {
  const p = reading(m); const here = m.base === '/'; const keep = keeper(now);
  // What works now is told by two looks: the first one is made at once, and the next ones compare with the last.
  let last = null; const people = keep('people', 2000, async () => { if (!last && first > 0) { last = await lookAtAll(p, null); await new Promise((done) => { setTimeout(done, first); }); } last = await lookAtAll(p, last); return last.all; });
  let held = null; const mounts = () => { if (!held || Math.abs(now() - held.at) > 2000) held = { at: now(), list: mountsIn(p.text('proc/self/mountinfo')) }; return held.list; };
  const own = home ?? (here ? homedir() : '/root'); const on = (at) => join(m.base, at); const guarded = guards(own, mounts); const opened = keep('opened', 5000, async () => openedBy(p, [...(await people()).values()].filter((x) => !x.kernel).map((x) => x.pid)));
  const nets = links ?? (here ? networkInterfaces : () => ({}));
  const ctx = {
    p, m, on, home: own, example: '/etc or ~/work', path, guarded, mounts, people, opened, veil, tree: keep('tree', 15_000, () => treeIn(p)), talks: keep('talks', 3000, async () => talksIn(p, await people(), await opened())), links: nets, count: count ?? counter({ guarded, on }), time,
    neighbours: () => neighboursIn(p.text('proc/net/arp')),
    used: () => usedOf(p), disk: () => diskUse(ctx), cores: (all) => [...all.values()].filter((e) => e.kind === 'cpu' && /\/cpu\d+$/.test(e.at)).length,
    ways: () => [...linksIn(p.text('proc/net/dev')).keys()].filter((l) => l !== 'lo').map(veil), linkOf: (address) => { const name = Object.entries(nets()).find(([, list]) => list.some((a) => a.address === address))?.[0]; return name === undefined ? null : veil(name); },
  };
  return looking(WHAT, ctx);
};
