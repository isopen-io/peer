// THE HOST: folders, commands and the sandbox.
//
// Everything the model writes runs INSIDE the sandbox (`inSandbox`), tests included. Peer itself runs outside,
// with GitHub access: so it never executes a file from the branch (git hooks off, scripts taken from the base branch).

import { execFile, spawn, spawnSync } from 'node:child_process';
import {
  appendFileSync, closeSync, constants, existsSync, readdirSync, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, delimiter, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { agentCommand, agentOf, opencodeConfig } from './agents.mjs';
import { BadSettings, HOME, HostFailure, hostFailure, machine, MACHINE_FILE, Offline, policyFor, readProjectFile, same, stop } from './config.mjs';
import { closesPorts, platform } from './platform.mjs';
import { librariesNow, removeNewLibraries } from './platform/common.mjs';
import { cannotHold, grantsFor, noCloud, withGrants } from './grants.mjs';
import { openDoor } from './models/door.mjs';
import { leaves, withoutKeys } from './models/keys.mjs';
import { reachable } from './models/reach.mjs';
import { overSpent, workIs } from './models/spend.mjs';
import { verdict } from './tiers.mjs';
import { DEFAULT_MODEL, engineFor, fill, hasName, nameOf, networkLoss, quote, visible } from './rules.mjs';
import { crowded, exclusively, nameIn, portsIn, SLOT, WRITERS } from './slots.mjs';
import { forgeOf } from './forge.mjs';

export const APP = dirname(dirname(fileURLToPath(import.meta.url)));
export let AGENT_BOX = join(HOME, nameIn('box/agent'));
export let CODE_BOX = join(HOME, nameIn('box/code'));
export const LOGS = join(HOME, 'logs');
export const NOTES = '.peer-task';
export const PAUSE_FILE = join(HOME, 'paused');
const LOCK = join(HOME, nameIn('busy.pid'));

export const say = (text) => console.log(`${new Date().toTimeString().slice(0, 8)}  ${visible(text)}`);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const run = (cmd, args, { cwd, env, input, timeout = 600_000, killSignal } = {}) => {
  const r = spawnSync(cmd, args, { cwd, env, input, encoding: 'utf8', timeout, killSignal, maxBuffer: 256 * 1024 * 1024 });
  return { code: r.status ?? 1, output: `${r.stdout ?? ''}${r.stderr ?? ''}${r.error ? `\n${r.error.message}` : ''}`, raw: r.stdout ?? '', text: (r.stdout ?? '').trim() };
};
// GitHub refused, or nobody answered: only the second is waited for.
const remoteError = (reason) => (networkLoss(reason) ? new Offline(reason) : new HostFailure(reason));
export const remoteFailure = (reason) => { throw remoteError(reason); };
export const must = (cmd, args, { remote = false, ...options } = {}) => {
  const r = run(cmd, args, options);
  return r.code === 0 ? r.text : (remote ? remoteFailure : hostFailure)(`${cmd} ${args.slice(0, 4).join(' ')}: ${r.output.trim().slice(-600)}`);
};
const REMOTE = ['fetch', 'push', 'ls-remote'];
// A connection that carries nothing any more is given up, instead of holding the turn.
process.env.GIT_HTTP_LOW_SPEED_LIMIT ??= '1'; process.env.GIT_HTTP_LOW_SPEED_TIME ??= '120';

// --- the current project ----------------------------------------------------------------------------
export let P = null;
// `guide` is where the project's own instructions and prompts are read: the bench plays in another clone, with those of today.
export const useProject = (name, root = join(HOME, 'projects', name), guide = join(root, 'repo')) => {
  const { repo, forge, origin } = policyFor(name);
  P = {
    name, repo, forge, origin, root, guide, clone: join(root, 'repo'), common: join(root, 'repo/.git'), work: join(root, nameIn('work')), native: join(root, nameIn('native')),
    state: join(root, 'state'), derived: join(root, nameIn('derived')),
  };
  mkdirSync(P.state, { recursive: true });
  return P;
};
// From here on, this command works beside the task under way: its own sandboxes, its own copy of the project, and it
// leaves the model where the task put it.
let beside = false;
export const aside = (name = 'ask') => { beside = true; note(besideNote(name), {}); AGENT_BOX = join(HOME, `box/${name}-agent`); CODE_BOX = join(HOME, `box/${name}-code`); };
export const isAside = () => beside;
// The same project in another work tree: a question is answered there while a task waits in its own.
// `described`: another file describes it there than the one of the clone, which may be late.
export const inTree = async (folder, work, { described } = {}) => {
  const before = P;
  P = { ...before, work: join(before.root, beside ? `${folder}-beside` : folder), part: undefined, contract: undefined, described };
  try { return await work(); } finally { P = before; }
};
// A tree of its own on the base branch, clean, for a session that reads beside a task: that of the task is not touched.
export const inOwnTree = (folder, work) => {
  const { part, contract } = P;
  return inTree(nameIn(folder), async () => {
    usePart(part); underContract(contract); rmSync(join(P.common, 'worktrees', basename(P.work), 'index.lock'), { force: true });
    ensureWorkTree(); git('checkout', '-q', '-f', '--detach', baseRef()); git('clean', '-ffdxq'); freshNotes(); return work();
  });
};
export const policy = () => policyFor(P.name, P.part);
// The models of one part of the project, from here on.
export const usePart = (part) => {
  if (part !== undefined && !policy().parts.some((p) => p.part === part)) stop(`part: ${policy().parts.map((p) => p.part).join(' or ') || `${P.name} has none`}`);
  P.part = part;
};
// Work that another Peer gave (src/team/taken.mjs) starts from the commit that was agreed, and nothing that others deliver moves it:
// { start, zones, build }. Nothing, for the work of this machine. What governs it is read from the base of this machine all the same.
export const underContract = (terms) => { P.contract = terms ?? undefined; };
export const baseRef = () => P.contract?.start ?? `origin/${policy().base}`;
// A file kept on this machine wins over the one in the repository: that is how a project is tried before committing it.
export const projectFile = () => [join(P.root, 'project.yaml'), P.described ?? join(P.clone, '.peer/project.yaml')].find((f) => existsSync(f));
export const project = () => readProjectFile(projectFile() ?? stop(`${P.name} has no .peer/project.yaml: run "peer init ${P.repo}"`));

// --- git and GitHub ---------------------------------------------------------------------------------
// The repository is never DISCOVERED from the work tree, where the agent could replace `.git`: its folder is
// named from the clone, which the sandbox can only read.
const safe = () => ['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', '-c', 'diff.ignoreSubmodules=all',
  `--git-dir=${join(P.common, 'worktrees', basename(P.work))}`, `--work-tree=${P.work}`];
export const git = (...args) => { genuine(); return must('git', [...safe(), ...args], { cwd: P.work, remote: REMOTE.includes(args[0]) }); };
export const tryGit = (...args) => { genuine(); return run('git', [...safe(), ...args], { cwd: P.work }); };
export const cloneGit = (...args) => must('git', ['-c', 'core.hooksPath=/dev/null', '-C', P.clone, ...args], { remote: REMOTE.includes(args[0]) });
// A command and the loop may fetch at the same moment: the second finds the branch already moved, and only has to look again.
export const fetchBase = (tries = 5) => {
  const { base } = policy();
  try { exclusively('git', () => cloneGit('fetch', '-q', '--no-tags', 'origin', `+refs/heads/${base}:refs/remotes/origin/${base}`)); } catch (e) {
    if (tries <= 1 || !/cannot lock ref|\.lock'?: File exists/.test(e.message)) throw e;
    run('sleep', ['0.5']);
    fetchBase(tries - 1);
  }
};

// NUL-separated: git quotes a name holding a newline or a tab, and that name would escape every path rule.
// Such a name is refused anyway.
export const gitList = (...args) => {
  const r = tryGit(...args);
  if (r.code !== 0) hostFailure(`git ${args[0]}: ${r.output.trim().slice(-600)}`);
  return r.raw.split('\0').filter(Boolean);
};
// What answers in the words of `gh`: GitHub, or the files of this machine for a project that Peer follows itself.
const keptHere = () => P?.forge === 'peer';
const forgeHere = () => forgeOf({ project: P.name, folder: join(P.root, 'forge'), base: policy().base, git: (...a) => exclusively('git', () => cloneGit(...a)) });
export const gh = (...args) => (keptHere() ? forgeHere()(args) : must('gh', args, { cwd: HOME, remote: true }));
// Nobody plays a CI for such a project: what this machine judged is the last word.
export const hasCi = () => !keptHere();
// The same, without holding the others up.
export const ghBeside = (...args) => new Promise((done, fail) => {
  if (keptHere()) { try { done(gh(...args)); } catch (e) { fail(e); } return; }
  execFile('gh', args, { cwd: HOME, encoding: 'utf8', timeout: 120_000, maxBuffer: 256 * 1024 * 1024 }, (e, out, err) => (e ? fail(remoteError(`gh ${args.join(' ')}: ${(err || e.message).trim().slice(-600)}`)) : done(out)));
});

export const ensureWorkTree = () => {
  if (existsSync(P.work)) { genuine(); return; }
  cloneGit('worktree', 'prune');
  cloneGit('worktree', 'add', '-q', '--detach', P.work, baseRef());
};

// A tree that can no longer be cleaned is put aside as it is, and a new one takes its place. Only the last one is kept.
export const replaceWorkTree = () => {
  reapOrphans();
  readdirSync(P.root).filter((d) => d.startsWith('work-broken-')).forEach((d) => { run('chmod', ['-R', 'u+rwX', join(P.root, d)]); rmSync(join(P.root, d), { recursive: true, force: true }); });
  if (lstatSync(P.work, { throwIfNoEntry: false })) renameSync(P.work, join(P.root, `work-broken-${Date.now()}`));
  ensureWorkTree();
};

// What runs outside the sandbox starts from a tree the sandbox cannot write, set to the judged commit:
// a file changed after the judgement, or ignored by git, does not exist there.
export const placeNative = (sha) => {
  rmSync(join(P.common, 'worktrees', basename(P.native), 'index.lock'), { force: true });
  if (!existsSync(P.native)) { cloneGit('worktree', 'prune'); cloneGit('worktree', 'add', '-q', '--detach', P.native, sha); }
  const g = (...args) => must('git', ['-c', 'core.hooksPath=/dev/null', '-C', P.native, ...args]);
  g('checkout', '-q', '-f', '--detach', sha);
  g('clean', '-ffdxq');
  if (g('rev-parse', 'HEAD') !== sha || g('status', '--porcelain') !== '') stop('the native tree differs from the judged commit');
};

// A file handed over by the agent is read without following links: a link to a secret would be read
// outside, then published in the pull request.
export const bytesFromAgent = (name) => {
  const folder = join(P.work, NOTES);
  if (!lstatSync(join(folder, name), { throwIfNoEntry: false })) return null;
  if (realpathSync(folder) !== join(realpathSync(P.work), NOTES)) stop(`${NOTES} was replaced by a link`);
  const fd = openSync(join(folder, name), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    if (!fstatSync(fd).isFile()) stop(`${NOTES}/${name} is not a file`);
    return readFileSync(fd);
  } finally { closeSync(fd); }
};
export const readFromAgent = (name) => bytesFromAgent(name)?.toString('utf8') ?? null;
// A file of the work tree that a model named, to be shown to another one. No part of its path is a link, and git's own folder is not a file.
export const bytesFromWork = (path) => {
  const at = join(P.work, path); const inside = relative(P.work, at); if (inside === '' || inside.startsWith('..') || isAbsolute(inside) || inside.split(sep).includes('.git')) return null;
  if (!lstatSync(at, { throwIfNoEntry: false })) return null; if (realpathSync(at) !== join(realpathSync(P.work), inside)) stop(`${path} goes through a link`);
  const fd = openSync(at, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try { const s = fstatSync(fd); if (!s.isFile()) stop(`${path} is not a file`); if (s.size > 100 * 1024 ** 2) stop(`${path} is too large to be shown`); return readFileSync(fd); } finally { closeSync(fd); }
};
// What Peer gives the agent, next to the task's notes. The agent may have put a link there: it is not followed.
export const giveAgent = (name, bytes) => {
  const folder = join(P.work, NOTES);
  mkdirSync(folder, { recursive: true });
  if (realpathSync(folder) !== join(realpathSync(P.work), NOTES)) stop(`${NOTES} was replaced by a link`);
  rmSync(join(folder, name), { recursive: true, force: true });
  writeFileSync(join(folder, name), bytes, { flag: 'wx' });
};
// The files of a folder that an agent left among its notes, by their path in it. → { files } or { problem }. Nothing is read through a link.
export const folderFromAgent = (name, { skip = [], files: most = 60, each = 1024 ** 2, all = 5 * 1024 ** 2 } = {}) => {
  const root = join(P.work, NOTES, name); if (!lstatSync(root, { throwIfNoEntry: false })?.isDirectory()) return { files: {} };
  const files = {}; let size = 0;
  const walk = (at) => { for (const e of readdirSync(join(root, at), { withFileTypes: true })) {
    const path = at ? `${at}/${e.name}` : e.name; if (skip.includes(path) || e.name === '__pycache__' || e.name === 'node_modules') continue;
    if (!/^[\w][\w.+-]{0,80}$/.test(e.name) || path.split('/').length > 5) return `"${path.slice(0, 120)}": plain names, in 5 folders at most`;
    if (e.isDirectory()) { const wrong = walk(path); if (wrong) return wrong; continue; }
    if (!e.isFile()) return `"${path}" is neither a file nor a folder`;
    const bytes = bytesFromWork(`${NOTES}/${name}/${path}`); size += bytes.length; files[path] = bytes;
    if (Object.keys(files).length > most || bytes.length > each || size > all) return `${most} files at most, of ${each / 1024 ** 2} MB each and ${all / 1024 ** 2} MB together`;
  } return null; };
  const problem = walk(''); return problem ? { problem } : { files };
};
export const foldersFromAgent = (name) => { const root = join(P.work, NOTES, name); return lstatSync(root, { throwIfNoEntry: false })?.isDirectory() ? readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) : []; };
export const giveFolder = (name, files) => {
  const root = join(P.work, NOTES, name); for (const at of [join(P.work, NOTES), dirname(root)]) if (!genuineFolder(at)) stop(`${relative(P.work, at)} was replaced by a link`);
  rmSync(root, { recursive: true, force: true });
  mkdirSync(root, { recursive: true }); for (const [path, bytes] of Object.entries(files)) { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), bytes, { flag: 'wx' }); }
};
const genuineFolder = (at) => { mkdirSync(at, { recursive: true }); return realpathSync(at) === join(realpathSync(P.work), relative(P.work, at)); };
// Read once: what is left there would speak again after the next session.
export const takeFromAgent = (name) => { const text = readFromAgent(name); if (text !== null) rmSync(join(P.work, NOTES, name), { force: true }); return text; };
export const freshNotes = () => { rmSync(join(P.work, NOTES), { recursive: true, force: true }); mkdirSync(join(P.work, NOTES), { recursive: true }); };

