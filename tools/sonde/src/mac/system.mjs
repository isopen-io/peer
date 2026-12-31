// MACOS: how Sonde asks it, and what it changes through it.

import { accessSync, constants } from 'node:fs';
import { keeping } from '../asked.mjs';
import { runner } from '../run.mjs';
import { telling } from '../telling.mjs';
import { ASKS, LINKS, linksIn, POWER, powerIn, RADIOS, radioIn, SYSCTL, sysctlsIn, WALL } from './asks.mjs';
import { atlas } from './atlas/atlas.mjs';
import { scan } from './scan.mjs';

const WHERE = { sysctl: '/usr/sbin', vm_stat: '/usr/bin', system_profiler: '/usr/sbin', pmset: '/usr/bin', ifconfig: '/sbin', netstat: '/usr/sbin', scutil: '/usr/sbin', route: '/sbin', networksetup: '/usr/sbin', mount: '/sbin', csrutil: '/usr/bin', fdesetup: '/usr/bin', spctl: '/usr/sbin', socketfilterfw: '/usr/libexec/ApplicationFirewall', kmutil: '/usr/bin', launchctl: '/bin', diskutil: '/usr/sbin' };
const find = (name) => { const f = `${WHERE[name]}/${name}`; try { accessSync(f, constants.X_OK); return f; } catch { return undefined; } };
// Of the program that can also erase a disk, Sonde only ever runs the list.
export const PROGRAMS = { first: { ...Object.fromEntries(Object.keys(WHERE).map((k) => [k, []])), diskutil: ['list'] }, at: find, env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', LANG: 'C', LC_ALL: 'C' } };

export const wallIn = (text) => text.match(/State = (\d)/)?.[1] ?? null;
const radiosIn = [(t) => radioIn(t), (t) => radioIn(t)];
export const radioOf = (say) => RADIOS.map((r, i) => say(r, radiosIn[i])).find(Boolean) ?? null;
const values = {
  sysctl: (say, name) => say(SYSCTL, sysctlsIn).get(name) ?? null,
  // "ac/displaysleep"
  pmset: (say, path) => { const [source, key] = path.split('/'); return say(POWER, powerIn)[source]?.get(key) ?? null; },
  mtu: (say, link) => say(LINKS, linksIn).get(link)?.mtu ?? null,
  wifi: (say, link) => { const r = radioOf(say); return r?.link === link ? (r.on ? 'on' : 'off') : null; },
  // "all" says whether it blocks everything, which "on" does not.
  firewall: (say, what) => { const state = say(WALL, wallIn); return state === null ? null : what === 'all' ? (state === '2' ? 'on' : 'off') : state === '0' ? 'off' : 'on'; },
};

export const system = {
  id: 'mac', name: 'macOS', programs: PROGRAMS, scan,
  // It asks its own programs, by itself: `m` and `run` are those of the domains.
  atlas: ({ m: _, run: __, ...more } = {}) => atlas(more),
  words: {
    system: 'macOS', buses: { display: 'Graphics and screens', usb: 'USB', thunderbolt: 'Thunderbolt', bluetooth: 'Bluetooth', camera: 'Cameras', sound: 'Sound', disk: 'Disks', network: 'Network cards', pci: 'PCI' }, short: { display: 'Screens', network: 'Network' },
    manager: 'launchd', taker: 'macOS', parameters: 'All that "sysctl -a" says', modules: 'What is loaded in the kernel of macOS', root: ['Only root may change this: start it with ', 'sudo node bin/sonde.mjs serve'], driverless: 'Connected', failed: 'launchctl print system/{unit}', starts: { static: 'launchd starts it when it is needed', enabled: 'launchd starts it with the machine' }, binds: false,
  },
  // /var is a link on a Mac, and Sonde writes through none.
  home: '/', entitled: () => process.getuid?.() === 0,
  open: (files, { run = runner({ programs: PROGRAMS }) } = {}) => { const asked = keeping(run, ASKS); return { run: asked, m: telling(files, { run: asked, who: 'macOS', journal: 'Library/Application Support/Sonde/actions.jsonl', boot: (say) => say(SYSCTL, sysctlsIn).get('kern.bootsessionuuid') ?? null, values }) }; },
};
