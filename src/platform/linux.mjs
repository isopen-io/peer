// THE WAYS OF LINUX, and of WSL2: systemd, bubblewrap and Landlock, /proc and /sys. See src/platform.mjs.
//
// The sandbox shows what is listed below, and nothing else: no home folder, no key, no socket of another program. Its
// processes have a world of their own, so killing the first one kills them all, whatever they did to hide.

import { closeSync, constants, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, release, userInfo } from 'node:os';
import { basename, dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ask, libraries, signalGroup, soft, which } from './common.mjs';

const APP = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const CONFINE = join(APP, 'tools/confine.py');
const PYTHON = '/usr/bin/python3';
// The programs of a person, in the order they are looked for. The sandbox may read these folders.
const OWN = ['.bun/bin', '.local/bin', '.opencode/bin', '.cargo/bin'];
const PATH = [join(homedir(), OWN[0]), dirname(process.execPath), ...OWN.slice(1).map((d) => join(homedir(), d)), '/usr/local/go/bin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin'];
const read = (file) => { try { return readFileSync(file, 'utf8'); } catch { return ''; } };
const list = (folder) => { try { return readdirSync(folder); } catch { return []; } };

// --- the processes ----------------------------------------------------------------------------------
// The name of a program may hold spaces and brackets: the fields are counted from the last one.
const stat = (pid) => { const text = read(`/proc/${pid}/stat`); const [state, parent, ...rest] = text.slice(text.lastIndexOf(')') + 2).split(' '); return text ? { state, parent: Number(parent), born: rest[17] } : null; };
const pids = () => list('/proc').filter((p) => /^\d+$/.test(p)).map(Number);
const table = () => pids().flatMap((pid) => { const s = stat(pid); return s ? [[pid, s.parent]] : []; });
const worldOf = (pid) => { try { return readlinkSync(`/proc/${pid}/ns/pid`); } catch { return null; } };
const isFirst = (pid) => /^NSpid:.*\s1$/m.test(read(`/proc/${pid}/status`));
// Spaces and other odd characters are written \040 in there.
const mounted = (pid) => read(`/proc/${pid}/mountinfo`).split('\n').map((l) => (l.split(' ')[4] ?? '').replace(/\\([0-7]{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8))));
// A first process that was killed no longer shows its mounts, while the ones it holds may still run: it is remembered
// until it is really gone. A dead one that nobody has read yet is gone: the kernel ends all the others before it.
const dying = new Map();
const strays = (marks) => {
  const mine = worldOf('self');
  const found = pids().filter((pid) => { const world = worldOf(pid); return world !== null && world !== mine && mounted(pid).some((m) => marks.includes(m)); });
  found.filter(isFirst).forEach((pid) => dying.set(pid, stat(pid)?.born));
  dying.forEach((born, pid) => { const s = stat(pid); if (!s || s.born !== born || s.state === 'Z') dying.delete(pid); });
  return [...new Set([...found, ...dying.keys()])];
};
// Asked to leave, the command itself hears it, as on a Mac: signalling bubblewrap would kill it on the spot.
const leave = (pid) => {
  const all = table(); const below = (p) => all.filter(([, parent]) => parent === p).flatMap(([q]) => [q, ...below(q)]);
  const mine = worldOf('self'); const first = below(pid).find((p) => worldOf(p) !== mine && isFirst(p));
  signalGroup(first ?? pid, 'SIGTERM');
};

// --- the sandbox ------------------------------------------------------------------------------------
const APART = ['--die-with-parent', '--new-session', '--unshare-user', '--unshare-pid', '--unshare-ipc', '--unshare-uts', '--unshare-cgroup-try', '--cap-drop', 'ALL'];
const link = (f) => lstatSync(f, { throwIfNoEntry: false })?.isSymbolicLink();
const ro = (f) => ['--ro-bind-try', f, f];
// No private key of the machine, no token of a tool: only what a program needs to start, to find a name and to check a certificate.
const ETC = ['ssl/certs', 'ssl/openssl.cnf', 'ssl/cert.pem', 'ca-certificates', 'pki/ca-trust', 'pki/tls/certs', 'pki/tls/cert.pem', 'pki/tls/openssl.cnf', 'crypto-policies', 'resolv.conf', 'host.conf', 'gai.conf',
  'services', 'protocols', 'passwd', 'group', 'nsswitch.conf', 'alternatives', 'ld.so.cache', 'localtime', 'mime.types', 'fonts', 'perl', 'libreoffice'];
