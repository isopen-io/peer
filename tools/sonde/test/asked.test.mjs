// A machine that is asked answers late, or not at all, and others change it meanwhile: what must still be true then.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { survey } from '../src/domains.mjs';
import { starter } from '../src/hold.mjs';
import { actionsOf } from '../src/journal.mjs';
import { apply, plan, settle } from '../src/settings.mjs';
import { stateOf } from '../src/state.mjs';
import { lineOf, outside } from '../src/windows/outside.mjs';
import { shownId } from '../src/windows/scan.mjs';
import { play } from './machines/play.mjs';

const put = (said, name, form, to) => said.set(name, said.get(name).replace(form, to)); const fact = (state, id) => state.domains.flatMap((d) => d.groups).flatMap((g) => g.facts).find((f) => f.id === id);
const screen = (said, to) => put(said, 'pmset -g custom', /(AC Power:[^]*? displaysleep\s+)\d+/, `$1${to}`); const cable = (said, to) => put(said, 'ifconfig -a', /(en0: .*mtu )\d+/, `$1${to}`);
const does = { pmset: ([, , , value], said) => screen(said, value), ifconfig: ([, , , value], said) => cable(said, value) }; const SCREEN = 'power.displaysleep.ac'; const CABLE = { verb: 'set', setting: 'network.mtu.en0', value: 1400, knows: 'en0' };

test('a change and its undo are judged on what is true now, not on what was said an hour ago', async (t) => {
  const { ctx, said, heard } = await play(t, 'mac-laptop.txt', { does }); assert.equal(survey(ctx).settings[SCREEN].value, 10);
  screen(said, 20); const r = apply(ctx, { verb: 'set', setting: SCREEN, value: 25 }); assert.deepEqual([r.was, r.now], [20, 25]);
  screen(said, 40); assert.match(apply(ctx, { verb: 'undo' }).refused[0], /is 40 now, and not the 25 Sonde left: someone changed it since/); assert.deepEqual(heard, ['pmset -c displaysleep 25']);
  // And so is the end of the minute.
  const w = await play(t, 'mac-laptop.txt', { does }); apply(w.ctx, CABLE); cable(w.said, 1450); w.clock.at += 61_000; assert.match(settle(w.ctx).refused[0], /1450 now/); assert.deepEqual(w.heard, ['ifconfig en0 mtu 1400']);
});

test('a program that did what it was asked and then failed, or never ended, has changed the machine', async (t) => {
  for (const [code, pending] of [[null, true], [1, false]]) {
    const { ctx, clock, heard, m } = await play(t, 'mac-laptop.txt', { does: { ifconfig: ([, , , value], said) => { cable(said, value); return { code, out: '', why: 'it gave no answer', pending }; } } });
    const r = apply(ctx, CABLE); assert.deepEqual([r.refused, r.now, Boolean(r.held), actionsOf(m).at(-1).state], [undefined, 1400, true, 'done']); clock.at += 61_000; settle(ctx); assert.deepEqual(heard, ['ifconfig en0 mtu 1400', 'ifconfig en0 mtu 1500']);
  }
  const no = await play(t, 'mac-laptop.txt', { does: { ifconfig: () => ({ code: null, out: '', why: 'it gave no answer', pending: true }) } }); assert.match(apply(no.ctx, CABLE).refused[0], /it gave no answer/); assert.equal(settle(no.ctx), null);
});

test('no answer after a change is not another value: it still goes back', async (t) => {
  const { ctx, clock, said, heard } = await play(t, 'mac-laptop.txt', { does: { ifconfig: ([, , , value], all) => { if (value === undefined) return { code: null, out: '', why: 'it gave no answer' }; cable(all, value); if (value === '1400') { all.set('kept', all.get('ifconfig -a')); all.delete('ifconfig -a'); } } } });
  const r = apply(ctx, CABLE); assert.deepEqual([r.now, Boolean(r.held)], [1400, true]); said.set('ifconfig -a', said.get('kept')); clock.at += 61_000; assert.equal(settle(ctx).now, 1500); assert.deepEqual(heard.filter((x) => x !== 'ifconfig -a'), ['ifconfig en0 mtu 1400', 'ifconfig en0 mtu 1500']);
});

