// WHAT IS IN THE MACHINE: its devices, its drivers and modules, its state. It only reads.

import { keepers } from './critical.mjs';
import { idsOf, kindWord, once, pciKind, usbKind, virtioKind } from './names.mjs';

// The only buses Sonde speaks of, and the exact form of a name on each. Nothing else is ever joined to a path.
export const BUSES = {
  pci: /^[0-9a-f]{4,8}:[0-9a-f]{2}:[01][0-9a-f]\.[0-7]$/,
  usb: /^(usb\d+|\d+-\d+(\.\d+)*(:\d+\.\d+)?)$/,
  virtio: /^virtio\d+$/,
  platform: /^[A-Za-z0-9_][\w+-]*([.:][\w+-]+)*$/,
};
const module = (name) => name?.replaceAll('-', '_') ?? null;
const hex = (text) => text?.replace(/^0x/, '').toLowerCase() ?? null;

const readers = {
  pci: (m, at, id) => {
    const ids = idsOf(m, 'pci.ids'); const [vendor, device, code] = ['vendor', 'device', 'class'].map((f) => hex(m.text(`${at}/${f}`)));
    const maker = ids.vendors.get(vendor); const family = ids.classes.get(code?.slice(0, 2)); const kind = pciKind(code);
    const what = family?.under.get(code?.slice(2, 4)) ?? family?.name ?? kindWord(kind);
    const link = { width: m.number(`${at}/current_link_width`), widest: m.number(`${at}/max_link_width`), speed: m.text(`${at}/current_link_speed`), fastest: m.text(`${at}/max_link_speed`) };
    return { numbers: `${vendor ?? '????'}:${device ?? '????'}`, kind, what, name: maker?.under.get(device) ?? `${what} ${id}`, maker: maker?.name ?? null, ...(link.width && link.widest && link.widest < 255 ? { link } : {}) };
  },
  usb: (m, at, id) => {
    const ids = idsOf(m, 'usb.ids'); const part = id.includes(':'); const whole = part ? `sys/bus/usb/devices/${id.split(':')[0]}` : at;
    const [vendor, device] = ['idVendor', 'idProduct'].map((f) => hex(m.text(`${whole}/${f}`))); const maker = ids.vendors.get(vendor);
    const code = hex(m.text(`${at}/${part ? 'bInterfaceClass' : 'bDeviceClass'}`)); const kind = code === '00' && !part ? 'other' : usbKind(code);
    const name = m.text(`${whole}/product`) || maker?.under.get(device) || `USB device ${id}`;
    const role = m.text(`${at}/interface`) || (kind === 'other' ? 'vendor function' : kindWord(kind).toLowerCase());
    return { numbers: `${vendor ?? '????'}:${device ?? '????'}`, kind, what: part ? 'One function of a USB device' : 'USB device', name: part ? `${name}, ${role}` : name, maker: m.text(`${whole}/manufacturer`) || maker?.name || null };
  },
  virtio: (m, at, id) => { const type = parseInt(hex(m.text(`${at}/device`)) ?? '0', 16); const [kind, what] = virtioKind(type); return { numbers: `virtio:${type}`, kind, what: `Virtual ${what}`, name: `Virtual ${what} ${id.slice(6)}`, maker: null }; },
  platform: (m, at, id) => ({ numbers: null, kind: 'system', what: 'Part of the board', name: id, maker: null }),
};

