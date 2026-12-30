// Each system's ways, read here with programs and files that stand in for its own.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const folder = realpathSync(mkdtempSync(join(tmpdir(), 'peer-platform-'))); process.env.PEER_HOME = join(folder, 'home');
after(() => rmSync(folder, { recursive: true, force: true }));
const darwin = await import('../src/platform/darwin.mjs'); const linux = await import('../src/platform/linux.mjs'); const { default: windows } = await import('../src/platform/windows.mjs');
const { libraries } = await import('../src/platform/common.mjs');
const onWindows = process.platform === 'win32';
const put = (file, text, mode) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); if (mode) chmodSync(file, mode); return file; };
const as = (os, script, env = {}) => { const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: root, encoding: 'utf8', env: { ...process.env, PEER_OS: os, ...env } }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };

test('every system answers every question', () => {
  const shape = (o) => Object.keys(o).sort();
  for (const [name, ways] of Object.entries({ darwin: darwin.default, linux: linux.default, windows })) {
    assert.deepEqual(shape(ways), ['alert', 'lock', 'name', 'needs', 'plug', 'power', 'processes', 'refuses', 'sandbox', 'secret', 'service', 'shell'], name);
    ['wrap', 'problem', 'strays', 'leave'].forEach((k) => assert.equal(typeof ways.sandbox[k], 'function', `${name}.${k}`));
    ['installed', 'state', 'install', 'start', 'stop', 'restart', 'remove'].forEach((k) => assert.equal(typeof ways.service[k], 'function', `${name}.${k}`));
    ['get', 'has', 'put', 'how'].forEach((k) => assert.equal(typeof ways.secret[k], 'function', `${name}.${k}`));
    assert.ok(ways.shell.program && ways.shell.path.length > 0); assert.equal(typeof ways.shell.env('/b'), 'object');
  }
});

