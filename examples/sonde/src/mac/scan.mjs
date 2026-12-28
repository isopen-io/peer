// WHAT IS IN A MAC: the same parts as src/scan.mjs, from what macOS says of itself. It only reads.

import { cpus, freemem, hostname, loadavg, totalmem, uptime } from 'node:os';
import { kindWord } from '../names.mjs';
import { COUNTS, countsIn, DISKS, EXTENSIONS, extensionsIn, HARDWARE, LINKS, linksIn, NAME, NEAR, oneLine, PAGES, pagesIn, PLUGGED, PORTS, portsIn, reportIn, SYSCTL, sysctlsIn, WHOLE, wholeIn } from './asks.mjs';
import { listIn } from '../telling.mjs';

const hardwareIn = (t) => reportIn(t); const pluggedIn = (t) => reportIn(t); const nearIn = (t) => reportIn(t); const disksIn = (t) => reportIn(t); const nameIn = (t) => oneLine(t);
export const hardwareOf = (m) => m.say(HARDWARE, hardwareIn); export const storageOf = (m) => m.say(DISKS, disksIn); export const sysctlsOf = (m) => m.say(SYSCTL, sysctlsIn);

const tidy = (text) => (typeof text === 'string' ? text.replace(/[\p{C}\s]+/gu, ' ').trim() || null : null);
// A name may be a word of the report's own ("composite_device"): it is then said as words.
const named = (text) => { const t = tidy(text); return t && /^[a-z]+(_[a-z]+)+$/.test(t) ? t.replace(/^sp[a-z]+_/, '').replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase()) : t; };
const all = (list, from = null) => (list ?? []).flatMap((x) => [{ ...x, from }, ...all(x._items, x)]);
// The same thing has another key from one macOS to the next: it is found by what the key says.
const found = (x, form) => { const key = Object.keys(x).find((k) => form.test(k) && typeof x[k] === 'string'); return key ? tidy(x[key]) : null; };
const four = (text) => text?.match(/0x([0-9a-f]{4})\b/i)?.[1].toLowerCase() ?? null;
const numbers = (x) => { const [v, p] = [four(found(x, /vendor.?id$/i)), four(found(x, /(product|device).?id$/i))]; return v && p ? `${v}:${p}` : null; };
const device = (bus, kind, x, more = {}) => ({ bus, id: more.id ?? named(x._name) ?? bus, numbers: numbers(x), kind, what: more.what ?? kindWord(kind), name: more.name ?? named(x._name) ?? kindWord(kind), maker: more.maker ?? null, driver: more.driver ?? null, module: null, about: more.about ?? null, takers: [], modalias: null, power: null, keeps: [], path: null });

const screens = (r) => (r.Displays ?? []).flatMap((g) => [
  device('display', 'display', g, { what: 'Graphics', name: tidy(g.sppci_model) ?? named(g._name), maker: found(g, /^spdisplays_vendor$/)?.replace(/^sppci_vendor_/, ''), about: g.sppci_cores ? `${g.sppci_cores} cores` : null }),
  ...(g.spdisplays_ndrvs ?? []).map((d) => device('display', 'display', d, { what: 'Screen', about: tidy(d._spdisplays_resolution ?? d._spdisplays_pixels) })),
]);
const KIND_OF = [[/keyboard|mouse|trackpad|pointing/i, 'input'], [/camera|webcam/i, 'camera'], [/hub/i, 'hub'], [/audio|headset|headphone|microphone|speaker/i, 'audio'], [/ethernet|lan\b|wi-?fi/i, 'network'], [/disk|ssd|drive|storage|flash/i, 'storage'], [/printer/i, 'printer']];
const guess = (x, name) => (Array.isArray(x.Media) ? 'storage' : KIND_OF.find(([form]) => form.test(name ?? ''))?.[1] ?? 'other');
// What stands at the top of these lists is the controller, and not what is plugged in it.
const usb = (r) => [...all(r.USB), ...all(r.USBHost)].filter((x) => x.from !== null).map((x) => { const name = named(x._name); return device('usb', guess(x, name), x, { id: found(x, /location.?id$/i)?.split(' ')[0] ?? name, what: 'USB device', maker: found(x, /manufacturer|vendor.?name/i) ?? found(x, /vendor.?id$/i)?.match(/\((.+)\)/)?.[1] ?? null, about: found(x, /speed$/i)?.replaceAll('_', ' ') }); });
const thunderbolt = (r) => all(r.Thunderbolt).filter((x) => x.from !== null).map((x) => device('thunderbolt', 'port', x, { what: 'Thunderbolt device', name: found(x, /^device_name/) ?? named(x._name), maker: found(x, /^vendor_name/) }));
const bluetooth = (r) => (r.Bluetooth ?? []).flatMap((b) => (b.device_connected ?? []).flatMap((x) => Object.entries(x)).map(([name, d]) => device('bluetooth', guess(d, `${d.device_minorType ?? ''} ${name}`), { ...d, _name: name }, { what: tidy(d.device_minorType) ?? 'Bluetooth device', about: found(d, /batteryLevel/i) && `battery at ${found(d, /batteryLevel/i)}` })));
const sound = (r) => all(r.Audio).filter((x) => x.from !== null).map((x) => device('sound', 'audio', x, { maker: tidy(x.coreaudio_device_manufacturer), about: [x.coreaudio_default_audio_output_device && 'plays the sound', x.coreaudio_default_audio_input_device && 'hears'].filter(Boolean).join(', ') || null }));
const cards = (r) => [...(r.PCI ?? []).map((x) => device('pci', guess(x, `${x._name} ${x.sppci_device_type ?? ''}`), x, { name: tidy(x.sppci_model) ?? named(x._name), what: 'PCI card', driver: found(x, /driver$/i) })), ...(r.Ethernet ?? []).map((x) => device('network', 'network', x, { id: tidy(x.spethernet_BSD_Device_Name) ?? named(x._name), what: 'Network card', driver: tidy(x.spethernet_driver) }))];
const disks = (m) => disksOf(m).map((d) => device('disk', 'storage', {}, { id: d.id, name: d.name ?? d.id, what: 'Disk', about: d.road }));

