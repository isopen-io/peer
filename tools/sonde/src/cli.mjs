// THE COMMAND LINE. `page`: what "serve" does, given by the application that has one. 0: done, or shown. 1: refused. 2: the command itself is wrong.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { alive, kernel, makeDemo, madeUp } from './demo.mjs';
import { COLLECT } from './collect.mjs';
import { survey } from './domains.mjs';
import { spoken } from './facts.mjs';
import { actionsOf, fateOf, lastAction } from './journal.mjs';
import { actionsText, attentionText, backText, driversText, fateText, scanText, servicesText, settingsText, settingText, settledText } from './print.mjs';
import { objectText } from './print-object.mjs';
import { exploredBy, reportText } from './report.mjs';
import { HOLD } from './hold.mjs';
import { machineAt } from './root.mjs';
import { apply, contextOf, heldId, plan, settle, settleAll, told } from './settings.mjs';
import { savedState, stateOf } from './state.mjs';
import { changedOf, here, LINUX, systemAt } from './systems.mjs';
import { eventText, LONGEST, watch, watchText } from './watch.mjs';

const PAGE = `
  sonde serve [--port 7333]                 the same in a browser, on this machine only, and read-only`;
const help = (system, page) => `sonde: how this machine is configured, its devices and their drivers, and a way back from every change

  sonde scan [--json]                       the machine, what to look at, its devices, temperatures, disks and networks
  sonde report [--json]                     all of it: every part with its facts, then what runs, the memory, the volumes and the network
  sonde drivers [--json]                    each driver: its module, what it holds, what it could take
  sonde settings [domain] [--json]          every setting, its value and what it may take
  sonde get <setting> [--json]              one of them
  sonde set <setting> <value> [--keep]      what it would write, and nothing more; --apply does it
  sonde services [--json]                   its services: what runs, what starts with the machine
  sonde service <do> <unit>                 the same; <do> is start, stop, restart, enable or disable
  sonde bind <bus> <device> [driver]        the same
  sonde unbind <bus> <device> [driver]      the same, the other way
  sonde undo [action]                       the last action backwards, or the one named; --apply does it
  sonde keep [action]                       yes to "Keep it?", from any terminal: the change that waits stays
  sonde actions [--json]                    what was done here
  sonde look [object] [--json]              one object and those next to it, such as memory, process:1 or path:/usr${page ? PAGE : ''}
  sonde watch [object] [--seconds 30] [--json]
                                            what comes and goes meanwhile: devices plugged in, programs, connections, doors open
                                            to calls. Of the whole machine, or of a name, process:1 or port:3000 and what it starts
  sonde collect                             a script for a device where this cannot run: it prints a copy to read with --root

  --apply             do it. A change of the network, a radio or a service then asks "Keep it?" for ${HOLD / 1000} seconds,
                      and what was there comes back without an answer, even if this terminal is gone
  --keep              keep the value after a restart, in a file Sonde owns
  --i-know <name>     go on although the machine leans on it, or the value protects less: repeat its name
  --explore           with serve: go from object to object, through processes, memory, files, devices and the network.
                      The page then needs its key, because it names your files
  --allow <domains>   what the page may change: ${changedOf(system).join(', ')}, with commas
  --allow-bind        the same as --allow devices
  --state <file>      with serve: show what "sonde scan --json" saved, on this machine or another
  --root <folder>     read the copy of a Linux machine in a folder, and not this one (or SONDE_ROOT)
  --demo              a made-up laptop, in a temporary folder

  It reads the machine it runs on: Linux, macOS or Windows. On Linux alone, a device may change drivers and a service
  may be stopped or started; <bus> is then pci, usb, virtio or platform, and <device> its name in "sonde scan".`;