// --- environments -----------------------------------------------------------------------------------
export const PATH = platform().shell.path.join(delimiter);
const environment = () => ({ PATH, HOME: homedir(), USER: process.env.USER ?? '', SHELL: platform().shell.program, LANG: platform().shell.lang, TERM: 'dumb', NO_COLOR: '1' });
// Where no sandbox can be trusted, nothing of a project runs at all: neither in it nor beside it.
const here = () => { if (platform().refuses) throw new BadSettings(platform().refuses); };
export const hostValues = () => ({ home: homedir(), derived: P.derived, udid: process.env.PEER_UDID ?? '' });
const hostEnvironment = () => ({ ...environment(), ...Object.fromEntries(Object.entries(project().host_env).map(([k, v]) => [k, fill(v, hostValues(), { quoted: false })]).filter(([, v]) => v !== '')) });
// Set INSIDE the sandbox only: nono keeps its own state under XDG_STATE_HOME and refuses to start if the agent could write there.
// The languages that this project names (`runtimes`), and what a session under way was given beside them (src/runs.mjs).
const NOTHING = { folders: [], read: [], env: {} }; let brought = NOTHING; let broughtFor = '';
const bring = async () => {
  if (!P) return; const names = project().runtimes; const key = `${P.name} ${JSON.stringify(names)}`; if (key === broughtFor) return;
  brought = NOTHING; broughtFor = key; if (names.length === 0) return;
  const got = await (await import('./toolbox.mjs')).programs(names, policy()); if (got.problem) { broughtFor = ''; hostFailure(`${P.name} asks for ${names.join(', ')}: ${got.problem}`); }
  brought = { folders: got.path, read: got.read, env: got.env };
};
export const pathWith = (folders) => [join(APP, 'tools/bin'), ...folders, ...brought.folders, PATH].join(delimiter);
const sandboxEnvironment = (box) => ({
  PATH: pathWith([]),
  MAC_CHROMIUM_TMPDIR: join(box, 'tmp'), TMPDIR: join(box, 'tmp'), XDG_CONFIG_HOME: join(box, 'config'), XDG_DATA_HOME: join(box, 'data'),
  XDG_CACHE_HOME: join(box, 'cache'), XDG_STATE_HOME: join(box, 'state'), BUN_INSTALL_CACHE_DIR: join(box, 'cache/bun'), npm_config_cache: join(box, 'cache/npm'),
  GIT_CONFIG_GLOBAL: '/dev/null', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0',
  OPENCODE_DISABLE_CLAUDE_CODE: '1', OPENCODE_DISABLE_CLAUDE_CODE_PROMPT: '1', OPENCODE_DISABLE_FREE_MODELS: '1',
  // The tree is written by the model: a plugin or a setting left there would speak in the reviewer's place.
  OPENCODE_DISABLE_PROJECT_CONFIG: '1',
  NODE_OPTIONS: '--max-old-space-size=8192',
  ...platform().shell.env(box), ...brought.env,
});

