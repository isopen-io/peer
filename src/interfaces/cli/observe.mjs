// `peer observe`: a person looks at a program or a machine. A file is read at rest; a command is started in the sandbox, in an empty
// folder, and watched; anything else is a part of this computer, watched while it works (tools/sonde/src/watch.mjs). Only a person does
// the last one: no session and no page asks for it.

import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { HOME, stop } from '../../config.mjs';
import { LONGEST } from '../../observe/live.mjs';
import { observed, observedRun } from '../../observe/observe.mjs';
import { help } from './help.mjs';

const MOST = 400 * 1024 ** 2;
const OPTIONS = { seconds: { type: 'string' }, json: { type: 'boolean' }, openapi: { type: 'string' }, network: { type: 'boolean' }, with: { type: 'string' } };
// What a word names beside the folder of the person is found again from the empty one.
const placed = (words) => words.map((w, i) => (w !== '' && !w.startsWith('-') && !w.startsWith('/') && (i > 0 || w.includes('/')) && existsSync(w) ? resolve(w) : w));
const given = (words) => [...new Set(words.filter((w) => w.startsWith('/') && existsSync(w)).map((w) => resolve(w)).filter((w) => !/^\/(usr|bin|sbin|lib\w*|etc|opt|proc|sys|dev)?(\/|$)/.test(w) || /^\/opt\//.test(w)))];

export const observeCommand = async (argv, { alone, sonde, print = console.log }) => {
  const at = argv.indexOf('--'); const [mine, command] = at < 0 ? [argv, []] : [argv.slice(0, at), argv.slice(at + 1)]; const usage = `usage: ${help('observe').split('\n')[0]}`;
  let v; let words; try { ({ values: v, positionals: words } = parseArgs({ args: mine, options: OPTIONS, allowPositionals: true })); } catch (e) { stop(`${e.message}\n${usage}`); }
  const seconds = v.seconds === undefined ? undefined : Number(v.seconds); if (seconds !== undefined && !(seconds >= 1 && seconds <= LONGEST)) stop(`--seconds: between 1 and ${LONGEST}`);
  const shown = (r) => {
    if (r.problem) stop(r.problem); if (v.openapi) { if (!r.contract) stop('no call was seen whose interface could be written'); if (lstatSync(v.openapi, { throwIfNoEntry: false })) stop(`${v.openapi} exists already`); writeFileSync(v.openapi, `${JSON.stringify(r.contract, null, 2)}\n`, { flag: 'wx' }); print(`The interface is in ${v.openapi}`); return; }
    print(v.json ? JSON.stringify(r.report, null, 2) : r.words);
  };
  if (command.length > 0) {
    if (words.length !== 1 || words[0] !== 'run') stop(usage); if (v.with && !(existsSync(v.with) && statSync(v.with).isDirectory())) stop(`--with: there is no folder ${v.with}`); const all = placed(command); mkdirSync(join(HOME, 'made'), { recursive: true }); const folder = mkdtempSync(join(HOME, 'made', 'observed-'));
    try { return shown(await alone(() => observedRun(all, { seconds, folder, read: [...given(all), ...(v.with ? [resolve(v.with)] : [])], network: v.network === true }), { wait: true })); } finally { rmSync(folder, { recursive: true, force: true }); }
  }
  if (v.network || v.with) stop('--network and --with go with run'); if (words.length !== 1 || words[0] === 'run') stop(usage); const [what] = words; const file = resolve(what);
  if (existsSync(file) && statSync(file).isFile()) { const { size } = statSync(file); if (size > MOST) stop(`${what} weighs ${Math.round(size / 1024 ** 2)} MB, ${MOST / 1024 ** 2} at most`); return shown(observed(readFileSync(file), what.split('/').at(-1)) ?? { problem: `${what} is neither a program nor a capture that Peer reads (.har, .pcap, .pcapng)` }); }
  if (/[/\\]/.test(what)) stop(`there is no file ${what}`); if (v.openapi) stop('--openapi goes with a capture, or with run'); process.exitCode = await sonde(['watch', what, '--seconds', String(seconds ?? 30), ...(v.json ? ['--json'] : [])]);
};
