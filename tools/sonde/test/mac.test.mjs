import assert from 'node:assert/strict';
import { test } from 'node:test';
import { survey } from '../src/domains.mjs';
import { actionsOf } from '../src/journal.mjs';
import { ASKS, countsIn, heatIn, linksIn, powerIn, servicesIn } from '../src/mac/asks.mjs';
import { attentionText, scanText } from '../src/print.mjs';
import { apply, plan, settle, told } from '../src/settings.mjs';
import { stateOf } from '../src/state.mjs';
import { answers, play } from './machines/play.mjs';

const facts = (state, id) => Object.fromEntries(state.domains.find((d) => d.id === id).groups.flatMap((g) => g.facts).map((f) => [f.id, f]));

test('a real Mac answered every question, and Sonde shows that machine', async (t) => {
  assert.deepEqual(ASKS.map((a) => a.words.join(' ')).filter((w) => !answers('mac-intel.txt').has(w)), []);
  const { ctx } = await play(t, 'mac-intel.txt'); const s = stateOf(ctx); const { machine: x } = s;
  assert.deepEqual([x.name, x.kernel, x.model, x.processor, x.cores, x.memory.total], ['studio-mac', '15.8.3 (24H241)', 'Mac mini (Macmini6,2)', 'Intel(R) Core(TM) i7-8700B CPU @ 3.20GHz', 4, 15_032_385_536]);
  assert.ok(x.memory.free > 0 && x.memory.free < x.memory.total); assert.deepEqual([s.demo, s.system.system, s.domains.map((d) => d.id).join()], [false, 'macOS', 'overview,explore,devices,kernel,power,storage,network,services,identity,history']);
  assert.deepEqual(s.disks.map((d) => [d.id, d.name, d.bytes, d.road]), [['disk0', 'VEERTU ANKA', 348_966_092_800, 'SATA']]); assert.deepEqual(s.networks.map((n) => [n.id, n.about, n.state]), [['en0', 'Ethernet', 'up']]);
  assert.deepEqual(s.devices.filter((d) => d.bus === 'usb').map((d) => [d.name, d.numbers]).at(-1), ['vCommunicator', '1d9e:0003']); assert.equal(new Set(s.devices.map((d) => `${d.bus} ${d.id}`)).size, s.devices.length);
  assert.ok(s.services.some((u) => u.unit === 'com.apple.runningboardd' && u.runs === 'active')); assert.ok(!s.services.some((u) => u.unit === 'not.a.service'));
  const safety = facts(s, 'identity'); assert.deepEqual([safety.sip.value, safety.filevault.value, safety.gatekeeper.value], ['off', 'off', 'on']);
  const text = [scanText(s, 160), ...attentionText(s.domains, 160)].join('\n'); assert.match(text, /macOS 15\.8\.3/); assert.doesNotMatch(text, /Linux|undefined|null|NaN/); assert.doesNotMatch(JSON.stringify(s), /undefined|NaN|spdisplays_|sppci_/);
});