const options = { json: { type: 'boolean' }, apply: { type: 'boolean' }, keep: { type: 'boolean' }, 'i-know': { type: 'string' }, root: { type: 'string' }, demo: { type: 'boolean' }, port: { type: 'string' }, allow: { type: 'string' }, 'allow-bind': { type: 'boolean' }, state: { type: 'string' }, explore: { type: 'boolean' }, seconds: { type: 'string' }, help: { type: 'boolean', short: 'h' } };
// How many words each command takes, at least and at most.
const TAKES = { scan: [0, 0], report: [0, 0], drivers: [0, 0], settings: [0, 1], get: [1, 1], set: [2, 2], services: [0, 0], service: [2, 2], bind: [2, 3], unbind: [2, 3], undo: [0, 1], keep: [0, 1], actions: [0, 0], look: [0, 1], watch: [0, 1], collect: [0, 0], serve: [0, 0] };
// The options that only mean something to some commands: elsewhere they would be a promise not kept.
const ONLY = { seconds: ['watch'], keep: ['set'], allow: ['serve'], 'allow-bind': ['serve'], state: ['serve'], explore: ['serve'], apply: ['set', 'service', 'bind', 'unbind', 'undo'] };

// Yes within the time, or no. A terminal that goes away is a no at once: it may be the change that cut it.
const inTerminal = ({ wait, elsewhere }) => new Promise((done) => {
  const lines = createInterface({ input: process.stdin }); const signals = ['SIGHUP', 'SIGINT', 'SIGTERM'];
  const end = (yes) => { clearTimeout(timer); clearInterval(look); signals.forEach((s) => process.off(s, no)); done(yes); lines.close(); process.stdin.pause(); };
  const no = () => end(false); const timer = setTimeout(no, wait);
  // Answered from the page or from another terminal: this one stops asking within a second.
  const look = setInterval(() => { let gone = false; try { gone = elsewhere?.() === true; } catch { /* the next look */ } if (gone) no(); }, 1000);
  signals.forEach((s) => process.on(s, no)); lines.on('close', no); lines.on('line', (l) => end(/^\s*(y|yes|keep)\s*$/i.test(l)));
});

const titleOf = (r) => (r.device ? `${r.device.bus} ${r.device.id}: ${r.device.name}` : r.unit ? `${r.unit}${r.name && r.name !== r.unit ? `: ${r.name}` : ''}` : r.setting ? `${r.setting}${r.name ? `: ${r.name}` : ''}` : null);
const refusedText = (r, print) => { const title = titleOf(r); if (title) print(title); r.refused.forEach((x) => print(`Refused: ${x}.`)); if (r.risky) print(`To go on all the same: --i-know ${r.confirm}`); return 1; };
const isNow = (r) => (r.verb === 'set' ? `It is ${spoken(r.now)} now, and was ${spoken(r.was)}.` : r.verb === 'service' ? `It is ${r.now} now.` : r.now ? `Held by ${r.now} now.` : 'No driver holds it now.');

