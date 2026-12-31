import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { survey } from '../src/domains.mjs';
import { actionsOf } from '../src/journal.mjs';
import { attentionText, scanText } from '../src/print.mjs';
import { apply, plan, settle, told } from '../src/settings.mjs';
import { stateOf } from '../src/state.mjs';
import * as ALL from '../src/windows/asks.mjs';
import { PROGRAMS } from '../src/windows/system.mjs';
import { answers, nameOf, play } from './machines/play.mjs';

const facts = (state, id) => Object.fromEntries(state.domains.find((d) => d.id === id).groups.flatMap((g) => g.facts).map((f) => [f.id, f]));

test('a real Windows answered every question, and Sonde shows that machine', async (t) => {
  assert.deepEqual(ALL.ASKS.map((a) => nameOf(a.words)).filter((w) => !answers('windows-server.txt').has(w)), []);
  const { ctx, m } = await play(t, 'windows-server.txt'); const s = stateOf(ctx); const { machine: x } = s;
  assert.deepEqual([x.name, x.kernel, x.model, x.processor, x.cores], ['studio-pc', 'Server 2025 Datacenter 24H2 (26100.34034)', 'Microsoft Corporation Virtual Machine', 'AMD EPYC 9V74 80-Core Processor', 4]);
  assert.deepEqual([s.demo, s.system.system, m.boot()], [false, 'Windows', 'windows-13']); assert.deepEqual(s.disks.map((d) => [d.id, d.bytes, d.road]), [['Disk 0', 161_061_273_600, 'NVMe'], ['Disk 1', 236_223_201_280, 'NVMe']]);
  assert.deepEqual(s.networks.map((n) => [n.id, n.state, n.received > 0]), [['Ethernet 3', 'up', true], ['Ethernet 4', 'up', true], ['vEthernet (nat)', 'up', false]]);
  assert.equal(new Set(s.devices.map((d) => `${d.bus} ${d.id}`)).size, s.devices.length); assert.ok(!s.devices.some((d) => d.id.startsWith('HTREE'))); assert.ok(s.drivers.some((d) => d.name.toLowerCase() === 'stornvme' && d.holds.length > 0));
  assert.match(facts(s, 'network').route.value, /^10\.1\.0\.1 through Ethernet 3$/); assert.equal(facts(s, 'storage')['mount.C:'].kind, 'bar'); assert.equal(facts(s, 'identity').antivirus.value, 'off');
  const text = [scanText(s, 160), ...attentionText(s.domains, 160)].join('\n'); assert.match(text, /Windows Server 2025/); assert.doesNotMatch(text, /Linux|undefined|null|NaN/); assert.doesNotMatch(JSON.stringify(s), /undefined|NaN/);
});