// Two things of the same name are told apart by their rank.
const apart = (list) => { const seen = new Map(); return list.map((d) => { const key = `${d.bus} ${d.id}`; const n = (seen.get(key) ?? 0) + 1; seen.set(key, n); return n > 1 ? { ...d, id: `${d.id} (${n})` } : d; }); };
export const devicesOf = (m) => { const r = hardwareOf(m); const p = m.say(PLUGGED, pluggedIn); const n = m.say(NEAR, nearIn); return apart([...screens(r), ...usb(p), ...thunderbolt(p), ...cards(r), ...bluetooth(n), ...sound(n), ...(p.Camera ?? []).map((x) => device('camera', 'camera', x)), ...disks(m)]); };

const REAL = /^disk\d+/;
// Two reports say much of a disk of theirs; the list of whole disks has them all, and what is plugged in names itself.
export const disksOf = (m) => {
  const r = storageOf(m); const own = [['NVMe', 'NVMe'], ['SerialATA', 'SATA']].flatMap(([k, road]) => all(r[k]).filter((x) => REAL.test(x.bsd_name ?? '') && x.size_in_bytes > 0).map((x) => ({ id: x.bsd_name, name: tidy(x.device_model) ?? named(x._name), bytes: x.size_in_bytes, turns: /rotational/i.test(x.spsata_medium_type ?? ''), driver: null, road, health: tidy(x.smart_status) })));
  const p = m.say(PLUGGED, pluggedIn); const usb = [...all(p.USB), ...all(p.USBHost)].flatMap((x) => listIn(x.Media).map((d) => [d.bsd_name, named(x._name)])); const known = new Map(own.map((d) => [d.id, d]));
  const others = m.say(WHOLE, wholeIn).filter((d) => !known.has(d.id)).map((d) => {
    const drive = (r.Storage ?? []).find((v) => v.bsd_name?.startsWith(`${d.id}s`))?.physical_drive; const name = usb.find(([id]) => id === d.id)?.[1];
    return { ...d, name: name ?? tidy(drive?.device_name) ?? null, turns: drive?.medium_type === 'rotational', driver: null, road: name ? 'USB' : tidy(drive?.protocol), health: null };
  });
  return [...own, ...others].sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
};

// The interfaces a person knows: those with a port of their own, and any other that has an address and leads somewhere.
const HIDDEN = /^(lo|gif|stf|XHC|awdl|llw|anpi|ap|p2p|vmenet)\d*$/;
export const networksOf = (m) => {
  const ports = m.say(PORTS, portsIn); const counts = m.say(COUNTS, countsIn);
  return [...m.say(LINKS, linksIn).values()].filter((l) => !HIDDEN.test(l.id) && (ports.has(l.id) || (l.flags.includes('RUNNING') && l.addresses.some((a) => !a.startsWith('fe80:'))))).map((l) => {
    const up = l.status ? l.status === 'active' : l.flags.includes('RUNNING'); const speed = l.media?.match(/\((\d+(?:\.\d+)?)(G?)base/i); const n = counts.get(l.id);
    return { id: l.id, about: ports.get(l.id) ?? (l.id.startsWith('utun') ? 'Tunnel' : null), state: up ? 'up' : 'down', megabits: up && speed ? Number(speed[1]) * (speed[2] ? 1000 : 1) : null, driver: null, wireless: ports.get(l.id) === 'Wi-Fi', received: n?.received ?? null, sent: n?.sent ?? null, errors: n?.errors ?? 0 };
  }).sort((a, b) => Number(b.state === 'up') - Number(a.state === 'up') || a.id.localeCompare(b.id, 'en', { numeric: true }));
};

export const machineOf = (m) => {
  const s = sysctlsOf(m); const [hw] = hardwareOf(m).Hardware ?? []; const pages = m.say(PAGES, pagesIn); const total = Number(s.get('hw.memsize')) || totalmem(); const kind = tidy(hw?.machine_name); const exact = s.get('hw.model') ?? tidy(hw?.machine_model); const [load] = loadavg();
  return {
    name: m.say(NAME, nameIn) ?? hostname().replace(/\.local$/, ''), kernel: [s.get('kern.osproductversion'), s.get('kern.osversion') && `(${s.get('kern.osversion')})`].filter(Boolean).join(' ') || null, model: kind && exact ? `${kind} (${exact})` : kind ?? exact,
    processor: tidy(s.get('machdep.cpu.brand_string')) ?? tidy(hw?.chip_type) ?? cpus()[0]?.model ?? null, cores: Number(s.get('hw.logicalcpu')) || cpus().length, load: Math.round(load * 100) / 100, up: Math.floor(uptime()), memory: { total, free: pages ? Math.max(0, total - pages.used) : freemem() },
  };
};
export const failing = (d) => Boolean(d.health) && /fail/i.test(d.health);
const findingsOf = (m) => disksOf(m).filter(failing).map((d) => ({ level: 'serious', about: d.name ?? d.id, device: `disk ${d.id}`, says: `The disk says that it is failing (${d.health})`, try: 'Copy what matters off it now, then have it changed.' }));
export const scan = ({ m }) => ({ machine: machineOf(m), findings: findingsOf(m), devices: devicesOf(m), drivers: [], modules: m.say(EXTENSIONS, extensionsIn), temperatures: [], disks: disksOf(m), networks: networksOf(m) });
