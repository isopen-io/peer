// THE NETWORK: who talks to whom, now. No name is looked up: that would tell others what is asked here.
//
// The kernel tells every connection of the machine, and the process at this end only for one's own processes: the others
// are counted, and said to be of a process that is not told.

import { COUNT, countOf, door, known, nothing, object, part, thing } from '../../atlas/object.mjs';
import { thingOf } from './processes.mjs';

const ROAD = [{ key: 'machine', name: 'This machine' }, { key: 'network', name: 'Network' }];
const inside = (host) => /^(127\.|::1$)/.test(host); const near = (host) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|fe80:|f[cd])/i.test(host);
const where = (host) => (inside(host) ? 'This machine itself' : near(host) ? 'On the local network' : 'On the Internet');
// An address may be made from the one of the hardware: it then holds "ff:fe" in its middle.
export const told = (address) => (/(^|:)[0-9a-f]{0,2}ff:fe[0-9a-f]{2}:[0-9a-f]{1,4}$/i.test(address) ? `${address.split(':').slice(0, address.includes('::') ? 1 : 4).join(':')}:•••` : address);
const byProgram = (talks) => {
  const own = [...Map.groupBy(talks.filter((t) => t.p), (t) => t.p.pid).values()].map((l) => part(`process:${l[0].p.pid}`, l[0].p.name, 'process', { count: l.length }, countOf(l.length, 'connection')));
  return [...own, ...[...Map.groupBy(talks.filter((t) => !t.p), (t) => t.user)].map(([user, l]) => part(null, `Not told, ${user}`, 'process', { count: l.length }, countOf(l.length, 'connection'), { zone: 'other' }))];
};
const notes = (talks) => (talks.some((t) => !t.p) ? ['The process behind some of them is only told to its own user, or to an administrator.'] : []);
const hosts = (talks) => [...Map.groupBy(talks.filter((t) => t.there), (t) => t.there.host)].map(([host, l]) => ({ host, n: l.length })).sort((a, b) => b.n - a.n);
const whoOf = (t) => (t.p ? thingOf(t.p).name : `process not told, ${t.user}`);

// What the machine calls its ways out → Map(name → { received, sent }).
export const linksIn = (text) => new Map((text ?? '').split('\n').slice(2).flatMap((l) => { const [, name, rest] = l.match(/^\s*(\S+):\s*(.*)$/) ?? []; const f = rest?.trim().split(/\s+/).map(Number); return f?.length >= 16 ? [[name, { received: f[0], sent: f[8] }]] : []; }));

export const network = async ({ p, talks, veil }) => {
  const all = await talks(); const far = all.filter((t) => t.there); const waits = all.filter((t) => t.state === 'LISTEN'); const links = [...linksIn(p.text('proc/net/dev')).keys()].filter((l) => l !== 'lo').map(veil); const ports = (list) => new Set(list.map((t) => `${t.protocol} ${t.here.port}`)).size;
  return object({
    key: 'network', name: 'Network', kind: 'world', what: 'Who talks to whom, now', road: ROAD.slice(0, 1), live: true, measures: [COUNT('Connections')], parts: byProgram(far), notes: notes(all),
    facts: [known('talks', 'Connections', far.length), known('hosts', 'Machines at the other end', hosts(far).length), known('waits', 'Ports that wait for calls', ports(waits)), known('open', 'Of them, open to other machines', ports(waits.filter((t) => !inside(t.here.host))))],
    doors: [door('The other end', hosts(far).map(({ host, n }) => thing(`host:${host}`, host, 'host', `${where(host)}, ${countOf(n, 'connection')}`))), door('Waits for calls', waits.map((t) => thing(`port:${t.here.port}`, `Port ${t.here.port}`, 'port', whoOf(t)))), door('Ways out', links.map((l) => thing(`interface:${l}`, l, 'interface')))],
  });
};
export const host = async ({ talks, links, veil }, name) => {
  const mine = (await talks()).filter((t) => t.there?.host === name); if (mine.length === 0) return nothing(`host:${name}`, 'Nothing talks to it now'); const own = Object.entries(links()); const linkOf = (at) => own.find(([, list]) => list.some((a) => a.address === at))?.[0]; const ways = [...new Set(mine.map((t) => linkOf(t.here.host)).filter(Boolean))].map(veil);
  return object({ key: `host:${name}`, name, kind: 'host', what: where(name), road: ROAD, live: true, measures: [COUNT('Connections')], parts: byProgram(mine), facts: [known('count', 'Connections', mine.length), known('ports', 'Its ports', [...new Set(mine.map((t) => `${t.protocol} ${t.there.port}`))].join(', '))], doors: [door('Goes through', ways.map((l) => thing(`interface:${l}`, l, 'interface')))], notes: notes(mine) });
};
export const port = async ({ talks }, number) => {
  const mine = (await talks()).filter((t) => t.here.port === number); if (mine.length === 0) return nothing(`port:${number}`, 'Nothing uses this port now'); const open = mine.filter((t) => t.state === 'LISTEN');
  return object({ key: `port:${number}`, name: `Port ${number}`, kind: 'port', what: open.length === 0 ? 'Used by a connection' : open.some((t) => !inside(t.here.host)) ? 'Waits for calls, from other machines too' : 'Waits for calls, from this machine only', road: ROAD, live: true, measures: [COUNT('Connections')], parts: byProgram(mine), facts: [known('count', 'Connections now', mine.filter((t) => t.there).length), known('protocol', 'Protocol', [...new Set(mine.map((t) => t.protocol))].join(', '))], doors: [door('Who called', hosts(mine).map(({ host: h, n }) => thing(`host:${h}`, h, 'host', countOf(n, 'connection'))))], notes: notes(mine) });
};
export const link = async ({ p, talks, links, tree, veil }, name) => {
  const all = linksIn(p.text('proc/net/dev')); const real = [...all.keys()].find((n) => veil(n) === name); if (!real) return nothing(`interface:${name}`, 'There is no such interface');
  const own = links()[real]; const [{ all: devices }, every] = await Promise.all([tree(), talks()]); const e = [...devices.values()].find((d) => d.kind === 'net' && d.id.endsWith(`/${name}`)); const mine = every.filter((t) => t.there && own?.some((a) => a.address === t.here.host)); const f = (x) => p.m.text(`sys/class/net/${real}/${x}`); const speed = p.m.number(`sys/class/net/${real}/speed`);
  return object({
    key: `interface:${name}`, name, kind: 'interface', what: real === 'lo' ? 'The machine talking to itself' : /^(tun|tap|wg)/.test(real) ? 'Tunnel' : 'Network interface', road: ROAD, live: true, measures: [COUNT('Connections')], parts: byProgram(mine),
    facts: [known('address', 'Addresses', own?.map((a) => told(a.address)).join(', ')), known('state', 'State', real === 'lo' ? null : f('operstate')), known('speed', 'Speed', speed > 0 ? speed : null, 'Mbit/s'), known('received', 'Received since startup', all.get(real).received, 'bytes'), known('sent', 'Sent since startup', all.get(real).sent, 'bytes'), known('count', 'Connections', mine.length)],
    doors: [door('Its device', e ? [thing(`device:${e.id}`, e.name, 'device', e.kind)] : []), door('The other end', hosts(mine).map(({ host: h, n }) => thing(`host:${h}`, h, 'host', countOf(n, 'connection'))))], notes: notes(mine),
  });
};
