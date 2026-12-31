// What the page computes, without a browser, on the answers of the real server over the made-up laptop.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apply, plan, told } from '../tools/sonde/index.mjs';
import { stateOf } from '../tools/sonde/index.mjs';
import { entriesOf, holds, search } from '../templates/dashboard/sonde/find.js';
import { closedOf, doneOf, isClosed, sheetOf, together, typed } from '../templates/dashboard/sonde/plan.js';
import { aheadOf, allowing, changed, heldEnded, heldNow, levelOf, pace, pressing, targetOf, wants } from '../templates/dashboard/sonde/watch.js';
import { actionOf, canUndo, commandOf, controlOf, dayName, nameIn, rangeOf, spoken, upper, valueOf, wrongWith } from '../templates/dashboard/sonde/words.js';
import { world } from '../tools/sonde/test/help.mjs';

const SOME = ['kernel', 'power', 'network', 'services', 'devices'];
const page = (t, { allow = SOME, ...more } = {}) => { const w = world(t, more); return { ...w, state: () => JSON.parse(JSON.stringify(stateOf(w.ctx, { allow }))), sheet: (asked, s) => sheetOf(asked, JSON.parse(JSON.stringify(told(plan(w.ctx, asked)))), s) }; };
const set = (setting, value, more) => ({ verb: 'set', setting, value, ...more });

test('each part says how much it wants looked at, and each line leads to what it speaks of', (t) => {
  const s = page(t, { past: true }).state(); assert.equal(wants(s, 'devices'), 3); assert.equal(wants(s, 'nothing'), 0);
  const lines = s.domains.find((d) => d.id === 'overview').attention; assert.equal(wants(s, 'overview'), lines.length); assert.equal(lines.length, s.domains.filter((d) => d.id !== 'overview').reduce((n, d) => n + d.attention.length, 0));
  const to = (start) => targetOf(s, lines.find((l) => l.text.startsWith(start)));
  assert.deepEqual(to('nouveau is'), { domain: 'power', row: 'heat.hwmon3/1' }); assert.deepEqual(to('/home is'), { domain: 'storage', row: 'mount./home' }); assert.deepEqual(to('Nightly backup'), { domain: 'services', row: 'service.backup.service' });
  assert.deepEqual(to('enp0s31f6 counted'), { domain: 'network', row: 'group.interface.enp0s31f6' }); assert.deepEqual(to('RTS522A'), { domain: 'devices', row: 'device.pci.0000:08:00.0' }); assert.deepEqual(to('Swappiness'), { domain: 'kernel', row: 'kernel.swappiness' });
  // A change cut short is told in History, and leads to the setting it left.
  assert.deepEqual(to('Sonde stopped'), { domain: 'storage', row: 'storage.read_ahead.nvme0n1' });
  assert.deepEqual(lines.filter((l) => pressing(s, l)).map((l) => l.domain), ['power', 'services', 'services']); assert.equal(levelOf(s, lines.find((l) => l.text.startsWith('/home'))), 'warn'); assert.equal(levelOf(s, lines.find((l) => l.text.startsWith('BAT0'))), 'main');
});

test('a value is said with its unit, and each setting gets the control its kind calls for', (t) => {
  const { settings } = page(t).state();
  assert.deepEqual([spoken(true), spoken(false), spoken(null), spoken(1500, 'bytes'), spoken('9223372036854775807'), spoken('bbr')], ['on', 'off', 'several values', '1,500\u00a0bytes', 'no limit', 'bbr']);
  assert.equal(valueOf(settings['kernel.dirty_ratio']), '20\u00a0%'); assert.equal(rangeOf(settings['network.mtu.enp0s31f6']), '576 to 9,000\u00a0bytes'); assert.equal(rangeOf(settings['kernel.file_handles']), '65,536 or more'); assert.match(rangeOf(settings['storage.read_ahead.nvme0n1']), /in steps of 4$/);
  assert.deepEqual(['power.governor', 'power.energy', 'power.turbo', 'kernel.swappiness', 'power.backlight.intel_backlight', 'kernel.sysrq', 'kernel.kptr_restrict', 'network.mtu.wlan0'].map((id) => controlOf(settings[id])), ['segments', 'list', 'switch', 'slider', 'slider', 'field', 'segments', 'field']);
  assert.deepEqual(['the network', 'wlan0 is the way', 'cups.service runs', ''].map(upper), ['The network', 'wlan0 is the way', 'cups.service runs', '']);
  const ahead = settings['storage.read_ahead.nvme0n1']; assert.equal(wrongWith(ahead, '256'), null); assert.equal(wrongWith(ahead, '130'), 'A multiple of 4'); for (const bad of ['', '-4', '1e3', '99999999', '12.5']) assert.match(wrongWith(ahead, bad), /^A whole number/, bad);
  assert.equal(nameIn('nvme0n1', ahead.name), 'Read ahead'); assert.equal(nameIn('Battery', 'BAT0: stop charging at'), 'BAT0: stop charging at');
});

