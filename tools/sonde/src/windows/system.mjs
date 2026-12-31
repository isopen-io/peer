// WINDOWS: how Sonde asks it, and what it changes through it.

import { join } from 'node:path';
import { keeping } from '../asked.mjs';
import { runner } from '../run.mjs';
import { telling } from '../telling.mjs';
import { atlas } from './atlas/atlas.mjs';
import { ASKS, BOOT, bootIn, LINKS, linksIn, PLANS, plansIn, powerValues } from './asks.mjs';
import { planName, settingOf } from './power.mjs';
import { outside } from './outside.mjs';
import { scan, systemOf } from './scan.mjs';

const { SystemRoot: root = 'C:\\Windows', SystemDrive: drive = 'C:', ProgramFiles: programs = 'C:\\Program Files', TEMP: temp } = process.env;
const POWERSHELL = 'WindowsPowerShell\\v1.0\\powershell.exe';
const WHERE = { powershell: POWERSHELL, powercfg: 'powercfg.exe', netsh: 'netsh.exe', reg: 'reg.exe' };
// Only its own programs, by their whole path, and with nothing of the person's own surroundings: another PowerShell may
// have left there the places of its modules.
export const PROGRAMS = { first: { powershell: ['-NoLogo', '-NoProfile', '-NonInteractive'], powercfg: [], netsh: [], reg: [] }, at: (name) => join(root, 'System32', WHERE[name]), env: { SystemRoot: root, windir: root, SystemDrive: drive, ProgramFiles: programs, ...(temp ? { TEMP: temp, TMP: temp } : {}) } };

const values = {
  // "<number of the plan>/ac/screen": minutes here, seconds there. Another plan has values of its own.
  powercfg: (say, path) => { const [plan, source, id] = path.split('/'); if (id === undefined || say(PLANS, plansIn).find((x) => x.used)?.id !== plan) return null; const n = powerValues(say).get(settingOf(id))?.[source]; return n === undefined ? null : String(n / 60); },
  plan: (say) => { const p = say(PLANS, plansIn).find((x) => x.used); return p ? planName(p) : null; },
  mtu: (say, index) => say(LINKS, linksIn).get(Number(index))?.mtu ?? null,
};

export const system = {
  id: 'windows', name: 'Windows', programs: PROGRAMS, scan, atlas: (more = {}) => atlas({ ask: runner({ programs: PROGRAMS }).later, ...more }),
  words: {
    system: 'Windows', buses: { pci: 'PCI', usb: 'USB', bluetooth: 'Bluetooth', input: 'Keyboards, mice and the like', inside: 'Disks, screens and sound', board: 'Parts of the board', made: 'Made by programs' }, short: { input: 'Input', inside: 'Inside', board: 'Board', made: 'Made', windows: 'Windows' },
    manager: 'Windows', taker: 'Windows', root: ['Only an administrator may change this: open the terminal with "Run as administrator", then ', 'node bin/sonde.mjs serve'], modules: 'What runs in Windows for its devices', parameters: 'Everything', driverless: 'No driver of its own', failed: 'sc.exe query {unit}', starts: { static: 'Windows starts it when it is needed', masked: 'Never runs: it is switched off' }, binds: false,
  },
  // Its own drive is the machine, whatever the drive of the terminal. What Sonde notes is where only an administrator
  // writes: what an undo goes back to must not come from anyone else.
  home: `${drive}\\`, entitled: ({ m }) => systemOf(m).admin?.[0] === true,
  outside: outside(PROGRAMS),
  open: (files, { run = runner({ programs: PROGRAMS }) } = {}) => { const asked = keeping(run, ASKS); return { run: asked, m: telling(files, { run: asked, who: 'Windows', journal: 'Program Files/Sonde/actions.jsonl', boot: (say) => say(BOOT, bootIn), values }) }; },
};
