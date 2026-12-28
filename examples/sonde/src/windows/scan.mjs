// WHAT IS IN A WINDOWS MACHINE: the same parts as src/scan.mjs, from what Windows says of itself. It only reads.

import { createHash } from 'node:crypto';
import { cpus, freemem, hostname, release, totalmem, uptime } from 'node:os';
import { kindWord } from '../names.mjs';
import { countsIn, DEVICES, COUNTS, NETWORK, parts, POWER, STORAGE, SYSTEM, VERSIONS } from './asks.mjs';

const devicesIn = (t) => parts(t); const systemIn = (t) => parts(t); const networkIn = (t) => parts(t); const storageIn = (t) => parts(t); const powerIn = (t) => parts(t); const versionsIn = (t) => new Map((parts(t).all ?? []).map((x) => [x.DeviceID, x]));
export const systemOf = (m) => m.say(SYSTEM, systemIn); export const storageOf = (m) => m.say(STORAGE, storageIn); export const powerOf = (m) => m.say(POWER, powerIn); export const networkOf = (m) => m.say(NETWORK, networkIn);
export const tidy = (text) => (text ?? '').replace(/[\p{C}\s]+/gu, ' ').trim() || null;

// The first word of a device's number says who found it.
const BUSES = { PCI: 'pci', USB: 'usb', USBSTOR: 'usb', USB4: 'usb', BTH: 'bluetooth', BTHENUM: 'bluetooth', BTHLE: 'bluetooth', BTHLEDEVICE: 'bluetooth', HID: 'input', ACPI: 'board', ACPI_HAL: 'board', SCSI: 'inside', STORAGE: 'inside', DISPLAY: 'inside', HDAUDIO: 'inside', INTELAUDIO: 'inside', SOUNDWIRE: 'inside' };
const KINDS = { Net: 'network', DiskDrive: 'storage', Volume: 'storage', SCSIAdapter: 'storage', HDC: 'storage', CDROM: 'storage', Display: 'display', Monitor: 'display', MEDIA: 'audio', AudioEndpoint: 'audio', Keyboard: 'input', Mouse: 'input', HIDClass: 'input', Camera: 'camera', Image: 'camera', PrintQueue: 'printer', Printer: 'printer', Bluetooth: 'network', Ports: 'port', USB: 'hub', Processor: 'processor', SecurityDevices: 'security', Biometric: 'security', SmartCardReader: 'security', Sensor: 'sensor', ComputeAccelerator: 'accelerator', System: 'system', Computer: 'system', Battery: 'system', Firmware: 'system' };
// What Windows gives as the reason, in the words of its own Device Manager.
const WRONG = { 1: 'it is not set up as it should be', 3: 'its driver may be damaged, or memory runs short', 10: 'it cannot start', 12: 'it finds no free resource', 14: 'it works once the machine is restarted', 18: 'its driver must be installed again', 19: 'what the registry says of it is damaged', 22: 'someone switched it off', 28: 'its driver is not installed', 31: 'Windows cannot load the driver it needs', 32: 'its driver is switched off', 37: 'its driver did not start', 39: 'its driver is damaged or missing', 41: 'its driver does not find it', 43: 'it reported a problem and was stopped', 48: 'its driver was blocked: it is known to cause problems', 52: 'its driver is not signed' };
// Not plugged in now, or on its way out: nothing to look at.
const AWAY = [21, 24, 29, 45, 47];
// The place all the others hang from.
const TOP = /^HTREE\\/i;

// The last part of a device's number tells two alike apart, and may be its serial number; an address of Bluetooth names one
// thing in the world. Neither is shown nor saved: a short mark that stays the same takes their place.
const mark = (x) => createHash('sha256').update(x.toUpperCase()).digest('hex').slice(0, 8);
export const shownId = (id) => { const [bus, what, ...rest] = id.split('\\'); const one = rest.join('\\'); return [bus, what, one && (/^[\d&]{1,4}$/.test(one) ? one : mark(one))].filter(Boolean).join('\\').replace(/(?<![0-9A-F])[0-9A-F]{12}(?![0-9A-F])/gi, mark); };

export const devicesOf = (m) => {
  const versions = m.say(VERSIONS, versionsIn);
  return (m.say(DEVICES, devicesIn).all ?? []).filter((d) => typeof d.DeviceID === 'string' && !TOP.test(d.DeviceID) && !AWAY.includes(d.ConfigManagerErrorCode)).map((d) => {
    const [first] = d.DeviceID.split('\\'); const kind = KINDS[d.PNPClass] ?? 'other'; const numbers = d.DeviceID.match(/(?:VEN|VID)_([0-9A-F]{4}).*?(?:DEV|PID)_([0-9A-F]{4})/i); const own = versions.get(d.DeviceID); const maker = tidy(d.Manufacturer);
    return {
      bus: BUSES[first.toUpperCase()] ?? 'made', id: shownId(d.DeviceID), numbers: numbers ? `${numbers[1]}:${numbers[2]}`.toLowerCase() : null, kind, what: kindWord(kind), name: tidy(d.Name) ?? `Unknown device ${d.DeviceID.split('\\')[1] ?? ''}`.trim(), maker: maker && /^\(.*\)$/.test(maker) ? null : maker,
      driver: tidy(d.Service?.replace(/^\\Driver\\/i, '')), module: null, about: own?.DriverVersion ? `${own.DriverVersion}${own.DriverProviderName ? ` of ${tidy(own.DriverProviderName)}` : ''}` : null, takers: [], modalias: null, power: null, keeps: [], path: null, wrong: d.ConfigManagerErrorCode || null, signed: own?.IsSigned ?? null,
    };
  });
};
export const driversOf = (m, devices) => (m.say(DEVICES, devicesIn).drivers ?? []).filter((d) => d.State === 'Running').map((d) => ({ bus: 'windows', name: d.Name, module: null, about: tidy(d.DisplayName), free: false, holds: devices.filter((x) => x.driver?.toLowerCase() === d.Name.toLowerCase()).map((x) => x.name), could: [] })).sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1));

