// THE WAYS OF A MAC: launchd, seatbelt through nono, the keychain, pmset. See src/platform.mjs.

import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ask, signalGroup, which } from './common.mjs';

const APP = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const PATH = [join(homedir(), '.bun/bin'), dirname(process.execPath), join(homedir(), '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin'];

// --- the sandbox ------------------------------------------------------------------------------------
// Package managers list each parent folder. `literal` opens the listing of that folder, never what it holds.
const parents = (d) => (dirname(d) === d ? [] : [dirname(d), ...parents(dirname(d))]);
export const profileFor = ({ box, mark, work, state, closed = [], locked = false, offline = false }) => {
  const file = join(state, `sandbox-${basename(box)}${locked ? '-locked' : ''}${offline ? '-offline' : ''}.json`);
  writeFileSync(file, JSON.stringify({
    ...JSON.parse(readFileSync(join(APP, 'templates/sandbox.json'), 'utf8')),
    unsafe_macos_seatbelt_rules: [
      ...parents(work).map((d) => `(allow file-read-data (literal "${d}"))`),
      // The folders themselves stay where they are: only what they hold can change.
      ...[join(work, '.git'), work, box].map((d) => `(deny file-write* (literal "${d}"))`),
      // Peer recognises who lives here by this file: it may be written, never removed.
      `(deny file-write-unlink (literal "${mark}"))`,
      // Libraries may not change under a final judgement.
      ...(locked ? [`(deny file-write* (regex #"^${work.replaceAll('.', '\\.')}/(.*/)?node_modules/[^.]"))`, `(deny file-write* (regex #"^${work.replaceAll('.', '\\.')}/(.*/)?node_modules/\\.(bin|bun|pnpm)/"))`] : []),
      // `/tmp` holds other sessions' scripts and locks; the user's cache folder says which program `xcrun` starts.
      '(deny file-write* (subpath "/private/tmp"))', '(deny file-write* (subpath "/private/var/folders"))',
      `(allow file-write* (subpath "/private/tmp/opencode-pty-${process.getuid()}"))`,
      // xcrun may keep there which compiler to start: no check may choose the one of the next. The folders themselves
      // cannot be moved or replaced either, or another one would take their place with that file in it.
      ...[box, ...Object.values(FOLDERS).map((d) => join(box, d))].map((d) => `(deny file-write* (literal ${JSON.stringify(d)}))`),
      ...Object.values(FOLDERS).map((d) => `(deny file-write* (regex #"^${join(box, d).replace(/[.+*?()[\]{}|^$\\]/g, '\\$&')}/${XCRUN}"))`),
      '(deny file-read-data (regex #"^/private/tmp/(claude-|cc-socks)"))',
      // Unix sockets are other programs' front doors.
      '(deny network-outbound (remote unix-socket))',
      `(allow network-outbound (remote unix-socket (subpath "${box}")))`,
      '(allow network-outbound (literal "/private/var/run/mDNSResponder"))',
      // Behind the proxy that refuses read-only servers, this Mac's own ports stay open: the model, and the tests' servers.
      '(allow network-bind (local ip "localhost:*"))', '(allow network-inbound (local ip "localhost:*"))', '(allow network-outbound (remote ip "localhost:*"))',
      ...closed.flatMap((p) => [`(deny network-bind (local ip "localhost:${p}"))`, `(deny network-inbound (local ip "localhost:${p}"))`, `(deny network-outbound (remote ip "localhost:${p}"))`]),
      // Chrome, during a web acceptance test: its processes find each other by this name, and only this one.
      '(allow mach-register (global-name-regex #"^com\\.google\\.Chrome\\.MachPortRendezvousServer\\.[0-9]+$"))',
      '(allow mach-lookup (global-name-regex #"^com\\.google\\.Chrome\\.MachPortRendezvousServer\\.[0-9]+$"))',
      // The last rule wins: a script that makes a file talks to nobody.
      ...(offline ? ['(deny network*)'] : []),
    ],
  }, null, 2));
  return file;
};
// Apple's own libraries ignore TMPDIR and ask the system for the user's folders, where a sandbox may not write: other
// programs keep their work there. They accept a folder of each: here a link that leads into the box, which only Peer can
// make or change.
const FOLDERS = { DARWIN_USER_TEMP_DIR: 'tmp', DARWIN_USER_CACHE_DIR: 'cache' };
let places;
// The disk does not tell capitals from small letters.
const XCRUN = [...'xcrun_db'].map((c) => (c === '_' ? c : `[${c}${c.toUpperCase()}]`)).join('');
// A Peer that was removed, or a test that ended, leaves a link to nothing.
const forgetGone = (place) => readdirSync(place).filter((n) => /^io\.isopen\.peer\.[0-9a-f]{16}$/.test(n)).map((n) => join(place, n)).forEach((link) => {
  try { if (!existsSync(dirname(dirname(dirname(readlinkSync(link)))))) rmSync(link, { force: true }); } catch { /* not a link, or another Peer has just removed it */ }
});
const temporary = (box) => {
  places ??= Object.entries(FOLDERS).map(([name, own]) => [ask('/usr/bin/getconf', [name]).text, own]);
  if (places.some(([place]) => !place)) return {};
  const suffix = `io.isopen.peer.${createHash('sha256').update(box).digest('hex').slice(0, 16)}`;
  places.forEach(([place, own]) => {
    const link = join(place, suffix); const goal = join(box, own); const there = lstatSync(link, { throwIfNoEntry: false });
    if (!there?.isSymbolicLink() || readlinkSync(link) !== goal) { rmSync(link, { recursive: true, force: true }); symlinkSync(goal, link); forgetGone(place); }
  });
  return { DIRHELPER_USER_DIR_SUFFIX: suffix };
};
const sandbox = {
  kind: 'nono (seatbelt)',
  problem: () => (which('nono', PATH) ? null : 'the sandbox is missing: brew install nono'),
  wrap: ({ cmd, read, deny, ...where }) => ['nono', [
    'run', '-s', '--profile', profileFor(where), ...deny.flatMap((h) => ['--deny-domain', h]),
    '--workdir', where.work, '--allow', where.work, '--allow', where.box, ...read.flatMap((d) => ['--read', d]), '--', ...cmd,
  ]],
  // The kernel says who lives in this sandbox.
  strays: (marks, outside) => {
    const r = ask('/usr/bin/python3', ['-I', join(APP, 'src/sandboxed.py'), outside, ...marks], { timeout: 600_000 });
    if (r.code !== 0) throw new Error(`/usr/bin/python3 ${join(APP, 'src/sandboxed.py')}: ${r.output.trim().slice(-600)}`);
    return r.text.split('\n').filter(Boolean).map(Number);
  },
  leave: (pid) => signalGroup(pid, 'SIGTERM'),
};

// --- the services -----------------------------------------------------------------------------------
const label = (name) => `io.isopen.peer.${name}`;
const target = (name) => `${`gui/${process.getuid()}`}/${label(name)}`;
const agents = () => join(homedir(), 'Library/LaunchAgents');
const plist = (name) => join(agents(), `${label(name)}.plist`);
const xml = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
export const plistText = (name, { argv, log, home, path }) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>${label(name)}</string>
<key>ProgramArguments</key><array>${argv.map((a) => `<string>${xml(a)}</string>`).join('')}</array>
<key>WorkingDirectory</key><string>${xml(home)}</string>
<key>EnvironmentVariables</key><dict><key>PATH</key><string>${xml(path)}</string><key>LANG</key><string>en_US.UTF-8</string><key>PEER_HOME</key><string>${xml(home)}</string></dict>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>30</integer><key>ExitTimeOut</key><integer>30</integer><key>ProcessType</key><string>Interactive</string>
<key>StandardOutPath</key><string>${xml(log)}</string><key>StandardErrorPath</key><string>${xml(log)}</string>
</dict></plist>
`;
const service = {
  installed: (name) => existsSync(plist(name)),
  state: (name) => (/state = running/.test(ask('launchctl', ['print', target(name)]).output) ? 'running' : 'off'),
  // caffeinate: the Mac does not fall asleep while Peer works.
  install: (name, { argv, ...rest }) => { mkdirSync(agents(), { recursive: true }); writeFileSync(plist(name), plistText(name, { argv: ['/usr/bin/caffeinate', '-is', ...argv], ...rest })); },
  start: async (name) => {
    ask('launchctl', ['enable', target(name)]);
    if (service.state(name) === 'running') return { code: 0, output: '' };
    ask('launchctl', ['bootout', target(name)], { timeout: 60_000 });
    await new Promise((r) => setTimeout(r, 1000));
    return ask('launchctl', ['bootstrap', target(name).replace(/\/[^/]*$/, ''), plist(name)], { timeout: 60_000 });
  },
  stop: (name) => { ask('launchctl', ['bootout', target(name)], { timeout: 60_000 }); ask('launchctl', ['disable', target(name)]); },
  restart: (name) => ask('launchctl', ['kickstart', '-k', target(name)], { timeout: 60_000 }),
  remove: (name) => { ask('launchctl', ['bootout', target(name)], { timeout: 60_000 }); rmSync(plist(name), { force: true }); },
};

// --- the rest ---------------------------------------------------------------------------------------
export const powerFrom = (batt, heat) => ({
  battery: /Battery Power/.test(batt) ? { percent: Number(batt.match(/(\d+)%/)?.[1] ?? 100), plugged: false } : null,
  // Intel Macs give a speed, the others a warning level.
  hot: Number(heat.match(/CPU_Speed_Limit\s*=\s*(\d+)/)?.[1] ?? 100) < 100 || /thermal warning level[^\n\d]*[1-9]/i.test(heat),
});
export default {
  name: 'this Mac', plug: 'plug this Mac in', refuses: null, needs: ['nono'],
  shell: { program: '/bin/zsh', lang: 'en_US.UTF-8', path: PATH, env: temporary },
  lock: (file, seconds, argv) => ['/usr/bin/lockf', '-k', '-t', String(seconds), file, ...argv],
  processes: {
    command: (pid) => ask('ps', ['-o', 'command=', '-p', String(pid)]).text,
    table: () => ask('ps', ['-axo', 'pid=,ppid=']).text.split('\n').map((l) => l.trim().split(/\s+/).map(Number)),
  },
  sandbox, service,
  power: () => powerFrom(ask('pmset', ['-g', 'batt']).output, ask('pmset', ['-g', 'therm']).output),
  alert: (text) => ask('osascript', ['-e', 'on run a', '-e', 'display notification (item 1 of a) with title "Peer"', '-e', 'end run', text]),
  secret: {
    get: (account, name) => { const r = ask('security', ['find-generic-password', '-a', account, '-s', name, '-w'], { timeout: 600_000 }); return r.code === 0 ? r.text : null; },
    has: (account, name) => ask('security', ['find-generic-password', '-a', account, '-s', name]).code === 0,
    put: (account, name, value) => ask('security', ['add-generic-password', '-a', account, '-s', name, '-w', value]).code === 0,
    how: (account, name) => `security add-generic-password -a ${account} -s ${name} -w`,
  },
};
