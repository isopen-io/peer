// AN INTERFACE OF LINUX: what goes through it, its addresses and its device.

import { COUNT, countOf, door, known, nothing, object, thing } from '../../atlas/object.mjs';
import { byProgram, hosts, notes, ROAD, told } from '../../atlas/network.mjs';

// What the machine calls its ways out → Map(name → { received, sent }).
export const linksIn = (text) => new Map((text ?? '').split('\n').slice(2).flatMap((l) => { const [, name, rest] = l.match(/^\s*(\S+):\s*(.*)$/) ?? []; const f = rest?.trim().split(/\s+/).map(Number); return f?.length >= 16 ? [[name, { received: f[0], sent: f[8] }]] : []; }));

// The machines of the same network that this one spoke with a moment ago. Their own number (MAC) is left out: it names a person's device.
export const neighboursIn = (text) => (text ?? '').split('\n').slice(1).flatMap((l) => { const [address, , flags, , , on] = l.trim().split(/\s+/); return on && flags !== '0x0' ? [{ address, on }] : []; });

export const link = async ({ p, talks, links, tree, veil }, name) => {
  const all = linksIn(p.text('proc/net/dev')); const real = [...all.keys()].find((n) => veil(n) === name); if (!real) return nothing(`interface:${name}`, 'There is no such interface');
  const own = links()[real]; const [{ all: devices }, every] = await Promise.all([tree(), talks()]); const e = [...devices.values()].find((d) => d.kind === 'net' && d.id.endsWith(`/${name}`)); const mine = every.filter((t) => t.there && own?.some((a) => a.address === t.here.host)); const f = (x) => p.m.text(`sys/class/net/${real}/${x}`); const speed = p.m.number(`sys/class/net/${real}/speed`);
  return object({
    key: `interface:${name}`, name, kind: 'interface', what: real === 'lo' ? 'The machine talking to itself' : /^(tun|tap|wg)/.test(real) ? 'Tunnel' : 'Network interface', road: ROAD, live: true, measures: [COUNT('Connections')], parts: byProgram(mine),
    facts: [known('address', 'Addresses', own?.map((a) => told(a.address)).join(', ')), known('state', 'State', real === 'lo' ? null : f('operstate')), known('speed', 'Speed', speed > 0 ? speed : null, 'Mbit/s'), known('received', 'Received since startup', all.get(real).received, 'bytes'), known('sent', 'Sent since startup', all.get(real).sent, 'bytes'), known('count', 'Connections', mine.length)],
    doors: [door('Its device', e ? [thing(`device:${e.id}`, e.name, 'device', e.kind)] : []), door('The other end', hosts(mine).map(({ host: h, n }) => thing(`host:${h}`, h, 'host', countOf(n, 'connection'))))], notes: notes(mine),
  });
};
