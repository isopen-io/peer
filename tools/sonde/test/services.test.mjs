import assert from 'node:assert/strict';
import { rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { main } from '../src/cli.mjs';
import { survey } from '../src/domains.mjs';
import { actionsOf } from '../src/journal.mjs';
import { minute } from '../src/minute.mjs';
import { roomAt, runner } from '../src/run.mjs';
import { apply, contextOf, heldOf, plan, settle, told } from '../src/settings.mjs';
import { world } from './help.mjs';

const go = (doing, unit, more) => ({ verb: 'service', do: doing, unit, ...more });
const why = (r) => r.refused?.join('; ') ?? 'accepted';
const DOING = new Set(['start', 'stop', 'restart', 'enable', 'disable']); const did = (heard) => heard.filter((w) => DOING.has(w[1]));
const listed = (ctx) => Object.fromEntries(survey(ctx, { only: 'services' }).services.map((u) => [u.unit, u]));

test('the units, in the plan\'s shape, and what may be done with each', (t) => {
  const { ctx } = world(t); const all = listed(ctx);
  assert.deepEqual(all['cups.service'], { unit: 'cups.service', description: 'CUPS Scheduler', runs: 'active', starts: 'enabled', leans: null, may: ['stop', 'restart', 'disable'] });
  assert.deepEqual([all['docker.service'].may, all['ModemManager.service'].may, all['backup.service'].runs, all['dbus.service'].leans], [['start', 'enable'], [], 'failed', 'the bus every program speaks through']);
  assert.deepEqual([all['firewalld.service'].may, all['firewalld.service'].leans], [[], 'it is a firewall']); assert.equal(all['getty@.service'], undefined, 'a template is not a service');
  assert.match(survey(ctx).domains.find((d) => d.id === 'services').attention[0].text, /Nightly backup of \/home failed/);
});

test('plan runs nothing that changes; apply gives systemctl these words and no other, and reads back', (t) => {
  const { ctx, heard, journal } = world(t); const p = told(plan(ctx, go('stop', 'cups.service'))); assert.deepEqual(did(heard), []); assert.deepEqual(journal(), []);
  assert.deepEqual(p.command, ['systemctl', '--no-pager', '--no-ask-password', 'stop', '--', 'cups.service']); assert.deepEqual([p.was, p.value, p.undoable, p.holds, p.setting], ['active', 'inactive', true, 60, 'service.cups.service.runs']);
  const r = apply(ctx, go('stop', 'cups.service')); assert.deepEqual(did(heard), [['systemctl', 'stop', '--', 'cups.service']]); assert.equal(r.now, 'inactive'); assert.deepEqual([journal()[0].was, journal()[0].now], ['active', 'inactive']);
});

test('a service waits for an answer, and comes back without one; enabled and disabled too', (t) => {
  const { ctx, clock, heard } = world(t); apply(ctx, go('stop', 'cups.service')); clock.at += 60_000; assert.equal(settle(ctx).now, 'active'); assert.deepEqual(did(heard).at(-1), ['systemctl', 'start', '--', 'cups.service']);
  const r = apply(ctx, go('disable', 'cups.service')); assert.deepEqual([r.was, r.now, r.lasts], ['enabled', 'disabled', 'kept']); assert.ok(heard.some((w) => w[1] === 'is-enabled')); apply(ctx, { verb: 'keep', action: r.action });
  ctx.run(['systemctl', 'enable', '--', 'cups.service']); assert.match(why(apply(ctx, { verb: 'undo', action: r.action })), /is already enabled, as it was before/);
  ctx.run(['systemctl', 'disable', '--', 'cups.service']); assert.equal(apply(ctx, { verb: 'undo', action: r.action }).now, 'enabled');
});

test('a restart, and starting a unit that runs once, cannot be undone: the plan says so', (t) => {
  const { ctx } = world(t); for (const [doing, unit] of [['restart', 'cups.service'], ['start', 'man-db-cache-update.service']]) { const p = told(plan(ctx, go(doing, unit))); assert.deepEqual([p.undoable, p.holds], [false, null], unit); assert.ok(p.undoWhy); }
  const r = apply(ctx, go('restart', 'cups.service')); assert.equal(r.now, 'active'); assert.match(why(plan(ctx, { verb: 'undo' })), /restart cups\.service cannot be undone/); assert.equal(why(plan(ctx, { verb: 'undo', action: r.action })), 'restart cups.service cannot be undone');
});

test('a unit is one systemd has just listed, by its exact name; each kind that never changes is refused, name repeated or not', (t) => {
  const { ctx, heard, journal } = world(t, { units: { '-H.service': ['A name that looks like an option', 'active', 'enabled'], 'alias.service': ['x', 'active', 'enabled', 'simple', 'cups.service'], 'plain.service': ['x', 'activating', 'enabled'], 'linked.service': ['x', 'inactive', 'linked'], 'foo@bar.service': ['x', 'active', 'enabled'], 'systemd-logind.service': ['x', 'active', 'static'], 'ufw.service': ['x', 'active', 'enabled'] } });
  const no = (doing, unit, more) => why(apply(ctx, go(doing, unit, more)));
  for (const unit of ['--force', '-x.service', 'cups', 'CUPS.service', 'cups.service', 'foo@other.service', 'plain.service foo', 'plain.service\n', '../x.service', '', '*.service']) assert.match(no('stop', unit), /lists no service|only a service/, unit);
  for (const unit of ['multi-user.target', 'home.mount', 'dev-sda.swap', 'cups.socket', 'backup.timer', 'user.slice', 'x@.service', 'systemd-logind.service', 'systemd-networkd.service', 'modprobe@fuse.service', 'debug-shell.service', 'emergency.service', 'rescue.service', 'getty@tty1.service', 'serial-getty@ttyS0.service', 'console-getty.service', 'autovt@tty2.service', 'user@1000.service', 'user-runtime-dir@1000.service', 'ufw.service', 'firewalld.service', 'nftables.service', 'iptables.service']) assert.match(no('stop', unit, { knows: unit }), /stays as it is/, unit);
  assert.match(no('stop', undefined), /name a service/); assert.match(no('stop', { a: 1 }), /name a service/); assert.match(no('mask', 'foo@bar.service'), /is not one of start/); assert.match(no('stop', 'alias.service'), /another name for cups\.service/); assert.match(no('stop', 'plain.service'), /"activating" just now/); assert.match(no('enable', 'linked.service'), /is "linked"/); assert.match(no('start', 'foo@bar.service'), /already runs/); assert.match(no('enable', 'foo@bar.service'), /already enabled/);
  assert.deepEqual(did(heard), []); assert.deepEqual(journal(), []);
  assert.equal(no('stop', '-H.service'), 'accepted'); assert.deepEqual(did(heard), [['systemctl', 'stop', '--', '-H.service']], 'what follows -- is a name, whatever it looks like');
});

test('what the machine leans on needs its name said again: the bus, the network, the screen, the shell in use, Sonde itself', (t) => {
  const { ctx, put, root } = world(t); const risky = (unit) => { const r = plan(ctx, go('stop', unit)); return r.risky ? r.confirm : why(r); };
  for (const unit of ['dbus.service', 'NetworkManager.service', 'wpa_supplicant.service', 'gdm.service']) assert.equal(risky(unit), unit);
  assert.match(why(plan(ctx, go('stop', 'dbus.service', { knows: 'cups.service' }))), /you confirmed/); assert.equal(why(plan(ctx, go('stop', 'dbus.service', { knows: 'dbus.service' }))), 'accepted');
  assert.equal(risky('sshd.service'), 'accepted'); put('run/systemd/sessions/7', 'UID=1000\nREMOTE=1\n'); assert.equal(risky('sshd.service'), 'sshd.service'); rmSync(join(root, 'run/systemd/sessions'), { recursive: true }); assert.equal(risky('sshd.service'), 'sshd.service', 'not knowing counts as yes');
  put('proc/self/cgroup', '0::/system.slice/docker.service'); assert.equal(listed(ctx)['docker.service'].leans, 'Sonde itself runs in it');
  rmSync(join(root, 'etc/systemd'), { recursive: true, force: true }); put('etc/systemd/system/x', ''); symlinkSync('/usr/lib/systemd/system/bluetooth.service', join(root, 'etc/systemd/system/display-manager.service')); assert.equal(risky('bluetooth.service'), 'bluetooth.service', 'whatever its name');
});

test('what systemd refuses is said, noted, and not undone', (t) => {
  const { ctx } = world(t); const run = (w) => (w[1] === 'stop' ? { code: 1, out: '', why: 'Access denied' } : ctx.run(w)); assert.equal(why(apply({ ...ctx, run }, go('stop', 'cups.service'))), 'systemd refused: Access denied'); assert.equal(actionsOf(ctx.m)[0].state, 'failed');
  assert.match(why(plan({ ...ctx, run: () => ({ code: null, out: '', why: 'systemctl is not installed here' }) }, go('stop', 'cups.service'))), /systemd does not answer: systemctl is not installed/);
});

test('the one function that runs a command: a full path, a list of words, no shell, an empty environment, 20 seconds; and only on the machine itself', (t) => {
  const calls = []; const spawn = (...a) => { calls.push(a); return { status: 0, stdout: 'ok', stderr: '' }; }; const where = (name) => `/usr/bin/${name}`;
  assert.equal(runner({ spawn, where })(['systemctl', 'stop', '--', 'a.service; reboot']).out, 'ok'); const [file, words, o] = calls[0];
  assert.deepEqual([file, words], ['/usr/bin/systemctl', ['--no-pager', '--no-ask-password', 'stop', '--', 'a.service; reboot']]); assert.deepEqual([o.env, o.shell, o.timeout, o.stdio[0]], [{}, false, 20_000, 'ignore']);
  for (const [given, words2] of [[{ root: '/tmp/copy' }, ['systemctl', 'x']], [{ demo: true }, ['systemctl', 'x']], [{}, ['sh', '-c', 'x']], [{}, ['constructor']], [{}, ['ip', 'a\0b']], [{}, ['ip', 7]]]) assert.equal(runner({ spawn, where, ...given })(words2).code, null);
  assert.equal(calls.length, 1); assert.match(runner({ where, spawn: () => ({ error: Object.assign(new Error('x'), { code: 'ETIMEDOUT' }) }) })(['ip', 'addr']).why, /no answer in 20 seconds/); assert.match(runner({ where: () => undefined, spawn })(['ip']).why, /not installed/);
  // What a tree gets when nothing is given in place: no command, and no disk of this machine passed for its own.
  const { m } = world(t); const own = contextOf(m); assert.equal(own.run(['systemctl', 'list-units']).code, null); assert.equal(own.room('/'), null); assert.equal(contextOf(m, { demo: true }).run(['ip']).code, null); assert.equal(roomAt({ demo: true })('/'), null); assert.deepEqual(survey(own).services, []);
});

test('the command line: services, and service', async () => {
  const run = async (...argv) => { const said = []; const code = await main([...argv, '--demo'], { print: (x) => said.push(x), env: {}, width: 140, ask: async () => true }); return { code, text: said.join('\n') }; };
  assert.match((await run('services')).text, /cups\.service +active +enabled/); assert.ok(JSON.parse((await run('services', '--json')).text).length > 10);
  const would = await run('service', 'stop', 'cups.service'); assert.match(would.text, /Would run: systemctl --no-pager --no-ask-password stop -- cups\.service[\s\S]*Nothing was changed/);
  assert.match((await run('service', 'stop', 'cups.service', '--apply')).text, /Keep it\?[\s\S]*It is inactive now/); assert.match((await run('service', 'restart', 'cups.service')).text, /This cannot be undone: a restart/);
  assert.equal((await run('service', 'stop', 'gdm.service')).code, 1); assert.equal((await run('service', 'stop')).code, 2);
});

test('a unit that stays on once it has run, such as a VPN or a network, is held and comes back like any other', (t) => {
  for (const unit of ['wg-quick@wg0.service', 'networking.service', 'netctl@home.service']) {
    const { ctx, clock } = world(t, { units: { [unit]: ['x', 'active', 'enabled', 'oneshot', unit, true] } }); const r = told(apply(ctx, go('stop', unit, { knows: unit }))); assert.deepEqual([r.undoable, r.holds, r.now], [true, 60, 'inactive'], unit); clock.at += 60_000; assert.equal(settle(ctx).now, 'active', unit);
  }
});

test('what carries the network by whatever name asks for it, and a firewall or what disks stand on is never touched', (t) => {
  const asks = ['netctl@home', 'netctl-auto@wlan0', 'dhcpcd@eth0', 'ifup@eth0', 'wickedd', 'wickedd-nanny', 'NetworkManager-dispatcher', 'mullvad-daemon', 'cloudflared', 'wg-quick@wg0', 'openvpn-client@work', 'networking']; const never = ['firewall', 'SuSEfirewall2', 'SuSEfirewall2_init', 'csf', 'lfd', 'shorewall-lite', 'blk-availability', 'iscsi', 'iscsid', 'open-iscsi', 'zfs-mount', 'zfs-zed', 'lvm2-monitor', 'lvm2-pvscan@8:2', 'multipathd', 'mdmonitor', 'dm-event'];
  const free = ['cups', 'networkd-notify', 'csfoo', 'nginx']; const { ctx, heard } = world(t, { units: Object.fromEntries([...asks, ...never, ...free].map((u) => [`${u}.service`, ['x', 'active', 'enabled']])) });
  for (const u of asks) { const r = plan(ctx, go('stop', `${u}.service`)); assert.deepEqual([r.risky, r.confirm], [true, `${u}.service`], u); }
  for (const u of never) for (const doing of ['stop', 'restart', 'disable']) assert.match(why(plan(ctx, go(doing, `${u}.service`, { knows: `${u}.service` }))), /stays as it is: (it is a firewall|disks stand on it)/, u);
  for (const u of free) assert.equal(why(plan(ctx, go('stop', `${u}.service`))), 'accepted', u); assert.deepEqual(did(heard), []);
});

test('a stop that takes longer than Sonde waits is not a failure: it is held, and comes back once it is over', (t) => {
  const slow = (ctx, pending) => { let on = null; const run = (w) => { if (w[1] === 'stop' && on === null) { on = 'deactivating'; return { code: null, out: '', why: 'systemctl gave no answer in 20 seconds: what was asked may still happen', ...(pending ? { pending } : {}) }; } if (w[1] === 'start') on = undefined; const r = ctx.run(w); return w[1] === 'show' && on ? { ...r, out: r.out.replace(/ActiveState=\w+/, `ActiveState=${on}`) } : r; }; return { ctx: { ...ctx, run }, ends: (x) => { on = x; } }; };
  for (const pending of [true, false]) {
    const w = world(t); const { ctx, ends } = slow(w.ctx, pending); const r = told(apply(ctx, go('stop', 'cups.service'))); assert.deepEqual([r.refused, r.state, r.now, r.undoable, r.held.action], [undefined, 'unknown', 'deactivating', true, r.action]); assert.match(r.why, /may still happen/);
    assert.equal(actionsOf(ctx.m)[0].state, 'unknown'); assert.match(survey(ctx, { only: 'history' }).domains[0].attention[0].text, /did not see the end of a change: stop cups/);
    w.clock.at += 60_000; const early = settle(ctx); assert.deepEqual([early.later, heldOf(ctx).action], [true, r.action], 'still stopping: it goes on waiting'); ends('inactive'); assert.equal(settle(ctx).now, 'active'); assert.equal(heldOf(ctx), null);
  }
  // Nothing seemed to happen in time: the way back is asked all the same, as it may still be on its way.
  const w = world(t); const { ctx, ends } = slow(w.ctx, true); apply(ctx, go('stop', 'cups.service')); ends('active'); w.heard.length = 0; w.clock.at += 60_000; assert.equal(settle(ctx).now, 'active');
  // What a person does in the meantime is a refusal, never a lost hold.
  const x = slow(world(t).ctx, true); apply(x.ctx, go('stop', 'cups.service')); assert.match(why(apply(x.ctx, { verb: 'undo' })), /still stopping: try again/); assert.notEqual(heldOf(x.ctx), null);
});

// Nobody answered, and systemd fails one look, or shows the unit on its way, from the 59th second on.
const heldThrough = async (t, { ask, bad, seconds = 1, units }) => {
  const w = world(t, { units }); let left = 0; const run = (words) => { const r = w.ctx.run(words); return left > 0 ? bad(words, r) ?? r : r; }; const ctx = { ...w.ctx, run };
  const r = apply(ctx, ask); assert.equal(why(r), 'accepted'); assert.notEqual(r.held, null); let n = 0;
  const end = await minute(ctx, r.action, { sleep: async (ms) => { w.clock.at += ms; n += 1; left = n >= 59 && n < 60 + seconds ? 1 : 0; }, looks: 300 });
  return { end, n, runs: listed(w.ctx)[ask.unit].runs, starts: listed(w.ctx)[ask.unit].starts };
};
const silent = (word, answer = { code: null, out: '', why: 'systemctl gave no answer in 20 seconds: what was asked may still happen', pending: true }) => (w) => (w[1] === word ? answer : null);

test('a look at systemd that fails at second 60 does not cancel the way back: the next one brings it back', async (t) => {
  const stop = go('stop', 'sshd.service', { knows: 'sshd.service' }); const busy = { code: 1, out: '', why: 'Failed to connect to bus: Connection refused' };
  for (const [word, answer] of [['list-units'], ['list-units', busy], ['show'], ['show', busy], ['show', { code: 0, out: '', why: null }]]) assert.deepEqual(await heldThrough(t, { ask: stop, bad: silent(word, answer), seconds: 3 }), { end: 'put back', n: 63, runs: 'active', starts: 'enabled' }, word);
  assert.deepEqual((await heldThrough(t, { ask: go('disable', 'cups.service'), bad: silent('is-enabled') })).starts, 'enabled');
  // A unit that is stopped may only be in the second list: without that one, it is not said to be gone.
  const onlyFiles = (w, r) => (w[1] === 'list-unit-files' ? busy : w[1] === 'list-units' ? { ...r, out: r.out.split('\n').filter((l) => !l.startsWith('sshd')).join('\n') } : null);
  assert.deepEqual((await heldThrough(t, { ask: stop, bad: onlyFiles })).runs, 'active');
});

test('a unit on its way to another state at second 60 is waited for; one that settled elsewhere was changed by someone', async (t) => {
  const as = (state) => (w, r) => (w[1] === 'show' ? { ...r, out: r.out.replace(/ActiveState=\w+/, `ActiveState=${state}`) } : null);
  for (const state of ['activating', 'deactivating', 'reloading', 'refreshing', 'maintenance']) assert.deepEqual(await heldThrough(t, { ask: go('start', 'docker.service'), bad: as(state), seconds: 20 }), { end: 'put back', n: 80, runs: 'inactive', starts: 'disabled' }, state);
  assert.equal((await heldThrough(t, { ask: go('start', 'docker.service'), bad: as('failed') })).end, 'not put back');
  const w = world(t); const r = apply(w.ctx, go('start', 'docker.service')); w.clock.at += 60_000; const ctx = { ...w.ctx, run: (x) => { const y = w.ctx.run(x); return as('activating')(x, y) ?? y; } };
  assert.deepEqual([settle(ctx).later, heldOf(ctx).action], [true, r.action]); assert.match(why(apply(ctx, { verb: 'undo', action: r.action })), /is "activating" just now: try again/);
});

test('a copy of a machine has no systemd to wait for: a change that waits there ends', (t) => {
  const w = world(t); apply(w.ctx, go('stop', 'cups.service')); w.clock.at += 60_000; const ctx = { ...w.ctx, run: runner({ root: w.base }) };
  const r = settle(ctx); assert.deepEqual([r.later, heldOf(ctx)], [undefined, null]); assert.match(why(r), /commands run on the machine itself only/);
});

test('a change whose end systemd does not tell is unknown, never a state that nobody left', (t) => {
  for (const [ask, word, back] of [[go('stop', 'cups.service'), 'show', 'active'], [go('disable', 'cups.service'), 'is-enabled', 'enabled']]) {
    const w = world(t); let done = false; const run = (x) => { if (DOING.has(x[1])) done = true; return (done && silent(word)(x)) || w.ctx.run(x); };
    const r = apply({ ...w.ctx, run }, ask); assert.deepEqual([r.refused, r.state, actionsOf(w.m)[0].state], [undefined, 'unknown', 'unknown']); assert.notEqual(r.held, null); w.clock.at += 60_000; assert.equal(settle(w.ctx).now, back);
  }
});

const known = (kind) => ({ units: { 'thing.service': ['x', 'active', 'enabled', 'simple', 'thing.service', false, kind] } });
test('what systemd says a unit is there for decides, whatever its name: disks, a firewall, the network', (t) => {
  const thing = (kind, more) => { const { ctx } = world(t, known(kind)); const r = plan(ctx, go('stop', 'thing.service', more)); return [why(r), listed(ctx)['thing.service'], r.confirm]; };
  for (const kind of [{ Before: 'shutdown.target local-fs-pre.target' }, { Before: 'cryptsetup.target' }, { RequiredBy: 'srv-data.mount' }, { WantedBy: 'dev-sdb1.swap' }, { BoundBy: 'home.mount' }, { RequiredBy: 'local-fs.target' }]) { const [no, row] = thing(kind, { knows: 'thing.service' }); assert.match(no, /stays as it is: disks stand on it/, JSON.stringify(kind)); assert.deepEqual([row.may, row.leans], [[], 'disks stand on it, and Sonde never touches a mount']); }
  assert.match(thing({ Before: 'network-pre.target shutdown.target' }, { knows: 'thing.service' })[0], /stays as it is: it comes before any network, as a firewall does/);
  for (const [kind, words] of [[{ Before: 'network.target' }, /the network/], [{ WantedBy: 'network-online.target' }, /the network/], [{ Before: 'remote-fs-pre.target' }, /disks of another machine/]]) { const [no, row, confirm] = thing(kind); assert.match(no, words); assert.equal(confirm, 'thing.service'); assert.match(row.leans, words); assert.deepEqual(row.may, ['stop', 'restart', 'disable']); assert.equal(thing(kind, { knows: 'thing.service' })[0], 'accepted'); }
  // What nearly every service says is not a reason.
  assert.deepEqual(thing({ Before: 'shutdown.target multi-user.target', WantedBy: 'multi-user.target', After: 'local-fs-pre.target network-pre.target network.target remote-fs.target' }).slice(0, 1), ['accepted']);
});

test('what says no kind of its own is known by its name', (t) => {
  const never = ['multipath-tools', 'stratisd', 'stratisd-min-postinitrd', 'drbd', 'drbd@data', 'nbd-client', 'nbd@nbd0', 'nvmf-autoconnect', 'nvmf-connect@x', 'rbdmap', 'dmraid-activation', 'bcache', 'foomuuri']; const asks = ['openvswitch-switch', 'openvswitch', 'ovs-vswitchd', 'ovsdb-server', 'ovn-controller', 'hostapd', 'teamd@team0']; const free = ['drbdlike', 'nbdkit', 'stratum', 'ovseer'];
  const { ctx } = world(t, { units: Object.fromEntries([...never, ...asks, ...free].map((u) => [`${u}.service`, ['x', 'active', 'enabled']])) }); const no = (u, more) => plan(ctx, go('stop', `${u}.service`, more));
  for (const u of never) assert.match(why(no(u, { knows: `${u}.service` })), /stays as it is: (disks stand on it|it is a firewall)/, u); for (const u of asks) assert.equal(no(u).confirm, `${u}.service`, u); for (const u of free) assert.equal(why(no(u)), 'accepted', u);
});

test('the way back of a change that waits is not lost to what systemd says of the unit since', (t) => {
  const units = known({}).units; const { ctx, clock } = world(t, { units }); apply(ctx, go('stop', 'thing.service')); clock.at += 60_000;
  const run = (w) => { const r = ctx.run(w); return w[1] === 'show' ? { ...r, out: `${r.out}\nRequiredBy=home.mount` } : r; }; assert.equal(settle({ ...ctx, run }).now, 'active');
});

test('without what systemd says of each unit, the list still tells what the names tell', (t) => {
  const { ctx } = world(t); const all = listed({ ...ctx, run: (w) => silent('show')(w) ?? ctx.run(w) }); assert.equal(all['dbus.service'].leans, 'the bus every program speaks through'); assert.deepEqual(all['cups.service'].may, ['stop', 'restart', 'disable']);
  assert.match(why(plan({ ...ctx, run: (w) => silent('show')(w) ?? ctx.run(w) }, go('stop', 'cups.service'))), /systemd does not answer/);
});