test('a laptop in French: its battery, its heat, its disk, and what wants a look', async (t) => {
  const { ctx } = await play(t, 'windows-laptop.txt'); const s = stateOf(ctx); const wants = s.domains[0].attention.map((a) => a.text);
  assert.deepEqual([s.machine.name, s.machine.kernel, s.machine.model], ['PORTABLE-SALLE', '11 Professionnel 25H2 (26200.7462)', 'LENOVO 21HMCTO1WW']);
  // What is not plugged in now is not shown, and what does not work says why.
  assert.deepEqual(s.devices.map((d) => [d.bus, d.kind, d.name, d.numbers]), [['pci', 'display', 'Intel(R) Iris(R) Xe Graphics', '8086:a7a0'], ['pci', 'network', 'Intel(R) Wi-Fi 6E AX211 160MHz', '8086:51f1'], ['input', 'input', 'Souris HID', '046d:c52b'], ['usb', 'hub', 'Périphérique de stockage de masse USB', '04e8:4001'], ['bluetooth', 'network', 'Casque de la salle', null], ['usb', 'security', "Lecteur d'empreintes", '27c6:6594'], ['board', 'other', 'Périphérique inconnu', null], ['inside', 'audio', 'Micro', '10ec:0287']]);
  assert.deepEqual(s.findings.map((f) => [f.about, f.level, f.says]), [["Lecteur d'empreintes", 'warning', 'Windows says that it reported a problem and was stopped (code 43)'], ['Périphérique inconnu', 'warning', 'Windows says that its driver is not installed (code 28)'], ['Micro', 'note', 'Windows says that someone switched it off (code 22)']]);
  assert.equal(s.devices[0].about, '32.0.101.6129 of Intel Corporation'); assert.deepEqual(s.drivers.map((d) => [d.name, d.holds]), [['igfxn', ['Intel(R) Iris(R) Xe Graphics']], ['mouhid', ['Souris HID']]]);
  assert.deepEqual(s.temperatures.map((x) => [x.name, Math.round(x.now)]), [['THM0', 52]]); const power = facts(s, 'power'); assert.deepEqual([power['battery.battery1'].value, power['battery.battery1'].state, power['battery.battery1.health']], [9, 'bad', undefined]);
  assert.deepEqual(s.networks.map((n) => [n.id, n.state, n.wireless ?? null, n.received, n.errors]), [['Wi-Fi', 'up', true, 9_123_456_789, 312], ['Connexion réseau Bluetooth', 'down', false, null, 0]]);
  assert.deepEqual([facts(s, 'network').route.value, facts(s, 'network').servers.value, facts(s, 'network')['interface.12.addresses'].value], ['192.168.1.1 through Wi-Fi', ['192.168.1.1'], ['fe80::1:2:3:4/64', '192.168.1.30/24']]);
  assert.deepEqual(s.services.map((u) => [u.unit, u.runs, u.starts]), [['Dnscache', 'active', 'enabled'], ['edgeupdate', 'inactive', 'enabled'], ['RemoteRegistry', 'inactive', 'masked'], ['Spooler', 'failed', 'enabled'], ['wuauserv', 'inactive', 'static']]);
  assert.deepEqual(Object.entries(facts(s, 'storage')).filter(([, f]) => f.kind === 'bar').map(([, f]) => [f.name, f.value, f.state]), [['Windows (C:)', 96, 'bad'], ['T7 (E:)', 10, 'good'], ['WINRE_DRV', 96, null]]);
  const safety = facts(s, 'identity'); assert.deepEqual([safety.antivirus.value, safety['firewall.Public'].value, safety.secure_boot.value, safety['bitlocker.C:']], ['on', 'off', 'off', undefined]);
  for (const form of [/is at 9 %: plug the machine in/, /Disk 0 \(SAMSUNG.*Windows warns about it/, /Windows \(C:\) is 96 % full/, /Spouleur d'impression should run and stopped with the error 1067/, /Wi-Fi counted 312 errors/, /firewall is off for these networks: public/, /Secure Boot is off/]) assert.ok(wants.some((w) => form.test(w)), `${form}: ${wants.join(' | ')}`);
});

test('the settings are read by their numbers, whatever the language of Windows', async (t) => {
  const { ctx } = await play(t, 'windows-laptop.txt'); const { settings } = survey(ctx);
  assert.deepEqual(Object.fromEntries(Object.values(settings).map((x) => [x.id, x.value])), { 'power.plan': 'balanced', 'power.screen.ac': 10, 'power.screen.dc': 5, 'power.sleep.ac': 30, 'power.sleep.dc': 15, 'power.hibernate.ac': 0, 'power.hibernate.dc': 180, 'network.mtu.12': 1500, 'network.mtu.7': 1500 });
  assert.deepEqual([settings['power.sleep.ac'].lasts, settings['network.mtu.12'].lasts], ['kept', 'until restart']);
});

const SOURCE = { ac: 'alternatif', dc: 'continu' }; const GUID = { monitor: '3c0bc021', standby: '29f6c1db', hibernate: '9d7815a6' }; const GROUP = { monitor: 'SUB_VIDEO', standby: 'SUB_SLEEP', hibernate: 'SUB_SLEEP' };
const does = {
  powercfg: ([, verb, name, value], said) => {
    if (verb === '/setactive') { said.set('powercfg /list', said.get('powercfg /list').replace(/ \*$/m, '').replace(new RegExp(`(${name}.*)$`, 'm'), '$1 *')); return null; }
    const [which, , source] = name.split('-'); const k = `powercfg /query SCHEME_CURRENT ${GROUP[which]}`; if (verb !== '/change') return 'unknown word';
    said.set(k, said.get(k).replace(new RegExp(`(${GUID[which]}[^]*?${SOURCE[source]} : 0x)[0-9a-f]{8}`), (_, before) => `${before}${(Number(value) * 60).toString(16).padStart(8, '0')}`)); return null;
  },
  netsh: ([, , , , , index, value], said) => { const k = 'netsh interface ipv4 show interfaces'; said.set(k, said.get(k).replace(new RegExp(`^( *${index} +\\d+ +)\\d+`, 'm'), `$1${value.split('=')[1]}`)); },
};
const asAdministrator = (said) => said.set('SYSTEM', said.get('SYSTEM').replace('"admin":false', '"admin":true'));

test('a change runs one program of Windows, is noted, read back, and undone by the same way', async (t) => {
  const { ctx, m, heard } = await play(t, 'windows-laptop.txt', { does, change: asAdministrator }); const asked = { verb: 'set', setting: 'power.screen.dc', value: 7 };
  const p = told(plan(ctx, asked)); assert.deepEqual([p.command, p.writes, p.was, p.value, p.needs, p.lasts], [['powercfg', '/change', 'monitor-timeout-dc', '7'], [], 5, 7, null, 'kept']); assert.deepEqual(heard, []);
  assert.deepEqual([apply(ctx, asked).now, survey(ctx).settings['power.screen.ac'].value, apply(ctx, { verb: 'undo' }).now], [7, 10, 5]); assert.deepEqual(actionsOf(m).map((a) => a.setting), ['power.screen.dc', 'power.screen.dc']);
  assert.equal(apply(ctx, { verb: 'set', setting: 'power.plan', value: '12345678-1111-2222-3333-444455556666' }).now, '12345678-1111-2222-3333-444455556666'); assert.equal(apply(ctx, { verb: 'undo' }).now, 'balanced');
  assert.match(plan(ctx, { verb: 'set', setting: 'power.plan', value: 'ultimate & calc' }).refused[0], /balanced/); assert.match(m.journal, /^Program Files\/Sonde\//);
});

test('without an administrator nothing is changed, and the plan says so', async (t) => {
  const { ctx, heard, root } = await play(t, 'windows-laptop.txt', { does }); const asked = { verb: 'set', setting: 'power.screen.ac', value: 7 };
  assert.equal(told(plan(ctx, asked)).needs, 'root');
  // Its journal lies where only an administrator writes, and what cannot be noted is not done.
  writeFileSync(join(root, 'Program Files'), ''); const r = apply(ctx, asked); assert.match(r.refused[0], /cannot be noted, so nothing is done/); assert.deepEqual(heard, []);
});

test('the way to the network asks for its name, waits for an answer, and comes back without one', async (t) => {
  const { ctx, clock, heard, guarded } = await play(t, 'windows-laptop.txt', { does, change: asAdministrator }); const asked = { verb: 'set', setting: 'network.mtu.12', value: 1400 };
  assert.deepEqual([plan(ctx, asked).risky, plan(ctx, asked).confirm], [true, '12']); const r = apply(ctx, { ...asked, knows: '12' }); assert.deepEqual([r.now, Boolean(r.held), guarded.length], [1400, true, 1]);
  clock.at += 61_000; assert.equal(settle(ctx).now, 1500); assert.deepEqual(heard, ['netsh interface ipv4 set subinterface 12 mtu=1400 store=active', 'netsh interface ipv4 set subinterface 12 mtu=1500 store=active']);
});

test('a question Windows does not answer is said, and is never "none"', async (t) => {
  const { ctx } = await play(t, 'windows-laptop.txt', { change: (said) => said.clear() }); const s = stateOf(ctx);
  assert.deepEqual([s.devices, s.services, s.disks, Object.keys(s.settings)], [[], [], [], []]); assert.doesNotMatch(JSON.stringify(s), /undefined|NaN/); assert.equal(facts(s, 'network').route, undefined); assert.equal(facts(s, 'identity').antivirus, undefined); assert.equal(s.machine.memory.total > 0, true);
});

test('Windows is asked with its own programs only, by their whole path, and without the surroundings of the person', () => {
  assert.deepEqual(Object.keys(PROGRAMS.first), ['powershell', 'powercfg', 'netsh', 'reg']); assert.deepEqual(Object.keys(PROGRAMS.env).filter((k) => !['SystemRoot', 'windir', 'SystemDrive', 'ProgramFiles', 'TEMP', 'TMP'].includes(k)), []);
  for (const { words } of ALL.ASKS.filter((a) => a.words[0] === 'powershell')) {
    const text = Buffer.from(words[2], 'base64').toString('utf16le');
    // A question reads: no word of it sets, starts or removes anything, and no short name of PowerShell hides one of ours.
    assert.doesNotMatch(text, /\b(Set|New|Remove|Start|Stop|Invoke|Enable|Disable)-(?!Object Text\.UTF8Encoding)/i); assert.match(text, /PSModuleAutoLoadingPreference='None'/); assert.deepEqual([...text.matchAll(/^function ([^(]+)\(/gm)].map(([, name]) => /^[A-Z][a-z]+-[A-Z][a-z]+$/.test(name)), [true, true, true]);
    assert.ok(words[2].length < 30_000);
  }
});
