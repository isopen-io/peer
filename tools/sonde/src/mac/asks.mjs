// WHAT A MAC IS ASKED, and how each answer reads. The programs are those of macOS itself; none of them needs to be root
// to answer. "-detailLevel mini" is the report without what is personal: no serial number is ever asked.

import { jsonIn, linesIn, words } from '../telling.mjs';

const report = (...types) => ['system_profiler', '-json', '-detailLevel', 'mini', ...types.map((t) => `SP${t}DataType`)];
export const HARDWARE = report('Hardware', 'Displays', 'Memory', 'PCI', 'Ethernet'); export const PLUGGED = report('USB', 'USBHost', 'Thunderbolt', 'Camera'); export const NEAR = report('Bluetooth', 'Audio');
export const DISKS = report('NVMe', 'SerialATA', 'Storage'); export const WHOLE = ['diskutil', '-plist', 'physical']; export const BATTERY = report('Power');
export const SYSCTL = ['sysctl', '-a']; export const PAGES = ['vm_stat'];
export const POWER = ['pmset', '-g', 'custom']; export const CHARGE = ['pmset', '-g', 'batt']; export const HEAT = ['pmset', '-g', 'therm'];
export const LINKS = ['ifconfig', '-a']; export const COUNTS = ['netstat', '-ibn']; export const ROUTE = ['route', '-n', 'get', 'default']; export const DNS = ['scutil', '--dns']; export const PORTS = ['networksetup', '-listallhardwareports'];
export const RADIOS = ['en0', 'en1'].map((n) => ['networksetup', '-getairportpower', n]);
export const NAME = ['scutil', '--get', 'ComputerName']; export const MOUNTS = ['mount']; export const EXTENSIONS = ['kmutil', 'showloaded', '--list-only'];
export const SERVICES = ['launchctl', 'print', 'system']; export const OFF = ['launchctl', 'print-disabled', 'system']; export const AGENTS = ['launchctl', 'list'];
export const SIP = ['csrutil', 'status']; export const FILEVAULT = ['fdesetup', 'status']; export const GATEKEEPER = ['spctl', '--status']; export const WALL = ['socketfilterfw', '--getglobalstate'];

const SECOND = 1000; const MINUTE = 60 * SECOND;
export const ASKS = [
  ...[HARDWARE, NAME, PORTS].map((words) => ({ words, every: 30 * MINUTE })), ...[PLUGGED, NEAR, DISKS, WHOLE, BATTERY, EXTENSIONS, SIP, FILEVAULT, GATEKEEPER].map((words) => ({ words, every: MINUTE })),
  ...[SYSCTL, POWER, LINKS, ROUTE, WALL, ...RADIOS].map((words) => ({ words, every: 10 * SECOND, sure: true })), ...[CHARGE, HEAT, DNS, MOUNTS, SERVICES, OFF, AGENTS].map((words) => ({ words, every: 10 * SECOND })), ...[PAGES, COUNTS].map((words) => ({ words, every: 1.5 * SECOND })),
];