const change = async (ctx, asked, { applies, print, ask }) => {
  const tell = (x) => told(x, ctx.m.base); const r = tell((applies ? apply : plan)(ctx, asked)); const under = r.root ? `, under ${r.root}` : '';
  if (r.none || (r.refused && r.refused[0] === 'nothing to undo')) { print('Nothing to undo.'); return 0; }
  if (r.refused) return refusedText(r, print);
  print(titleOf(r)); r.leans.forEach((x) => print(`Careful: ${r.device ? 'it holds ' : ''}${x}.`));
  if (r.undoable === false) print(`This cannot be undone: ${r.undoWhy}.`);
  const k = r.keep?.asked ? r.keep : null; const u = r.unkeeps; const only = Boolean(u) && r.writes.length === 0;
  if (!applies) {
    if (r.verb === 'set') print(only ? `It is already ${spoken(r.was)}, as it was before.` : `From ${spoken(r.was)} to ${spoken(r.value)}.`);
    r.writes.forEach((w) => print(`Would write "${w.text}" in ${w.file}${under}`)); if (r.command) print(`Would run: ${r.command.join(' ')}`);
    u?.lines.forEach((l) => print(`Would take away "${l}" from ${u.file}`)); u?.again.forEach((l) => print(`Would put "${l}" there again`));
    k?.lines.forEach((l) => print(`Would keep it after a restart: "${l}" in ${k.file}`)); k?.others.forEach((f) => print(`But ${f} has the last word when the machine starts.`));
    if (r.holds) print(`It would then ask "Keep it?", and put back what was there after ${r.holds} seconds without an answer.`);
    print('Nothing was changed. Add --apply to do it.'); return 0;
  }
  r.writes.forEach((w) => print(`Written "${w.text}" in ${w.file}${under}`)); if (r.command) print(`Run: ${r.command.join(' ')}`);
  if (r.state === 'unknown') print(`Sonde did not see how it ended: ${r.why}.`);
  u?.lines.forEach((l) => print(`Taken away: "${l}", from ${u.file}`)); u?.again.forEach((l) => print(`"${l}" is there again`));
  if (r.holds) {
    // Remembered now: the actions file may go away before the answer.
    const held = fateOf(ctx.m, r.action).entry; const fate = () => fateOf(ctx.m, r.action);
    print(`${isNow(r)} Keep it? Type yes within ${HOLD / 1000} seconds, or what was there comes back.`);
    if (!await ask({ wait: Math.max(0, (r.held ? Date.parse(r.held.until) - ctx.now() : HOLD)), elsewhere: () => !['waits', 'lost'].includes(fate().is) })) {
      const back = settle(ctx, { now: true, action: r.action, held }); if (back) { print(`${backText(back)}.`); return 1; }
      // Answered or put back by somebody else while this one asked: the actions file says which.
      const f = fate(); print(`${fateText(f)}.`); return f.is === 'answered' ? 0 : 1;
    }
    const kept = tell(apply(ctx, { verb: 'keep', action: r.action })); if (kept.refused) { refusedText(kept, print); print(`${fateText(fate())}.`); return 1; }
    if (k) print(kept.kept ? `Kept after a restart, in ${k.file}` : `Not kept after a restart: ${kept.keptWhy}.`);
  } else if (k) print(r.kept ? `Kept after a restart, in ${k.file}` : `Not kept after a restart: ${r.keptWhy}.`);
  if (only) { print(`It was already ${spoken(r.now)}: only the line for the next start changed.`); return 0; }
  print(`${isNow(r)}${r.undoable === false || r.undoes ? '' : ' To go back: sonde undo --apply'}`);
  return 0;
};

// Yes from a terminal, to a change asked from the page or from a terminal that is gone.
const keep = (ctx, action, print) => {
  if (!action) { print('No change waits for an answer.'); return 1; }
  const r = told(apply(ctx, { verb: 'keep', action })); if (r.refused) return refusedText(r, print);
  print(`${r.name ?? r.setting}: it stays, ${spoken(r.now)}.`);
  if (r.keptWhy || r.kept) print(r.kept ? 'Kept after a restart.' : `Not kept after a restart: ${r.keptWhy}.`);
  return 0;
};

const allowed = (v, can) => {
  const list = [...(v.allow ?? '').split(',').map((x) => x.trim()).filter(Boolean), ...(v['allow-bind'] ? ['devices'] : [])]; const wrong = list.find((x) => !can.includes(x));
  return wrong ? { why: `--allow: "${wrong}" is not one of ${can.join(', ')}` } : v.allow !== undefined && list.length === 0 ? { why: `--allow: name one or more of ${can.join(', ')}` } : { list: [...new Set(list)] };
};

