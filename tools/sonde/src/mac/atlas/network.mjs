// THE NETWORK: who talks to whom, now. No name is looked up: that would tell others what is asked here.

import { networkInterfaces } from 'node:os';
import { COUNTS, endsIn, entriesIn, ofClass, trafficIn } from './asks.mjs';
import { COUNT, countOf, door, known, nothing, object, part, thing } from '../../atlas/object.mjs';
import { openedOf, processesOf, thingOf } from './processes.mjs';

const ROAD = [{ key: 'machine', name: 'This Mac' }, { key: 'network', name: 'Network' }]; const NOTE = 'Only the connections of your own processes are told; an administrator sees them all.';
export const talksOf = async (ask) => {
  const [people, opened] = await Promise.all([processesOf(ask), openedOf(ask)]);
  return [...opened].flatMap(([pid, list]) => { const p = people.get(pid); return p ? list.filter((f) => /^IPv[46]$/.test(f.type)).map((f) => ({ p, protocol: f.protocol, state: f.state, ...endsIn(f.name) })).filter((t) => t.here) : []; });
};
// The interface that has this address on this side.
const linkOf = (host) => Object.entries(networkInterfaces()).find(([, list]) => list.some((a) => a.address === host))?.[0] ?? null;
const inside = (host) => /^(127\.|::1$|localhost$)/.test(host); const near = (host) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|fe80:|f[cd])/i.test(host);
const where = (host) => (inside(host) ? 'This Mac itself' : near(host) ? 'On the local network' : 'On the Internet');
const byProgram = (talks) => [...Map.groupBy(talks, (t) => t.p.pid).values()].map((l) => part(`process:${l[0].p.pid}`, thingOf(l[0].p).name, 'process', { count: l.length }, countOf(l.length, 'connection')));
const hosts = (talks) => [...Map.groupBy(talks.filter((t) => t.there), (t) => t.there.host)].map(([host, l]) => ({ host, n: l.length })).sort((a, b) => b.n - a.n);

export const network = async ({ ask }) => {
  const talks = await talksOf(ask); const far = talks.filter((t) => t.there); const waits = talks.filter((t) => t.state === 'LISTEN'); const links = Object.keys(networkInterfaces()).filter((l) => l !== 'lo0');
  return object({
    key: 'network', name: 'Network', kind: 'world', what: 'Who talks to whom, now', road: ROAD.slice(0, 1), live: true, measures: [COUNT('Connections')], parts: byProgram(far), notes: [NOTE],
    facts: [known('talks', 'Connections', far.length), known('hosts', 'Machines at the other end', hosts(far).length), known('waits', 'Ports that wait for calls', new Set(waits.map((t) => t.here.port)).size), known('open', 'Of them, open to other machines', new Set(waits.filter((t) => !inside(t.here.host)).map((t) => t.here.port)).size)],
    doors: [door('The other end', hosts(far).map(({ host, n }) => thing(`host:${host}`, host, 'host', `${where(host)}, ${countOf(n, 'connection')}`))), door('Waits for calls', waits.map((t) => thing(`port:${t.here.port}`, `Port ${t.here.port}`, 'port', thingOf(t.p).name))), door('Ways out', links.map((l) => thing(`interface:${l}`, l, 'interface')))],
  });
};
export const host = async ({ ask }, name) => {
  const mine = (await talksOf(ask)).filter((t) => t.there?.host === name); if (mine.length === 0) return nothing(`host:${name}`, 'Nothing talks to it now'); const links = [...new Set(mine.map((t) => linkOf(t.here.host)).filter(Boolean))];
  return object({ key: `host:${name}`, name, kind: 'host', what: where(name), road: ROAD, live: true, measures: [COUNT('Connections')], parts: byProgram(mine), facts: [known('count', 'Connections', mine.length), known('ports', 'Its ports', [...new Set(mine.map((t) => `${t.protocol} ${t.there.port}`))].join(', '))], doors: [door('Goes through', links.map((l) => thing(`interface:${l}`, l, 'interface')))], notes: [NOTE] });
};
export const port = async ({ ask }, number) => {
  const mine = (await talksOf(ask)).filter((t) => t.here.port === number); if (mine.length === 0) return nothing(`port:${number}`, 'Nothing uses this port now'); const open = mine.filter((t) => t.state === 'LISTEN');
  return object({ key: `port:${number}`, name: `Port ${number}`, kind: 'port', what: open.length === 0 ? 'Used by a connection' : open.some((t) => !inside(t.here.host)) ? 'Waits for calls, from other machines too' : 'Waits for calls, from this Mac only', road: ROAD, live: true, measures: [COUNT('Connections')], parts: byProgram(mine), facts: [known('count', 'Connections now', mine.filter((t) => t.there).length)], doors: [door('Who called', hosts(mine).map(({ host: h, n }) => thing(`host:${h}`, h, 'host', countOf(n, 'connection'))))], notes: [NOTE] });
};
export const link = async ({ ask }, name) => {
  const own = networkInterfaces()[name]; const [traffic, entries, talks] = await Promise.all([ask(COUNTS, 2000, trafficIn), ask(ofClass('IONetworkInterface', true), 10_000, entriesIn), talksOf(ask)]); const t = traffic.get(name); const e = entries.find((x) => x.has.get('BSD Name') === `"${name}"`);
  if (!own && !t && !e) return nothing(`interface:${name}`, 'There is no such interface'); const mine = talks.filter((x) => x.there && own?.some((a) => a.address === x.here.host));
  return object({ key: `interface:${name}`, name, kind: 'interface', what: name.startsWith('utun') ? 'Tunnel' : 'Network interface', road: ROAD, live: true, measures: [COUNT('Connections')], parts: byProgram(mine), facts: [known('address', 'Addresses', own?.map((a) => a.address).join(', ')), known('received', 'Received since startup', t?.received, 'bytes'), known('sent', 'Sent since startup', t?.sent, 'bytes'), known('count', 'Connections', mine.length)], doors: [door('Its device', e ? [thing(`device:${e.id}`, e.name, 'device', e.kind)] : []), door('The other end', hosts(mine).map(({ host: h, n }) => thing(`host:${h}`, h, 'host', countOf(n, 'connection'))))], notes: [NOTE] });
};