// --- the sandbox: what is shown ---------------------------------------------------------------------
const REQUEST = { cmd: ['/usr/bin/env', 'A=1', 'npm', 'test'], box: '/home/ana/.peer/box/code', mark: '/home/ana/.peer/box/code/mark', work: '/home/ana/.peer/projects/x/work', state: folder, home: '/home/ana/.peer', read: ['/home/ana/.peer/projects/x/repo/.git'], deny: [] };
const shownBy = (args) => args.flatMap((a, i) => (/^--(ro-)?bind(-try)?$/.test(a) ? [[a, args[i + 2]]] : []));
test('only what is on the list is shown, and only the work and the box can be written', { skip: onWindows }, () => {
  const args = linux.argumentsFor(REQUEST, { user: '/home/ana' }); const binds = shownBy(args);
  assert.deepEqual(binds.filter(([how]) => how === '--bind').map(([, f]) => f), [REQUEST.work, REQUEST.box]);
  const allowed = [/^\/(usr|opt|bin|sbin|lib\w*)$/, /^\/home\/linuxbrew\/\.linuxbrew$/, /^\/proc\/\w[\w-]*$/, /^\/home\/ana\/(\.(bun|local|opencode|cargo)\/bin|\.rustup)$/,
    /^\/etc\/(ssl\/(certs|openssl\.cnf|cert\.pem)|ca-certificates|pki\/(ca-trust|tls\/(certs|cert\.pem|openssl\.cnf))|crypto-policies|(resolv|host|gai|nsswitch)\.conf|services|protocols|passwd|group|hosts|alternatives|ld\.so\.cache|localtime|mime\.types|fonts|perl|libreoffice|(java|python)[\w.-]*)$/];
  const own = [REQUEST.work, join(REQUEST.work, '.git'), REQUEST.box, REQUEST.mark, ...REQUEST.read];
  const node = dirname(dirname(realpathSync(process.execPath)));
  binds.filter(([, f]) => !own.includes(f) && !f.startsWith(node) && !f.startsWith(dirname(process.execPath)) && !allowed.some((r) => r.test(f)) && !/\/(opencode|claude|codex|npm|node_modules|versions\/[\d.]+)$/.test(f)).forEach(([, f]) => assert.fail(`${f} is shown`));
  const at = (name) => args.indexOf(name);
  assert.ok(args.lastIndexOf('/usr') < args.indexOf('/home/ana'), 'the empty home comes over the system');
  assert.ok(binds.findIndex(([, f]) => f === join(REQUEST.work, '.git')) > binds.findIndex(([, f]) => f === REQUEST.work));
  ['--die-with-parent', '--new-session', '--unshare-user', '--unshare-pid', '--unshare-ipc', '--cap-drop'].forEach((a) => assert.ok(at(a) >= 0, a));
  assert.deepEqual(args.slice(args.indexOf('--chdir'), args.indexOf('--chdir') + 5), ['--chdir', REQUEST.work, '--', '/usr/bin/python3', '-I']);
  assert.deepEqual(args.slice(-5), ['--', ...REQUEST.cmd]);
  assert.ok(linux.argumentsFor({ ...REQUEST, closed: [8130, 8131] }, { user: '/home/ana' }).includes('8130,8131'));
});
test('Node or a tool kept in a home never shows that home', () => {
  const homes = ['/home/ana', '/opt/peer'];
  assert.deepEqual(linux.shown(['/home/ana', '/home', '/', '/home/ana/bin', '/usr/bin/node', '/opt/peer', '/opt/peer/node', '/opt/x', '/srv/node/bin'], homes), ['/home/ana/bin', '/opt/peer/node', '/srv/node/bin']);
});
test('the libraries of a tree are found without following a link', { skip: onWindows }, () => {
  const tree = join(folder, 'tree'); put(join(tree, 'node_modules/a/node_modules/b/i.js'), ''); put(join(tree, 'apps/web/node_modules/c.js'), ''); put(join(tree, '.git/node_modules/x'), '');
  spawnSync('ln', ['-s', '/usr', join(tree, 'elsewhere')]); spawnSync('ln', ['-s', '/usr', join(tree, 'apps/node_modules')]);
  assert.deepEqual(libraries(tree).sort(), [join(tree, 'apps/web/node_modules'), join(tree, 'node_modules')]);
});
test('a read-only server leads nowhere, under any spelling of its name', () => {
  const text = linux.hostsText(['Prod.example.'], '127.0.0.1 localhost\n10.0.0.1 PROD.example. shop # prod\n10.0.0.2 other # prod.example\n');
  assert.equal(text, '255.255.255.255 prod.example prod.example.\nff02::1 prod.example prod.example.\n127.0.0.1 localhost\n10.0.0.2 other # prod.example\n');
});
test('a door on the session is named, and other sockets are left alone', () => {
  assert.deepEqual(linux.exposed('0: 2 0 1 1 1 7 @/tmp/.X11-unix/X0\n0: 2 0 1 1 1 8 /run/dbus/system_bus_socket\n0: 3 0 0 1 3 9 @/tmp/.X11-unix/X0\n0: 2 0 0 5 1 9 @0f1a2\n0: 2 0 0 5 1 9 @/tmp/dbus-Ab12'), ['@/tmp/.X11-unix/X0', '@/tmp/dbus-Ab12']);
});
test('a sandbox that does not start says how to repair it', () => {
  assert.match(linux.remedyFor('bwrap: setting up uid map: Permission denied', true), /apparmor\.d\/bwrap[\s\S]*apparmor_parser -r/);
  assert.match(linux.remedyFor('bwrap: No permissions to create new namespace', false), /user namespaces/);
  assert.match(linux.remedyFor("bwrap: Can't find source path /x: Permission denied", true), /belong to whoever runs it/);
});
test('without a working sandbox nothing runs, inside it or beside it, and no task pays for it', { skip: onWindows }, () => {
  const script = (os) => `import { use, platform } from './src/platform.mjs';
    if ('${os}' === 'linux') use({ sandbox: { ...platform().sandbox, problem: () => 'BROKEN' } });
    import { mkdirSync, writeFileSync } from 'node:fs'; import { homedir } from 'node:os'; const { HOME, BadSettings } = await import('./src/config.mjs');
    mkdirSync(HOME, { recursive: true }); writeFileSync(HOME + '/peer.yaml', 'projects: { d: { repo: me/d } }'); mkdirSync(HOME + '/projects/d/work', { recursive: true }); writeFileSync(HOME + '/projects/d/project.yaml', '{}');
    const h = await import('./src/host.mjs'); h.useProject('d'); const out = [];
    const touch = 'touch ' + HOME + '/ran';
    for (const go of [() => h.inSandbox(['/bin/sh', '-c', touch]), () => h.check(touch), () => h.open('/bin/sh', ['-c', touch], { trace: HOME + '/t' }), ...('${os}' === 'windows' ? [() => h.check(touch, { host: true }), () => h.onHost(touch, {}), async () => h.onBase(touch, {})] : [])])
      out.push(await Promise.resolve().then(go).then(() => 'RAN', (e) => (e instanceof BadSettings ? 'refused' : e.stack)));
    const { existsSync } = await import('node:fs'); console.log(out.join(), existsSync(HOME + '/ran')); process.exit(0)`;
  assert.equal(as('linux', script('linux'), { PEER_HOME: join(folder, 'broken') }), 'refused,refused,refused false');
  assert.equal(as('windows', script('windows'), { PEER_HOME: join(folder, 'win') }), 'refused,refused,refused,refused,refused,refused false');
});
test('on Windows itself, the commands that work on a project stop at once and say where to go', () => {
  const peer = (...args) => spawnSync(process.execPath, ['src/cli.mjs', ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, PEER_OS: 'windows', PEER_HOME: join(folder, 'win2') } });
  for (const c of ['run', 'loop', 'setup', 'start', 'talk', 'test-agent', 'smoke', 'make', 'update']) { const r = peer(c, '1'); assert.equal(r.status, 1, c); assert.match(r.stderr, /STOPPED: native Windows has no sandbox[\s\S]*WSL2/, c); }
  assert.equal(peer('help').status, 0); assert.equal(peer('config').status, 0);
});

