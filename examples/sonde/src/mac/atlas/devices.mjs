// DEVICES: the registry where macOS keeps every part of the machine, from the whole board to the smallest channel.
//
// Of the hundreds of properties an entry has, only those named here are shown: others hold serial numbers and addresses.

import { entriesIn, HOLDERS, holdersIn, masked, ofClass, ROOM, roomIn, TREE, treeIn } from './asks.mjs';
import { COUNT, countOf, door, known, nothing, object, part, thing } from '../../atlas/object.mjs';
import { mountsOf } from './files.mjs';
import { deviceName as nameOf } from './names.mjs';
import { processesOf, thingOf } from './processes.mjs';

const CLASSES = {
  processor: ['Processor cores', 'AppleARMCPU'], graphics: ['Graphics', 'IOAccelerator'], screens: ['Screens', 'IOMobileFramebuffer'], storage: ['Disks', 'IOBlockStorageDevice'], volumes: ['Partitions and volumes', 'IOMedia'], usb: ['USB', 'IOUSBHostDevice'], thunderbolt: ['Thunderbolt', 'IOThunderboltPort'],
  network: ['Network', 'IONetworkInterface'], input: ['Keyboards, trackpads and sensors', 'IOHIDDevice'], sound: ['Sound', 'IOAudio2Device'], bluetooth: ['Bluetooth', 'IOBluetoothHCIController'], battery: ['Battery', 'AppleSmartBattery'], cards: ['PCI', 'IOPCIDevice'],
};
const ROAD = [{ key: 'machine', name: 'This Mac' }, { key: 'devices', name: 'Devices' }];
export const treeOf = (ask) => ask(TREE, 10_000, treeIn);
export const memberOf = (ask) => async (...names) => (await Promise.all(names.map((n) => ask(ofClass(CLASSES[n][1]), 10_000, entriesIn)))).flat();
// The doors that programs opened on a device are not parts of it.
const isDoor = (holders) => (e) => holders.has(e.id) || /UserClient/.test(e.kind);
const weigher = (tree, shut) => { const known = new Map(); const of = (id) => { if (known.has(id)) return known.get(id); const e = tree.get(id); const n = shut(e) ? 0 : 1 + e.kids.reduce((s, k) => s + of(k), 0); known.set(id, n); return n; }; return of; };
const tile = (e, count, about = e.kind) => part(`device:${e.id}`, nameOf(e), 'device', { count }, about);

// A device may hold others of its own kind, as a disk holds its volumes: each part counts for the nearest one only.
const ownOf = (tree, shut, list) => { const own = new Set(list.map((e) => e.id)); const of = (id) => tree.get(id).kids.reduce((s, k) => s + (own.has(k) || shut(tree.get(k)) ? 0 : of(k)), 1); return (e) => (tree.has(e.id) ? of(e.id) : 1); };

const context = async (ask) => { const [tree, holders] = await Promise.all([treeOf(ask), ask(HOLDERS, 5000, holdersIn)]); const shut = isDoor(holders); return { tree, holders, shut, weigh: weigher(tree, shut) }; };
export const devices = async ({ ask, classOf }) => {
  const { tree, holders, shut } = await context(ask); const found = await Promise.all(Object.entries(CLASSES).map(async ([id, [name]]) => ({ id, name, list: await classOf(id) }))); const root = [...tree.values()].find((e) => !e.up);
  return object({
    key: 'devices', name: 'Devices', kind: 'world', what: 'What this Mac is made of, by what it does', road: ROAD.slice(0, 1), measures: [COUNT('Parts')],
    parts: found.filter((c) => c.list.length > 0).map((c) => part(c.list.length === 1 ? `device:${c.list[0].id}` : `class:${c.id}`, c.name, 'device', { count: c.list.map(ownOf(tree, shut, c.list)).reduce((s, n) => s + n, 0) }, countOf(c.list.length, 'device'), { group: c.id })),
    facts: [known('entries', 'Entries of the registry', tree.size), known('open', 'Ways that programs hold open', holders.size)], doors: [door('As macOS arranges them', root ? [thing(`device:${root.id}`, 'The whole tree', 'device', 'from the board down')] : [])],
    notes: ['The size is how many parts each one has under it. A temperature is told to no program that is not of Apple.'],
  });
};
export const group = async ({ ask, classOf }, id) => {
  if (!Object.hasOwn(CLASSES, id)) return nothing(`class:${id}`, 'There is no such kind of device'); const [{ shut, tree }, list] = await Promise.all([context(ask), classOf(id)]); const own = ownOf(tree, shut, list);
  return object({ key: `class:${id}`, name: CLASSES[id][0], kind: 'device', what: countOf(list.length, 'device'), road: ROAD, measures: [COUNT('Parts')], parts: list.map((e) => tile(e, own(e))) });
};