// --- the sandboxes ----------------------------------------------------------------------------------
// Two of them, which cannot read or write each other: one for the agent, emptied before every call, and one for
// what the task's code does (dependencies, tests, development server). So code never reaches an agent's settings.
// A driver, the application it shows, then the door through which the model reaches the driver.
export const PORTS = portsIn({ simulator: 8130, browser: 8140, android: 8150, terminal: 8160, http: 8170, desktop: 8180 });
const portsOf = (slot) => Object.values(PORTS).map((p) => p + 100 * (slot - SLOT)).flatMap((p) => [p, p + 1, p + 2]);
// Those of the tasks under way beside this one. Alone, there is none. Where ports cannot be closed no other slot is
// started: only one that is really at work counts, and the sandbox then refuses to start.
const othersPorts = () => {
  const there = closesPorts() ? crowded : (s) => doingIn(s) !== null;
  return WRITERS.filter((s) => (beside ? s === 0 || there(s) : s !== SLOT && there(s))).flatMap(portsOf);
};
// Those a person's key is shown to: code of a project must not wait there for Peer to stop, and take the place. A kernel
// that cannot close a port runs without: the page asks for a proof before it shows the key.
const keyPorts = () => {
  if (!closesPorts()) return [];
  const { api, dashboard } = machine();
  // The ends of the tunnels to the instances this one follows. A file that cannot be read links nobody: nothing is sent there.
  let out = {}; try { ({ out = {} } = JSON.parse(readFileSync(join(HOME, 'console/links.json'), 'utf8'))); } catch { /* no link */ }
  const followed = Object.values(out ?? {}).map((l) => Number(/^http:\/\/127\.0\.0\.1:(\d+)$/.exec(l?.address)?.[1] ?? 0));
  return [...new Set([api.port, dashboard.port, ...followed])].filter((p) => p > 0);
};
const FOLDERS = ['tmp', 'config', 'data', 'cache', 'state'];
// The model could try to put a link in the place of a folder it may write: what this machine does there would follow it.
export const genuine = () => {
  const root = realpathSync(HOME);
  [AGENT_BOX, CODE_BOX, ...(P ? [P.work] : [])].filter((d) => lstatSync(d, { throwIfNoEntry: false })).forEach((d) => {
    if (realpathSync(d) !== join(root, relative(HOME, d))) hostFailure(`${d} was replaced by a link: look at it before going on`);
  });
};
const MARK = 'mark';
export const markBoxes = () => [AGENT_BOX, CODE_BOX].map((d) => { mkdirSync(d, { recursive: true }); const f = join(d, MARK); if (!lstatSync(f, { throwIfNoEntry: false })?.isFile()) writeFileSync(f, '', { flag: 'wx' }); return f; });