test('a laptop: its battery, its heat, what is plugged in, and what wants a look', async (t) => {
  const { ctx } = await play(t, 'mac-laptop.txt', { room: (place) => (place === '/' ? { total: 1000, free: 50, used: 950 } : { total: 1000, free: 900, used: 100 }) }); const s = stateOf(ctx); const wants = s.domains[0].attention.map((a) => a.text);
  assert.deepEqual([s.machine.name, s.machine.model, s.machine.processor, s.machine.kernel], ['Le Mac de la salle', 'MacBook Pro (Mac15,6)', 'Apple M3 Pro', '26.1 (25B78)']);
  // What is wired, what programs hold and what is compressed: not the files macOS only keeps at hand.
  assert.equal(s.machine.memory.total - s.machine.memory.free, (479_532 - 4120 + 171_044 + 260_100) * 16_384);
  assert.deepEqual(s.devices.map((d) => `${d.bus}: ${d.name}`), ['display: Apple M3 Pro', 'display: Color LCD', 'display: DELL U2723QE', 'usb: USB3.1 Hub', 'usb: USB Receiver', 'usb: Portable SSD T7', 'thunderbolt: TS4', 'bluetooth: MX Master 3', 'bluetooth: AirPods Pro', 'sound: MacBook Pro Microphone', 'sound: MacBook Pro Speakers', 'camera: FaceTime HD Camera', 'disk: APPLE SSD AP0512Z', 'disk: Portable SSD T7']);
  assert.deepEqual(s.devices.filter((d) => /T7|AirPods|Receiver/.test(d.name)).map((d) => [d.kind, d.maker, d.numbers, d.about]), [['other', 'Logitech', '046d:c52b', 'full speed'], ['storage', 'Samsung', '04e8:4001', 'super speed plus'], ['audio', null, '004c:2014', 'battery at 85%'], ['storage', null, null, 'USB']]);
  // The disk that is plugged in is a disk as well, and says no health.
  assert.deepEqual(s.disks.map((d) => [d.id, d.name, d.bytes, d.road, d.health]), [['disk0', 'APPLE SSD AP0512Z', 500_277_792_768, 'NVMe', 'Verified'], ['disk4', 'Portable SSD T7', 1_000_204_886_016, 'USB', null]]);
  const power = facts(s, 'power'); assert.deepEqual([power['battery.InternalBattery-0'].value, power['battery.InternalBattery-0'].state, power['battery.InternalBattery-0.health'].value, power.speed.value, power.mains.value], [12, 'bad', 78, 'held at 72 %', 'battery']);
  // The network of another machine is not asked how full it is, nor is an image that is full by nature.
  assert.deepEqual(Object.keys(facts(s, 'storage')).filter((k) => k.startsWith('mount.')), ['mount./', 'mount./Volumes/T7', 'mount./Volumes/Installer']); assert.deepEqual([facts(s, 'storage')['mount./Volumes/Installer'].kind, facts(s, 'storage')['mount./Volumes/Installer'].detail], ['text', '/Volumes/Installer, read-only, a disk image']);
  assert.deepEqual(s.networks.map((n) => [n.id, n.about, n.state, n.errors]), [['en0', 'Wi-Fi', 'up', 140], ['utun4', 'Tunnel', 'up', 0], ['bridge0', 'Thunderbolt Bridge', 'down', 0], ['en7', 'USB 10/100/1000 LAN', 'down', 0]]);
  assert.deepEqual(facts(s, 'network').servers.value, ['192.168.1.1', 'fe80::1%en0']); assert.deepEqual(facts(s, 'network')['interface.utun4.addresses'].value, ['100.64.0.7/32']);
  assert.deepEqual(s.services.map((u) => [u.unit, u.runs, u.starts]), [['com.apple.WindowServer', 'active', 'static'], ['com.apple.odd', 'inactive', 'static'], ['com.apple.pending', 'inactive', 'static'], ['com.example.agent', 'active', 'static'], ['com.example.asked', 'inactive', 'masked'], ['com.example.server', 'active', 'static'], ['com.example.updater', 'failed', 'static']]);
  for (const form of [/Battery is at 12 %/, /macOS says "Service"/, /holds the processor at 72 %/, /Memory runs short/, /not from Apple are loaded: com\.example\.driver\.Audio/, /Macintosh HD is 95 % full/, /com\.example\.updater ended with the error 1/, /en0 counted 140 errors/]) assert.ok(wants.some((w) => form.test(w)), `${form}: ${wants.join(' | ')}`);
});

