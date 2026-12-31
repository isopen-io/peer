// A MACHINE THAT IS ONLY FILES: for the tests, and to try Sonde without touching a real one.
//
// The names hold colons and the drivers are links, as in a real /sys: it needs Linux or macOS.

import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';
import { settled } from './demo-settings.mjs';

export { madeUp } from './demo-settings.mjs';

// Its mode is said, whatever the person's own habit: what others may not read, Sonde does not show.
const put = (root, path, text, mode = 0o644) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), `${text}\n`); chmodSync(join(root, path), mode); };
const link = (root, path, to) => { const from = dirname(join(root, path)); mkdirSync(from, { recursive: true }); mkdirSync(join(root, to), { recursive: true }); symlinkSync(relative(from, join(root, to)), join(root, path)); };

// spec: { files: { path: text }, links: { path: target }, drivers: [{ bus, name, module, closed }],
//         devices: [{ bus, id, under, driver, files }], modes: { path: mode } }. Returns the folder.
export const tree = ({ files = {}, links = {}, drivers = [], devices = [], modes = {} } = {}, root = mkdtempSync(join(tmpdir(), 'sonde-'))) => {
  drivers.forEach(({ bus, name, module, closed }) => {
    const at = `sys/bus/${bus}/drivers/${name}`; mkdirSync(join(root, at), { recursive: true });
    if (!closed) ['bind', 'unbind'].forEach((f) => writeFileSync(join(root, at, f), ''));
    if (module) link(root, `${at}/module`, `sys/module/${module}`);
  });
  devices.forEach(({ bus, id, under = `sys/devices/${bus}`, driver, files: own = {} }) => {
    const at = `${under}/${id}`; mkdirSync(join(root, at), { recursive: true });
    Object.entries(own).forEach(([f, text]) => put(root, `${at}/${f}`, text));
    link(root, `sys/bus/${bus}/devices/${id}`, at);
    if (driver) hold(root, { bus, id, driver, at });
  });
  Object.entries(files).forEach(([f, text]) => put(root, f, text, modes[f]));
  Object.entries(links).forEach(([f, to]) => link(root, f, to));
  return root;
};
const hold = (root, { bus, id, driver, at }) => { link(root, `${at}/driver`, `sys/bus/${bus}/drivers/${driver}`); link(root, `sys/bus/${bus}/drivers/${driver}/${id}`, at); };
// What the kernel does once it is written to: a device changes hands, a list shows its new choice between brackets.
export const kernel = (root) => ({ verb, device, driver, files = [] }) => {
  if (verb === 'set') { files.filter((f) => f.listed).forEach(({ file, text, listed }) => put(root, file, listed.map((x) => (x === text ? `[${x}]` : x)).join(' '))); return; }
  const { bus, id, path } = device;
  if (verb === 'bind') { if (!existsSync(join(root, path, 'driver'))) hold(root, { bus, id, driver, at: path }); } else [`${path}/driver`, `sys/bus/${bus}/drivers/${driver}/${id}`].forEach((l) => rmSync(join(root, l), { force: true }));
};

const pci = (vendor, device, cls, more = {}) => ({ vendor: `0x${vendor}`, device: `0x${device}`, class: `0x${cls}`, modalias: `pci:v0000${vendor.toUpperCase()}d0000${device.toUpperCase()}sv000017AAsd00005094bc${cls.slice(0, 2).toUpperCase()}sc${cls.slice(2, 4).toUpperCase()}i${cls.slice(4).toUpperCase()}`, 'power/runtime_status': 'active', ...more });
const usb = (vendor, product, maker, name) => ({ idVendor: vendor, idProduct: product, manufacturer: maker, product: name, bDeviceClass: '00', 'power/runtime_status': 'active' });
const part = (vendor, product, cls, more = {}) => ({ bInterfaceClass: cls, modalias: `usb:v${vendor.toUpperCase()}p${product.toUpperCase()}d0100dc00dsc00dp00ic${cls.toUpperCase()}isc01ip01in00`, ...more });
const PCI0 = 'sys/devices/pci0000:00';
const HUB = `${PCI0}/0000:00:14.0/usb1`;