test('a machine that does not say which start this is has not restarted for that', async (t) => {
  const { ctx, m, clock, heard } = await play(t, 'mac-laptop.txt', { does }); apply(ctx, CABLE); clock.at += 5000;
  const other = { ...ctx, m: { ...m, boot: () => undefined } }; assert.equal(settle(other), null); clock.at += 56_000; assert.equal(settle(other).now, 1500); assert.equal(heard.length, 2);
  // One that says another start has.
  const w = await play(t, 'mac-laptop.txt', { does }); apply(w.ctx, CABLE); assert.equal(settle({ ...w.ctx, m: { ...w.m, boot: () => 'another' } }).restarted, true);
});

test('behind a tunnel, or when macOS does not say what leads outside, the radio that is up is taken for it', async (t) => {
  for (const change of [(said) => put(said, 'route -n get default', 'interface: en0', 'interface: utun4'), (said) => said.set('route -n get default', '')]) {
    const { ctx } = await play(t, 'mac-laptop.txt', { does, change }); assert.match(plan(ctx, { verb: 'set', setting: 'network.radio.en0', value: false }).refused[0], /carries the way to the network/); assert.deepEqual([plan(ctx, { ...CABLE, knows: undefined }).confirm, survey(ctx).settings['network.mtu.en7'].risk], ['en0', null]);
  }
  const { ctx } = await play(t, 'mac-laptop.txt', { does, change: (said) => { put(said, 'route -n get default', 'interface: en0', 'interface: en7'); } }); assert.equal(plan(ctx, { verb: 'set', setting: 'network.radio.en0', value: false }).refused, undefined);
});

test('what an undo could not bring back is not changed: a firewall that blocks everything', async (t) => {
  const { ctx } = await play(t, 'mac-laptop.txt', { change: (said) => put(said, 'socketfilterfw --getglobalstate', 'State = 1', 'State = 2') });
  const p = plan(ctx, { verb: 'set', setting: 'identity.firewall', value: false, knows: 'identity.firewall' }); assert.match(p.refused[0], /blocks all that comes in/); assert.equal(survey(ctx).settings['identity.firewall'].value, true);
});

test('an undo never lands in another power plan', async (t) => {
  const PLAN = 'powercfg /query SCHEME_CURRENT SUB_VIDEO'; const { ctx, heard } = await play(t, 'windows-laptop.txt', { does: {
    powercfg: ([, verb, name, value], said) => { if (verb === '/change') put(said, PLAN, /(alternatif : 0x)[0-9a-f]{8}/, `$1${(Number(value) * 60).toString(16).padStart(8, '0')}`); else said.set('powercfg /list', said.get('powercfg /list').replace(/ \*$/m, '').replace(new RegExp(`(${name}.*)$`, 'm'), '$1 *')); },
  } });
  const { action } = apply(ctx, { verb: 'set', setting: 'power.screen.ac', value: 15 }); const mine = '12345678-1111-2222-3333-444455556666'; apply(ctx, { verb: 'set', setting: 'power.plan', value: mine });
  assert.match(apply(ctx, { verb: 'undo', action }).refused[0], /another power plan is in use now/); assert.equal(heard.length, 2); apply(ctx, { verb: 'set', setting: 'power.plan', value: 'balanced' }); assert.equal(apply(ctx, { verb: 'undo', action }).now, 10);
});

