// DEVICES: the tree of /sys/devices, where the kernel keeps every part of the machine, from the board to the smallest
// channel.
//
// Of the many files a device has, only those named here are read: others hold serial numbers and addresses. A name that
// is made from one is shown, and asked for, with a short mark in its place.

import { createHash } from 'node:crypto';
import { COUNT, countOf, door, known, masked, nothing, object, part, thing } from '../../atlas/object.mjs';
import { ownOf, weigher } from '../../atlas/tree.mjs';
import { clean } from '../../root.mjs';
import { devicesOf } from '../../scan.mjs';
import { thingOf } from '../../atlas/processes.mjs';

const ROAD = [{ key: 'machine', name: 'This machine' }, { key: 'devices', name: 'Devices' }]; const TOP = '/';
const HIDDEN = /(?:[0-9a-f]{2}[:_-]){5}[0-9a-f]{2}|[0-9a-f]{12,}/gi;
export const veil = (name) => name.replace(HIDDEN, (x) => `~${createHash('sha256').update(x).digest('hex').slice(0, 6)}`);

// --- the tree ---
// A folder is a device when the kernel says what happens to it ("uevent"); one that is not, such as "net", only holds
// those of its kind.
export const treeIn = async (p) => {
  const all = new Map(); const nodes = new Map(); const named = new Map(devicesOf(p.m).map((d) => [d.path, d])); const make = (id, at, name, up, more = {}) => { const e = { id, at, name, kind: 'device', up, kids: [], node: null, dev: null, ...more }; all.set(id, e); if (up !== null) all.get(up).kids.push(id); return e; };
  make(TOP, 'sys/devices', 'The whole machine', null, { kind: 'tree' }); const left = (p.list('sys/devices') ?? []).toSorted().map((n) => [`sys/devices/${n}`, TOP, 0, true]); let until = performance.now() + 12;
  while (left.length > 0) {
    if (performance.now() > until) { await new Promise((done) => { setImmediate(done); }); until = performance.now() + 12; }
    const [at, up, deep, first] = left.pop(); const list = p.list(at); if (!list) continue; let here = up;
    if (first || list.includes('uevent')) {
      const kind = p.points(`${at}/subsystem`)?.split('/').at(-1) ?? (first ? 'root' : 'device'); const dir = at.split('/').at(-1); const known_ = named.get(at); const id = veil(at.slice('sys/devices/'.length));
      const e = make(id, at, masked(clean(known_?.name ?? (['input', 'rtc', 'hwmon'].includes(kind) ? p.m.text(`${at}/name`) : null) ?? veil(dir).replaceAll('!', '/'))), up, { kind, known: known_ ?? null });
      if (list.includes('dev')) { const u = p.text(`${at}/uevent`) ?? ''; const node = u.match(/^DEVNAME=(.+)$/m)?.[1]; e.dev = p.m.text(`${at}/dev`); if (node) { e.node = `/dev/${node}`; if (!/\/virtual\/(mem|tty|misc)\//.test(at) || /\/(kvm|fuse|tun|net!tun|uinput|vhost-net)$/.test(at)) nodes.set(e.node, e); } } here = id;
    } else if (deep > 0) continue;
    for (const n of list) if (!/^(power|statistics|queues?|mq|msi_irqs|integrity|trace|firmware_node|driver|subsystem|device|topology|cache|holders|slaves)$/.test(n) && p.m.folder(`${at}/${n}`)) left.push([`${at}/${n}`, here, here === up ? deep + 1 : 0, false]);
  }
  // As they were met, the last ones came first.
  for (const e of all.values()) e.kids.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })); return { all, nodes };
};

// --- by what they do ---
const REAL = (e) => !e.at.includes('/virtual/'); const size = (p, e) => (p.m.number(`${e.at}/size`) ?? 0) * 512; const last = (e) => e.at.split('/').at(-1); const whole = (p, e) => p.m.text(`${e.at}/partition`) === null;
const CLASSES = {
  processor: ['Processor cores', (p, e) => e.kind === 'cpu' && /^cpu\d+$/.test(last(e))], graphics: ['Graphics', (p, e) => e.kind === 'drm' && /^card\d+$/.test(last(e))], screens: ['Screens', (p, e) => e.kind === 'drm' && /^card\d+-/.test(last(e)) && p.m.text(`${e.at}/status`) === 'connected'],
  storage: ['Disks', (p, e) => e.kind === 'block' && REAL(e) && whole(p, e) && size(p, e) > 0], volumes: ['Partitions and volumes', (p, e) => e.kind === 'block' && (!REAL(e) || !whole(p, e)) && size(p, e) > 0], usb: ['USB', (p, e) => e.kind === 'usb' && !last(e).includes(':')], thunderbolt: ['Thunderbolt', (p, e) => e.kind === 'thunderbolt'],
  network: ['Network', (p, e) => e.kind === 'net'], input: ['Keyboards, mice and buttons', (p, e) => e.kind === 'input' && /^input\d+$/.test(last(e))], sound: ['Sound', (p, e) => e.kind === 'sound' && /^card\d+$/.test(last(e))], bluetooth: ['Bluetooth', (p, e) => e.kind === 'bluetooth' && /^hci\d+$/.test(last(e))],
  battery: ['Battery and power', (p, e) => e.kind === 'power_supply'], sensors: ['Temperatures and fans', (p, e) => e.kind === 'hwmon' || (e.kind === 'thermal' && /^thermal_zone\d+$/.test(last(e)))], cards: ['PCI', (p, e) => e.kind === 'pci'], virtual: ['Given by the host of this virtual machine', (p, e) => ['virtio', 'xen', 'vmbus'].includes(e.kind)],
};
const membersOf = (p, all, id) => [...all.values()].filter((e) => e.id !== TOP && CLASSES[id][1](p, e)); const shut = () => false;
const aboutOf = (e) => e.known?.what ?? (e.node ?? e.kind); const tile = (e, count) => part(`device:${e.id}`, e.name, 'device', { count }, aboutOf(e));