// A made-up laptop: its disk, its network and its display hold it up, its card reader waits for a driver, its
// fingerprint reader has none, and its graphics card runs hot in a slot too narrow for it.
export const laptop = () => {
  const drivers = [['pci', 'nvme', 'nvme'], ['pci', 'iwlwifi', 'iwlwifi'], ['pci', 'i915', 'i915'], ['pci', 'nouveau', 'nouveau'], ['pci', 'xhci_hcd', 'xhci_pci'], ['pci', 'snd_hda_intel', 'snd_hda_intel'], ['pci', 'rtsx_pci', 'rtsx_pci'], ['pci', 'pcieport', null], ['pci', 'i801_smbus', 'i2c_i801'],
    ['usb', 'usb', null], ['usb', 'hub', null], ['usb', 'usbhid', 'usbhid'], ['usb', 'uvcvideo', 'uvcvideo'], ['usb', 'btusb', 'btusb'], ['platform', 'thinkpad_acpi', 'thinkpad_acpi'], ['platform', 'rtc_cmos', null], ['platform', 'sonde-dummy', 'sonde_dummy']]
    .map(([bus, name, module]) => ({ bus, name, module, closed: name === 'pcieport' }));
  const on = (bus, id, under, driver, files) => ({ bus, id, under, driver, files });
  const devices = [
    on('pci', '0000:00:00.0', PCI0, null, pci('8086', 'a706', '060000')),
    on('pci', '0000:00:02.0', PCI0, 'i915', pci('8086', 'a7a0', '030000', { boot_vga: '1' })),
    on('pci', '0000:00:06.0', PCI0, 'pcieport', pci('8086', 'a74d', '060400', { current_link_width: '4', max_link_width: '4', current_link_speed: '16.0 GT/s PCIe', max_link_speed: '16.0 GT/s PCIe' })),
    on('pci', '0000:04:00.0', `${PCI0}/0000:00:06.0`, 'nvme', pci('144d', 'a80a', '010802', { current_link_width: '4', max_link_width: '4', current_link_speed: '16.0 GT/s PCIe', max_link_speed: '16.0 GT/s PCIe' })),
    on('pci', '0000:01:00.0', PCI0, 'nouveau', pci('10de', '25a2', '030000', { current_link_width: '4', max_link_width: '16', current_link_speed: '16.0 GT/s PCIe', max_link_speed: '16.0 GT/s PCIe' })),
    on('pci', '0000:00:14.0', PCI0, 'xhci_hcd', pci('8086', '51ed', '0c0330')),
    on('pci', '0000:00:14.3', PCI0, 'iwlwifi', pci('8086', '51f1', '028000')),
    on('pci', '0000:00:1f.3', PCI0, 'snd_hda_intel', pci('8086', '51ca', '040380')),
    on('pci', '0000:00:1f.4', PCI0, 'i801_smbus', pci('8086', '51a3', '0c0500')),
    on('pci', '0000:08:00.0', PCI0, null, pci('10ec', '522a', 'ff0000', { 'power/runtime_status': 'suspended' })),
    on('usb', 'usb1', `${PCI0}/0000:00:14.0`, 'usb', { ...usb('1d6b', '0002', 'Linux 6.18.4 xhci-hcd', 'xHCI Host Controller'), bDeviceClass: '09' }),
    on('usb', '1-3', HUB, 'usb', usb('046d', 'c33f', 'Logitech', 'G815 Keyboard')), on('usb', '1-3:1.0', `${HUB}/1-3`, 'usbhid', part('046d', 'c33f', '03')),
    on('usb', '1-4', HUB, 'usb', usb('04f2', 'b7b6', 'Chicony', 'Integrated Camera')), on('usb', '1-4:1.0', `${HUB}/1-4`, 'uvcvideo', part('04f2', 'b7b6', '0e', { interface: 'Video' })),
    on('usb', '1-7', HUB, 'usb', usb('06cb', '00f9', 'Synaptics', 'Fingerprint Reader')), on('usb', '1-7:1.0', `${HUB}/1-7`, null, part('06cb', '00f9', 'ff')),
    on('usb', '1-10', HUB, 'usb', usb('8087', '0033', 'Intel', 'Bluetooth')), on('usb', '1-10:1.0', `${HUB}/1-10`, 'btusb', part('8087', '0033', 'e0')),
    on('platform', 'thinkpad_acpi', 'sys/devices/platform', 'thinkpad_acpi', { modalias: 'platform:thinkpad_acpi' }), on('platform', 'rtc_cmos', 'sys/devices/platform', 'rtc_cmos', {}),
    on('platform', 'sonde-dummy', 'sys/devices/platform', null, { modalias: 'platform:sonde-dummy' }),
  ];
  const disk = `${PCI0}/0000:00:06.0/0000:04:00.0/nvme/nvme0/nvme0n1`; const wifi = `${PCI0}/0000:00:14.3/net/wlan0`; const cpu = 'sys/class/hwmon/hwmon1';
  const module = (name, bytes, uses, by = '-', taint = '') => `${name} ${bytes} ${uses} ${by} Live 0x0000000000000000${taint}`;
  const files = {
    [`${disk}/size`]: '1953525168', [`${disk}/device/model`]: 'Example NVMe 980 1TB', [`${disk}/queue/rotational`]: '0', [`${disk}/nvme0n1p2/partition`]: '2',
    [`${wifi}/operstate`]: 'up', [`${wifi}/wireless/link`]: '', [`${wifi}/statistics/rx_bytes`]: '4823449600', [`${wifi}/statistics/tx_bytes`]: '611319808', [`${wifi}/statistics/rx_errors`]: '0', [`${wifi}/statistics/tx_errors`]: '0',
    'sys/class/dmi/id/sys_vendor': 'Example', 'sys/class/dmi/id/product_name': 'Laptop 14',
    [`${cpu}/name`]: 'coretemp', [`${cpu}/temp1_label`]: 'Package', [`${cpu}/temp1_input`]: '58000', [`${cpu}/temp1_crit`]: '100000',
    'sys/class/hwmon/hwmon2/name': 'nvme', 'sys/class/hwmon/hwmon2/temp1_input': '41850', 'sys/class/hwmon/hwmon2/temp1_crit': '84850',
    'sys/class/hwmon/hwmon3/name': 'nouveau', 'sys/class/hwmon/hwmon3/temp1_input': '94000', 'sys/class/hwmon/hwmon3/temp1_crit': '100000',
    'sys/class/thermal/thermal_zone0/type': 'acpitz', 'sys/class/thermal/thermal_zone0/temp': '47000', 'sys/class/thermal/thermal_zone0/trip_point_0_type': 'critical', 'sys/class/thermal/thermal_zone0/trip_point_0_temp': '105000',
    'proc/self/mountinfo': '29 1 259:2 / / rw,relatime shared:1 - ext4 /dev/nvme0n1p2 rw', 'proc/swaps': 'Filename Type Size Used Priority',
    'proc/net/route': 'Iface\tDestination\tGateway\tFlags\tRefCnt\tUse\tMetric\tMask\tMTU\tWindow\tIRTT\nwlan0\t00000000\t0100000A\t0003\t0\t0\t600\t00000000\t0\t0\t0',
    'proc/modules': [module('i915', 4517888, 34), module('nouveau', 3645440, 2), module('nvme', 65536, 3), module('nvme_core', 245760, 4, 'nvme,'), module('iwlwifi', 634880, 1), module('snd_hda_intel', 69632, 5), module('xhci_pci', 28672, 0), module('usbhid', 81920, 0), module('uvcvideo', 192512, 0), module('btusb', 86016, 0), module('rtsx_pci', 155648, 0), module('thinkpad_acpi', 200704, 0), module('sonde_dummy', 12288, 0, '-', ' (OE)')].join('\n'),
    'proc/cpuinfo': Array.from({ length: 12 }, (_, i) => `processor\t: ${i}\nmodel name\t: Example Core 7 1360P\n`).join('\n'),
    'proc/meminfo': 'MemTotal:       32617828 kB\nMemFree:         3108864 kB\nMemAvailable:   20185088 kB', 'proc/loadavg': '0.84 0.92 1.01 2/1486 90211', 'proc/uptime': '193580.12 2100000.00',
    'proc/sys/kernel/hostname': 'demo-laptop', 'proc/sys/kernel/osrelease': '6.18.4-demo',
    'lib/modules/6.18.4-demo/modules.alias': ['alias pci:v000010ECd0000522Asv*sd*bc*sc*i* rtsx_pci', 'alias pci:v0000144Dd0000A80Asv*sd*bc*sc*i* nvme', 'alias usb:v*p*d*dc*dsc*dp*ic03isc*ip*in* usbhid', 'alias usb:v*p*d*dc*dsc*dp*ic0Eisc01ip*in* uvcvideo', 'alias platform:sonde-dummy sonde_dummy'].join('\n'),
    'usr/share/hwdata/pci.ids': ['8086  Intel Corporation', '\ta706  Raptor Lake-P Host Bridge', '\ta7a0  Raptor Lake-P [Iris Xe Graphics]', '\ta74d  Raptor Lake PCIe 4.0 Graphics Port', '\t51ed  Alder Lake PCH USB 3.2 xHCI Host Controller', '\t51f1  Raptor Lake PCH CNVi WiFi', '\t51ca  Raptor Lake-P/U/H cAVS', '\t51a3  Alder Lake PCH-P SMBus Host Controller', '144d  Samsung Electronics Co Ltd', '\ta80a  NVMe SSD Controller PM9A1/PM9A3/980PRO', '10de  NVIDIA Corporation', '\t25a2  GA107M [GeForce RTX 3050 Mobile]', '10ec  Realtek Semiconductor Co., Ltd.', '\t522a  RTS522A PCI Express Card Reader',
      'C 01  Mass storage controller', '\t08  Non-Volatile memory controller', 'C 02  Network controller', '\t80  Network controller', 'C 03  Display controller', '\t00  VGA compatible controller', 'C 04  Multimedia controller', '\t03  Audio device', 'C 06  Bridge', '\t00  Host bridge', '\t04  PCI bridge', 'C 0c  Serial bus controller', '\t03  USB controller', '\t05  SMBus', 'C ff  Unassigned class'].join('\n'),
  };
  const links = { 'sys/block/nvme0n1': disk, 'sys/class/block/nvme0n1': disk, 'sys/class/block/nvme0n1p2': `${disk}/nvme0n1p2`, 'sys/dev/block/259:2': `${disk}/nvme0n1p2`, 'sys/class/net/wlan0': wifi };
  return { files, links, drivers, devices };
};

// Its temperatures move, so that a page that follows them can be seen at work.
export const alive = (root) => {
  const base = { hwmon1: 58, hwmon2: 41.85, hwmon3: 94 }; const wifi = 'sys/class/net/wlan0/statistics'; const bytes = { rx_bytes: 4823449600, tx_bytes: 611319808 }; let t = 0;
  return () => {
    t += 1;
    bytes.rx_bytes += Math.round(900_000 * (1.2 + Math.sin(t / 3))); bytes.tx_bytes += Math.round(120_000 * (1.2 + Math.cos(t / 4)));
    Object.entries(bytes).forEach(([f, n]) => put(root, `${wifi}/${f}`, String(n)));
    Object.entries(base).forEach(([h, d], i) => put(root, `sys/class/hwmon/${h}/temp1_input`, String(Math.round((d + (3 - i) * Math.sin((t + i * 7) / 6) + 0.6 * Math.sin(t * (i + 1) * 0.9)) * 1000))));
  };
};
export const makeDemo = () => { const root = tree(settled(laptop())); return { root, leave: () => { if (basename(root).startsWith('sonde-')) rmSync(root, { recursive: true, force: true }); } }; };