const languages = () => list('/etc').filter((f) => /^(java|python)[\w.-]*$/.test(f));
const system = () => [
  ...['/bin', '/sbin', ...list('/').filter((f) => /^lib(x?\d+)?$/.test(f)).map((f) => `/${f}`)].flatMap((f) => (link(f) ? ['--symlink', readlinkSync(f), f] : ro(f))),
  ...['/usr', '/opt', '/home/linuxbrew/.linuxbrew'].flatMap(ro), ...[...ETC, ...languages()].flatMap((f) => ro(join('/etc', f))),
  // Whoever runs Peer as root is still root for these files: they are only read.
  '--proc', '/proc', '--ro-bind', '/proc/sys', '/proc/sys', ...['sysrq-trigger', 'acpi', 'scsi', 'fs', 'mtrr', 'irq', 'bus'].flatMap((f) => ro(`/proc/${f}`)), '--dev', '/dev', '--tmpfs', '/tmp', '--tmpfs', '/run', '--tmpfs', '/var/tmp',
];
// Node's own folder may be ~/.local, which also holds keys: only what Node needs of it is shown.
const nodeFiles = () => { const file = realpathSync(process.execPath); const root = dirname(dirname(file)); return [process.execPath, file, dirname(process.execPath), dirname(file), join(root, 'lib/node_modules'), join(root, 'include/node')]; };
// A program found through a link lives elsewhere: that file, or the libraries it was installed with.
const homeOf = (name) => {
  const found = which(name, PATH); if (!found) return [];
  const file = realpathSync(found); const at = file.indexOf('/node_modules/');
  return [at < 0 ? file : file.slice(0, at + '/node_modules'.length)];
};
const under = (file, folder) => { const r = posix.relative(folder, file); return r === '' || !(r === '..' || r.startsWith('../')); };

// Libraries may not change under a final judgement. What tools keep there for themselves may, as on a Mac.
const CACHES = ['.cache', '.vite', '.vite-temp'];
const lockedDown = (work) => libraries(work).flatMap((d) => {
  CACHES.map((c) => join(d, c)).filter((c) => !lstatSync(c, { throwIfNoEntry: false })).forEach((c) => mkdirSync(c));
  return ['--ro-bind', d, d, ...soft(d).flatMap((f) => ['--bind', f, f])];
});