// A step may name its own model: it wins over its agent's.
export const agentNamed = (name, model, { free = false } = {}) => {
  const mine = free ? named(name, model) : withGrants(named(name, model), grants(), [`node ${join(APP, 'tools/screen.mjs')} *`]);
  const there = beside && mine.url === `http://127.0.0.1:${machine().engine.port}` ? served()?.engine : null;
  return there ? { ...mine, entry: undefined, model: there.model, context: there.context, vision: there.vision ?? !/--language-only/.test(there.serve ?? '') } : mine;
};
// What the project's agents may do here. A project without its file yet asks for nothing.
export const webGranted = () => grants()?.web !== false;
const grants = () => { const all = policy(); const file = projectFile(); return grantsFor(all.mcp, all.grants, file && readProjectFile(file).tools); };
// A "no" to the cloud, of this machine or of the project, holds wherever a question would leave: here, before the model is asked.
export const cloudRefused = (agent) => {
  if (!leaves(agent)) return null;
  const who = !machine().grants.cloud ? 'peer.yaml (grants.cloud)' : P && policy().grants?.cloud === false ? `projects.${P.name}.grants.cloud` : P && grants()?.cloud === false ? `the project ${P.name} (tools.cloud in its project file)` : null;
  return who && noCloud(agent.entry ?? agent.model, who);
};
const mayLeave = (agent) => { const no = cloudRefused(agent); if (no) throw new BadSettings(no); };
const named = (name, model) => agentOf(policy(), name, model);
const NOWHERE = 'http://127.0.0.1:9';
const tellOpencode = (agent) => { const f = join(AGENT_BOX, 'config/opencode/opencode.json'); rmSync(f, { force: true }); writeFileSync(f, JSON.stringify(opencodeConfig(JSON.parse(readFileSync(join(APP, 'templates/opencode.json'), 'utf8')), agent), null, 2), { flag: 'wx' }); };
// Built again before every call: nothing an agent wrote there reaches the next one.
export const prepareSandbox = (agent = agentNamed()) => {
  reapOrphans();
  genuine();
  rmSync(AGENT_BOX, { recursive: true, force: true });
  ['config/opencode', 'claude', 'codex', ...FOLDERS].forEach((d) => mkdirSync(join(AGENT_BOX, d), { recursive: true }));
  const write = (f, text) => writeFileSync(join(AGENT_BOX, f), text, { flag: 'wx' });
  // The address of a provider is never written there: callAgent says the one of its door.
  tellOpencode(agent.provider ? { ...agent, url: NOWHERE } : agent);
  const { instructions, language } = project();
  // Taken from the base branch, not from the task's branch.
  const own = instructions ? readFileSync(join(P.guide, instructions), 'utf8') : '';
  const rules = `${readFileSync(join(APP, 'prompts/rules.md'), 'utf8')}\nWrite plans, reviews and issues in ${language}. Follow the repository's own habits for code and comments.\n\n${own}\n\n${agent.instructions ?? ''}`;
  ['config/opencode/AGENTS.md', 'codex/AGENTS.md'].forEach((f) => write(f, rules));
};

