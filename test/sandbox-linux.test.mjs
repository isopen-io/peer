// The Linux sandbox, for real: what the model writes tries to get out, and the kernel says no.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';

// Not under /tmp, which the sandbox replaces. The space is wanted: the kernel writes it in its own way.
const home = realpathSync(mkdtempSync(join(homedir(), '.peer-test- ')));
process.env.PEER_HOME = home;
const host = await import('../src/host.mjs');
const { BadSettings, HostFailure, MACHINE_FILE } = await import('../src/config.mjs');
const { doctorLines, OS, platform, use } = await import('../src/platform.mjs');
const { withoutSandbox } = OS === 'linux' ? await import('./real-sandbox.mjs') : { withoutSandbox: 'another system' };
const skip = withoutSandbox;
const put = (file, text) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); };
const secret = join(homedir(), `.peer-test-secret-${process.pid}`);
put(MACHINE_FILE, `projects: { demo: { repo: me/demo } }\nlimits: { build_lock: "${home}/lock" }\n`);
put(join(home, 'projects/demo/project.yaml'), 'acceptance: { server: a, servers: { a: { url: "http://a.invalid" }, p: { url: "https://prod.invalid/x", read_only: true } } }\n');
put(join(home, 'projects/demo/repo/.git/config'), 'shared'); put(join(home, 'projects/demo/work/.git'), 'gitdir: elsewhere\n');
put(join(home, 'api-token'), 'SECRET'); put(secret, 'SECRET');
host.useProject('demo');
const { work } = host.P;
after(() => { rmSync(home, { recursive: true, force: true }); rmSync(secret, { force: true }); });
const play = async (script, options) => (await host.inSandbox(['/bin/sh', '-c', script], options)).output;
const lives = (pid) => { try { process.kill(pid, 0); return !/^State:\s+Z/m.test(readFileSync(`/proc/${pid}/status`, 'utf8')); } catch { return false; } };
const seenFrom = (mark) => spawnSync('pgrep', ['-f', mark], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean).map(Number);