// Refused by its name, not by its address: `peer doctor` says so. These addresses lead nowhere, and answer at once.
export const hostsText = (names, own) => {
  const gone = names.map((n) => n.toLowerCase().replace(/\.$/, ''));
  const kept = own.split('\n').filter((l) => !l.replace(/#.*/, '').trim().split(/\s+/).slice(1).some((n) => gone.includes(n.toLowerCase().replace(/\.$/, ''))));
  return `${gone.flatMap((n) => [`255.255.255.255 ${n} ${n}.`, `ff02::1 ${n} ${n}.`]).join('\n')}\n${kept.join('\n')}`;
};
const hosts = (deny, box, state) => {
  if (deny.length === 0) return ro('/etc/hosts');
  const file = join(state, `hosts-${basename(box)}`);
  writeFileSync(file, hostsText(deny, read('/etc/hosts')));
  return ['--ro-bind', file, '/etc/hosts'];
};

// Found by Peer, not chosen by a person: never a folder that holds a home, whatever Node or a tool was installed in.
export const shown = (files, homes) => [...new Set(files)].filter((f) => !homes.some((h) => under(h, f)) && (homes.some((h) => under(f, h)) || !['/usr', '/opt'].some((d) => under(f, d))));
// The order is the rule: the system, then an empty folder over every home, then the few places given back.
// Git writes real paths: a home reached through a link (/home → /var/home) answers to both names.
const otherName = (home) => { const real = existsSync(home) ? realpathSync(home) : home; return real === home ? [] : ['--symlink', home, real]; };
export const argumentsFor = ({ cmd, box, mark, work, state, home, read: given = [], deny = [], closed = [], locked = false, offline = false }, { user = homedir(), extra = [] } = {}) => [
  ...APART, ...(offline ? ['--unshare-net'] : []), ...extra, ...system(), '--tmpfs', user, ...(under(home, user) ? [] : ['--tmpfs', home]), ...otherName(home),
  ...shown([...OWN.map((d) => join(user, d)), join(user, '.rustup'), ...nodeFiles(), ...[cmd.find((c, i) => i > 0 && !c.includes('=')) ?? cmd[0], 'opencode', 'claude', 'codex'].flatMap(homeOf)], [user, home]).flatMap(ro),
  ...given.flatMap(ro),
  '--bind', work, work, ...ro(join(work, '.git')), '--bind', box, box, '--ro-bind', mark, mark,
  ...(locked ? lockedDown(work) : []), ...hosts(deny, box, state),
  '--remount-ro', user, ...(under(home, user) ? [] : ['--remount-ro', home]), '--remount-ro', '/',
  '--chdir', work, '--', PYTHON, '-I', CONFINE, ...(closed.length > 0 ? ['--closed', closed.join(',')] : []), '--', ...cmd,
];

// Sockets without a file are shared with the network. Only what gives a hand on the session is looked for.
export const exposed = (sockets) => [...new Set([...sockets.matchAll(/\s(@\S*(?:X11-unix|ICE-unix|dbus|ibus)\S*)$/gm)].map(([, name]) => name))];
const APPARMOR = `Ubuntu lets only named programs make a sandbox. Allow bubblewrap, and nothing else:
  printf 'abi <abi/4.0>,\\ninclude <tunables/global>\\nprofile bwrap /usr/bin/bwrap flags=(unconfined) {\\n  userns,\\n}\\n' | sudo tee /etc/apparmor.d/bwrap
  sudo apparmor_parser -r /etc/apparmor.d/bwrap`;
export const remedyFor = (output, restricted) => (/source path/.test(output) ? 'Peer\'s folders must belong to whoever runs it' : /namespace|uid map|Operation not permitted|Permission denied/i.test(output)
  ? restricted ? APPARMOR : 'this kernel refuses to make a sandbox without being root (user namespaces): allow it, or run Peer on a machine or a container that does'
  : 'bubblewrap must start before Peer runs anything');
let works;
const problem = () => {
  if (homedir() === '/' || !homedir()) return 'this account has no home folder of its own: run Peer as an ordinary user';
  if (!works) {
    const bwrap = which('bwrap', PATH);
    if (!bwrap) return 'the sandbox is missing: install bubblewrap (sudo apt-get install bubblewrap, or dnf, or pacman -S)';
    if (!existsSync(PYTHON)) return `${PYTHON} is missing: the sandbox needs it to close the last doors`;
    // Later versions can also forbid another sandbox inside this one.
    const extra = /--disable-userns/.test(ask(bwrap, ['--help']).output) ? ['--disable-userns'] : [];
    const r = ask(bwrap, [...APART, ...extra, ...system(), ...ro(dirname(CONFINE)), '--', PYTHON, '-I', CONFINE, '--abi']);
    if (r.code !== 0) return `the sandbox does not start: ${r.output.trim().split('\n').at(-1)}\n${remedyFor(r.output, read('/proc/sys/kernel/apparmor_restrict_unprivileged_userns').trim() === '1')}`;
    works = { bwrap, extra, abi: Number(r.text) };
  }
  // Closed by the kernel from Linux 6.12 on. Before, a program of your session that listens there can be reached.
  const open = works.abi < 6 ? exposed(read('/proc/net/unix')) : [];
  return open.length === 0 ? null : `code in the sandbox could reach your session through ${open.slice(0, 3).join(', ')}: ${/microsoft/i.test(release()) ? 'put "[wsl2]" and "guiApplications=false" in the .wslconfig of your Windows folder, then "wsl --shutdown"' : 'use Linux 6.12 or later, or run Peer on a machine without a graphical session'}`;
};
const sandbox = {
  kind: 'bubblewrap', denies: 'by name, not by address', problem, strays, leave,
  closes: () => { problem(); return !works || works.abi >= 4; },
  wrap: (request) => {
    const wrong = problem(); if (wrong) throw new Error(wrong);
    if ((request.closed ?? []).length > 0 && works.abi < 4) throw new Error('this kernel cannot close the ports of an acceptance test (Linux 6.7 can): wait for the task under way to end, or "peer pause"');
    return [works.bwrap, argumentsFor(request, { extra: works.extra })];
  },
};

// --- the services -----------------------------------------------------------------------------------
const unit = (name) => `peer-${name}.service`;
const units = () => join(process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'systemd/user');
const quoted = (s) => `"${s.replace(/[\\"]/g, '\\$&').replaceAll('%', '%%')}"`;
// The machine does not fall asleep while Peer works, when this session may ask for it.
const STAY = 'if systemd-inhibit --what=idle:sleep --who=Peer --why=work true 2>/dev/null; then exec systemd-inhibit --what=idle:sleep --who=Peer --why=work "$@"; else exec "$@"; fi';
export const unitText = (name, { argv, log, home, path }) => `[Unit]
Description=Peer: ${name}

[Service]
ExecStart=${['/bin/sh', '-c', STAY, 'peer', ...argv].map((a) => quoted(a).replaceAll('$', '$$$$')).join(' ')}
WorkingDirectory=${home.replaceAll('%', '%%')}
${[['PATH', path], ['LANG', 'C.UTF-8'], ['PEER_HOME', home]].map(([k, v]) => `Environment=${quoted(`${k}=${v}`)}`).join('\n')}
Restart=always
RestartSec=30
KillMode=mixed
TimeoutStopSec=30
StandardOutput=append:${log.replaceAll('%', '%%')}
StandardError=append:${log.replaceAll('%', '%%')}

[Install]
WantedBy=default.target
`;
const systemctl = (...args) => ask('systemctl', ['--user', ...args], { timeout: 60_000 });
const lasting = () => /yes/.test(ask('loginctl', ['show-user', userInfo().username, '-p', 'Linger']).output);
const service = {
  installed: (name) => existsSync(join(units(), unit(name))),
  state: (name) => (systemctl('is-active', unit(name)).text === 'active' ? 'running' : 'off'),
  install: (name, what) => { mkdirSync(units(), { recursive: true }); writeFileSync(join(units(), unit(name)), unitText(name, what)); systemctl('daemon-reload'); },
  start: async (name) => {
    const r = systemctl('enable', '--now', unit(name));
    return r.code === 0 ? r : { ...r, output: `${r.output.trim()}\nPeer's services need systemd. In WSL, put "[boot]" and "systemd=true" in /etc/wsl.conf, then "wsl --shutdown". Without it, keep "peer engine" and "peer loop" open in two terminals.` };
  },
  stop: (name) => systemctl('disable', '--now', unit(name)), restart: (name) => systemctl('restart', unit(name)),
  remove: (name) => { systemctl('disable', '--now', unit(name)); rmSync(join(units(), unit(name)), { force: true }); systemctl('daemon-reload'); },
  note: () => (lasting() ? null : 'the services stop when you sign out: "loginctl enable-linger" keeps them'),
};

// --- the rest ---------------------------------------------------------------------------------------
export const powerIn = (sys = '/sys') => {
  const value = (...f) => read(join(sys, ...f)).trim();
  // A mouse or a headset says it is the battery of a device.
  const cells = list(join(sys, 'class/power_supply')).filter((d) => value('class/power_supply', d, 'type') === 'Battery' && value('class/power_supply', d, 'scope') !== 'Device')
    .map((d) => ({ percent: Number(value('class/power_supply', d, 'capacity') || 100), plugged: value('class/power_supply', d, 'status') !== 'Discharging' }));
  const zones = join(sys, 'class/thermal');
  const hot = list(zones).filter((z) => z.startsWith('thermal_zone')).some((z) => list(join(zones, z)).filter((f) => /^trip_point_\d+_type$/.test(f) && /^(passive|hot)$/.test(value('class/thermal', z, f)))
    .some((f) => { const limit = Number(value('class/thermal', z, f.replace('type', 'temp'))); return limit > 0 && Number(value('class/thermal', z, 'temp')) >= limit; }));
  return { battery: cells.length === 0 ? null : { percent: Math.round(cells.reduce((n, c) => n + c.percent, 0) / cells.length), plugged: cells.every((c) => c.plugged) }, hot };
};
// The keyring of the session, or a file that only its owner can read, on a machine that has none.
const vault = () => join(process.env.PEER_HOME ?? join(homedir(), '.peer'), 'secrets');
const secretFile = (account, name) => join(vault(), encodeURIComponent(`${name}--${account}`));
const secret = {
  get: (account, name) => {
    const r = which('secret-tool') ? ask('secret-tool', ['lookup', 'service', name, 'account', account]) : { code: 1 };
    if (r.code === 0 && r.text) return r.text;
    const file = secretFile(account, name); const s = statSync(file, { throwIfNoEntry: false });
    if (!s) return null;
    if (s.mode & 0o077) throw new Error(`others can read ${file}: chmod 600 "${file}"`);
    return read(file).trim() || null;
  },
  has: (account, name) => secret.get(account, name) !== null,
  put: (account, name, value) => {
    if (which('secret-tool') && ask('secret-tool', ['store', `--label=Peer ${name}`, 'service', name, 'account', account], { input: value }).code === 0) return true;
    mkdirSync(vault(), { recursive: true, mode: 0o700 }); rmSync(secretFile(account, name), { force: true });
    writeFileSync(secretFile(account, name), `${value}\n`, { mode: 0o600, flag: 'wx' });
    return true;
  },
  how: (account, name) => (which('secret-tool') ? `secret-tool store --label=Peer service ${name} account ${account}` : `(umask 077; mkdir -p "${vault()}"; cat > "${secretFile(account, name)}")`),
};
// The way `flock` opens it: a folder may also be locked.
const openable = (file) => {
  try { closeSync(openSync(file, constants.O_RDONLY | constants.O_CREAT | constants.O_NONBLOCK, 0o666)); } catch (e) {
    if (e.code !== 'EISDIR') throw new Error(`the build lock ${file} cannot be opened (${e.code}): it may belong to another account. Give limits.build_lock another path in peer.yaml`);
  }
};
export default {
  name: 'this machine', plug: 'plug this machine in', refuses: null, needs: ['bwrap', 'flock', 'python3'],
  shell: {
    program: '/bin/bash', lang: 'C.UTF-8', path: PATH,
    // The home folder cannot be written in the sandbox: these would insist on it.
    env: (box) => ({ CARGO_HOME: join(box, 'cache/cargo'), GOPATH: join(box, 'cache/go') }),
  },
  // One that cannot be opened is said here: the code of `flock` would pass for the verdict of the check.
  // 75 is what a lock that stayed taken answers on a Mac. The lock is not handed to the command: what it leaves behind would hold it.
  lock: (file, seconds, argv) => { openable(file); return ['flock', '--close', '--conflict-exit-code', '75', '--timeout', String(seconds), file, ...argv]; },
  processes: { command: (pid) => read(`/proc/${pid}/cmdline`).replaceAll('\0', ' ').trim(), table },
  sandbox, service, secret, power: () => powerIn(),
  alert: (text) => ask('notify-send', ['--app-name=Peer', '--', 'Peer', text]),
};
