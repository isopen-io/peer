// THE COMMAND LINE. 0: done, or shown. 1: refused. 2: the command itself is wrong.

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { actionsOf, apply, lastAction, plan, reverse, VERBS } from './control.mjs';
import { alive, kernel, makeDemo } from './demo.mjs';
import { actionsText, driversText, scanText } from './print.mjs';
import { machineAt } from './root.mjs';
import { scan } from './scan.mjs';
import { serve } from './serve.mjs';

const HELP = `sonde: every device of this Linux machine, and the driver that holds it

  sonde scan [--json]                       the machine, what to look at, its devices, temperatures, disks and networks
  sonde drivers [--json]                    each driver: its module, what it holds, what it could take
  sonde bind <bus> <device> [driver]        what it would write, and nothing more; --apply does it
  sonde unbind <bus> <device> [driver]      the same, the other way
  sonde undo                                the last action backwards; --apply does it
  sonde actions [--json]                    what was done here
  sonde serve [--port 7333] [--allow-bind]  the same in a browser, on this machine only; read-only without --allow-bind

  --i-know <device>   go on although the machine leans on that device: repeat its name
  --root <folder>     read another tree than / (or SONDE_ROOT)
  --demo              a made-up laptop, in a temporary folder

  <bus> is pci, usb, virtio or platform; <device> is its name in "sonde scan".`;

const options = { json: { type: 'boolean' }, apply: { type: 'boolean' }, 'i-know': { type: 'string' }, root: { type: 'string' }, demo: { type: 'boolean' }, port: { type: 'string' }, 'allow-bind': { type: 'boolean' }, help: { type: 'boolean', short: 'h' } };
const told = (r, print) => { if (r.device) print(`${r.device.bus} ${r.device.id}: ${r.device.name}`); r.refused.forEach((x) => print(`Refused: ${x}.`)); if (r.risky) print(`To go on all the same: --i-know ${r.device.id}`); return 1; };

export const main = async (argv, { print = console.log, env = process.env, width = process.stdout.columns ?? 120 } = {}) => {
  let given; try { given = parseArgs({ args: argv, options, allowPositionals: true }); } catch (e) { print(e.message); return 2; }
  const { values: v, positionals: [command, ...rest] } = given;
  if (v.help || !command || command === 'help') { print(HELP); return command || v.help ? 0 : 2; }
  const most = VERBS.includes(command) ? 3 : 0;
  if (![...VERBS, 'scan', 'drivers', 'undo', 'actions', 'serve'].includes(command) || rest.length > most || (most > 0 && rest.length < 2)) { print(`I do not know "${[command, ...rest].join(' ')}".\n\n${HELP}`); return 2; }
  if (v.demo && v.root) { print('--demo makes its own tree: leave out --root'); return 2; }
  const port = v.port ?? '7333';
  if (!/^\d{1,5}$/.test(port) || Number(port) > 65535) { print(`--port: "${port}" is not a port`); return 2; }

  const demo = v.demo ? makeDemo() : null; const root = demo?.root ?? v.root ?? env.SONDE_ROOT ?? '/';
  if (!existsSync(join(root, 'sys/bus'))) { print(`${join(root, 'sys')} is missing: Sonde reads a Linux machine. To see it at work anywhere: sonde ${command} --demo`); return 1; }
  const m = machineAt(root); const played = demo ? kernel(m.base) : undefined; const close = () => demo?.leave();
  if (command === 'serve') {
    const beat = demo ? setInterval(alive(m.base), 2000) : null;
    return serve(m, { port: Number(port), allow: v['allow-bind'], played, demo: Boolean(demo), print, close: () => { clearInterval(beat); close(); } });
  }
  try {
    if (command === 'scan') { const s = scan(m); print(v.json ? JSON.stringify(s, null, 2) : scanText(s, width)); return 0; }
    if (command === 'drivers') { const s = scan(m); print(v.json ? JSON.stringify(s.drivers, null, 2) : driversText(s, width)); return 0; }
    if (command === 'actions') { const list = actionsOf(m); print(v.json ? JSON.stringify(list, null, 2) : actionsText(list, width)); return 0; }
    const back = command === 'undo' ? reverse(m, { knows: v['i-know'] }) : null;
    if (command === 'undo' && !back) { print('Nothing to undo.'); return 0; }
    if (back) { const a = lastAction(m); print(`Last action: ${a.verb} ${a.bus} ${a.device}, ${a.driver}, ${a.at.slice(0, 19).replace('T', ' ')}`); }
    const asked = back?.asked ?? { verb: command, bus: rest[0], id: rest[1], driver: rest[2], knows: v['i-know'] };
    const r = (v.apply ? apply : plan)(m, asked, { undoes: back?.undoes, played });
    if (r.refused) return told(r, print);
    print(`${r.device.bus} ${r.device.id}: ${r.device.name}`);
    r.risks.forEach((x) => print(`Careful: it holds ${x}.`));
    if (!v.apply) { print(`Would write "${r.write.text}" in ${r.write.file}\nNothing was changed. Add --apply to do it.`); return 0; }
    print(`Written "${r.write.text}" in ${r.write.file}\n${r.now ? `Held by ${r.now} now.` : 'No driver holds it now.'} To go back: sonde undo --apply`);
    return 0;
  } finally { close(); }
};