test('the search finds devices, settings, services and every parameter, the best name first', (t) => {
  const all = entriesOf(page(t).state()); const first = (text) => search(all, text)[0];
  assert.deepEqual([first('swap').row, first('swap').kind], ['kernel.swappiness', 'setting']); assert.equal(first('vm.swappiness').row, 'parameter.vm/swappiness'); assert.equal(first('cups').row, 'service.cups.service'); assert.equal(first('iwlwifi').row.split('.')[0], 'module');
  assert.equal(first('card reader').row, 'device.pci.0000:08:00.0'); assert.equal(first('0000:08:00.0').domain, 'devices'); assert.equal(first('storage').kind, 'domain'); assert.equal(first('governor').row, 'power.governor'); assert.ok(search(all, 'ip_forward').some((e) => e.row === 'parameter.net/ipv4/ip_forward'));
  assert.deepEqual(search(all, 'no such thing at all'), []); assert.ok(search(all, '  ').every((e) => e.kind === 'domain')); assert.ok(search(all, 'e', { each: 3 }).filter((e) => e.kind === 'parameter').length <= 3); assert.equal(holds('intel 14', 'Intel Corporation', '0000:00:14.0'), true);
});

test('the sheet says what the plan says: the text once with its files, the kept line, the way back', (t) => {
  const { sheet, state } = page(t); const s = state(); const m = sheet(set('power.governor', 'performance'), s);
  assert.deepEqual([m.name, m.from, m.to, m.writes.length, m.writes[0].text, m.command, m.refused, m.undoable], ['Governor', 'powersave', 'performance', 1, 'performance', null, null, true]); assert.ok(m.writes[0].files.length > 1); assert.ok(m.writes[0].files.every((f) => f.endsWith('/scaling_governor')));
  assert.deepEqual([m.keep.on, m.keep.can, m.holds], [false, true, null]); const kept = sheet(set('kernel.swappiness', 30, { keep: true }), s).keep; assert.deepEqual([kept.on, kept.file, kept.lines], [true, '/etc/sysctl.d/90-sonde.conf', ['vm.swappiness = 30']]);
  const light = sheet(set('power.backlight.intel_backlight', 300), s).keep; assert.equal(light.can, false); assert.match(light.why, /systemd-backlight/);
  const mtu = sheet(set('network.mtu.enp0s31f6', 9000), s); assert.equal(mtu.holds, 60); assert.deepEqual(together([{ file: 'a', text: '1' }, { file: 'b', text: '1' }, { file: 'c', text: '0' }]), [{ text: '1', files: ['a', 'b'] }, { text: '0', files: ['c'] }]);
  const restart = sheet({ verb: 'service', unit: 'cups.service', do: 'restart' }, s); assert.deepEqual([restart.command, restart.undoable, restart.keep, restart.what], [commandOf('restart', 'cups.service'), false, null, 'Restart']); assert.match(restart.undoWhy, /no way back/);
});

test('a refusal keeps its reasons, and asks for the name only when the plan does', (t) => {
  const { sheet, state } = page(t); const s = state();
  const leans = sheet({ verb: 'service', unit: 'NetworkManager.service', do: 'stop' }, s); assert.deepEqual([leans.confirm, leans.risky, leans.name], ['NetworkManager.service', true, 'Network Manager']); assert.match(leans.refused[0], /the network/);
  const on = sheet({ verb: 'service', unit: 'NetworkManager.service', do: 'stop', knows: 'NetworkManager.service' }, s); assert.equal(on.refused, null); assert.deepEqual(on.leans, ['the network']);
  const never = sheet(set('network.radio.rfkill0', false), s); assert.equal(never.confirm, null); assert.match(never.refused[0], /carries the way/);
  const disk = sheet({ verb: 'unbind', bus: 'pci', device: undefined, id: '0000:04:00.0' }, s); assert.equal(disk.confirm, '0000:04:00.0');
});

test('read-only, the sheet says what the page knows, and how to allow it', (t) => {
  const { state } = page(t, { allow: ['power'] }); const s = state(); const asked = set('kernel.swappiness', 30);
  assert.deepEqual([isClosed(asked, s), isClosed(set('power.turbo', false), s)], [true, false]); assert.equal(allowing(s, 'kernel'), 'power,kernel');
  const m = closedOf(asked, s); assert.deepEqual([m.from, m.to, m.into, m.closed.allow, m.closed.command], ['10', '30', '/proc/sys/vm/swappiness', 'power,kernel', 'sonde set kernel.swappiness 30']); assert.match(m.closed.why, /not given the right/);
  assert.deepEqual(closedOf({ verb: 'service', unit: 'dbus.service', do: 'stop' }, s).leans, ['the bus every program speaks through']); assert.match(closedOf({ verb: 'unbind', bus: 'pci', device: '0000:04:00.0' }, s).writes[0].files[0], /drivers\/nvme\/unbind$/); assert.equal(typed(set('power.turbo', false)), 'sonde set power.turbo off');
  const saved = closedOf(asked, { ...s, saved: true }); assert.equal(saved.closed.allow, null); assert.match(saved.closed.why, /saved state/);
});