// --- the properties that may be shown ---
const text = (v) => (v === undefined ? null : masked(v.replace(/^<?"|">?$/g, '')).trim() || null); const yes = (v) => (v === 'Yes' ? 'yes' : v === 'No' ? 'no' : null);
const number = (v) => (/^\d+$/.test(v ?? '') ? Number(v) : null); const inside = (v, name) => number(v?.match(new RegExp(`"${name.replace(/[()%]/g, '\\$&')}"=(\\d+)`))?.[1]); const quoted = (v, name) => text(v?.match(new RegExp(`"${name}"=("[^"]*")`))?.[1]);
// A current that goes out is written as a number near 2^64.
const signed = (v) => (/^\d+$/.test(v ?? '') ? Number(BigInt.asIntN(64, BigInt(v))) : null);
export const factsOf = (has) => {
  const of = (k) => has.get(k); const s = of('Statistics'); const g = of('PerformanceStatistics'); const b = of('BatteryData'); const volts = number(of('Voltage')); const amps = signed(of('InstantAmperage') ?? of('Amperage')); const battery = has.has('CycleCount'); const most = inside(b, 'NominalChargeCapacity') ?? number(of('NominalChargeCapacity')); const made = inside(b, 'DesignCapacity') ?? number(of('DesignCapacity'));
  const minutes = number(of('TimeRemaining'));
  return [
    known('product', 'Product', text(of('Product Name') ?? of('USB Product Name') ?? of('Product')) ?? quoted(of('Device Characteristics'), 'Product Name')), known('maker', 'Maker', text(of('USB Vendor Name') ?? of('Manufacturer')) ?? quoted(of('Device Characteristics'), 'Vendor Name')), known('model', 'Model', text(of('model'))),
    known('driver', 'Driver', text(of('CFBundleIdentifier'))), known('bsd', 'Name in the system', text(of('BSD Name'))), known('size', 'Size', number(of('Size')), 'bytes'), known('medium', 'Medium', quoted(of('Device Characteristics'), 'Medium Type')), known('road', 'Connected by', quoted(of('Protocol Characteristics'), 'Physical Interconnect') ?? text(of('Transport'))),
    known('writable', 'May be written', yes(of('Writable'))), known('removable', 'Removable', yes(of('Removable'))), known('cores', 'Graphics cores', number(of('gpu-core-count'))), known('wide', 'Width', number(of('DisplayWidth')) || null, 'pixels'), known('high', 'Height', number(of('DisplayHeight')) || null, 'pixels'),
    ...(g ? [known('busy', 'Busy', inside(g, 'Device Utilization %'), '%', { of: 100 }), known('gpu-memory', 'Memory in use', inside(g, 'In use system memory'), 'memory')] : []),
    ...(s ? [known('read', 'Read since startup', inside(s, 'Bytes (Read)'), 'bytes'), known('written', 'Written since startup', inside(s, 'Bytes (Write)'), 'bytes'), known('errors', 'Errors', (inside(s, 'Errors (Read)') ?? 0) + (inside(s, 'Errors (Write)') ?? 0))] : []),
    ...(battery ? [known('charge', 'Charge', number(of('CurrentCapacity')), '%', { of: 100 }), known('health', 'Holds, of what it held new', most && made ? Math.round((most / made) * 100) : null, '%', { of: 100 }), known('cycles', 'Cycles', number(of('CycleCount'))), known('volts', 'Voltage', volts ? volts / 1000 : null, 'V'), known('watts', amps > 0 ? 'Takes in' : 'Gives', volts && amps !== null ? Math.round(Math.abs(volts * amps) / 100_000) / 10 : null, 'W'), known('charging', 'Charging', yes(of('IsCharging'))), known('left', 'Lasts still', minutes && minutes < 65_535 && of('IsCharging') === 'No' ? minutes * 60 : null, 'seconds')] : []),
  ].filter(Boolean);
};

export const device = async ({ ask }, id) => {
  const { tree, holders, shut, weigh } = await context(ask); const e = tree.get(id); if (!e) return nothing(`device:${id}`, 'It was unplugged, or the machine restarted');
  const has = /^[\w:.]+$/.test(e.kind) ? (await ask(ofClass(e.kind, true), 3000, entriesIn)).find((x) => x.id === id)?.has ?? new Map() : new Map(); const [people, mounts, rooms] = await Promise.all([processesOf(ask), mountsOf(ask), ask(ROOM, 5000, roomIn)]);
  const road = []; for (let up = tree.get(e.up); up; up = tree.get(up.up)) road.unshift(up);
  // Who holds it, or holds a part of it.
  const users = []; const walk = (x) => { for (const k of x.kids) { const kid = tree.get(k); if (holders.has(k)) users.push(holders.get(k)); walk(kid); } }; walk(e); const direct = e.kids.filter((k) => holders.has(k)).map((k) => holders.get(k)); const by = direct.length > 0 ? direct : users;
  const bsd = has.get('BSD Name')?.replaceAll('"', ''); const facts = factsOf(has); const place = mounts.filter((m) => m.disk === bsd); const kids = e.kids.map((k) => tree.get(k)).filter((k) => !shut(k)); const net = bsd && /^(en|anpi|utun|bridge)\d+$/.test(bsd);
  return object({
    key: `device:${id}`, name: nameOf(e), kind: 'device', what: e.kind, live: has.has('PerformanceStatistics') || has.has('Statistics') || has.has('CycleCount'), measures: kids.length > 0 ? [COUNT('Parts')] : [], parts: kids.map((k) => tile(k, Math.max(1, weigh(k.id)))),
    // A long way down is told by its ends.
    road: [...ROAD, ...(road.length > 5 ? [...road.slice(0, 1), ...road.slice(-4)] : road).map((x) => ({ key: `device:${x.id}`, name: nameOf(x) }))], facts: [...facts, known('used', 'Used', place[0] && rooms.get(bsd), 'bytes'), known('parts', 'Parts under it', weigh(id) - 1), known('deep', 'Steps from the board', road.length)],
    doors: [door('Part of', road.length > 0 ? [thing(`device:${road.at(-1).id}`, nameOf(road.at(-1)), 'device', road.at(-1).kind)] : []), door(direct.length > 0 ? 'Used by' : 'Parts of it used by', by.map((pid) => people.get(pid)).filter(Boolean).map((p) => thingOf(p))), door('Its files', place.map((m) => thing(`path:${m.path}`, m.path, 'volume', m.path))), door('Its connections', net ? [thing(`interface:${bsd}`, bsd, 'interface')] : [])],
  });
};