test('no serial number and no address of Bluetooth is shown or saved', async (t) => {
  const { ctx } = await play(t, 'windows-laptop.txt'); const text = JSON.stringify(stateOf(ctx)); assert.doesNotMatch(text, /S5XX|020000000001/i);
  assert.deepEqual([shownId('ROOT\\ACPI_HAL\\0000'), shownId('ACPI\\PNP0C08\\0')], ['ROOT\\ACPI_HAL\\0000', 'ACPI\\PNP0C08\\0']); assert.match(shownId('USB\\VID_04E8&PID_4001\\S5XXNS0T1'), /^USB\\VID_04E8&PID_4001\\[0-9a-f]{8}$/); assert.match(shownId('BTHENUM\\DEV_AABBCCDDEEFF\\7&1&0&BLUETOOTHDEVICE_AABBCCDDEEFF'), /^BTHENUM\\DEV_[0-9a-f]{8}\\[0-9a-f]{8}$/);
  assert.notEqual(shownId('USB\\VID_1&PID_1\\SERIAL1'), shownId('USB\\VID_1&PID_1\\SERIAL2')); assert.equal(shownId('USB\\VID_1&PID_1\\serial1'), shownId('USB\\VID_1&PID_1\\SERIAL1'));
});

test('what is not known is not said to be well, nor to be wrong', async (t) => {
  const none = await play(t, 'mac-laptop.txt', { change: (said) => { said.delete('pmset -g therm'); said.delete('pmset -g batt'); } }); const s = stateOf(none.ctx); assert.deepEqual([fact(s, 'speed'), fact(s, 'mains')], [undefined, undefined]);
  const hot = await play(t, 'mac-laptop.txt', { change: (said) => said.set('pmset -g therm', 'Note: Thermal warning level set to 2\n') }); assert.deepEqual([fact(stateOf(hot.ctx), 'speed').value, fact(stateOf(hot.ctx), 'speed').state], ['macOS warns of heat', 'warn']);
  const locked = await play(t, 'windows-laptop.txt', { change: (said) => put(said, 'SAFETY', '"locks":null', '"locks":[{"DriveLetter":"E:","ProtectionStatus":2}]') }); assert.deepEqual([fact(stateOf(locked.ctx), 'bitlocker.E:').value, fact(stateOf(locked.ctx), 'bitlocker.E:').state], ['not known', null]);
});

// The rule of Windows' own programs, played backwards.
const splitLine = (line) => { const out = []; let word = null; let quoted = false; for (let i = 0; i < line.length;) { const back = line.slice(i).match(/^\\+/)?.[0].length ?? 0; if (back > 0 && line[i + back] === '"') { word = `${word ?? ''}${'\\'.repeat(back >> 1)}`; i += back; if (back % 2 === 1) { word += '"'; i += 1; } } else if (back > 0) { word = `${word ?? ''}${'\\'.repeat(back)}`; i += back; } else if (line[i] === '"') { quoted = !quoted; word ??= ''; i += 1; } else if (line[i] === ' ' && !quoted) { if (word !== null) out.push(word); word = null; i += 1; } else { word = `${word ?? ''}${line[i]}`; i += 1; } } return word === null ? out : [...out, word]; };

test('on Windows the minute is counted outside the session, or beside it when Windows does not let it', () => {
  const words = ['C:\\Program Files\\nodejs\\node.exe', 'C:\\Users\\L’été "x"\\minute.mjs', 'C:\\', 'a1b2']; assert.deepEqual(splitLine(lineOf(words)), words);
  let script; const out = outside(null, ([program, , text]) => { script = [program, Buffer.from(text, 'base64').toString('utf16le')]; return { code: 0, out: '4321' }; }); assert.equal(out(words[0], words.slice(1)), 4321); assert.equal(script[0], 'powershell'); assert.ok(!script[1].includes('été'), 'no word of the line is a word of the script');
  assert.equal(outside(null, () => ({ code: 1, out: '' }))('x', []), null); assert.equal(outside(null, () => ({ code: 0, out: '' }))('x', []), null);
  const started = []; const start = (file, given) => { started.push(given); return { pid: 7, on() {}, unref() {} }; }; const given = { root: '/', action: 'a1' }; assert.deepEqual([starter({ ...given, outside: () => 9 }, start), started.length, starter({ ...given, outside: () => null }, start), started.length, started[0].slice(1)], [9, 0, 7, 1, ['/', 'a1']]);
});