// Servers the project calls read-only are refused to agents and tests. The proxy that does it is not one every
// program can speak to: a development server, in an acceptance test, goes without it (`direct`).
const refused = () => {
  const all = Object.entries(project().acceptance?.servers ?? {}).filter(([, s]) => s.read_only);
  const wrong = all.map(([name, s]) => cannotRefuse(name, s)).find(Boolean); if (wrong) throw new BadSettings(wrong);
  return all.map(([, s]) => new URL(s.url).hostname);
};
// A sandbox that refuses by name cannot refuse an address. → null, or what to correct.
export const cannotRefuse = (name, { url, read_only: closed }) => (closed && platform().sandbox.denies && !hasName(url)
  ? `acceptance.servers.${name}: the sandbox of this system refuses a server by its name, and "${url}" has none of its own: give this server a name, or do not mark it read_only` : null);
// How a system does it is in src/platform. One that cannot is nobody's failure: Peer waits for it, it never goes without.
const sandboxed = (cmd, { box = CODE_BOX, env = {}, read = [], direct = false, locked = false } = {}) => {
  here();
  const { sandbox } = platform();
  const wrong = sandbox.problem(); if (wrong) throw new BadSettings(wrong);
  genuine();
  markBoxes();
  if (box === CODE_BOX) FOLDERS.forEach((d) => mkdirSync(join(box, d), { recursive: true }));
  // Beside a task: the ports of its acceptance test are out of reach, where the test account's password is typed.
  const where = { box, mark: join(box, MARK), work: P.work, state: P.state, home: HOME, read: [P.common, join(APP, 'tools'), ...brought.read, ...read], deny: direct ? [] : refused(), closed: [...othersPorts(), ...keyPorts()], locked };
  try { return sandbox.wrap({ cmd: ['/usr/bin/env', ...Object.entries({ ...sandboxEnvironment(box), ...env }).map(([k, v]) => `${k}=${v}`), ...cmd], ...where }); } catch (e) { return hostFailure(e.message); }
};

// A process detached by the agent outlives it, and could rewrite the tree after the judgement. The kernel says who
// lives in this sandbox. What Peer is running right now is spared: the browser of an acceptance test is one of them.
// It is looked for several times: a process that keeps starting others could slip between two readings.
export const reapOrphans = () => {
  // No settings: no model ever ran for this home. On macOS that file also tells Peer's sandbox from the one of another program.
  if (!existsSync(MACHINE_FILE)) return;
  const marks = markBoxes();
  let quiet = 0;
  for (let turn = 0; turn < 30 && quiet < 3; turn += 1) {
    let found; try { found = platform().sandbox.strays(marks, MACHINE_FILE); } catch (e) { hostFailure(e.message); }
    const table = found.length === 0 ? [] : platform().processes.table();
    const spared = new Set(children);
    for (let before = -1; before !== spared.size;) { before = spared.size; table.forEach(([p, parent]) => { if (spared.has(parent)) spared.add(p); }); }
    const targets = found.filter((p) => !spared.has(p));
    quiet = targets.length === 0 ? quiet + 1 : 0;
    for (const signal of ['SIGSTOP', 'SIGKILL']) targets.forEach((p) => { try { process.kill(p, signal); } catch { /* already gone */ } });
  }
  if (quiet < 3) hostFailure(`processes left by the model keep coming back: restart ${platform().name} before going on`);
};

// A detached child outlives its parent: interrupting Peer also stops the agent.
const children = new Set();
export const adopt = (child) => { if (child.pid) children.add(child.pid); child.on('close', () => children.delete(child.pid)); return child; };
const signalGroup = (pid, signal) => { try { process.kill(-pid, signal); } catch { /* already gone */ } };
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => { children.forEach((pid) => signalGroup(pid, 'SIGTERM')); process.exit(130); });

// A program that stays open during an acceptance test: it is left, it does not finish.
// Its output goes through a pipe: a program does not always start when it may not look at the file it writes to.
const LONG = 64 * 1024 * 1024;
export const open = (cmd, args, { host = false, trace, env = {} }) => {
  here();
  const [c, a] = host ? [cmd, args] : sandboxed([cmd, ...args], { env, direct: true });
  writeFileSync(trace, '');
  const p = adopt(spawn(c, a, { cwd: host ? P.native : P.work, env: host ? { ...hostEnvironment(), ...env } : environment(), stdio: ['ignore', 'pipe', 'pipe'], detached: true }));
  let alive = true; let code = null; let written = 0;
  const hear = (b) => { written += b.length; if (written < LONG) appendFileSync(trace, b); };
  p.stdout.on('data', hear); p.stderr.on('data', hear);
  p.on('error', () => { alive = false; });
  p.on('exit', (c) => { alive = false; code = c; });
  return { alive: () => alive, code: () => code, close: () => { platform().sandbox.leave(p.pid); setTimeout(() => signalGroup(p.pid, 'SIGKILL'), 10_000).unref(); } };
};