export const devices = async ({ p, tree }) => {
  const { all } = await tree(); const found = Object.entries(CLASSES).map(([id, [name]]) => ({ id, name, list: membersOf(p, all, id) })).filter((c) => c.list.length > 0);
  return object({
    key: 'devices', name: 'Devices', kind: 'world', what: 'What this machine is made of, by what it does', road: ROAD.slice(0, 1), measures: [COUNT('Parts')],
    parts: found.map((c) => { const own = ownOf(all, shut, c.list); return part(c.list.length === 1 ? `device:${c.list[0].id}` : `class:${c.id}`, c.name, 'device', { count: c.list.reduce((s, e) => s + own(e), 0) }, countOf(c.list.length, 'device'), { group: c.id }); }),
    facts: [known('entries', 'Parts that the kernel knows', all.size - 1)], doors: [door('As the kernel arranges them', [thing(`device:${TOP}`, 'The whole tree', 'device', 'from the board down')])],
    notes: ['The size is how many parts each one has under it.'],
  });
};
export const group = async ({ p, tree }, id) => {
  if (!Object.hasOwn(CLASSES, id)) return nothing(`class:${id}`, 'There is no such kind of device'); const { all } = await tree(); const list = membersOf(p, all, id); const own = ownOf(all, shut, list);
  return object({ key: `class:${id}`, name: CLASSES[id][0], kind: 'device', what: countOf(list.length, 'device'), road: ROAD, measures: [COUNT('Parts')], parts: list.map((e) => tile(e, own(e))) });
};

// --- the files that may be read ---
const factsOf = (p, e) => {
  const of = (f) => { const t = p.m.shown(`${e.at}/${f}`); return t === null || t === '' ? null : masked(t); }; const n = (f) => p.m.number(`${e.at}/${f}`); const yes = (f) => ({ 1: 'yes', 0: 'no' })[of(f)] ?? null; const micro = (f) => { const x = n(f); return x === null ? null : Math.round(x / 10_000) / 100; }; const degrees = (x) => (x === null || x <= -40_000 || x >= 200_000 ? null : Math.round(x / 100) / 10);
  const k = e.known; const driver = k?.driver ?? p.points(`${e.at}/driver`)?.split('/').at(-1) ?? p.points(`${e.at}/device/driver`)?.split('/').at(-1); const common = [known('maker', 'Maker', k?.maker ? masked(k.maker) : null), known('numbers', 'Numbers', k?.numbers), known('driver', 'Driver', driver), known('node', 'Name in the system', e.node ? veil(e.node) : null)];
  const by = {
    block: () => { const s = (of('stat') ?? '').split(/\s+/).map(Number); return [known('model', 'Model', of('device/model')), known('size', 'Size', size(p, e), 'bytes'), known('medium', 'Medium', REAL(e) && !/^(virtio_blk|xen-blkfront)$/.test(driver ?? '') ? { 0: 'Solid state', 1: 'Turning disk' }[n('queue/rotational')] ?? null : null), known('writable', 'May be written', { 0: 'yes', 1: 'no' }[n('ro')]), known('removable', 'Removable', yes('removable')), known('read', 'Read since startup', s.length > 6 ? s[2] * 512 : null, 'bytes'), known('written', 'Written since startup', s.length > 6 ? s[6] * 512 : null, 'bytes')]; },
    net: () => [known('state', 'State', of('operstate')), known('speed', 'Speed', n('speed') > 0 ? n('speed') : null, 'Mbit/s'), known('mtu', 'Largest packet', n('mtu'), 'bytes'), known('received', 'Received since startup', n('statistics/rx_bytes'), 'bytes'), known('sent', 'Sent since startup', n('statistics/tx_bytes'), 'bytes')],
    usb: () => [known('speed', 'Speed', n('speed'), 'Mbit/s'), known('draws', 'Asks for, at most', of('bMaxPower'))], cpu: () => [known('online', 'At work', yes('online')), known('now', 'Frequency', n('cpufreq/scaling_cur_freq') && Math.round(n('cpufreq/scaling_cur_freq') / 1000), 'MHz', { of: n('cpufreq/cpuinfo_max_freq') ? Math.round(n('cpufreq/cpuinfo_max_freq') / 1000) : undefined })],
    drm: () => [known('status', 'State', of('status')), known('busy', 'Busy', n('device/gpu_busy_percent'), '%', { of: 100 }), known('vram', 'Memory in use', n('device/mem_info_vram_used'), 'memory', { of: n('device/mem_info_vram_total') ?? undefined })],
    power_supply: () => { const full = n('charge_full') ?? n('energy_full'); const made = n('charge_full_design') ?? n('energy_full_design'); return [known('product', 'Model', of('model_name')), known('charge', 'Charge', n('capacity'), '%', { of: 100 }), known('status', 'State', of('status')), known('health', 'Holds, of what it held new', full && made ? Math.round((full / made) * 100) : null, '%', { of: 100 }), known('cycles', 'Cycles', n('cycle_count') || null), known('volts', 'Voltage', n('voltage_now') && Math.round(n('voltage_now') / 10_000) / 100, 'V'), known('watts', 'Power', micro('power_now') && micro('power_now') / 100, 'W'), known('plugged', 'Plugged in', yes('online'))]; },
    thermal: () => [known('type', 'Kind', of('type')), known('heat', 'Temperature', degrees(n('temp')), '°C')], pci: () => [known('width', 'Lanes in use', n('current_link_width') || null, null, {}), known('link', 'Speed of a lane', n('current_link_width') ? of('current_link_speed') : null)],
    hwmon: () => (p.m.list(e.at)).flatMap((f) => { const x = f.match(/^(temp|fan)(\d+)_input$/); if (!x) return []; const word = of(`${x[1]}${x[2]}_label`) ?? `${x[1] === 'fan' ? 'Fan' : 'Temperature'} ${x[2]}`; return [x[1] === 'fan' ? known(x[0], word, n(f), 'turns/min') : known(x[0], word, degrees(n(f)), '°C')]; }),
  }; const own = Object.hasOwn(by, e.kind) ? by[e.kind]() : [];
  return [...own, ...common].filter(Boolean);
};