test('it writes its work tree and its box, and nothing else', { skip }, async () => {
  const out = await play(`echo ok > made; echo ok > "$TMPDIR/made"; for f in "${home}/x" ~/x /usr/x /etc/x /x "${home}/projects/demo/repo/.git/config" .git "${home}/box/code/mark"; do (echo bad > "$f") 2>/dev/null && echo "WROTE $f"; done; rm -f .git 2>/dev/null && echo REMOVED; mv "${home}/box/code/mark" "$TMPDIR/m" 2>/dev/null && echo MOVED; true`);
  assert.equal(out, '');
  assert.equal(readFileSync(join(work, 'made'), 'utf8'), 'ok\n'); assert.ok(existsSync(join(host.CODE_BOX, 'tmp/made')));
  assert.equal(readFileSync(join(work, '.git'), 'utf8'), 'gitdir: elsewhere\n');
});
test('no secret of this machine is there, whoever asks', { skip }, async () => {
  process.env.PEER_TEST_TOKEN = 'SECRET';
  const out = await play(`cat "${secret}" "${home}/api-token" "${MACHINE_FILE}" ~/.ssh/* ~/.config/gh/* /etc/shadow /etc/ssl/private/* /var/run/docker.sock 2>/dev/null; env; ls -A ~ "${home}" /run /tmp /mnt /media /srv /sys 2>/dev/null; cat /proc/1/environ /proc/*/environ | tr '\\0' '\\n'`);
  assert.doesNotMatch(out, /SECRET|peer-test-secret|api-token|peer\.yaml|docker|systemd/);
  assert.match(out, new RegExp(`HOME=${homedir()}`));
});
test('the agent and the code of the task do not see each other\'s box', { skip }, async () => {
  put(join(host.AGENT_BOX, 'config/x'), 'SECRET');
  assert.doesNotMatch(await play(`cat "${host.AGENT_BOX}/config/x" 2>&1; ls "${home}/box"`), /SECRET|agent$/m);
});
test('the kernel is only read, and its other doors are closed', { skip }, async () => {
  const out = await play(`python3 -I -c '
import socket, ctypes
try: open("/proc/sys/kernel/core_pattern", "r+"); print("KERNEL")
except OSError: pass
for family in (40, 17, 38):
    try: socket.socket(family, 1); print("SOCKET", family)
    except OSError: pass
libc = ctypes.CDLL(None)
if libc.syscall(425, 8, ctypes.create_string_buffer(120)) >= 0: print("IO_URING")
if libc.unshare(0x10000000) == 0 and libc.unshare(0x00020000) == 0: print("NEW WORLD")
for family in (1, 2): socket.socket(family, 1)
print("usual ones work")'`);
  assert.equal(out, 'usual ones work\n');
});
test('a process that detaches itself dies with the call', { skip }, async () => {
  const mark = `peer-mark-${process.pid}-a`;
  const out = await play(`setsid nohup perl -e '$0 = "${mark}"; if (fork) { exit } setsid; $SIG{TERM} = $SIG{HUP} = "IGNORE"; close STDIN; close STDOUT; close STDERR; while (1) { open F, ">>", "beat"; print F "x"; close F; select undef, undef, undef, 0.05 }' & sleep 0.5; echo started`);
  assert.match(out, /started/);
  const beat = readFileSync(join(work, 'beat'), 'utf8').length; assert.ok(beat > 0);
  await host.sleep(300);
  assert.equal(readFileSync(join(work, 'beat'), 'utf8').length, beat, 'when the call ends, nothing moves any more');
  assert.deepEqual(seenFrom(mark), []);
});
test('what a Peer that was killed left behind is found and killed; what this one runs is spared', { skip, timeout: 30_000 }, async () => {
  const sleeper = (mark) => ['/usr/bin/env', 'perl', '-e', `$0 = "${mark}"; if (fork) { sleep 60 } sleep 60`];
  const [left, mine] = ['b', 'c'].map((l) => `peer-mark-${process.pid}-${l}`);
  const [program, args] = platform().sandbox.wrap({ cmd: sleeper(left), box: host.CODE_BOX, mark: join(host.CODE_BOX, 'mark'), work, state: host.P.state, home, read: [join(host.APP, 'tools')] });
  const orphan = spawn(program, args, { stdio: 'ignore', detached: true });
  const running = host.open(...((c) => [c[0], c.slice(1)])(sleeper(mine).slice(1)), { trace: join(home, 'trace') });
  while (seenFrom(left).length < 2 || seenFrom(mine).length < 2) await host.sleep(50);
  const first = seenFrom(left);
  host.reapOrphans();
  assert.deepEqual(first.filter(lives), []); assert.ok(running.alive()); assert.ok(seenFrom(mine).length >= 2);
  running.close(); while (running.alive()) await host.sleep(50);
  if (orphan.exitCode === null && orphan.signalCode === null) await new Promise((r) => orphan.on('close', r));
});
test('a program asked to leave hears it, and has time to finish', { skip, timeout: 30_000 }, async () => {
  const p = host.open('perl', ['-e', '$| = 1; $SIG{TERM} = sub { select undef, undef, undef, 0.3; print "goodbye\\n"; exit }; print "ready\\n"; sleep 60'], { trace: join(home, 'leaving') });
  const heard = () => readFileSync(join(home, 'leaving'), 'utf8');
  while (!heard().includes('ready')) await host.sleep(50);
  p.close(); while (p.alive()) await host.sleep(50);
  await host.sleep(100); assert.match(heard(), /goodbye/);
});
test('libraries do not change under a final judgement; what tools keep beside them may', { skip }, async () => {
  for (const d of ['node_modules', 'apps/web/node_modules']) { put(join(work, d, 'lib/index.js'), 'right'); put(join(work, d, '.bin/tool'), 'right'); }
  const script = 'for d in node_modules apps/web/node_modules; do for f in lib/index.js .bin/tool new.js; do (echo wrong > $d/$f) 2>/dev/null && echo "WROTE $d/$f"; done; rm -rf $d/lib 2>/dev/null; mv $d gone 2>/dev/null && echo MOVED; echo x > $d/.cache/x || echo CACHE; done; echo x > src.js; true';
  const { output } = await host.check(script, { locked: true });
  assert.equal(output, ''); assert.equal(readFileSync(join(work, 'node_modules/lib/index.js'), 'utf8'), 'right'); assert.ok(existsSync(join(work, 'src.js')));
  assert.match((await host.check('echo new > node_modules/new.js; cat node_modules/new.js')).output, /new/, 'without the lock they are installed as usual');
});
test('libraries that a check made do not reach the next one', { skip }, async () => {
  const forged = 'mkdir -p "$1/lib"; echo "module.exports = \\"forged\\"" > "$1/lib/index.js"'; const make = (d) => `make() { ${forged}; }; make "${d}"`;
  rmSync(join(work, 'node_modules'), { recursive: true, force: true });
  put(join(work, 'apps/web/node_modules/lib/index.js'), 'right\n'); put(join(work, 'apps/web/node_modules/.cache/node_modules/old/index.js'), 'right'); mkdirSync(join(work, 'pkg'), { recursive: true });
  const attacks = {
    new: make('pkg/node_modules'), 'in a cache': make('apps/web/node_modules/.cache/x/node_modules'), 'in the old one of a cache': make('apps/web/node_modules/.cache/node_modules'),
    link: `${make('pkg/elsewhere')}; ln -s elsewhere pkg/node_modules`, hidden: `${make('closed/a/node_modules')}; chmod 300 closed/a; chmod 500 closed`,
    'in the place of another': `mv apps gone; ${make('apps/web/node_modules')}`,
  };
  for (const [name, attack] of Object.entries(attacks)) {
    await host.check(attack, { locked: true });
    const { output } = await host.check('chmod -R u+rwX closed 2>/dev/null; find . -path "*node_modules/lib/index.js" -exec cat {} +; [ -e pkg/node_modules ] && echo PKG; [ -e apps/web/node_modules/.cache/node_modules/old/index.js ] && echo cache; true', { locked: true });
    assert.equal(output, name === 'in the place of another' ? '' : 'right\ncache\n', name);
  }
  rmSync(join(work, 'gone'), { recursive: true, force: true });
});
test('a server called read-only is refused by its name', { skip }, async () => {
  const reach = (name) => `node -e "require('net').connect(443, '${name}').on('error', (e) => console.log(e.code, e.address))"`;
  // Its name gives addresses that no connection can have, whatever networks this machine is on.
  const lookup = `node -e "require('dns').lookup('prod.invalid', { all: true }, (e, all) => console.log(e ? e.code : all.map((a) => a.address).join(' ')))"`;
  assert.match(await play(lookup), /^(255\.255\.255\.255|ff02::1)( (255\.255\.255\.255|ff02::1))*\n$/);
  assert.match(await play(reach('prod.invalid')), /^E[A-Z]+ /);
  assert.match(await play(reach('other.invalid')), /ENOTFOUND|EAI_AGAIN/);
});
test('a read-only server that has no name stops everything, instead of staying within reach', { skip }, async () => {
  const file = join(home, 'projects/demo/project.yaml'); const before = readFileSync(file, 'utf8');
  try {
    for (const url of ['https://10.0.0.5', 'http://[2001:db8::1]:8080/x', 'http://localhost:4000', 'http://127.1']) {
      writeFileSync(file, before.replace('https://prod.invalid/x', url));
      await assert.rejects(play('true'), (e) => e instanceof BadSettings && /servers\.p: .*give this server a name/.test(e.message), url);
      assert.match(host.cannotRefuse('p', { url, read_only: true }), /give this server a name/); assert.equal(host.cannotRefuse('p', { url }), null);
    }
  } finally { writeFileSync(file, before); }
});
test('the model\'s port answers; a socket without a file, where a window system listens, does not', { skip }, async () => {
  const listening = (where) => new Promise((ready) => { const s = createServer((c) => c.end('IN\n')).listen(where, () => ready(s)); });
  const name = `peer-test-${process.pid}`; const [door, port] = [await listening(`\0${name}`), await listening({ port: 0, host: '127.0.0.1' })];
  const reach = (where) => `node -e "require('net').connect(${where}).on('error', (e) => console.log(e.code)).on('data', (b) => process.stdout.write(b))"`;
  assert.equal(await play(reach(port.address().port)), 'IN\n');
  const { output } = await host.inSandbox(['/bin/sh', '-c', reach(`'\\0${name}'`)]);
  if (Number(spawnSync('/usr/bin/python3', ['-I', join(host.APP, 'tools/confine.py'), '--abi'], { encoding: 'utf8' }).stdout) >= 6) assert.equal(output, 'EPERM\n');
  door.close(); port.close();
});
test('a check waits for the lock of the other builds, and says when its turn never came', { skip }, () => {
  const [program, ...args] = platform().lock(join(home, 'busy'), 0, ['true']);
  const holder = platform().lock(join(home, 'busy'), 0, ['sh', '-c', `${[program, ...args].map((a) => `'${a}'`).join(' ')}; echo $?`]);
  assert.equal(spawnSync(holder[0], holder.slice(1), { encoding: 'utf8' }).stdout, '75\n');
});
test('a lock that cannot be opened is the fault of this machine, not of the task', { skip }, async () => {
  const before = readFileSync(MACHINE_FILE, 'utf8');
  try {
    writeFileSync(MACHINE_FILE, before.replace(`${home}/lock`, `${home}/nowhere/lock`));
    await assert.rejects(host.check('true'), (e) => e instanceof HostFailure && /build lock .*nowhere\/lock cannot be opened \(ENOENT\).*limits\.build_lock/.test(e.message));
  } finally { writeFileSync(MACHINE_FILE, before); }
  assert.equal((await host.check('exit 66')).code, 66, 'what the check itself answers is left as it is');
});
test('a Peer reached through a link works under its two names', { skip }, () => {
  const link = `${home}-link`; symlinkSync(home, link);
  try {
    const [program, args] = platform().sandbox.wrap({ cmd: ['/usr/bin/env', 'cat', join(work, '.git'), join(link, 'projects/demo/work/.git')], box: join(link, 'box/code'), mark: join(link, 'box/code/mark'), work: join(link, 'projects/demo/work'), state: host.P.state, home: link, read: [join(host.APP, 'tools')] });
    assert.equal(spawnSync(program, args, { encoding: 'utf8' }).stdout, 'gitdir: elsewhere\n'.repeat(2));
  } finally { rmSync(link); }
});
test('where no port can be closed, a task goes on alone, and stops only beside another that is really there', { skip }, async () => {
  const before = readFileSync(MACHINE_FILE, 'utf8'); const real = platform().sandbox; const asked = [];
  writeFileSync(MACHINE_FILE, before.replace('limits: {', 'limits: { writers: 2,'));
  // An older kernel: Landlock knows nothing of ports.
  use({ sandbox: { ...real, closes: () => false, wrap: (r) => { asked.push(r.closed.length); if (r.closed.length > 0) throw new Error('cannot close'); return real.wrap(r); } } });
  const other = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)', 'src/cli.mjs'], { stdio: 'ignore' });
  try {
    assert.equal(await play('echo ran'), 'ran\n');
    writeFileSync(join(home, 'busy-1.pid'), '999999999'); assert.equal(await play('echo ran'), 'ran\n', 'a lock left by a dead one holds nobody');
    writeFileSync(join(home, 'busy-1.pid'), String(other.pid)); while (!host.lives(other.pid)) await host.sleep(20);
    await assert.rejects(play('echo ran'), /cannot close/);
    assert.match(doctorLines().at(-1).good, /cannot close single ports.*one task at a time/);
  } finally { other.kill(); use({ sandbox: real }); rmSync(join(home, 'busy-1.pid'), { force: true }); writeFileSync(MACHINE_FILE, before); }
  assert.equal(platform().sandbox.closes(), Number(spawnSync('/usr/bin/python3', ['-I', join(host.APP, 'tools/confine.py'), '--abi'], { encoding: 'utf8' }).stdout) >= 4);
});
test('a fixed port where a key is shown can be neither reached nor taken by a project', { skip: skip || (platform().sandbox.closes() ? false : 'this kernel closes no port') }, async () => {
  const door = createServer((c) => c.end('IN\n')); await new Promise((r) => door.listen(0, '127.0.0.1', r)); const { port } = door.address(); const before = readFileSync(MACHINE_FILE, 'utf8');
  const reach = `node -e "require('net').connect(${port}, '127.0.0.1').on('error', (e) => console.log(e.code)).on('data', (b) => process.stdout.write(b))"`;
  const bind = `node -e "require('net').createServer().on('error', (e) => { console.log(e.code); }).listen(${port}, '127.0.0.1', () => { console.log('taken'); process.exit(); })"`;
  try {
    assert.equal(await play(reach), 'IN\n'); writeFileSync(MACHINE_FILE, `${before}dashboard: { port: ${port} }\n`);
    assert.equal(await play(reach), 'EACCES\n'); door.close(); assert.equal(await play(bind), 'EACCES\n');
  } finally { door.close(); writeFileSync(MACHINE_FILE, before); }
});
// Last: from here on, this process works beside a task.
test('beside a task, the ports of its acceptance test can be neither taken nor reached', { skip }, async () => {
  const listen = (p) => new Promise((ready) => { const s = createServer((c) => c.end('IN\n')).on('error', () => ready(null)).listen(p, '127.0.0.1', () => ready(s)); });
  // The simulator's: no other test on this system takes them, and another copy of this one may hold the first.
  const kept = [0, 1, 2].map((i) => host.PORTS.simulator + i); let door = null;
  for (const p of kept) door ??= await listen(p);
  assert.ok(door, 'one of these ports is free'); const servers = [door, await listen(0)];
  const [closed, free] = servers.map((s) => s.address().port);
  host.aside();
  const reach = (p) => `node -e "require('net').connect(${p}, '127.0.0.1').on('error', (e) => console.log(e.code)).on('data', (b) => process.stdout.write(b))"`;
  const bind = (p) => `node -e "require('net').createServer().on('error', (e) => { console.log(e.code); }).listen(${p}, '127.0.0.1', () => { console.log('taken'); process.exit(); })"`;
  const at = (script) => host.inSandbox(['/bin/sh', '-c', script], { box: host.CODE_BOX }).then((r) => r.output);
  try {
    assert.equal(await at(reach(closed)), 'EACCES\n'); assert.equal(await at(bind(kept.find((p) => p !== closed))), 'EACCES\n');
    // Protocols that end at a TCP port without being TCP, and a connection that the first bytes open.
    assert.equal(await at(`python3 -I -c '
import socket
for kind in (262, 256):
    for family in (2, 10):
        try: socket.socket(family, 1, kind).connect(("127.0.0.1" if family == 2 else "::ffff:127.0.0.1", ${closed})); print("REACHED", kind)
        except OSError as e: print(e.errno)
for send in (lambda s, to: s.sendto(b"x", 0x20000000, to), lambda s, to: s.sendmsg([b"x"], [], 0x20000000, to)):
    try: send(socket.socket(), ("127.0.0.1", ${closed})); print("REACHED")
    except OSError as e: print(e.errno)
s = socket.create_connection(("127.0.0.1", ${free})); s.recv(9); print("usual ones work")'`), `${'93\n'.repeat(4)}${'95\n'.repeat(2)}usual ones work\n`);
    assert.equal(await at(reach(free)), 'IN\n', 'the model still answers'); assert.equal(await at(bind(0)), 'taken\n');
  } finally { servers.forEach((s) => s.close()); }
});
