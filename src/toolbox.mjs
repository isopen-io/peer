// THE TOOLBOX: what a model needs to make a file, fetched when it says so. python-pptx for a presentation, openpyxl for a
// workbook, matplotlib for a chart: the programs of the trade first, and Peer's own maker only when they cannot be had.
//
// A script names what it needs in its first lines, as Python itself agreed on (PEP 723). Peer reads these names, never the
// address of anything: what it fetches is a list of this repository, each file with its exact version and its hash. A person
// may add others in peer.yaml. Nothing is installed in the system, no package runs code while it is unpacked, and the
// script then runs in the sandbox, in an empty folder.
//
// The list is a start, and no limit: with `packages: any`, a script may name any package of PyPI, or of npm for Node. It gets
// built files only, of versions published for two weeks at least, which leaves others the time to find a poisoned one. What
// such a package can do is what the script itself could: it only ever runs where the script runs.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative } from 'node:path';
import { settings } from './ask.mjs';
import { HOME } from './config.mjs';
import { APP, inFolder, now, PATH, run, say } from './host.mjs';
import { which } from './platform/common.mjs';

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
  const list = block[1].replace(/^# ?/gm, '').match(/^dependencies\s*=\s*\[((?:[^"'\]]|"[^"\n]*"|'[^'\n]*')*)\]/m); if (!list) return [];
  return specsOf([...list[1].matchAll(/["']([^"']+)["']/g)].map(([, n]) => n));
};
// The name alone for what is in the list, whose version is decided; "name==1.2" for another one that asks for it.
export const specsOf = (given) => [...new Set(given.map((n) => { const [, name = n, version] = n.trim().match(/^([\w.-]+)(?:\[[\w, .-]*\])?\s*(?:==\s*([\w.!+-]+)\s*$)?/) ?? []; const own = ALSO[plain(name)] ?? plain(name); return version && !Object.hasOwn(TOOLS, own) ? `${own}==${version}` : own; }))];
const nameIn = (spec) => spec.split('==')[0];
const LEGAL = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?(?:==[\w.!+-]{1,40})?$/; export const MOST_PACKAGES = 30;
// Whether this computer fetches what its list does not hold: its owner's choice, and nothing where the agents have no web.
export const opened = (all = settings()) => all.toolbox.packages === 'any' && all.toolbox.download === 'auto' && all.grants?.web !== false;
// A need that this computer cannot meet is kept for its owner: "peer toolbox" says it.
const remember = (names) => { mkdirSync(BOX, { recursive: true }); const before = askedFor(); const at = new Date().toISOString(); writeFileSync(ASKED, `${JSON.stringify({ ...before, ...Object.fromEntries(names.map((n) => [n, { times: (before[n]?.times ?? 0) + 1, at }])) }, null, 2)}\n`); };
export const askedFor = () => { try { return JSON.parse(readFileSync(ASKED, 'utf8')); } catch { return {}; } };
export const unknownNeeds = (names, all = settings()) => { const have = known(all); const wrong = names.filter((n) => !Object.hasOwn(have, nameIn(n)) && !(opened(all) && LEGAL.test(n))); if (wrong.length > 0) remember(wrong); return wrong; };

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
// Two weeks before now, as a day: the same one for everybody that day.
const DAYS = 14; const settled = () => new Date(Date.now() - DAYS * 86_400_000).toISOString().slice(0, 10);
const OPEN = 'open-'; const openFolder = (kind, names, mark) => join(BOX, `${OPEN}${kind}-${hash([...names].sort().join(' '))}-${mark}`);
const kept = (folder) => { try { return JSON.parse(readFileSync(join(folder, 'holds.json'), 'utf8')); } catch { return null; } };
// What the list does not hold, fetched together so that their versions agree. → { folder } or { problem }
const fetchOpen = (kind, names, mark, install) => {
  if (names.length > MOST_PACKAGES) return { problem: `${names.length} packages, ${MOST_PACKAGES} at most` };
  const folder = openFolder(kind, names, mark); if (kept(folder)) return { folder };
  mkdirSync(BOX, { recursive: true }); const at = mkdtempSync(join(BOX, '.new-')); const before = settled();
  say(`fetching ${names.join(', ')}, as they were on ${before}`); now({ doing: `fetching ${names.join(', ').slice(0, 80)}` });
  try {
    const r = install(at, before); if (r.problem) return r;
    if (r.code !== 0) return { problem: `${names.join(', ')} could not be fetched (built files only, published before ${before}): ${r.output.trim().split('\n').slice(-6).join(' ').slice(0, 900)}` };
    writeFileSync(join(at, 'holds.json'), JSON.stringify({ kind, names, before }));
    try { renameSync(at, folder); } catch (e) { if (!existsSync(folder)) throw e; } return { folder };
  } finally { rmSync(at, { recursive: true, force: true }); }
};
const ALONE = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(npm_config_|UV_|PIP_|NODE_OPTIONS$|PYTHON)/i.test(k)));
const openPython = (names, all, py) => fetchOpen('python', names, `py${py.version}`, (at, before) => {
  if (!uv()) return { problem: `${names.join(', ')}: not in the list of this computer, and only uv can fetch others safely: brew install uv, or https://docs.astral.sh/uv` };
  return run('uv', ['pip', 'install', '--no-config', '--python', py.program, '--target', join(at, 'libraries'), '--only-binary', ':all:', '--exclude-newer', before, ...names], { env: ALONE(), timeout: 1_800_000, cwd: at });
});
// --- programs and languages -------------------------------------------------------------------------
// Go, Java, Rust, Swift, Flutter, .NET, the Android SDK, Arduino and hundreds more, on the three systems, by mise (https://mise.jdx.dev),
// which checks what it fetches against what its authors signed. By the short names of its own list, never by an address. It works in the
// sandbox too: whatever an installer starts can only write in the folder of that language. → { path, env, read, names } or { problem }
const PROGRAM = /^[a-z][a-z0-9+_-]{0,40}(?:@[\w.+-]{1,40})?$/;
const miseHere = () => which('mise', PATH.split(':').concat((process.env.PATH ?? '').split(':')));
const PROXY = Object.fromEntries(['HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'SSL_CERT_FILE'].filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
export const programs = async (names, all = settings()) => {
  const folders = PATH.split(':'); const missing = names.filter((n) => n.includes('@') || !which(n, folders)); if (missing.length === 0) return { path: [], env: {}, read: [], names: [] };
  const wrong = missing.filter((n) => !PROGRAM.test(n)); if (wrong.length > 0) return { problem: `no name of a program: ${wrong.join(', ')}` };
  if (!opened(all)) return { problem: `this computer has no ${missing.join(', ')}, and fetches nothing outside its list` };
  const mise = miseHere(); if (!mise) return { problem: `this computer has no ${missing.join(', ')}. With mise it could fetch the languages and the programs that a work names: brew install mise, or https://mise.jdx.dev` };
  const folder = openFolder('programs', missing, process.arch); const at = (f) => join(folder, f);
  const env = { ...PROXY, MISE_DATA_DIR: at('data'), MISE_CACHE_DIR: at('cache'), MISE_CONFIG_DIR: at('config'), MISE_STATE_DIR: at('state'), MISE_YES: '1', MISE_DISABLE_BACKENDS: 'asdf', MISE_MINIMUM_RELEASE_AGE: `${DAYS}d`, MISE_TRUSTED_CONFIG_PATHS: folder, MISE_CEILING_PATHS: BOX, HOME: at('home') };
  const go = (args, more) => inFolder([mise, '-C', folder, ...args], { work: folder, env, read: [realpathSync(mise)], minutes: 60, ...more });
  let holds = kept(folder);
  if (!holds) {
    // Made where it stays: a language often writes its own address in its files. Without its last file, it was cut.
    rmSync(folder, { recursive: true, force: true }); mkdirSync(at('home'), { recursive: true }); mkdirSync(at('config'));
    writeFileSync(at('mise.toml'), `[tools]\n${missing.map((n) => { const [name, version = 'latest'] = n.split('@'); return `${JSON.stringify(name)} = ${JSON.stringify(version)}`; }).join('\n')}\n`);
    say(`fetching ${missing.join(', ')}, with mise`); now({ doing: `fetching ${missing.join(', ').slice(0, 80)}` });
    const r = await go(['install'], { offline: false }); const said = r.code === 0 ? await go(['env', '--json']) : r; let given = null; try { given = JSON.parse(said.output.slice(said.output.indexOf('{'))); } catch { /* said below */ }
    if (r.code !== 0 || !given) { rmSync(folder, { recursive: true, force: true }); return { problem: `mise could not fetch ${missing.join(', ')}: ${said.output.trim().split('\n').slice(-6).join(' ').slice(0, 900)}` }; }
    const inside = (v) => typeof v === 'string' && v.startsWith(`${folder}/`);
    holds = { kind: 'programs', names: missing, before: settled(), path: String(given.PATH ?? '').split(':').filter(inside), env: Object.fromEntries(Object.entries(given).filter(([k, v]) => k !== 'PATH' && /^[A-Z][A-Z0-9_]*$/.test(k) && inside(v))) };
    rmSync(at('cache'), { recursive: true, force: true }); writeFileSync(at('holds.json'), JSON.stringify(holds));
  }
  return { path: holds.path, env: holds.env, read: [folder], names: missing };
};
// Packages of Node, whose own scripts never run. → { path, read } or { problem }
const NPM = /^(?:@[a-z0-9][\w.-]{0,60}\/)?[a-z0-9][\w.-]{0,80}(?:@[\w.+-]{1,40})?$/;
export const modules = (names, all = settings()) => {
  if (names.length === 0) return { read: [] }; if (!opened(all)) return { problem: `this computer fetches no package of Node (toolbox in peer.yaml)` };
  const wrong = names.filter((n) => !NPM.test(n)); if (wrong.length > 0) return { problem: `no name of a package: ${wrong.join(', ')}` };
  const r = fetchOpen('node', names, `n${process.versions.modules}`, (at, before) => run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--no-update-notifier', `--before=${before}`, '--prefix', at, ...names], { env: { ...ALONE(), npm_config_userconfig: '/dev/null', npm_config_cache: join(at, '.cache') }, timeout: 1_800_000, cwd: at }));
  if (r.problem) return r; rmSync(join(r.folder, '.cache'), { recursive: true, force: true }); const path = join(r.folder, 'node_modules'); return { path, read: [path] };
};

// → { program, path, read } to run a script with, or { problem }. What is already here is used as it is, without a network.
export const libraries = async (names, all = settings()) => {
   if (all.toolbox.download === 'never') return { problem: 'toolbox.download is "never" in peer.yaml' };
  const py = python(all); if (!py) return { problem: 'there is no Python 3.10 or later here: brew install uv, or your system\'s package' };
  const listed = known(all); const other = names.filter((n) => !Object.hasOwn(listed, nameIn(n))); const strange = unknownNeeds(other, all); if (strange.length > 0) return { problem: `this computer has no ${strange.join(', ')}` };
  const more = other.length > 0 ? openPython(other, all, py) : {}; if (more.problem) return more; const added = more.folder ? [join(more.folder, 'libraries')] : [];
  mkdirSync(BOX, { recursive: true }); const folders = names.filter((n) => !other.includes(n)).map((n) => [nameIn(n), folderOf(nameIn(n), all, py)]); const missing = folders.filter(([, f]) => !existsSync(f));
  if (missing.length > 0 && all.toolbox.download !== 'auto') return { problem: `${missing.map(([n]) => n).join(', ')} ${missing.length > 1 ? 'are' : 'is'} not here yet, and toolbox.download is "${all.toolbox.download}" in peer.yaml: peer toolbox add ${missing.map(([n]) => n).join(' ')}` };
  for (const [name, folder] of missing) { const wrong = fetchOne(name, all, py, folder); if (wrong) return { problem: wrong }; }
  // Python itself may live in the home folder, which the sandbox hides.
  const home = realpathSync(py.home); const inHome = !relative(realpathSync(homedir()), home).startsWith('..');
  return { program: realpathSync(py.program), path: [...folders.map(([, f]) => f), ...added], read: [...folders.map(([, f]) => f), ...added, ...(inHome ? [home] : [])] };
};

// All that a command names, ready to be started by its usual names: `python3` is the one whose libraries these are.
// → { env, read, folders } or { problem }
export const means = async ({ python: libs = [], node = [], programs: wanted = [] }, all = settings()) => {
  const more = await programs(wanted, all); if (more.problem) return more; const packed = modules(node, all); if (packed.problem) return packed;
  const names = specsOf(libs); const py = all.toolbox.download === 'never' && names.length === 0 ? null : await libraries(names, all); if (py?.problem && names.length > 0) return py;
  const folders = [...more.path]; const read = [...more.read, ...packed.read];
  if (py?.program) {
    const shim = join(BOX, `python-${hash(py.program)}`); if (!existsSync(join(shim, 'python3'))) { mkdirSync(shim, { recursive: true }); for (const n of ['python3', 'python']) try { symlinkSync(py.program, join(shim, n)); } catch (e) { if (e.code !== 'EEXIST') throw e; } }
    folders.push(shim); read.push(shim, ...py.read);
  }
  return { folders, read, env: { ...more.env, ...(packed.path ? { NODE_PATH: packed.path } : {}), ...(py?.path?.length > 0 ? { PYTHONPATH: py.path.join(':') } : {}), PYTHONDONTWRITEBYTECODE: '1', PYTHONNOUSERSITE: '1' } };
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
  const others = (existsSync(BOX) ? readdirSync(BOX) : []).filter((f) => f.startsWith(OPEN)).map((f) => [join(BOX, f), kept(join(BOX, f))]).filter(([, k]) => k);
  return console.log([`Python ${py ? `${py.version}, ${py.program}` : 'is missing: brew install uv, or your system\'s package'}`, ...Object.entries(have).map(([n, says]) => `  ${n.padEnd(14)}${here(n).padEnd(36)}${says}`), ...(asked.length > 0 ? ['', 'asked for by a model, and not in the list:', ...asked.map(([n, a]) => `  ${n}, ${a.times} time(s). To allow it: toolbox.python: [${n}==<version>] in peer.yaml`)] : []), ...(others.length > 0 ? ['', 'fetched because a script named them, with what they need:', ...others.map(([f, k]) => `  ${k.kind}: ${k.names.join(', ')}, as of ${k.before}, ${Math.round(sizeOf(f) / 1024 ** 2)} MB`)] : []), '', opened(all) ? ['A script may name any other package, or a language such as go@1.24 (toolbox.packages: any)', !uv() && '  packages of Python take uv, which is missing: brew install uv, or https://docs.astral.sh/uv', !miseHere() && '  languages and programs take mise, which is missing: brew install mise, or https://mise.jdx.dev'].filter(Boolean).join('\n') : 'Nothing else is fetched (toolbox in peer.yaml)', `kept in ${BOX}`].join('\n'));
};