export const device = async ({ p, people, opened, tree, mounts, veil: hidden }, id) => {
  const { all } = await tree(); const e = all.get(id); if (!e) return nothing(`device:${id}`, 'It was unplugged, or the machine restarted'); const [who, fds] = await Promise.all([people(), opened()]);
  const road = []; for (let up = all.get(e.up); up && up.id !== TOP; up = all.get(up.up)) road.unshift(up); const below = []; const walk = (x) => { for (const k of x.kids) { below.push(all.get(k)); walk(all.get(k)); } }; walk(e);
  const usersOf = (nodes) => [...fds].filter(([, list]) => list?.some((n) => nodes.has(n))).map(([pid]) => who.get(pid)).filter(Boolean); const direct = e.node ? usersOf(new Set([e.node])) : []; const by = direct.length > 0 || id === TOP ? direct : usersOf(new Set(below.map((x) => x.node).filter(Boolean)));
  const inIt = new Set([e, ...below].flatMap((x) => [x.dev, x.node]).filter(Boolean)); const place = id === TOP ? [] : mounts().filter((m) => !m.system && (inIt.has(m.dev) || inIt.has(m.source))); const kids = e.kids.map((k) => all.get(k)); const weigh = weigher(all); const above = p.points(`${e.at}/holders`) ?? null; const over = above ?? p.list(`${e.at}/holders`) ?? []; const blocks = e.kind === 'block' ? over.map((n) => [...all.values()].find((x) => x.kind === 'block' && last(x) === n)).filter(Boolean) : [];
  return object({
    key: `device:${id}`, name: e.name, kind: 'device', what: id === TOP ? 'Every part that the kernel knows' : aboutOf(e), live: ['block', 'net', 'cpu', 'drm', 'power_supply', 'thermal', 'hwmon'].includes(e.kind), measures: kids.length > 0 ? [COUNT('Parts')] : [], parts: kids.map((k) => tile(k, weigh(k.id))),
    // A long way down is told by its ends.
    road: [...ROAD, ...(road.length > 5 ? [...road.slice(0, 1), ...road.slice(-4)] : road).map((x) => ({ key: `device:${x.id}`, name: x.name }))], facts: [...(id === TOP ? [] : factsOf(p, e)), known('parts', 'Parts under it', weigh(id) - 1)],
    doors: [door('Part of', road.length > 0 ? [thing(`device:${road.at(-1).id}`, road.at(-1).name, 'device', aboutOf(road.at(-1)))] : []), door(direct.length > 0 ? 'Used by' : 'Parts of it used by', by.map((x) => thingOf(x))), door('Its files', place.map((m) => thing(`path:${m.path}`, m.path, 'volume', m.path))), door('Volumes made on it', blocks.map((b) => thing(`device:${b.id}`, b.name, 'device', b.node))), door('Its connections', e.kind === 'net' ? [thing(`interface:${hidden(last(e))}`, hidden(last(e)), 'interface')] : [])],
  });
};
