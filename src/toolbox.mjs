// THE TOOLBOX: what a model needs to make a file, fetched when it says so. python-pptx for a presentation, openpyxl for a
// workbook, matplotlib for a chart: the programs of the trade first, and Peer's own maker only when they cannot be had.
//
// A script names what it needs in its first lines, as Python itself agreed on (PEP 723). Peer reads these names, never the
// address of anything: what it fetches is a list of this repository, each file with its exact version and its hash. A person
// may add others in peer.yaml. Nothing is installed in the system, no package runs code while it is unpacked, and the
// script then runs in the sandbox, in an empty folder.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative } from 'node:path';
import { settings } from './ask.mjs';
import { HOME } from './config.mjs';
import { APP, now, PATH, run, say } from './host.mjs';

const hash = (x) => createHash('sha256').update(x).digest('hex').slice(0, 12);
const BOX = join(HOME, 'toolbox'); const LISTS = join(APP, 'toolbox'); const ASKED = join(BOX, 'asked.json');
// What each package is for, in the words of whoever chooses it.
export const TOOLS = {
  'python-docx': 'Word documents: import docx', 'python-pptx': 'PowerPoint presentations, native charts included: import pptx', openpyxl: 'Excel workbooks, formulas and native charts: import openpyxl',
  matplotlib: 'charts as pictures: import matplotlib', pypdfium2: 'PDF pages as pictures: import pypdfium2; Pillow comes with it: import PIL',
};
const plain = (name) => name.toLowerCase().replace(/[-_.]+/g, '-');
const ALSO = { docx: 'python-docx', pptx: 'python-pptx', pillow: 'pypdfium2', pil: 'pypdfium2' };
const mine = (all) => Object.fromEntries((all.toolbox?.python ?? []).map((p) => [plain(p.split('==')[0]), p]));
export const known = (all = settings()) => ({ ...TOOLS, ...Object.fromEntries(Object.entries(mine(all)).map(([n, p]) => [n, `added by the owner of this computer: ${p}`])) });

