// THE HOST: folders, commands and the sandbox.
//
// Everything the model writes runs INSIDE the sandbox (`inSandbox`), tests included. Peer itself runs outside,
// with GitHub access: so it never executes a file from the branch (git hooks off, scripts taken from the base branch).

import { execFile, spawn, spawnSync } from 'node:child_process';
import {
  appendFileSync, closeSync, constants, existsSync, readdirSync, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { agentCommand, opencodeConfig, resolveAgent } from './agents.mjs';
import { HOME, HostFailure, hostFailure, machine, MACHINE_FILE, Offline, policyFor, readProjectFile, same, stop } from './config.mjs';
import { DEFAULT_MODEL, engineFor, fill, nameOf, networkLoss, quote, visible } from './rules.mjs';
import { crowded, exclusively, nameIn, portsIn, SLOT, WRITERS } from './slots.mjs';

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
  const { repo } = policyFor(name);
  P = {
    name, repo, root, guide, clone: join(root, 'repo'), common: join(root, 'repo/.git'), work: join(root, nameIn('work')), native: join(root, nameIn('native')),
    state: join(root, 'state'), derived: join(root, nameIn('derived')),
  };
  mkdirSync(P.state, { recursive: true });
  return P;
};
// From here on, this command works beside the task under way: its own sandboxes, its own copy of the project, and it
// leaves the model where the task put it.
let beside = false;
export const aside = () => { beside = true; note(BESIDE, {}); AGENT_BOX = join(HOME, 'box/ask-agent'); CODE_BOX = join(HOME, 'box/ask-code'); };
export const isAside = () => beside;
// The same project in another work tree: a question is answered there while a task waits in its own.
export const inTree = async (folder, work) => {
  const before = P;
  P = { ...before, work: join(before.root, beside ? `${folder}-beside` : folder), part: undefined };
  try { return await work(); } finally { P = before; }
};
export const policy = () => policyFor(P.name, P.part);
// The models of one part of the project, from here on.
export const usePart = (part) => {
  if (part !== undefined && !policy().parts.some((p) => p.part === part)) stop(`part: ${policy().parts.map((p) => p.part).join(' or ') || `${P.name} has none`}`);
  P.part = part;
};
export const baseRef = () => `origin/${policy().base}`;
// A file kept on this machine wins over the one in the repository: that is how a project is tried before committing it.
export const projectFile = () => [join(P.root, 'project.yaml'), join(P.clone, '.peer/project.yaml')].find((f) => existsSync(f));
export const project = () => readProjectFile(projectFile() ?? stop(`${P.name} has no .peer/project.yaml: run "peer init ${P.repo}"`));

// --- git and GitHub ---------------------------------------------------------------------------------
// The repository is never DISCOVERED from the work tree, where the agent could replace `.git`: its folder is
// named from the clone, which the sandbox can only read.
const safe = () => ['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', '-c', 'diff.ignoreSubmodules=all',
  `--git-dir=${join(P.common, 'worktrees', basename(P.work))}`, `--work-tree=${P.work}`];
export const git = (...args) => { genuine(); return must('git', [...safe(), ...args], { cwd: P.work, remote: REMOTE.includes(args[0]) }); };
export const tryGit = (...args) => { genuine(); return run('git', [...safe(), ...args], { cwd: P.work }); };
export const cloneGit = (...args) => must('git', ['-c', 'core.hooksPath=/dev/null', '-C', P.clone, ...args], { remote: REMOTE.includes(args[0]) });
export const fetchBase = () => { const { base } = policy(); exclusively('git', () => cloneGit('fetch', '-q', '--no-tags', 'origin', `+refs/heads/${base}:refs/remotes/origin/${base}`)); };