const LOOK = 5000;
// Time is read from the clock, not from a timer: a Mac that slept wakes with a dead call, and it is cut at once.
// `leave` says that nobody wants the rest: the call is ended like one that lasts too long, and `left` tells them apart.
const follow = (cmd, args, { cwd, env, minutes, silence, trace, leave, whole = false }) => new Promise((done) => {
  let output = ''; let cut = false; let left = false;
  const started = Date.now(); let heard = started;
  const p = spawn(cmd, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  if (p.pid) children.add(p.pid);
  const watch = setInterval(() => {
    const late = Date.now() - started > minutes * 60_000; const mute = silence && Date.now() - heard > silence * 60_000;
    const flood = output.length > LONG;
    const unwanted = !cut && Boolean(leave?.());
    if (cut || !(late || mute || flood || unwanted)) return;
    cut = true; left = unwanted;
    output += unwanted ? '\nLEFT (a person stopped or changed this task)' : `\nTIMED OUT (${late ? `${minutes} min` : mute ? `silent for ${silence} min` : 'more output than anyone can read'})`;
    platform().sandbox.leave(p.pid);
    setTimeout(() => signalGroup(p.pid, 'SIGKILL'), 20_000).unref();
  }, LOOK);
  const hear = (b) => { heard = Date.now(); if (output.length > LONG) return; output += b; if (trace) appendFileSync(trace, b); };
  p.stdout.on('data', hear); p.stderr.on('data', hear);
  const finish = (code) => {
    // Whatever is missing from the output, nothing may be concluded from the rest.
    if (output.length > LONG && !cut) { cut = true; output += '\nTIMED OUT (more output than anyone can read)'; }
    children.delete(p.pid); clearInterval(watch); if (whole) signalGroup(p.pid, 'SIGKILL'); done({ code: code ?? 137, output, cut, left });
  };
  p.on('error', (e) => { output += `\n${e.message}`; finish(1); });
  p.on('close', finish);
  // A detached grandchild can hold the output open forever: the death of the program is enough.
  p.on('exit', (code) => setTimeout(() => { p.stdout.destroy(); p.stderr.destroy(); finish(code); }, 5000).unref());
});

// When a call ends, nothing it started is left: whatever Peer then reads, compares or removes no longer moves.
const andNothingLeft = (r) => { reapOrphans(); return r; };
export const inSandbox = async (cmd, { minutes = 45, silence, trace, env, read, box, leave } = {}) => bring().then(() => follow(...sandboxed(cmd, { env, read, box }), { cwd: P.work, env: environment(), minutes, silence, trace, leave })).then(andNothingLeft);

// A script that makes one file: it writes in `work`, an empty folder, and only reads what it is given. It needs no server and
// no address: where the sandbox can take the network away, it has none, unless a person asked for it.
export const inFolder = async (cmd, { work, read = [], env = {}, minutes = 5, trace, offline = true } = {}) => {
  here(); const { sandbox } = platform(); const wrong = sandbox.problem(); if (wrong) throw new BadSettings(wrong);
  genuine(); markBoxes(); FOLDERS.forEach((d) => mkdirSync(join(CODE_BOX, d), { recursive: true }));
  let made; try { made = sandbox.wrap({ cmd: ['/usr/bin/env', ...Object.entries({ ...sandboxEnvironment(CODE_BOX), ...env }).map(([k, v]) => `${k}=${v}`), ...cmd], box: CODE_BOX, mark: join(CODE_BOX, MARK), work, state: P?.state ?? HOME, home: HOME, read: [join(APP, 'tools'), ...read], deny: P ? refused() : [], closed: [...othersPorts(), ...keyPorts()], locked: false, offline }); } catch (e) { return hostFailure(e.message); }
  return follow(...made, { cwd: work, env: environment(), minutes, trace }).then(andNothingLeft);
};

// Outside the sandbox, with the rights of the person who read these very words and agreed (src/runs.mjs). Nothing it started outlives it.
export const onComputer = (cmd, { cwd, env = {}, minutes, trace }) => { here(); return follow(cmd[0], cmd.slice(1), { cwd, env: { ...environment(), ...env }, minutes, trace, whole: true }); };

// `role` says for whom it is counted, when the model is one of a provider: src/models/spend.mjs. `used` then says what it took.
export const callAgent = async (agent, prompt, { title, minutes, trace, leave, more = NOTHING, role }) => {
  const { tools, limits } = policy();
  const loose = cannotHold(agent); if (loose) stop(loose);
  mayLeave(agent);
  const play = (as, left) => {
    const { cmd, env, read } = agentCommand(as, tools, { prompt, title, box: AGENT_BOX });
    return inSandbox(cmd, { env: { ...env, ...more.env, ...(more.folders.length > 0 ? { PATH: pathWith(more.folders) } : {}) }, read: [...(read ?? []), ...more.read], box: AGENT_BOX, minutes: minutes ?? limits.agent_minutes, silence: limits.agent_silence_minutes, trace, leave: left });
  };
  if (!agent.provider) return play(agent, leave);
  // The key stays on this side: the agent speaks to a door, open for this call alone.
  const over = overSpent(agent); if (over) throw over;
  const door = await openDoor(agent, { role }); let r;
  try { const as = { ...agent, url: door.url }; tellOpencode(as); r = await play(as, () => door.over() || Boolean(leave?.())); } finally { await door.close(); }
  if (door.left().length > 0) say(`  · not given to the provider "${agent.provider.name}": ${door.left().slice(0, 8).join(', ')}`);
  // Whatever the agent made of a closed door, this is why.
  const trouble = door.trouble(); if (trouble) throw trouble;
  // An agent whose provider went away has failed at nothing.
  if (r.code !== 0 && !r.left && door.lost()) hostFailure(`the provider "${agent.provider.name}" did not answer until the end: ${door.lost()}`);
  return { ...r, used: door.used() };
};

// The next check would load the libraries that this one has made, and git does not see them.
const withoutNewLibraries = (known) => {
  let made; try { made = removeNewLibraries(P.work, known); } catch (e) { hostFailure(`what a check left in the work tree cannot be removed: ${e.message}`); }
  if (made.length > 0) say(`  · removed what this check made in place of libraries: ${made.slice(0, 3).map((f) => relative(P.work, f)).join(', ')}${made.length > 3 ? ` and ${made.length - 3} more` : ''}`);
};
// A heavy check waits its turn behind the other builds of this machine, never next to them.
export const check = async (shell, { host = false, trace, cwd = '', locked = false, silence } = {}) => {
  here(); if (!host) await bring();
  const { limits } = machine();
  const cmd = ['/bin/sh', '-c', cwd ? `cd ${quote(cwd)} && ${shell}` : shell];
  const known = locked && !host ? librariesNow(P.work) : null;
  const inner = host ? cmd : sandboxed(cmd, { locked }).flat();
  let first; let rest; try { [first, ...rest] = platform().lock(limits.build_lock, 5400, inner); } catch (e) { hostFailure(e.message); }
  return follow(first, rest, { cwd: host ? P.native : P.work, env: host ? hostEnvironment() : environment(), minutes: limits.check_minutes, silence, trace }).then((r) => {
    if (host) return r;
    andNothingLeft(r);
    if (known) withoutNewLibraries(known);
    return r;
  });
};
// A program the user installed and described in peer.yaml, started by the user: never on behalf of a model.
export const onHost = async (shell, { cwd, minutes, trace }) => here() ?? follow('/bin/sh', ['-c', shell], { cwd, env: environment(), minutes, trace });
// A command of the project file that needs GitHub or the real repository: it runs from the clone, on the base branch.
export const onBase = (shell, values) => here() ?? run('/bin/sh', ['-c', fill(shell, values)], { cwd: P.clone, env: withoutKeys({ ...process.env, PATH }) });

// --- one text model at a time -----------------------------------------------------------------------
// Two do not fit in one machine. Whoever needs a model writes its name in one file; the engine service serves it and
// says so in the other. `null` asks for the memory back, for as long as the one who asked is alive.
const WANTED = join(HOME, 'model-wanted.json'); const SERVED = join(HOME, 'model-served.json');
const running = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const readNote = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
const note = (file, value) => { writeFileSync(`${file}.${process.pid}`, JSON.stringify({ pid: process.pid, ...value })); renameSync(`${file}.${process.pid}`, file); };
// Work beside a task does not show in `activity`: whoever restarts the model asks here too.
// A conversation and an investigator (src/beside.mjs) each have their note.
const besideNote = (name) => join(HOME, `beside-${name}.json`);
export const besideWork = () => ['ask', 'look'].some((name) => { const b = readNote(besideNote(name)); return Boolean(b && running(b.pid)); });
export const want = (name) => note(WANTED, { name });
export const wanted = () => { const w = readNote(WANTED); return w?.name === null && running(w.pid) ? null : w?.name ?? DEFAULT_MODEL; };
export const serving = (engine, code) => (engine === undefined ? rmSync(SERVED, { force: true }) : note(SERVED, { engine, code, since: Date.now() }));
export const served = () => { const s = readNote(SERVED); return s && running(s.pid) ? s : null; };

// Slot 0 alone chooses the model. It says so, then waits until nobody else works with the one that leaves; a task of
// another slot takes its lock first, then reads this file: one of the two always sees the other (src/lanes.mjs).
const CHANGING = join(HOME, 'model-changing.json');
export const modelChanging = () => { const c = readNote(CHANGING); return Boolean(c && running(c.pid)); };
const aloneWithModel = async (work) => {
  if (SLOT > 0) hostFailure('only slot 0 changes the model');
  note(CHANGING, {});
  try {
    const others = () => WRITERS.some((s) => s !== SLOT && doingIn(s));
    if (others()) say('another task uses the model: it changes when that one lets go, between two steps');
    while (others()) await sleep(2000);
    return await work();
  } finally { rmSync(CHANGING, { force: true }); }
};
const entryOf = (agent, m) => (agent.entry && Object.hasOwn(m.models, agent.entry) ? agent.entry : DEFAULT_MODEL);
export const localEntry = (agent, m = machine()) => (agent.url === `http://127.0.0.1:${m.engine.port}` ? entryOf(agent, m) : null);
const inMemory = (entry) => (served() ? same(served().engine, engineFor(machine(), entry)) : entry === DEFAULT_MODEL);
// Whether this program may work with that model now: `serve` brings it in for the main one alone. `entry`: null when it is elsewhere.
export const fetchesModel = (entry) => entry === null || (!beside && SLOT === 0) || inMemory(entry);
// Work beside a task takes the model it finds, even once that task has ended: the loop alone chooses the next one.
export const serve = async (agent, options) => {
  mayLeave(agent);
  const entry = crowded() && !beside ? localEntry(agent) : null;
  if (entry === null || (SLOT === 0 && wanted() === entry)) return bringIn(agent, options);
  return SLOT === 0 ? aloneWithModel(() => bringIn(agent, options)) : answersAsItIs(agent, entry, options);
};
const answersAsItIs = async (agent, entry, { minutes = 30 } = {}) => {
  for (const start = Date.now(); Date.now() - start < minutes * 60_000; await sleep(3000)) {
    if (inMemory(entry) && await engineReady({ agent })) return true;
  }
  return false;
};
// The agent's model answers, whatever was in memory before. The first time, a model is also downloaded.
const bringIn = async (agent, { minutes = 30 } = {}) => {
  const m = machine();
  const mine = entryOf(agent, m);
  if (agent.url !== `http://127.0.0.1:${m.engine.port}` || beside) return engineReady({ agent });
  const goal = engineFor(m, mine);
  const there = () => same(served()?.engine, goal);
  // Chosen by hand, a heavy model is served with a warning, and refused only when this machine cannot hold it.
  const { state, why } = mine === DEFAULT_MODEL || there() ? {} : verdict(m, mine);
  if (state === 'refuse') throw new BadSettings(why);
  if (state === 'warn') say(why);
  want(mine);
  if (there() || (mine === DEFAULT_MODEL && !served())) {
    if (await engineReady({ agent })) return true;
    // Between a stop and a start, for an update, there is none at all for an instant.
    for (let i = 0; i < 10 && !served(); i += 1) await sleep(1000);
    // One that has just started is still loading; one that has been there for long is stuck.
    if (Date.now() - (served()?.since ?? 0) > 10 * 60_000) return false;
  } else say(`changing the model: ${goal.model}`);
  for (const start = Date.now(); Date.now() - start < minutes * 60_000;) {
    if (there() && await engineReady({ agent })) return true;
    if (!served() && Date.now() - start > 120_000) { say('the engine service does not follow: "peer stop", then "peer start"'); break; }
    await sleep(3000);
  }
  // A model that cannot start must not keep the other projects waiting.
  want(DEFAULT_MODEL);
  say(`${goal.model} does not answer: "peer models try ${mine}" gives it time to download, "peer logs engine" says why`);
  return false;
};
// The memory is given back while the work lasts. A model started by hand is not Peer's to stop.
export const withoutModel = (work) => (crowded() && served() ? aloneWithModel(() => outOfMemory(work)) : outOfMemory(work));
const outOfMemory = async (work) => {
  if (!served()) return work();
  const before = wanted();
  want(null);
  try {
    for (const start = Date.now(); served()?.engine;) { if (Date.now() - start > 90_000) hostFailure('the text model does not leave the memory: "peer logs engine"'); await sleep(1000); }
    return await work();
  } finally { want(before ?? DEFAULT_MODEL); }
};

// A frozen engine still lists its model: only a generation proves that it answers.
// A provider is not asked for a word, which it would sell: src/models/reach.mjs.
export const engineReady = async ({ seconds = 120, agent, again = true } = {}) => {
  if (agent?.provider) { mayLeave(agent); return reachable(agent, { seconds: Math.min(seconds, 20) }); }
  const { engine } = machine();
  const url = agent?.url ?? `http://127.0.0.1:${engine.port}`;
  try {
    const r = await fetch(`${url}/v1/chat/completions`, {
      // A connection of its own: one kept since the last question may have been closed at the other end, and a server that
      // is well would pass for dead.
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer local', connection: 'close' }, signal: AbortSignal.timeout(seconds * 1000),
      body: JSON.stringify({ model: agent?.model ?? served()?.engine?.model ?? engine.model, max_tokens: 4, messages: [{ role: 'user', content: 'ok' }] }),
    });
    return r.ok && Array.isArray((await r.json()).choices);
  } catch (e) {
    // A server closes a connection that has been idle, and the next request may still take it: that says nothing about the
    // model. A new one is tried once.
    return again && e.name !== 'TimeoutError' ? engineReady({ seconds, agent, again: false }) : false;
  }
};

// --- the state of a task ----------------------------------------------------------------------------
export const taskFolder = (number) => { const d = join(P.state, String(number)); mkdirSync(d, { recursive: true }); return d; };
export const readTask = (number) => {
  const f = join(P.state, String(number), 'task.json');
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : { stage: 'ready' };
};
// Written aside, then renamed: a power cut leaves the old state, never half of one.
export const writeTask = (number, task) => {
  const f = join(taskFolder(number), 'task.json');
  writeFileSync(`${f}.new`, `${JSON.stringify(task, null, 2)}\n`);
  renameSync(`${f}.new`, f);
  return task;
};

// What the running command is doing, for "peer status". It only informs: nothing is decided from it, and failing to
// write it stops nothing.
const NOW = join(HOME, nameIn('now.json'));
let current = {};
export const now = (part) => {
  if (beside) return;
  const t = Date.now();
  const elsewhere = part.stage !== undefined && (part.stage !== current.stage || part.number !== current.number);
  current = { ...current, ...(elsewhere ? { stageSince: t, attempt: undefined, tries: undefined } : {}), ...(part.doing === undefined ? {} : { since: t, usual: undefined, log: undefined }), ...part, pid: process.pid };
  try { writeFileSync(`${NOW}.new`, JSON.stringify(current)); renameSync(`${NOW}.new`, NOW); } catch { /* it only informs */ }
};
// What a model of a provider costs is counted for the work under way, since a person last spoke of it.
workIs(() => (P && current.number !== undefined ? { key: `${P.name} ${current.number}`, since: readTask(current.number).since ?? 0 } : null));
export const doingIn = (slot) => {
  let pid; try { pid = Number(readFileSync(join(HOME, nameIn('busy.pid', slot)), 'utf8')); } catch { return null; }
  if (!pid || !lives(pid)) return null;
  try { const read = JSON.parse(readFileSync(join(HOME, nameIn('now.json', slot)), 'utf8')); return read.pid === pid ? read : {}; } catch { return {}; }
};
// This slot's, or another's: whoever asks wants to know whether the model is in use.
export const activity = () => { for (const s of [SLOT, ...WRITERS.filter((x) => x !== SLOT)]) { const doing = doingIn(s); if (doing) return doing; } return null; };
const TIMES = () => join(P.state, 'durations.json');
export const usualTime = (name) => { try { return JSON.parse(readFileSync(TIMES(), 'utf8'))[name]; } catch { return undefined; } };
export const noteTime = (name, seconds) => exclusively('durations', () => {
  let known = {}; try { known = JSON.parse(readFileSync(TIMES(), 'utf8')); } catch { /* the first one */ }
  try { mkdirSync(P.state, { recursive: true }); writeFileSync(TIMES(), JSON.stringify({ ...known, [name]: seconds })); } catch { /* it only informs */ }
});

// One task at a time: there is one model. A lock whose process is dead holds nobody.
// After a restart that number may belong to another program.
export const lives = (pid) => /src[\\/]cli\.mjs/.test(platform().processes.command(pid));
export const alone = async (work, { wait = false } = {}) => {
  mkdirSync(HOME, { recursive: true });
  const held = () => { const pid = existsSync(LOCK) ? Number(readFileSync(LOCK, 'utf8')) : 0; return pid && pid !== process.pid && lives(pid); };
  if (wait && held()) { const doing = activity(); say(`${doing?.number ? `${nameOf(doing.number)} is` : 'another command is'} using the model: this goes next, when it ends or stops`); }
  // The loop lets go for a few seconds only between two tasks: whoever waits must be there.
  while (wait && held()) await sleep(1000);
  const lost = () => (wait ? alone(work, { wait }) : stop('another task has just started'));
  if (held()) return wait ? lost() : stop('a task is already running: "peer pause", then wait for it to end');
  // Created or refused in one gesture. A dead one is moved away first: two processes cannot both move it.
  const take = () => { try { writeFileSync(LOCK, String(process.pid), { flag: 'wx' }); return true; } catch { return false; } };
  if (!take()) {
    try { renameSync(LOCK, `${LOCK}.${process.pid}`); } catch { return lost(); }
    const owner = Number(readFileSync(`${LOCK}.${process.pid}`, 'utf8')); rmSync(`${LOCK}.${process.pid}`);
    if (owner !== process.pid && lives(owner)) { writeFileSync(LOCK, String(owner)); return lost(); }
    if (!take()) return lost();
  }
  rmSync(NOW, { force: true });
  // With this lock held, an index.lock can only come from an interruption.
  if (P) rmSync(join(P.common, 'worktrees', basename(P.work), 'index.lock'), { force: true });
  try { return await work(); } finally { rmSync(NOW, { force: true }); rmSync(LOCK, { force: true }); }
};