// "# /// script", then TOML in comments. Only the list of names is read. → names, or null when there is no such block.
export const needsOf = (script) => {
  const block = script.match(/^# \/\/\/ script[ \t]*\n((?:#(?: .*)?\n)*?)# \/\/\/[ \t]*$/m); if (!block) return null;
  const list = block[1].replace(/^# ?/gm, '').match(/^dependencies\s*=\s*\[([\s\S]*?)\]/m); if (!list) return [];
  const names = [...list[1].matchAll(/["']([^"']+)["']/g)].map(([, n]) => plain(n.trim().match(/^[\w.-]+/)?.[0] ?? n)); return [...new Set(names.map((n) => ALSO[n] ?? n))];
};
// A need that this computer cannot meet is kept for its owner: "peer toolbox" says it.
const remember = (names) => { mkdirSync(BOX, { recursive: true }); const before = askedFor(); const at = new Date().toISOString(); writeFileSync(ASKED, `${JSON.stringify({ ...before, ...Object.fromEntries(names.map((n) => [n, { times: (before[n]?.times ?? 0) + 1, at }])) }, null, 2)}\n`); };
export const askedFor = () => { try { return JSON.parse(readFileSync(ASKED, 'utf8')); } catch { return {}; } };
export const unknownNeeds = (names, all = settings()) => { const have = known(all); const wrong = names.filter((n) => !Object.hasOwn(have, n)); if (wrong.length > 0) remember(wrong); return wrong; };

// --- fetching ---------------------------------------------------------------------------------------
const uv = () => (run('uv', ['--version']).code === 0 ? 'uv' : null);
const SEEN = 'import sys, sysconfig; print("%d.%d" % sys.version_info[:2]); print(sys.executable); print(sys.base_prefix)';
const look = (python) => { const r = run(python, ['-I', '-c', SEEN]); const [version, program, home] = r.text.split('\n'); return r.code === 0 && Number(version.split('.')[0]) === 3 && Number(version.split('.')[1]) >= 10 ? { version, program, home } : null; };
let found;
// A Python of this computer, 3.10 or later; else one that uv fetches into its own folder.
export const python = (all = settings()) => {
  found ??= PATH.split(':').concat((process.env.PATH ?? '').split(':')).map((d) => join(d, 'python3')).filter((f, i, l) => l.indexOf(f) === i && existsSync(f)).map(look).find(Boolean);
  if (!found && uv() && all.toolbox.download === 'auto') { say('no Python 3.10 or later here: uv fetches one'); run('uv', ['python', 'install', '3.12'], { timeout: 900_000 }); const at = run('uv', ['python', 'find', '3.12']).text; found = at ? look(at) : undefined; }
  return found ?? null;
};
const folderOf = (name, all, py) => { const own = mine(all)[name]; return join(BOX, `${name}-${hash(own ?? readFileSync(join(LISTS, `${name}.txt`)))}-py${py.version}`); };
const fetchOne = (name, all, py, folder) => {
  const own = mine(all)[name]; const at = mkdtempSync(join(BOX, '.new-')); const list = join(at, 'list.txt'); writeFileSync(list, own ? `${own}\n` : readFileSync(join(LISTS, `${name}.txt`)));
  // Built files only: a package that is built on the spot would run its own code, here and with your rights.
  const args = ['--target', join(at, 'libraries'), '--only-binary', ':all:', ...(own ? [] : ['--require-hashes', '--no-deps']), '-r', list];
  say(`fetching ${own ?? name}`); now({ doing: `fetching ${name}` });
  const quiet = { env: { ...process.env, PIP_CONFIG_FILE: '/dev/null', PIP_DISABLE_PIP_VERSION_CHECK: '1' }, timeout: 900_000, cwd: at };
  try {
    const r = uv() ? run('uv', ['pip', 'install', '--no-config', '--python', py.program, ...args], quiet) : run(py.program, ['-I', '-m', 'pip', 'install', '--no-input', ...args], quiet);
    if (r.code !== 0) return `${name} could not be fetched: ${r.output.trim().split('\n').slice(-3).join(' ').slice(0, 500)}`;
    // Another Peer may have been faster: its folder holds the same files.
    try { renameSync(join(at, 'libraries'), folder); } catch (e) { if (!existsSync(folder)) throw e; } return null;
  } finally { rmSync(at, { recursive: true, force: true }); }
};
// → { program, path, read } to run a script with, or { problem }. What is already here is used as it is, without a network.
export const libraries = async (names, all = settings()) => {
   if (all.toolbox.download === 'never') return { problem: 'toolbox.download is "never" in peer.yaml' };
  const py = python(all); if (!py) return { problem: 'there is no Python 3.10 or later here: brew install uv, or your system\'s package' };
  mkdirSync(BOX, { recursive: true }); const folders = names.map((n) => [n, folderOf(n, all, py)]); const missing = folders.filter(([, f]) => !existsSync(f));
  if (missing.length > 0 && all.toolbox.download !== 'auto') return { problem: `${missing.map(([n]) => n).join(', ')} ${missing.length > 1 ? 'are' : 'is'} not here yet, and toolbox.download is "${all.toolbox.download}" in peer.yaml: peer toolbox add ${missing.map(([n]) => n).join(' ')}` };
  for (const [name, folder] of missing) { const wrong = fetchOne(name, all, py, folder); if (wrong) return { problem: wrong }; }
  // Python itself may live in the home folder, which the sandbox hides.
  const home = realpathSync(py.home); const inHome = !relative(realpathSync(homedir()), home).startsWith('..');
  return { program: realpathSync(py.program), path: folders.map(([, f]) => f), read: [...folders.map(([, f]) => f), ...(inHome ? [home] : [])] };
};

// --- peer toolbox -----------------------------------------------------------------------------------
const sizeOf = (folder) => readdirSync(folder, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).reduce((n, f) => n + statSync(join(f.parentPath, f.name)).size, 0);
export const toolboxCommand = async ([action, ...names]) => {
  const all = settings(); const have = known(all);
  if (action === 'add') {
    const wrong = names.filter((n) => !Object.hasOwn(have, plain(n))); if (names.length === 0 || wrong.length > 0) return say(`${wrong.length > 0 ? `not in the list: ${wrong.join(', ')}. Add it with its exact version in peer.yaml, "toolbox: { python: [name==1.2.3] }"` : 'which one? "peer toolbox" shows them'}`);
    const r = await libraries(names.map(plain), { ...all, toolbox: { ...all.toolbox, download: 'auto' } }); return say(r.problem ?? `ready: ${names.join(', ')}`);
  }
  const py = python(); const here = (n) => { const f = py && folderOf(n, all, py); return f && existsSync(f) ? `here, ${Math.round(sizeOf(f) / 1024 ** 2)} MB` : { auto: 'fetched when a script asks for it', ask: `peer toolbox add ${n}`, never: 'refused by toolbox.download' }[all.toolbox.download]; };
  const asked = Object.entries(askedFor()).filter(([n]) => !Object.hasOwn(have, n));
  return console.log([`Python ${py ? `${py.version}, ${py.program}` : 'is missing: brew install uv, or your system\'s package'}`, ...Object.entries(have).map(([n, says]) => `  ${n.padEnd(14)}${here(n).padEnd(36)}${says}`), ...(asked.length > 0 ? ['', 'asked for by a model, and not in the list:', ...asked.map(([n, a]) => `  ${n}, ${a.times} time(s). To allow it: toolbox.python: [${n}==<version>] in peer.yaml`)] : []), '', `kept in ${BOX}`].join('\n'));
};