const findingsOf = (devices) => devices.filter((d) => d.wrong).map((d) => ({
  level: [14, 22].includes(d.wrong) ? 'note' : 'warning', about: d.name, device: `${d.bus} ${d.id}`, says: `Windows says that ${WRONG[d.wrong] ?? 'it does not work'} (code ${d.wrong})`,
  try: d.wrong === 22 ? 'Device Manager switches it on again.' : d.wrong === 14 ? 'Restart the machine.' : `Look for its driver in Windows Update, under "optional updates", or at its maker${d.numbers ? `, with the numbers ${d.numbers}` : ''}.`,
}));

// Tenths of a degree above absolute zero, or whole ones.
export const temperaturesOf = (m) => (powerOf(m).zones ?? []).map((z) => ({ id: z.Name, name: tidy(z.Name)?.replace(/^\\_TZ\./, '') ?? 'Thermal zone', now: z.HighPrecisionTemperature > 0 ? z.HighPrecisionTemperature / 10 - 273.15 : (z.Temperature ?? 0) - 273.15, limit: null })).filter((t) => t.now > -40 && t.now < 200 && t.now !== 0);

// Windows gives no load: it is what the processors did since the last look, in processors at work.
let last = null;
export const loadOf = (all = cpus()) => {
  const now = all.reduce((t, c) => { const busy = c.times.user + c.times.sys + c.times.irq; return { busy: t.busy + busy, all: t.all + busy + c.times.idle }; }, { busy: 0, all: 0 });
  const before = last; if (before === null || now.all - before.all > 1000) last = now; const spent = before ? now.all - before.all : 0;
  if (spent <= 0) return before?.load ?? null;
  const load = Math.round(((now.busy - before.busy) / spent) * all.length * 100) / 100; if (last === now) now.load = load; return load;
};
// "Windows 11 Pro", without the maker's name; its release and its exact number are what an update changes.
export const versionOf = ({ os, version }) => { const v = version?.[0]; const build = [v?.CurrentBuildNumber ?? os?.[0]?.BuildNumber, v?.UBR].filter((x) => x !== undefined && x !== null).join('.'); return [tidy(os?.[0]?.Caption)?.replace(/^Microsoft Windows /, ''), v?.DisplayVersion, build && `(${build})`].filter(Boolean).join(' ') || null; };
export const machineOf = (m) => {
  const s = systemOf(m); const cs = s.cs?.[0]; const cpu = s.cpu?.[0]; const maker = tidy(cs?.Manufacturer); const model = tidy(cs?.Model);
  return { name: cs?.Name ?? hostname(), kernel: versionOf(s) ?? release(), model: maker && model && !model.startsWith(maker) ? `${maker} ${model}` : model ?? maker, processor: tidy(cpu?.Name) ?? tidy(cpus()[0]?.model), cores: cs?.NumberOfLogicalProcessors ?? cpus().length, load: loadOf(), up: Math.floor(uptime()), memory: { total: totalmem(), free: freemem() } };
};

const KIND_OF_DISK = { 3: 'spinning disk', 4: 'SSD', 5: 'persistent memory' }; const ROAD = { 1: 'SCSI', 3: 'ATA', 6: 'Fibre Channel', 7: 'USB', 8: 'RAID', 9: 'iSCSI', 10: 'SAS', 11: 'SATA', 12: 'SD', 13: 'MMC', 14: 'virtual', 15: 'virtual', 16: 'Storage Spaces', 17: 'NVMe' };
export const disksOf = (m) => (storageOf(m).disks ?? []).map((d) => ({ id: `Disk ${d.DeviceId}`, name: tidy(d.FriendlyName), bytes: Number(d.Size) || 0, turns: d.MediaType === 3, driver: null, type: KIND_OF_DISK[d.MediaType] ?? null, road: ROAD[d.BusType] ?? null, health: d.HealthStatus })).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));

const WIRELESS = [1, 9];
export const networksOf = (m) => {
  const { adapters, traffic } = networkOf(m); const counts = m.say(COUNTS, countsIn); const slow = new Map((traffic ?? []).map((t) => [t.Name, t]));
  return (adapters ?? []).filter((a) => a.Hidden !== true && a.Name).map((a) => {
    const n = counts.get(a.Name); const s = slow.get(a.Name);
    return { id: a.Name, index: a.InterfaceIndex, about: tidy(a.InterfaceDescription), state: a.InterfaceOperationalStatus === 1 ? 'up' : 'down', megabits: a.InterfaceOperationalStatus === 1 && a.Speed > 0 ? Math.round(a.Speed / 1e6) : null, driver: a.DriverName?.split('\\').at(-1)?.replace(/\.sys$/i, '') ?? null, wireless: WIRELESS.includes(a.NdisPhysicalMedium), received: n?.received ?? s?.ReceivedBytes ?? null, sent: n?.sent ?? s?.SentBytes ?? null, errors: (s?.ReceivedPacketErrors ?? 0) + (s?.OutboundPacketErrors ?? 0) };
  }).sort((a, b) => Number(b.state === 'up') - Number(a.state === 'up') || (a.id < b.id ? -1 : 1));
};

export const scan = ({ m }) => { const devices = devicesOf(m); return { machine: machineOf(m), findings: findingsOf(devices), devices, drivers: driversOf(m, devices), modules: [], temperatures: temperaturesOf(m), disks: disksOf(m), networks: networksOf(m) }; };