export const reportIn = (text) => { const all = jsonIn(text); return Object.fromEntries(Object.entries(all !== null && typeof all === 'object' ? all : {}).map(([k, v]) => [k.replace(/^SP|DataType$/g, ''), Array.isArray(v) ? v : []])); };
// The disks that are things, and not what macOS makes of them: [{ id, bytes }].
export const wholeIn = (text) => text.replace(/<key>Partitions<\/key>\s*<array>[^]*?<\/array>/g, '').split('</dict>').map((x) => [x.match(/<key>DeviceIdentifier<\/key>\s*<string>(disk\d+)<\/string>/)?.[1], Number(x.match(/<key>Size<\/key>\s*<integer>(\d+)<\/integer>/)?.[1])]).filter(([id, bytes]) => id && bytes > 0).map(([id, bytes]) => ({ id, bytes }));
// Some values take several lines: only the first says the name.
export const sysctlsIn = (text) => new Map(text.split('\n').map((l) => l.match(/^([a-z][\w.%-]*): ?(.*)$/i)).filter(Boolean).map(([, k, v]) => [k, v.trim()]));
export const pagesIn = (text) => { const each = Number(text.match(/page size of (\d+) bytes/)?.[1]) || 0; const n = (name) => Number(text.match(new RegExp(`^${name}:\\s+(\\d+)`, 'm'))?.[1]) || 0; return each === 0 ? null : { each, used: (Math.max(0, n('Anonymous pages') - n('Pages purgeable')) + n('Pages wired down') + n('Pages occupied by compressor')) * each }; };
const SOURCE = { 'AC Power': 'ac', 'Battery Power': 'battery' };
// "AC Power:", then one key and its value to a line.
export const powerIn = (text) => {
  const all = {}; let into = null;
  for (const l of text.split('\n')) { const title = l.match(/^(\S.*):\s*$/); const row = l.match(/^\s+(\S.*?)\s+(\S+)(?:\s+\(.*\))?\s*$/); if (title) into = SOURCE[title[1]] ? (all[SOURCE[title[1]]] = new Map()) : null; else if (row && into) into.set(row[1], row[2]); }
  return all;
};
export const chargeIn = (text) => ({ from: text.match(/drawing from '([^']+)'/)?.[1] ?? null, batteries: [...text.matchAll(/^\s*-(InternalBattery-\d+).*?\t(\d+)%;\s*([^;]+);/gm)].map(([, id, charge, says]) => ({ id, charge: Number(charge), says })) });
// → { speed, warning }: how many percent of its speed the processor keeps, and whether macOS warns of heat; null without an
// answer.
export const heatIn = (text) => (text.trim() === '' ? null : { speed: Number(text.match(/CPU_Speed_Limit\s*=\s*(\d+)/)?.[1] ?? 100), warning: Number(text.match(/thermal[ _]?warning[ _]?level\s*(?:=|:|set to)?\s*(\d+)/i)?.[1] ?? 0) });

export const linksIn = (text) => {
  const all = new Map(); let x = null;
  for (const l of text.split('\n')) {
    const top = l.match(/^([\w.-]+): flags=[0-9a-f]+<([^>]*)>.*?mtu (\d+)/); if (top) { x = { id: top[1], flags: top[2].split(','), mtu: top[3], addresses: [], status: null, media: null }; all.set(x.id, x); continue; }
    if (!x) continue; const f = words(l);
    if (f[0] === 'inet') x.addresses.push(`${f[1]}/${bitsOf(f[f.indexOf('netmask') + 1])}`); else if (f[0] === 'inet6') x.addresses.push(`${f[1].split('%')[0]}/${f[f.indexOf('prefixlen') + 1]}`); else if (f[0] === 'status:') x.status = f.slice(1).join(' '); else if (f[0] === 'media:') x.media = f.slice(1).join(' ');
  }
  return all;
};
const bitsOf = (mask) => (/^0x[0-9a-f]{8}$/.test(mask ?? '') ? parseInt(mask, 16).toString(2).replaceAll('0', '').length : '?');
// The line of the link itself; its address may be missing, so the numbers are counted from the end.
export const countsIn = (text) => new Map(linesIn(text).map(words).filter((f) => f[2]?.startsWith('<Link')).map((f) => { const [, errorsIn, received, , errorsOut, sent] = f.slice(-7).map(Number); return [f[0].replace(/\*$/, ''), { received, sent, errors: errorsIn + errorsOut }]; }));
export const routeIn = (text) => ({ gateway: text.match(/^\s*gateway: (\S+)/m)?.[1] ?? null, link: text.match(/^\s*interface: (\S+)/m)?.[1] ?? null });
export const serversIn = (text) => [...new Set([...(text.split(/^resolver #2$/m)[0] ?? '').matchAll(/nameserver\[\d+\] : (\S+)/g)].map((x) => x[1]))];
export const portsIn = (text) => new Map([...text.matchAll(/^Hardware Port: (.+)\nDevice: (\S+)/gm)].map(([, name, id]) => [id, name]));
export const radioIn = (text) => { const x = text.match(/\((en\d+)\): (On|Off)\s*$/); return x ? { link: x[1], on: x[2] === 'On' } : null; };
export const mountsIn = (text) => linesIn(text).map((l) => l.match(/^(\S+) on (\/.*) \(([^()]*)\)$/)).filter(Boolean).map(([, from, place, how]) => { const [type, ...rest] = how.split(', '); return { from, place, type, how: rest }; });
export const extensionsIn = (text) => linesIn(text).map((l) => l.match(/^\d+\s+(\d+)\s+\S+\s+(\S+)\s+\S+\s+([\w.-]+)\s+\(([^)]*)\)/)).filter(Boolean).map(([, uses, bytes, name, version]) => ({ name, version, bytes: Number(bytes) || 0, uses: Number(uses), by: [], state: 'Live', outside: !name.startsWith('com.apple.'), closed: false }));
// "pid, how it ended last, label": a pid of 0 does not run now.
export const servicesIn = (text) => { const from = text.indexOf('\n\tservices = {'); return from < 0 ? [] : linesIn(text.slice(from, text.indexOf('\n\t}', from))).map((l) => l.match(/^(\d+)\s+(\S+)\s+(\S+)$/)).filter(Boolean).map(([, pid, code, unit]) => ({ unit, pid: Number(pid), code: Number(code) || 0 })); };
export const offIn = (text) => new Set([...text.matchAll(/"([^"]+)" => (?:disabled|true)\b/g)].map((x) => x[1]));
export const agentsIn = (text) => linesIn(text).map((l) => l.match(/^(\d+|-)\t(-?\d+)\t(\S+)$/)).filter(Boolean).map(([, pid, code, unit]) => ({ unit, pid: Number(pid) || 0, code: Number(code) }));
export const oneLine = (text) => linesIn(text)[0] ?? null;
