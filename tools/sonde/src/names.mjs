// NAMES: what the numbers of a device mean, from the lists most distributions install (package "hwdata").

import { statSync } from 'node:fs';
import { join } from 'node:path';

// The big files of a machine do not change while it is looked at: each is read once, until its date moves.
const kept = new Map();
export const once = (m, path, make) => {
  const file = join(m.base, path); let at;
  try { const s = statSync(file); at = `${s.mtimeMs} ${s.size}`; } catch { return null; }
  const before = kept.get(file);
  if (before?.at === at) return before.value;
  const value = make(m.raw(path) ?? ''); kept.set(file, { at, value });
  return value;
};

export const readIds = (text) => {
  const vendors = new Map(); const classes = new Map(); let into = null;
  for (const line of text.split('\n')) {
    const top = line.match(/^(C )?([0-9a-f]{2,4})\s\s?(\S.*)$/i); const below = line.match(/^\t([0-9a-f]{2,4})\s\s(\S.*)$/i);
    if (top) { into = { name: top[3].trim(), under: new Map() }; (top[1] ? classes : vendors).set(top[2].toLowerCase(), into); }
    else if (below && into) into.under.set(below[1].toLowerCase(), below[2].trim());
    // The other lists of usb.ids (languages, countries) start with letters: nothing below them is a device.
    else if (/^\S/.test(line) && !line.startsWith('#')) into = null;
  }
  return { vendors, classes };
};
const none = { vendors: new Map(), classes: new Map() };
export const idsOf = (m, file) => ['usr/share/hwdata', 'usr/share/misc', 'usr/share', 'var/lib/pciutils', 'var/lib/usbutils']
  .reduce((found, folder) => found ?? once(m, `${folder}/${file}`, readIds), null) ?? none;

// What a class of the PCI bus is for, and what a USB interface is for: known without any list.
const PCI = { '00': 'other', '01': 'storage', '02': 'network', '03': 'display', '04': 'audio', '05': 'memory', '06': 'bridge', '07': 'port', '08': 'system', '09': 'input', '0a': 'system', '0b': 'processor', '0c': 'port', '0d': 'network', '10': 'security', '11': 'sensor', '12': 'accelerator', '13': 'system' };
const USB = { '01': 'audio', '02': 'network', '03': 'input', '06': 'camera', '07': 'printer', '08': 'storage', '09': 'hub', '0a': 'network', '0b': 'security', '0e': 'camera', '10': 'camera', e0: 'network' };
const WORDS = { other: 'Device', storage: 'Storage', network: 'Network', display: 'Display', audio: 'Audio', memory: 'Memory', bridge: 'Bridge', port: 'Port or controller', system: 'System part', input: 'Input', processor: 'Processor', security: 'Security', sensor: 'Signal processing', accelerator: 'Accelerator', camera: 'Camera', printer: 'Printer', hub: 'Hub' };
const VIRTIO = { 1: ['network', 'network card'], 2: ['storage', 'disk'], 3: ['port', 'console'], 4: ['system', 'random numbers'], 5: ['memory', 'memory balloon'], 8: ['storage', 'SCSI controller'], 9: ['storage', 'shared folder (9p)'], 16: ['display', 'display'], 18: ['input', 'input'], 19: ['network', 'socket to the host'], 25: ['audio', 'sound'], 26: ['storage', 'shared folder (virtiofs)'], 27: ['storage', 'persistent memory'] };
export const kindWord = (kind) => WORDS[kind] ?? WORDS.other;
export const pciKind = (code) => PCI[code?.slice(0, 2)] ?? 'other';
export const usbKind = (code) => USB[code] ?? 'other';
export const virtioKind = (number) => VIRTIO[number] ?? ['other', `device of type ${number}`];