// NUL-separated: git quotes a name holding a newline or a tab, and that name would escape every path rule.
// Such a name is refused anyway.
export const gitList = (...args) => {
  const r = tryGit(...args);
  if (r.code !== 0) hostFailure(`git ${args[0]}: ${r.output.trim().slice(-600)}`);
  return r.raw.split('\0').filter(Boolean);
};
export const gh = (...args) => must('gh', args, { cwd: HOME, remote: true });
// The same, without holding the others up.
export const ghBeside = (...args) => new Promise((done, fail) => {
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
// What Peer gives the agent, next to the task's notes. The agent may have put a link there: it is not followed.
export const giveAgent = (name, bytes) => {
  const folder = join(P.work, NOTES);
  mkdirSync(folder, { recursive: true });
  if (realpathSync(folder) !== join(realpathSync(P.work), NOTES)) stop(`${NOTES} was replaced by a link`);
  rmSync(join(folder, name), { recursive: true, force: true });
  writeFileSync(join(folder, name), bytes, { flag: 'wx' });
};
export const freshNotes = () => { rmSync(join(P.work, NOTES), { recursive: true, force: true }); mkdirSync(join(P.work, NOTES), { recursive: true }); };

// --- environments -----------------------------------------------------------------------------------
export const PATH = [join(homedir(), '.bun/bin'), dirname(process.execPath), join(homedir(), '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(':');
const environment = () => ({ PATH, HOME: homedir(), USER: process.env.USER ?? '', SHELL: '/bin/zsh', LANG: 'en_US.UTF-8', TERM: 'dumb', NO_COLOR: '1' });
export const hostValues = () => ({ home: homedir(), derived: P.derived, udid: process.env.PEER_UDID ?? '' });
const hostEnvironment = () => ({ ...environment(), ...Object.fromEntries(Object.entries(project().host_env).map(([k, v]) => [k, fill(v, hostValues(), { quoted: false })]).filter(([, v]) => v !== '')) });
// Set INSIDE the sandbox only: nono keeps its own state under XDG_STATE_HOME and refuses to start if the agent could write there.
const sandboxEnvironment = (box) => ({
  PATH: `${join(APP, 'tools/bin')}:${PATH}`,
  MAC_CHROMIUM_TMPDIR: join(box, 'tmp'), TMPDIR: join(box, 'tmp'), XDG_CONFIG_HOME: join(box, 'config'), XDG_DATA_HOME: join(box, 'data'),
  XDG_CACHE_HOME: join(box, 'cache'), XDG_STATE_HOME: join(box, 'state'), BUN_INSTALL_CACHE_DIR: join(box, 'cache/bun'), npm_config_cache: join(box, 'cache/npm'),
  GIT_CONFIG_GLOBAL: '/dev/null', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0',
  OPENCODE_DISABLE_CLAUDE_CODE: '1', OPENCODE_DISABLE_CLAUDE_CODE_PROMPT: '1', OPENCODE_DISABLE_FREE_MODELS: '1',
  // The tree is written by the model: a plugin or a setting left there would speak in the reviewer's place.
  OPENCODE_DISABLE_PROJECT_CONFIG: '1',
  NODE_OPTIONS: '--max-old-space-size=8192',
});

// --- the sandboxes ----------------------------------------------------------------------------------
// Two of them, which cannot read or write each other: one for the agent, emptied before every call, and one for
// what the task's code does (dependencies, tests, development server). So code never reaches an agent's settings.
// A driver, the application it shows, then the door through which the model reaches the driver.
export const PORTS = portsIn({ simulator: 8130, browser: 8140, android: 8150 });
const portsOf = (slot) => Object.values(PORTS).map((p) => p + 100 * (slot - SLOT)).flatMap((p) => [p, p + 1, p + 2]);
// Those of the tasks under way beside this one. Alone, there is none.
const othersPorts = () => WRITERS.filter((s) => (beside ? s === 0 || crowded() : s !== SLOT && crowded())).flatMap(portsOf);
const FOLDERS = ['tmp', 'config', 'data', 'cache', 'state'];
// The model could try to put a link in the place of a folder it may write: what this Mac does there would follow it.
export const genuine = () => {
  const root = realpathSync(HOME);
  [AGENT_BOX, CODE_BOX, ...(P ? [P.work] : [])].filter((d) => lstatSync(d, { throwIfNoEntry: false })).forEach((d) => {
    if (realpathSync(d) !== join(root, relative(HOME, d))) hostFailure(`${d} was replaced by a link: look at it before going on`);
  });
};
// Package managers list each parent folder. `literal` opens the listing of that folder, never what it holds.
const parents = (d) => (dirname(d) === d ? [] : [dirname(d), ...parents(dirname(d))]);
const MARK = 'mark';
export const markBoxes = () => [AGENT_BOX, CODE_BOX].map((d) => { mkdirSync(d, { recursive: true }); const f = join(d, MARK); if (!lstatSync(f, { throwIfNoEntry: false })?.isFile()) writeFileSync(f, '', { flag: 'wx' }); return f; });
export const profileFor = (box, { locked = false } = {}) => {
  const file = join(P.state, `sandbox-${basename(box)}${locked ? '-locked' : ''}.json`);
  writeFileSync(file, JSON.stringify({
    ...JSON.parse(readFileSync(join(APP, 'templates/sandbox.json'), 'utf8')),
    unsafe_macos_seatbelt_rules: [
      ...parents(P.work).map((d) => `(allow file-read-data (literal "${d}"))`),
      // The folders themselves stay where they are: only what they hold can change.
      ...[join(P.work, '.git'), P.work, box].map((d) => `(deny file-write* (literal "${d}"))`),
      // Peer recognises who lives here by this file: it may be written, never removed.
      `(deny file-write-unlink (literal "${join(box, MARK)}"))`,
      // Libraries may not change under a final judgement.
      ...(locked ? [`(deny file-write* (regex #"^${P.work.replaceAll('.', '\\.')}/(.*/)?node_modules/[^.]"))`, `(deny file-write* (regex #"^${P.work.replaceAll('.', '\\.')}/(.*/)?node_modules/\\.(bin|bun|pnpm)/"))`] : []),
      // `/tmp` holds other sessions' scripts and locks; the user's cache folder says which program `xcrun` starts.
      '(deny file-write* (subpath "/private/tmp"))', '(deny file-write* (subpath "/private/var/folders"))',
      `(allow file-write* (subpath "/private/tmp/opencode-pty-${process.getuid()}"))`,
      '(deny file-read-data (regex #"^/private/tmp/(claude-|cc-socks)"))',
      // Unix sockets are other programs' front doors.
      '(deny network-outbound (remote unix-socket))',
      `(allow network-outbound (remote unix-socket (subpath "${box}")))`,
      '(allow network-outbound (literal "/private/var/run/mDNSResponder"))',
      // Behind the proxy that refuses read-only servers, this Mac's own ports stay open: the model, and the tests' servers.
      '(allow network-bind (local ip "localhost:*"))', '(allow network-inbound (local ip "localhost:*"))', '(allow network-outbound (remote ip "localhost:*"))',
      // Beside a task: the ports of its acceptance test are out of reach, where the test account's password is typed.
      ...othersPorts().flatMap((p) => [`(deny network-bind (local ip "localhost:${p}"))`, `(deny network-inbound (local ip "localhost:${p}"))`, `(deny network-outbound (remote ip "localhost:${p}"))`]),
      // Chrome, during a web acceptance test: its processes find each other by this name, and only this one.
      '(allow mach-register (global-name-regex #"^com\\.google\\.Chrome\\.MachPortRendezvousServer\\.[0-9]+$"))',
      '(allow mach-lookup (global-name-regex #"^com\\.google\\.Chrome\\.MachPortRendezvousServer\\.[0-9]+$"))',
    ],
  }, null, 2));
  return file;
};

// A step may name its own model: it wins over its agent's.
export const agentNamed = (name, model) => {
  const mine = named(name, model);
  const there = beside && activity() && mine.url === `http://127.0.0.1:${machine().engine.port}` ? served()?.engine : null;
  return there ? { ...mine, entry: undefined, model: there.model, context: there.context, vision: there.vision ?? !/--language-only/.test(there.serve ?? '') } : mine;
};
const named = (name, model) => {
  const all = policy(); const found = name && Object.hasOwn(all.agents, name) ? name : Object.keys(all.agents)[0];
  return resolveAgent(found, model === undefined ? all : { ...all, agents: { ...all.agents, [found]: { ...all.agents[found], model } } });
};
// Built again before every call: nothing an agent wrote there reaches the next one.
export const prepareSandbox = (agent = agentNamed()) => {
  reapOrphans();
  genuine();
  rmSync(AGENT_BOX, { recursive: true, force: true });
  ['config/opencode', 'claude', 'codex', ...FOLDERS].forEach((d) => mkdirSync(join(AGENT_BOX, d), { recursive: true }));
  const write = (f, text) => writeFileSync(join(AGENT_BOX, f), text, { flag: 'wx' });
  const template = JSON.parse(readFileSync(join(APP, 'templates/opencode.json'), 'utf8'));
  write('config/opencode/opencode.json', JSON.stringify(opencodeConfig(template, agent), null, 2));
  const { instructions, language } = project();
  // Taken from the base branch, not from the task's branch.
  const own = instructions ? readFileSync(join(P.guide, instructions), 'utf8') : '';
  const rules = `${readFileSync(join(APP, 'prompts/rules.md'), 'utf8')}\nWrite plans, reviews and issues in ${language}. Follow the repository's own habits for code and comments.\n\n${own}\n\n${agent.instructions ?? ''}`;
  ['config/opencode/AGENTS.md', 'codex/AGENTS.md'].forEach((f) => write(f, rules));
};

// Servers the project calls read-only are refused to agents and tests. The proxy that does it is not one every
// program can speak to: a development server, in an acceptance test, goes without it (`direct`).
const refused = () => { const { servers = {} } = project().acceptance ?? {}; return Object.values(servers).filter((x) => x.read_only).map((x) => new URL(x.url).hostname); };
const sandboxed = (cmd, { box = CODE_BOX, env = {}, read = [], direct = false, locked = false } = {}) => {
  genuine();
  markBoxes();
  if (box === CODE_BOX) FOLDERS.forEach((d) => mkdirSync(join(box, d), { recursive: true }));
  return [
    'run', '-s', '--profile', profileFor(box, { locked }), ...(direct ? [] : refused().flatMap((h) => ['--deny-domain', h])),
    '--workdir', P.work, '--allow', P.work, '--allow', box, ...[P.common, join(APP, 'tools'), ...read].flatMap((d) => ['--read', d]), '--',
    '/usr/bin/env', ...Object.entries({ ...sandboxEnvironment(box), ...env }).map(([k, v]) => `${k}=${v}`), ...cmd,
  ];
};

// A process detached by the agent outlives it, and could rewrite the tree after the judgement. The kernel says who
// lives in this sandbox. What Peer is running right now is spared: the browser of an acceptance test is one of them.
// It is looked for several times: a process that keeps starting others could slip between two readings.
export const reapOrphans = () => {
  const marks = markBoxes();
  let quiet = 0;
  for (let turn = 0; turn < 30 && quiet < 3; turn += 1) {
    const found = must('/usr/bin/python3', ['-I', join(APP, 'src/sandboxed.py'), MACHINE_FILE, ...marks]).split('\n').filter(Boolean).map(Number);
    const table = found.length === 0 ? [] : run('ps', ['-axo', 'pid=,ppid=']).text.split('\n').map((l) => l.trim().split(/\s+/).map(Number));
    const spared = new Set(children);
    for (let before = -1; before !== spared.size;) { before = spared.size; table.forEach(([p, parent]) => { if (spared.has(parent)) spared.add(p); }); }
    const targets = found.filter((p) => !spared.has(p));
    quiet = targets.length === 0 ? quiet + 1 : 0;
    for (const signal of ['SIGSTOP', 'SIGKILL']) targets.forEach((p) => { try { process.kill(p, signal); } catch { /* already gone */ } });
  }
  if (quiet < 3) hostFailure('processes left by the model keep coming back: restart this Mac before going on');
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
  const [c, a] = host ? [cmd, args] : ['nono', sandboxed([cmd, ...args], { env, direct: true })];
  writeFileSync(trace, '');
  const p = adopt(spawn(c, a, { cwd: host ? P.native : P.work, env: host ? { ...hostEnvironment(), ...env } : environment(), stdio: ['ignore', 'pipe', 'pipe'], detached: true }));
  let alive = true; let written = 0;
  const hear = (b) => { written += b.length; if (written < LONG) appendFileSync(trace, b); };
  p.stdout.on('data', hear); p.stderr.on('data', hear);
  p.on('error', () => { alive = false; });
  p.on('exit', () => { alive = false; });
  return { alive: () => alive, close: () => { signalGroup(p.pid, 'SIGTERM'); setTimeout(() => signalGroup(p.pid, 'SIGKILL'), 10_000).unref(); } };
};

// Time is read from the clock, not from a timer: a Mac that slept wakes with a dead call, and it is cut at once.
const follow = (cmd, args, { cwd, env, minutes, silence, trace }) => new Promise((done) => {
  let output = ''; let cut = false;
  const started = Date.now(); let heard = started;
  const p = spawn(cmd, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  if (p.pid) children.add(p.pid);
  const watch = setInterval(() => {
    const late = Date.now() - started > minutes * 60_000; const mute = silence && Date.now() - heard > silence * 60_000;
    const flood = output.length > LONG;
    if (cut || !(late || mute || flood)) return;
    cut = true;
    output += `\nTIMED OUT (${late ? `${minutes} min` : mute ? `silent for ${silence} min` : 'more output than anyone can read'})`;
    signalGroup(p.pid, 'SIGTERM');
    setTimeout(() => signalGroup(p.pid, 'SIGKILL'), 20_000).unref();
  }, 5000);
  const hear = (b) => { heard = Date.now(); if (output.length > LONG) return; output += b; if (trace) appendFileSync(trace, b); };
  p.stdout.on('data', hear); p.stderr.on('data', hear);
  const finish = (code) => {
    // Whatever is missing from the output, nothing may be concluded from the rest.
    if (output.length > LONG && !cut) { cut = true; output += '\nTIMED OUT (more output than anyone can read)'; }
    children.delete(p.pid); clearInterval(watch); done({ code: code ?? 137, output, cut });
  };
  p.on('error', (e) => { output += `\n${e.message}`; finish(1); });
  p.on('close', finish);
  // A detached grandchild can hold the output open forever: the death of the program is enough.
  p.on('exit', (code) => setTimeout(() => { p.stdout.destroy(); p.stderr.destroy(); finish(code); }, 5000).unref());
});

// When a call ends, nothing it started is left: whatever Peer then reads, compares or removes no longer moves.
const andNothingLeft = (r) => { reapOrphans(); return r; };
export const inSandbox = (cmd, { minutes = 45, silence, trace, env, read, box } = {}) =>
  follow('nono', sandboxed(cmd, { env, read, box }), { cwd: P.work, env: environment(), minutes, silence, trace }).then(andNothingLeft);

export const callAgent = (agent, prompt, { title, minutes, trace }) => {
  const { tools, limits } = policy();
  const { cmd, env, read } = agentCommand(agent, tools, { prompt, title, box: AGENT_BOX });
  return inSandbox(cmd, { env, read, box: AGENT_BOX, minutes: minutes ?? limits.agent_minutes, silence: limits.agent_silence_minutes, trace });
};

// A heavy check waits its turn behind the other builds of this machine, never next to them.
export const check = (shell, { host = false, trace, cwd = '', locked = false, silence } = {}) => {
  const { limits } = machine();
  const cmd = ['/bin/sh', '-c', cwd ? `cd ${quote(cwd)} && ${shell}` : shell];
  return follow('/usr/bin/lockf', ['-k', '-t', '5400', limits.build_lock, ...(host ? cmd : ['nono', ...sandboxed(cmd, { locked })])],
    { cwd: host ? P.native : P.work, env: host ? hostEnvironment() : environment(), minutes: limits.check_minutes, silence, trace }).then((r) => (host ? r : andNothingLeft(r)));
};
// A program the user installed and described in peer.yaml, started by the user: never on behalf of a model.
export const onHost = (shell, { cwd, minutes, trace }) => follow('/bin/sh', ['-c', shell], { cwd, env: environment(), minutes, trace });
// A command of the project file that needs GitHub or the real repository: it runs from the clone, on the base branch.
export const onBase = (shell, values) => run('/bin/sh', ['-c', fill(shell, values)], { cwd: P.clone, env: { ...process.env, PATH } });

// --- one text model at a time -----------------------------------------------------------------------
// Two do not fit in this Mac. Whoever needs a model writes its name in one file; the engine service serves it and
// says so in the other. `null` asks for the memory back, for as long as the one who asked is alive.
const WANTED = join(HOME, 'model-wanted.json'); const SERVED = join(HOME, 'model-served.json');
const running = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const readNote = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
const note = (file, value) => { writeFileSync(`${file}.${process.pid}`, JSON.stringify({ pid: process.pid, ...value })); renameSync(`${file}.${process.pid}`, file); };
// Work beside a task does not show in `activity`: whoever restarts the model asks here too.
const BESIDE = join(HOME, 'beside.json');
export const besideWork = () => { const b = readNote(BESIDE); return Boolean(b && running(b.pid)); };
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
export const serve = async (agent, options) => {
  const entry = crowded() && !(beside && activity()) ? localEntry(agent) : null;
  if (entry === null || (SLOT === 0 && wanted() === entry)) return bringIn(agent, options);
  return SLOT === 0 ? aloneWithModel(() => bringIn(agent, options)) : answersAsItIs(agent, entry, options);
};
const answersAsItIs = async (agent, entry, { minutes = 30 } = {}) => {
  for (const start = Date.now(); Date.now() - start < minutes * 60_000; await sleep(3000)) {
    const there = served() ? same(served().engine, engineFor(machine(), entry)) : entry === DEFAULT_MODEL;
    if (there && await engineReady({ agent })) return true;
  }
  return false;
};
// The agent's model answers, whatever was in memory before. The first time, a model is also downloaded.
const bringIn = async (agent, { minutes = 30 } = {}) => {
  const m = machine();
  const mine = entryOf(agent, m);
  if (agent.url !== `http://127.0.0.1:${m.engine.port}` || (beside && activity())) return engineReady({ agent });
  const goal = engineFor(m, mine);
  const there = () => same(served()?.engine, goal);
  want(mine);
  if (there() || (mine === DEFAULT_MODEL && !served())) {
    if (await engineReady({ agent })) return true;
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
export const engineReady = async ({ seconds = 120, agent, again = true } = {}) => {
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
export const lives = (pid) => /src\/cli\.mjs/.test(run('ps', ['-o', 'command=', '-p', String(pid)]).text);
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