test('a setting of the battery is not the one of the mains, and what macOS keeps by itself is said to be kept', async (t) => {
  const { ctx } = await play(t, 'mac-laptop.txt'); const { settings } = survey(ctx);
  assert.deepEqual(['displaysleep.ac', 'displaysleep.battery', 'lowpowermode.ac', 'lowpowermode.battery', 'womp.battery'].map((k) => settings[`power.${k}`].value), [10, 2, false, true, false]);
  assert.deepEqual([settings['power.sleep.ac'].lasts, settings['kernel.files'].lasts, settings['power.sleep.ac'].keepable, settings['network.radio.en0'].value, settings['network.mtu.en0'].value, settings['identity.firewall'].value], ['kept', 'until restart', false, true, 1500, true]);
  assert.equal(settings['network.mtu.utun4'], undefined); assert.equal(settings['kernel.files'].values.min, 21_504);
});

// pmset, ifconfig, sysctl and the others, on the answers of the file.
const does = {
  pmset: ([, flag, key, value], said) => { const [title, k] = [{ '-c': 'AC Power', '-b': 'Battery Power' }[flag], 'pmset -g custom']; said.set(k, said.get(k).replace(new RegExp(`(${title}:[^]*? ${key}\\s+)\\S+`), (_, before) => `${before}${value}`)); },
  ifconfig: ([, link, , value], said) => { said.set('ifconfig -a', said.get('ifconfig -a').replace(new RegExp(`(${link}: .*mtu )\\d+`), `$1${value}`)); },
  sysctl: ([, x], said) => { const [key, value] = x.split('='); if (Number(value) === 128_000) return 'sysctl: Operation not permitted'; said.set('sysctl -a', said.get('sysctl -a').replace(new RegExp(`(${key}: )\\d+`), `$1${value}`)); return null; },
  socketfilterfw: ([, , value], said) => { said.set('socketfilterfw --getglobalstate', value === 'on' ? 'Firewall is enabled. (State = 1)\n' : 'Firewall is disabled. (State = 0)\n'); },
  networksetup: ([, , link, value], said) => { said.set(`networksetup -getairportpower ${link}`, `Wi-Fi Power (${link}): ${value === 'on' ? 'On' : 'Off'}\n`); },
};