export const main = async (argv, { print = console.log, env = process.env, width = process.stdout.columns ?? 120, ask = inTerminal, guard, page = null } = {}) => {
  // "-1" is a value here, not an option.
  const at = argv.indexOf('set'); const words = at === 0 && /^-\d+$/.test(argv[2] ?? '') ? [...argv.slice(0, 2), ...argv.slice(3), '--', argv[2]] : argv;
  let given; try { given = parseArgs({ args: words, options, allowPositionals: true }); } catch (e) { print(e.message); return 2; }
  const { values: v, positionals: [command, ...rest] } = given;
  const root = v.demo ? null : v.root ?? env.SONDE_ROOT ?? '/'; const system = v.demo ? LINUX : systemAt(root) ?? LINUX;
  if (v.help || !command || command === 'help') { print(help(system, page)); return command || v.help ? 0 : 2; }
  const takes = Object.hasOwn(TAKES, command) ? TAKES[command] : null;
  if (!takes || rest.length < takes[0] || rest.length > takes[1]) { print(`I do not know "${[command, ...rest].join(' ')}".\n\n${help(system, page)}`); return 2; }
  if (command === 'collect') { print(COLLECT); return 0; }
  if (command === 'serve' && !page) { print('This is the command line of Sonde. Its page is an application of its own (examples/sonde), and a part of the page of Peer.'); return 2; }
  const lost = Object.keys(ONLY).find((o) => v[o] !== undefined && !ONLY[o].includes(command)); if (lost) { print(`--${lost} goes with ${ONLY[lost].join(', ')}`); return 2; }
  if (v.demo && v.root) { print('--demo makes its own tree: leave out --root'); return 2; }
  const port = v.port ?? '7333';
  if (!/^\d{1,5}$/.test(port) || Number(port) > 65535) { print(`--port: "${port}" is not a port`); return 2; }
  const allow = allowed(v, changedOf(system)); if (allow.why) { print(allow.why); return 2; }
  if (command === 'settings' && rest[0] && !system.domains.some((d) => d.id === rest[0])) { print(`"${rest[0]}" is not one of ${system.domains.map((d) => d.id).join(', ')}`); return 2; }

  const seconds = Number(v.seconds ?? 30); if (!(seconds >= 1 && seconds <= LONGEST)) { print(`--seconds: between 1 and ${LONGEST}`); return 2; }
  if (v.demo && (['look', 'watch'].includes(command) || v.explore)) { print('Sonde explores a real machine, and not the demo'); return 1; }
  const atlasOf = ({ m, run }) => system.atlas({ m, run });
  if (command === 'look') { const f = here(root); if (!f) { print(`Sonde does not know how to read ${root}`); return 1; } const o = await atlasOf(f)(rest[0] ?? 'machine'); print(v.json ? JSON.stringify(o, null, 2) : objectText(o, width)); return o.kind === 'none' ? 1 : 0; }
  if (command === 'watch') {
    // A new answer at each look: for the atlas, a long time has gone by.
    const f = here(root); if (!f) { print(`Sonde does not know how to read ${root}`); return 1; } let age = 0; const look = system.atlas({ m: f.m, run: f.run, first: 0, now: () => { age += 1e7; return age; } }); let over = false; const end = () => { over = true; }; process.once('SIGINT', end);
    try { const r = await watch({ see: look.seen, object: rest[0], seconds, until: () => over, tell: (e) => { if (!v.json) print(eventText(e)); } }); print(v.json ? JSON.stringify(r, null, 2) : `\n${watchText(r, { events: false })}`); return r.found ? 0 : 1; } finally { process.off('SIGINT', end); }
  }
  if (v.state !== undefined) {
    if (allow.list.length > 0 || v.explore || v.demo || v.root) { print('--state shows what was saved, and changes nothing: leave out --allow, --explore, --demo and --root'); return 2; }
    let saved; try { saved = savedState(readFileSync(v.state, 'utf8')); } catch (e) { print(`${v.state} cannot be shown: ${e.message}`); return 1; }
    return page(null, { port: Number(port), saved, print, close: () => {} });
  }
  const demo = v.demo ? makeDemo() : null; const found = demo ? { system, m: machineAt(demo.root) } : here(root);
  if (!found) { print(`Sonde does not know how to read ${root === '/' ? 'this system' : root}: it reads the Linux, macOS or Windows machine it runs on, and the copy of a Linux one (${join(root, 'sys/bus')} is missing).\nA made-up machine, to see it at work: sonde ${command} --demo`); return 1; }
  const { m, ...own } = found; const close = () => demo?.leave();
  const more = demo ? { system, demo: true, played: kernel(m.base), ...madeUp() } : { ...own, guard };
  // A system that is asked, and not read, answers together what it would answer in a row.
  await own.run?.warm?.();
  const ctx = contextOf(m, more);
  // What nobody answered in time is settled before anything else, whatever is asked.
  let over = []; try { over = settleAll(ctx); } catch { /* the command says itself what cannot be read */ }
  if (!v.json) over.forEach((r) => print(`${settledText(r)}.`));
  if (command === 'serve') {
    const beat = demo ? setInterval(alive(m.base), 2000) : null;
    return page(m, { port: Number(port), allow: allow.list, atlas: v.explore ? atlasOf({ m, run: own.run }) : null, ...more, print, close: () => { clearInterval(beat); close(); } });
  }
  const json = (x) => { print(JSON.stringify(x, null, 2)); return 0; };
  try {
    if (command === 'scan') { const s = stateOf(ctx); return v.json ? json(s) : (print([scanText(s, width), ...attentionText(s.domains, width)].join('\n')), 0); }
    if (command === 'report') { const s = stateOf(ctx); const explored = demo ? null : await exploredBy(atlasOf({ m, run: own.run })); return v.json ? json({ ...s, explored }) : (print(reportText(s, explored, width)), 0); }
    if (command === 'drivers') { const s = stateOf(ctx); return v.json ? json(s.drivers) : (print(driversText(s, width)), 0); }
    if (command === 'actions') { const list = actionsOf(m); return v.json ? json(list) : (print(actionsText(list, width)), 0); }
    if (command === 'settings') { const s = survey(ctx, { only: rest[0] }); return v.json ? json(s.settings) : (print(settingsText(s, width)), 0); }
    if (command === 'get') { const s = survey(ctx, { only: rest[0].split('.')[0] }).settings; if (!Object.hasOwn(s, rest[0])) { print(`No setting "${rest[0]}": "sonde settings" lists them.`); return 1; } return v.json ? json(s[rest[0]]) : (print(settingText(s[rest[0]])), 0); }
    if (command === 'services') { const s = survey(ctx, { only: 'services' }); if (v.json) return json(s.services); if (s.services.length === 0) { print(`${system.words.manager} gives no list here: ${s.domains[0].groups[0]?.facts[0]?.detail ?? 'no answer'}`); return 1; } print(servicesText(s.services, width)); return 0; }
    let action = command === 'keep' && !rest[0] ? heldId(ctx) : undefined;
    if (command === 'undo' || rest[0] && command === 'keep') {
      const all = actionsOf(m); const those = rest[0] ? all.filter((a) => a.id.startsWith(rest[0])) : [];
      if (rest[0] && (rest[0].length < 4 || those.length !== 1)) { print(`${those.length > 1 ? 'Several actions start' : 'No action starts'} with "${rest[0]}": "sonde actions" lists them, by at least 4 characters of their ID.`); return 1; }
      const a = those[0] ?? lastAction(m); action = a?.id;
      if (a && command === 'undo') print(`${those[0] ? 'Action' : 'Last action'}: ${a.do ?? a.verb} ${a.unit ?? a.setting ?? `${a.bus} ${a.device}, ${a.driver}`}, ${a.at.slice(0, 19).replace('T', ' ')}`);
    }
    if (command === 'keep') return keep(ctx, action, print);
    const asked = { verb: command, bus: rest[0], id: rest[1], driver: rest[2], setting: rest[0], value: rest[1], keep: v.keep === true, do: rest[0], unit: rest[1], action, knows: v['i-know'] };
    return await change(ctx, asked, { applies: v.apply === true, print, ask });
  } finally { close(); }
};