// --- the services -----------------------------------------------------------------------------------
test('systemd is given the command, its folder and its log, whatever their names hold', () => {
  const text = linux.unitText('loop', { argv: ['/opt/my node/bin/node', '/home/a$b/100%/cli.mjs', 'loop'], log: '/home/a$b/100%/loop.log', home: '/home/a$b/100%', path: '/x:/y' });
  assert.match(text, /^ExecStart="\/bin\/sh" "-c" "if systemd-inhibit .* exec systemd-inhibit .*\\"\$\$@\\"; else exec \\"\$\$@\\"; fi" "peer" "\/opt\/my node\/bin\/node" "\/home\/a\$\$b\/100%%\/cli\.mjs" "loop"$/m);
  for (const line of ['WorkingDirectory=/home/a$b/100%%', 'Environment="PATH=/x:/y"', 'Environment="PEER_HOME=/home/a$b/100%%"', 'Restart=always', 'RestartSec=30', 'KillMode=mixed', 'StandardOutput=append:/home/a$b/100%%/loop.log', 'WantedBy=default.target']) assert.ok(text.split('\n').includes(line), line);
});
test('the services of Linux go through systemctl', { skip: onWindows }, () => {
  const log = join(folder, 'calls'); const bin = join(folder, 'bin');
  put(join(bin, 'systemctl'), `#!/bin/sh\necho "$@" >> ${log}\n[ "$2" = is-active ] && echo active\nexit 0\n`, 0o755);
  const out = as('linux', `import { platform } from './src/platform.mjs'; const { service } = platform(); const what = { argv: ['node'], log: '/l', home: '/h', path: '/p' };
    console.log(service.installed('loop')); service.install('loop', what); console.log(service.installed('loop'), service.state('loop'), (await service.start('loop')).code); service.restart('loop'); service.stop('loop'); service.remove('loop'); console.log(service.installed('loop'));`, { PATH: `${bin}:${process.env.PATH}`, XDG_CONFIG_HOME: join(folder, 'config') });
  assert.equal(out, 'false\ntrue running 0\nfalse');
  assert.deepEqual(readFileSync(log, 'utf8').trim().split('\n').map((l) => l.replace('--user ', '')), ['daemon-reload', 'is-active peer-loop.service', 'enable --now peer-loop.service', 'restart peer-loop.service', 'disable --now peer-loop.service', 'disable --now peer-loop.service', 'daemon-reload']);
});

