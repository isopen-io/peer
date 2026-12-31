// WHICH SYSTEM A MACHINE RUNS, and how Sonde reads it there: Linux through its files, macOS and Windows through their
// own programs.
//
// A system gives { id, name, domains, scan } and its words. macOS and Windows also give `machine` (what their values are
// read and written through) and `run` (their programs). A system that can be explored gives its `atlas`. A domain is one file, found by being there; the overview, the
// way into the atlas and the history are the same everywhere.

import { existsSync, readdirSync } from 'node:fs';
import { join, parse, resolve } from 'node:path';
import { atlas } from './linux/atlas/atlas.mjs';
import * as mac from './mac/system.mjs';
import { machineAt } from './root.mjs';
import { scan } from './scan.mjs';
import * as windows from './windows/system.mjs';

const domainsIn = async (folder) => {
  const files = readdirSync(new URL(folder, import.meta.url)).filter((f) => f.endsWith('.mjs')).sort();
  return (await Promise.all(files.map((f) => import(new URL(`${folder}${f}`, import.meta.url))))).map((x) => x.default);
};
const inOrder = (all) => all.sort((a, b) => a.order - b.order);
const own = await domainsIn('./domains/'); const same = (...ids) => own.filter((d) => ids.includes(d.id));
// What a page says of the way into the atlas.
export const [EXPLORE] = same('explore');

export const LINUX = {
  id: 'linux', name: 'Linux', domains: inOrder(own), scan: ({ m }) => scan(m), atlas,
  words: {
    system: 'Linux', buses: { pci: 'PCI', usb: 'USB', virtio: 'Virtual', platform: 'Parts of the board' }, short: { platform: 'Board' }, manager: 'systemd', taker: 'the kernel', parameters: 'All that /proc/sys says', modules: 'What is loaded in the kernel, and how each was set',
    root: ['Only root may write this: start it with ', 'sudo sonde serve'], driverless: 'No driver needed', failed: 'journalctl -u {unit}', starts: {}, binds: true,
  },
};
export const MACOS = { ...mac.system, domains: inOrder([...await domainsIn('./mac/domains/'), ...same('overview', 'explore', 'history')]) };
export const WINDOWS = { ...windows.system, domains: inOrder([...await domainsIn('./windows/domains/'), ...same('overview', 'explore', 'history')]) };
// A Linux that shows no bus, as in some small devices, is still read for the rest.
const BY = { linux: LINUX, darwin: MACOS, win32: WINDOWS };
// What a page is told of a system. One that was saved before Sonde read others is of Linux.
export const tongueOf = (id) => { const s = [MACOS, WINDOWS].find((x) => x.id === id) ?? LINUX; return { id: s.id, ...s.words }; };

// The root of the machine itself, on any system: "/", or "C:\".
const whole = (root) => resolve(root) === parse(resolve(root)).root;
// → the system of the tree at `root`, or null when Sonde cannot read it. A folder is a copy of a Linux machine, or none.
export const systemAt = (root = '/', platform = process.platform) => (existsSync(join(root, 'sys/bus')) ? LINUX : whole(root) ? BY[platform] ?? null : null);

// The machine Sonde runs on, or the copy at `root`: { system, m, run }.
export const here = (root = '/', platform = process.platform) => {
  const system = systemAt(root, platform); if (!system) return null;
  return system.open ? { system, ...system.open(machineAt(system.home)) } : { system, m: machineAt(root) };
};
// What may be changed on a system: a token is given for some of them.
export const changedOf = (system) => system.domains.filter((d) => d.sets).map((d) => d.id);