test('a change runs one program of macOS, is noted, read back, and undone by the same way', async (t) => {
  const { ctx, m, heard } = await play(t, 'mac-laptop.txt', { does }); const asked = { verb: 'set', setting: 'power.displaysleep.ac', value: 25 };
  const p = told(plan(ctx, asked)); assert.deepEqual([p.command, p.writes, p.was, p.value, p.lasts, p.holds, p.undoable], [['pmset', '-c', 'displaysleep', '25'], [], 10, 25, 'kept', null, true]); assert.equal(p.needs, process.getuid?.() === 0 ? null : 'root'); assert.deepEqual(heard, []);
  assert.deepEqual([plan(ctx, { ...asked, value: 999 }).refused, plan(ctx, { ...asked, value: '1; reboot' }).refused?.length], [['"999" is not a whole number from 0 to 180'], 1]);
  const r = apply(ctx, asked); assert.deepEqual([r.now, r.refused, heard], [25, undefined, ['pmset -c displaysleep 25']]); assert.equal(survey(ctx).settings['power.displaysleep.battery'].value, 2);
  assert.deepEqual(actionsOf(m).map((a) => [a.setting, a.was, a.now, a.state]), [['power.displaysleep.ac', 10, 25, 'done']]);
  const u = apply(ctx, { verb: 'undo' }); assert.deepEqual([u.now, heard.at(-1)], [10, 'pmset -c displaysleep 10']); assert.match(m.journal, /^Library\/Application Support\/Sonde\//);
});

test('what macOS refuses is said, noted, and changes nothing', async (t) => {
  const { ctx, m } = await play(t, 'mac-laptop.txt', { does }); const r = apply(ctx, { verb: 'set', setting: 'kernel.waiting', value: 256 }); assert.equal(r.now, 256);
  const no = apply(ctx, { verb: 'set', setting: 'kernel.files', value: 128_000 }); assert.deepEqual(no.refused, ['macOS refused: sysctl: Operation not permitted']); assert.equal(actionsOf(m).at(-1).state, 'failed');
  assert.match(plan(ctx, { verb: 'set', setting: 'kernel.waiting', value: 512, keep: true }).refused[0], /cannot be kept after a restart: macOS reads no file/);
});

test('the way to the network asks for its name, waits for an answer, and comes back without one', async (t) => {
  const { ctx, clock, heard, guarded, root } = await play(t, 'mac-laptop.txt', { does }); const asked = { verb: 'set', setting: 'network.mtu.en0', value: 1400 };
  assert.deepEqual([plan(ctx, asked).risky, plan(ctx, asked).confirm], [true, 'en0']); const r = apply(ctx, { ...asked, knows: 'en0' }); assert.equal(r.now, 1400); assert.ok(r.held); assert.equal(guarded.length, 1); assert.deepEqual([guarded[0].journal, guarded[0].root === root || guarded[0].root.endsWith(root)], ['Library/Application Support/Sonde/actions.jsonl', true]);
  clock.at += 61_000; const back = settle(ctx); assert.deepEqual([back.now, heard], [1500, ['ifconfig en0 mtu 1400', 'ifconfig en0 mtu 1500']]);
  // The radio that carries the way outside is never switched off; another one waits for its answer.
  assert.match(plan(ctx, { verb: 'set', setting: 'network.radio.en0', value: false }).refused[0], /carries the way to the network/);
});

test('switching the firewall off asks for its name, on does not', async (t) => {
  const { ctx, heard } = await play(t, 'mac-laptop.txt', { does }); const off = { verb: 'set', setting: 'identity.firewall', value: false };
  assert.deepEqual([plan(ctx, off).risky, plan(ctx, off).confirm], [true, 'identity.firewall']); assert.match(plan(ctx, off).refused[0], /other machines may reach/);
  assert.equal(apply(ctx, { ...off, knows: 'identity.firewall' }).now, false); assert.equal(apply(ctx, { ...off, value: true }).now, true); assert.deepEqual(heard, ['socketfilterfw --setglobalstate off', 'socketfilterfw --setglobalstate on']);
});

test('a Mac that answers nothing at all is still shown, without a word that is not true', async (t) => {
  const { ctx } = await play(t, 'mac-laptop.txt', { change: (said) => said.clear() }); const s = stateOf(ctx);
  assert.deepEqual([s.devices, s.services, s.disks, Object.keys(s.settings)], [[], [], [], []]); assert.doesNotMatch(JSON.stringify(s), /cannot be read|undefined|NaN/); assert.deepEqual([facts(s, 'identity').sip, facts(s, 'services').systemd.value], [undefined, 'no answer']);
});

test('each answer is read by its form: a missing address, a mask, a line that is not a service', () => {
  assert.deepEqual([...countsIn('Name Mtu Network Address Ipkts\ngif0* 1280 <Link#2> 0 0 0 0 0 0 0\nen0 1500 <Link#5> 12:4c:1b:18:40:49 3 1 30 4 2 40 0\n')], [['gif0', { received: 0, sent: 0, errors: 0 }], ['en0', { received: 30, sent: 40, errors: 3 }]]);
  assert.deepEqual(linksIn('en1: flags=8863<UP,RUNNING> mtu 1500\n\tinet 10.0.0.1 netmask 0xfffff000 broadcast 10.0.15.255\n\tmedia: autoselect (1000baseT <full-duplex>)\n').get('en1').addresses, ['10.0.0.1/20']);
  assert.deepEqual(Object.keys(powerIn('UPS Power:\n sleep 1\nAC Power:\n sleep 5 (sleep prevented by coreaudiod)\n')), ['ac']); assert.equal(powerIn('AC Power:\n sleep 5 (sleep prevented by coreaudiod)\n').ac.get('sleep'), '5');
  assert.deepEqual([servicesIn('no service'), heatIn('Note: No thermal warning level has been recorded'), heatIn('Thermal Warning Level = 2'), heatIn('')], [[], { speed: 100, warning: 0 }, { speed: 100, warning: 2 }, null]);
});