// --- the machine ------------------------------------------------------------------------------------
test('power and heat are read from the machine, and a mouse is not a battery', () => {
  const sys = join(folder, 'sys'); const say = (files) => { rmSync(sys, { recursive: true, force: true }); Object.entries(files).forEach(([f, t]) => put(join(sys, 'class', f), `${t}\n`)); return linux.powerIn(sys); };
  assert.deepEqual(say({}), { battery: null, hot: false });
  const cell = (n, percent, status, more = {}) => Object.fromEntries(Object.entries({ type: 'Battery', capacity: percent, status, ...more }).map(([k, v]) => [`power_supply/${n}/${k}`, v]));
  assert.deepEqual(say({ ...cell('BAT0', 12, 'Discharging'), ...cell('mouse', 3, 'Discharging', { scope: 'Device' }) }).battery, { percent: 12, plugged: false });
  assert.deepEqual(say(cell('BAT0', 12, 'Charging')).battery, { percent: 12, plugged: true });
  const zone = (temp, kind = 'passive') => ({ 'thermal/thermal_zone0/temp': temp, 'thermal/thermal_zone0/trip_point_0_type': 'critical', 'thermal/thermal_zone0/trip_point_0_temp': 10, 'thermal/thermal_zone0/trip_point_1_type': kind, 'thermal/thermal_zone0/trip_point_1_temp': 90000 });
  assert.equal(say(zone(95000)).hot, true); assert.equal(say(zone(50000)).hot, false); assert.equal(say(zone(95000, 'active')).hot, false);
});
test('without a keyring, a secret is a file that only its owner reads', { skip: onWindows }, () => {
  const { secret } = linux.default; const before = process.env.PATH; process.env.PATH = '/nowhere';
  try {
    assert.equal(secret.has('ana', 'shop'), false); assert.equal(secret.get('ana', 'shop'), null);
    secret.put('ana', 'shop', 'pass'); assert.equal(secret.get('ana', 'shop'), 'pass'); assert.equal(secret.get('bob', 'shop'), null);
    chmodSync(join(process.env.PEER_HOME, 'secrets/shop--ana'), 0o644); assert.throws(() => secret.get('ana', 'shop'), /others can read/);
    secret.put('../../x', '..', 'pass'); assert.equal(secret.get('../../x', '..'), 'pass'); assert.match(secret.how('../../x', '..'), /secrets\/\.\.--\.\.%2F\.\.%2Fx"/);
  } finally { process.env.PATH = before; }
});
test('the check-up names the system and its sandbox', () => {
  const lines = (os) => JSON.parse(as(os, "import { doctorLines } from './src/platform.mjs'; console.log(JSON.stringify(doctorLines()));"));
  assert.match(lines('macos')[0].good, /^system: macOS/); assert.match(lines('linux')[0].good, /^system: Linux/);
  const [system, sandbox] = lines('windows'); assert.match(system.good, /^system: Windows/); assert.equal(sandbox.ok, false); assert.match(sandbox.bad, /WSL2/);
});
test('the lock of the builds is the one of a Mac there, and one for each account on Linux', () => {
  const lock = (os) => as(os, "import { readFileSync } from 'node:fs'; import { checkText, machineTemplate, MACHINE_DEFAULTS } from './src/config.mjs'; console.log(MACHINE_DEFAULTS.limits.build_lock, checkText('machine', machineTemplate(readFileSync('templates/peer.yaml', 'utf8'))).limits.build_lock);").split(' ');
  assert.deepEqual(lock('macos'), Array(2).fill('/tmp/peer-build.lock')); assert.deepEqual(lock('linux'), Array(2).fill(`/tmp/peer-build-${process.getuid?.() ?? 0}.lock`));
});
test('each system starts with a model server it can run', () => {
  const serve = (os) => as(os, "import { readFileSync } from 'node:fs'; import { checkText, machineTemplate, MACHINE_DEFAULTS } from './src/config.mjs'; const read = checkText('machine', machineTemplate(readFileSync('templates/peer.yaml', 'utf8'))); if (read.engine.serve !== MACHINE_DEFAULTS.engine.serve) throw new Error(read.engine.serve); console.log(read.engine.serve);");
  assert.match(serve('macos'), /^splash serve .*--no-webui$/); assert.match(serve('linux'), /^llama-server .*--host 127\.0\.0\.1/);
});
test('the installers are read without a mistake', { skip: onWindows }, () => {
  for (const f of ['installer-peer.sh', 'bin/peer']) { const r = spawnSync('/bin/bash', ['-n', join(root, f)], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); }
});