test('a held change counts down by the clock of the server, and the page says when nobody answered', (t) => {
  const { ctx, clock, state } = page(t); const asked = set('network.mtu.enp0s31f6', 9000); const r = JSON.parse(JSON.stringify(told(apply(ctx, asked)))); const s = state();
  assert.equal(doneOf(asked, r, s), 'enp0s31f6: MTU is 9,000\u00a0bytes now'); assert.equal(changed(s.settings['network.mtu.enp0s31f6']), true);
  // This browser is an hour late: what counts is the time the server said.
  const mine = clock.at - 3_600_000; const ahead = aheadOf(s, mine); const h = heldNow(s, ahead, mine + 20_000); assert.deepEqual([h.left, h.entry.setting, Math.round(h.part * 3)], [40, 'network.mtu.enp0s31f6', 2]); assert.equal(heldNow(s, ahead, mine + 90_000).left, 0); assert.equal(heldNow({ ...s, held: null }), null);
  const undo = { id: 'x', undoes: s.held.action, by: 'clock', state: 'done' }; assert.equal(heldEnded(s, s), null); assert.equal(heldEnded(s, { held: null, actions: [undo] }).entry, undo); assert.equal(heldEnded(s, { held: null, actions: [{ ...undo, by: 'page' }] }), null);
});

test('history says what was done and where, and offers an undo only where there is one', (t) => {
  const { ctx, state } = page(t); const { action } = apply(ctx, set('kernel.swappiness', 30)); apply(ctx, { verb: 'service', unit: 'cups.service', do: 'restart' }); const s = state(); const [service, one] = s.actions;
  assert.deepEqual([canUndo(service), actionOf(service, s).where], [false, 'systemctl --no-pager --no-ask-password restart -- cups.service']); const x = actionOf(one, s); assert.deepEqual([x.name, x.from, x.to, x.where, canUndo(one)], ['Swappiness', '10', '30', '/proc/sys/vm/swappiness', true]);
  apply(ctx, { verb: 'undo', action }); assert.equal(canUndo(state().actions.find((a) => a.id === action)), false);
  const now = new Date(2026, 11, 27, 9); assert.deepEqual([new Date(2026, 11, 27, 1), new Date(2026, 11, 26, 23), new Date(2026, 11, 20)].map((d) => dayName(d.toISOString(), now)), ['Today', 'Yesterday', 'Sunday, December 20']);
  assert.deepEqual([pace(1000, 5000, 2), pace(null, 5, 2), pace(9, 5, 2)], [2000, null, null]);
});

test('what was done is said as the machine answered it, not as it was asked', (t) => {
  const s = page(t).state(); const asked = set('kernel.swappiness', 30); const r = { verb: 'set', setting: 'kernel.swappiness', name: 'Swappiness', value: 30, now: 30 };
  assert.match(doneOf(asked, { ...r, now: 25 }, s), /is 25 now\. You asked for 30/); assert.match(doneOf(asked, { ...r, kept: true }, s), /kept after a restart$/); assert.match(doneOf(asked, { ...r, kept: false, keptWhy: 'another file wins' }, s), /It is not kept: another file wins/);
  assert.equal(doneOf({ verb: 'service' }, { verb: 'service', do: 'stop', name: 'CUPS', now: 'inactive' }, s), 'CUPS: stopped'); assert.match(doneOf({ verb: 'unbind' }, { verb: 'unbind', name: 'Reader', device: { id: 'x' }, now: null }, s), /no driver holds it/);
});

test('the page says what a plan says of its root, of a protection, and of an end nobody saw', (t) => {
  const { ctx, base, state } = page(t); const s = state(); const under = (asked) => sheetOf(asked, JSON.parse(JSON.stringify(told(plan(ctx, asked), base))), s);
  const m = under(set('power.governor', 'performance')); assert.equal(m.under, base); assert.match(m.writes[0].files[0], /^\/sys\/devices\//);
  const low = under(set('kernel.perf_event_paranoid', 0)); assert.equal(low.confirm, 'kernel.perf_event_paranoid'); assert.match(low.loses, /easier for other people/); assert.equal(under(set('kernel.perf_event_paranoid', 0, { knows: low.confirm })).leansTitle, 'Be careful'); assert.match(under(set('network.mtu.wlan0', 1400)).loses, /lose this page/);
  assert.equal(doneOf({ verb: 'service' }, { verb: 'service', do: 'stop', name: 'CUPS', now: 'deactivating', state: 'unknown' }, s), 'CUPS: systemd has not finished, and Sonde did not see how it ended');
});