// Which module declares it can take a device: the patterns the kernel's own tools read.
const starIn = (pattern) => { const at = pattern.search(/[*?[]/); return at < 0 ? pattern.length : at; };
const toTest = (pattern) => new RegExp(`^${pattern.replace(/[.+^${}()|\\]/g, '\\$&').replaceAll('*', '.*').replaceAll('?', '.')}$`);
export const readAliases = (pairs) => {
  const by = new Map();
  for (const [pattern, name] of pairs) { const bus = pattern.split(':')[0]; if (!by.has(bus)) by.set(bus, []); by.get(bus).push({ pattern, start: pattern.slice(0, starIn(pattern)), name: module(name) }); }
  return (modalias) => [...new Set((by.get(modalias?.split(':')[0]) ?? []).filter((a) => modalias.startsWith(a.start) && (a.test ??= toTest(a.pattern)).test(modalias)).map((a) => a.name))].sort();
};
const takersIn = (m) => {
  const release = m.text('proc/sys/kernel/osrelease');
  if (!release || /[/\s]|^\./.test(release)) return () => [];
  const from = ['lib/modules', 'usr/lib/modules'].map((f) => `${f}/${release}`);
  const loadable = from.reduce((found, f) => found ?? once(m, `${f}/modules.alias`, (t) => readAliases(t.split('\n').map((l) => l.match(/^alias (\S+) (\S+)$/)).filter(Boolean).map((x) => x.slice(1)))), null);
  const builtIn = from.reduce((found, f) => found ?? once(m, `${f}/modules.builtin.modinfo`, (t) => readAliases(t.split('\0').map((l) => l.match(/^([\w-]+)\.alias=(.+)$/)).filter(Boolean).map((x) => [x[2], x[1]]))), null);
  return (modalias) => [...new Set([...(loadable?.(modalias) ?? []), ...(builtIn?.(modalias) ?? [])])].sort();
};

export const devicesOf = (m) => {
  const takers = takersIn(m); const why = keepers(m);
  return Object.entries(BUSES).flatMap(([bus, form]) => m.list(`sys/bus/${bus}/devices`).filter((id) => form.test(id)).map((id) => {
    const at = `sys/bus/${bus}/devices/${id}`; const modalias = m.text(`${at}/modalias`); const driver = m.linked(`${at}/driver`); const path = m.real(at);
    const read = readers[bus](m, at, id); const kind = read.kind;
    return { bus, id, ...read, driver, module: driver && module(m.linked(`${at}/driver/module`)), takers: takers(modalias), modalias, power: m.text(`${at}/power/runtime_status`), keeps: why({ path, kind }), path };
  }));
};
// A few devices need no driver by nature: a bridge to the processor, a block of memory, a part of the board.
const restful = (d) => ['bridge', 'memory', 'system', 'sensor'].includes(d.kind) || d.bus === 'platform';

export const modulesOf = (m) => m.lines('proc/modules').map((l) => l.match(/^(\S+) (\d+) (\d+) (\S+) (\S+) \S+(?: \((\w+)\))?/)).filter(Boolean)
  .map(([, name, bytes, uses, by, state, taint]) => ({ name, bytes: Number(bytes), uses: Number(uses), by: by === '-' ? [] : by.split(',').filter(Boolean), state, outside: /O/.test(taint ?? ''), closed: /P/.test(taint ?? '') }));

export const driversOf = (m, devices) => Object.keys(BUSES).flatMap((bus) => m.list(`sys/bus/${bus}/drivers`).map((name) => {
  const own = module(m.linked(`sys/bus/${bus}/drivers/${name}/module`)); const files = m.list(`sys/bus/${bus}/drivers/${name}`);
  return {
    bus, name, module: own, free: files.includes('bind') && files.includes('unbind'),
    holds: devices.filter((d) => d.bus === bus && d.driver === name).map((d) => d.id),
    could: devices.filter((d) => d.bus === bus && !d.driver && d.takers.some((t) => t === own || (own === null && t === module(name)))).map((d) => d.id),
  };
}));

export const temperaturesOf = (m) => {
  const degrees = (path) => { const t = m.number(path); return t === null || t <= -40_000 || t >= 200_000 || t === 0 ? null : t / 1000; };
  const zones = m.list('sys/class/thermal').filter((z) => /^thermal_zone\d+$/.test(z)).map((z) => {
    const at = `sys/class/thermal/${z}`; const limit = m.list(at).map((f) => f.match(/^trip_point_(\d+)_type$/)?.[1]).find((n) => n && m.text(`${at}/trip_point_${n}_type`) === 'critical');
    return { id: z, name: m.text(`${at}/type`) ?? z, now: degrees(`${at}/temp`), limit: limit === undefined ? null : degrees(`${at}/trip_point_${limit}_temp`) };
  });
  const chips = m.list('sys/class/hwmon').flatMap((h) => { const at = `sys/class/hwmon/${h}`; return m.list(at).map((f) => f.match(/^temp(\d+)_input$/)?.[1]).filter(Boolean).map((n) => ({
    id: `${h}/${n}`, name: [m.text(`${at}/name`) ?? h, m.text(`${at}/temp${n}_label`)].filter(Boolean).join(' · '), now: degrees(`${at}/temp${n}_input`), limit: degrees(`${at}/temp${n}_crit`),
  })); });
  return [...chips, ...zones].filter((t) => t.now !== null);
};

const memoryOf = (m) => { const of = Object.fromEntries(m.lines('proc/meminfo').map((l) => l.match(/^(\w+):\s+(\d+) kB$/)).filter(Boolean).map(([, k, v]) => [k, Number(v) * 1024])); return of.MemTotal ? { total: of.MemTotal, free: of.MemAvailable ?? of.MemFree ?? 0 } : null; };
export const machineOf = (m) => {
  const cpu = m.lines('proc/cpuinfo'); const said = (key) => cpu.find((l) => l.startsWith(key))?.split(':').slice(1).join(':').trim();
  const [load] = (m.text('proc/loadavg') ?? '').split(' '); const [up] = (m.text('proc/uptime') ?? '').split(' ');
  return {
    name: m.text('proc/sys/kernel/hostname'), kernel: m.text('proc/sys/kernel/osrelease'),
    model: ['sys_vendor', 'product_name'].map((f) => m.text(`sys/class/dmi/id/${f}`)).filter(Boolean).join(' ') || m.text('proc/device-tree/model'),
    processor: said('model name') ?? said('Model') ?? null, cores: cpu.filter((l) => /^processor\s*:/.test(l)).length,
    load: load ? Number(load) : null, up: up ? Math.floor(Number(up)) : null, memory: memoryOf(m),
  };
};
const holderOf = (m, path) => { const parts = m.real(path)?.split('/') ?? []; for (let n = parts.length; n > 2; n -= 1) { const d = m.linked(`${parts.slice(0, n).join('/')}/driver`); if (d) return d; } return null; };
export const disksOf = (m) => m.list('sys/block').filter((d) => !/^(loop|ram|zram|sr|fd)\d+$/.test(d)).map((d) => ({
  id: d, name: m.text(`sys/block/${d}/device/model`), bytes: (m.number(`sys/block/${d}/size`) ?? 0) * 512, turns: m.number(`sys/block/${d}/queue/rotational`) === 1, driver: holderOf(m, `sys/block/${d}`),
  // A virtual disk says it turns, whatever is behind it.
})).filter((d) => d.bytes > 0).map((d) => ({ ...d, turns: d.turns && !/^(virtio_blk|xen-blkfront)$/.test(d.driver ?? '') }));
export const networksOf = (m) => m.list('sys/class/net').filter((n) => n !== 'lo').map((n) => {
  const at = `sys/class/net/${n}`; const speed = m.number(`${at}/speed`);
  return { id: n, state: m.text(`${at}/operstate`) ?? 'unknown', megabits: speed > 0 ? speed : null, driver: holderOf(m, at), wireless: m.list(at).includes('wireless'), received: m.number(`${at}/statistics/rx_bytes`), sent: m.number(`${at}/statistics/tx_bytes`), errors: (m.number(`${at}/statistics/rx_errors`) ?? 0) + (m.number(`${at}/statistics/tx_errors`) ?? 0) };
});

// What deserves a look, the most pressing first. Each says what was read, and what to try.
export const findingsOf = ({ devices, temperatures, modules, drivers }) => [
  ...temperatures.filter((t) => t.limit && t.now >= t.limit - 10).map((t) => ({ level: 'serious', about: t.name, says: `${t.now.toFixed(0)} °C, and the hardware stops at ${t.limit.toFixed(0)} °C`, try: 'Clean the fan and the vents, and look at what keeps the machine busy.' })),
  ...devices.filter((d) => !d.driver && !restful(d) && d.takers.length > 0).map((d) => {
    const ready = drivers.some((x) => x.bus === d.bus && x.could.includes(d.id));
    return { level: 'warning', about: d.name, device: `${d.bus} ${d.id}`, says: `No driver holds it, and ${d.takers.join(' or ')} could`, try: ready ? `sonde bind ${d.bus} ${d.id}` : `Load the module as root: modprobe ${d.takers[0]}` };
  }),
  ...devices.filter((d) => !d.driver && !restful(d) && d.takers.length === 0 && !(d.bus === 'usb' && d.id.includes(':') === false)).map((d) => ({ level: 'note', about: d.name, device: `${d.bus} ${d.id}`, says: 'No driver holds it, and this kernel knows none for it', try: `Look for a newer kernel, or for a driver of its maker, with the numbers ${d.numbers}.` })),
  ...devices.filter((d) => d.link && d.link.width < d.link.widest).map((d) => ({ level: 'note', about: d.name, device: `${d.bus} ${d.id}`, says: `Uses ${d.link.width} of its ${d.link.widest} PCI Express lanes`, try: 'Often the slot or the board has no more. If it should, seat the card again.' })),
  ...(modules.some((x) => x.outside) ? [{ level: 'note', about: 'Modules from outside the kernel', says: modules.filter((x) => x.outside).map((x) => x.name).join(', '), try: 'Try without them before you report a kernel bug.' }] : []),
];

export const scan = (m) => {
  const devices = devicesOf(m); const drivers = driversOf(m, devices); const modules = modulesOf(m); const temperatures = temperaturesOf(m);
  return { machine: machineOf(m), findings: findingsOf({ devices, temperatures, modules, drivers }), devices, drivers, modules, temperatures, disks: disksOf(m), networks: networksOf(m) };
};
