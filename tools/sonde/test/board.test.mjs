// Small devices: what a board has and a computer has not, and the script that copies one where Sonde cannot run.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { boardOf, flashOf, partsOf, scriptsOf } from '../src/board.mjs';
import { main } from '../src/cli.mjs';
import { COLLECT } from '../src/collect.mjs';
import { reportText } from '../src/report.mjs';
import { stateOf } from '../src/state.mjs';
import { world } from './help.mjs';

const facts = (g) => Object.fromEntries(g.facts.map((f) => [f.id, f.value]));
test('a board says its chip, what is wired to it, its flash and its scripts; a serial number is never told', (t) => {
  const { m, put } = world(t); const all = {
    'proc/device-tree/model': 'Example Board v2\0', 'proc/device-tree/compatible': 'example,board-v2\0example,chip9\0', 'proc/device-tree/serial-number': 'SN12345678', 'sys/bus/soc/devices/soc0/family': 'Example Chip', 'sys/bus/soc/devices/soc0/soc_id': 'chip9', 'sys/bus/soc/devices/soc0/serial_number': 'SN12345678',
    'proc/mtd': 'dev:    size   erasesize  name\nmtd0: 00080000 00010000 "u-boot"\nmtd1: 00f80000 00010000 "firmware"\n', 'sys/bus/i2c/devices/i2c-0/name': 'bus', 'sys/bus/i2c/devices/0-0048/name': 'lm75', 'sys/bus/spi/devices/spi0.0/modalias': 'spi:jedec,spi-nor', 'sys/bus/w1/devices/28-0316a2794bff/name': '28-0316a2794bff',
    'sys/class/gpio/gpiochip0/ngpio': '32', 'sys/class/gpio/gpiochip0/label': 'pins', 'sys/class/leds/green:power/brightness': '1', 'sys/class/watchdog/watchdog0/identity': 'Example Watchdog', 'etc/openwrt_release': "DISTRIB_TARGET='example/generic'\n", 'etc/init.d/network': '', 'etc/init.d/README': '', 'etc/init.d/S50sshd': '', 'etc/rc.d/S20network': '',
  }; for (const [at, text] of Object.entries(all)) put(at, text);
  const [board, wired] = [facts(boardOf(m)), facts(partsOf(m))]; assert.deepEqual([board.board, board.chip, board.distribution], ['Example Board v2', 'Example Chip, chip9', 'example/generic']); assert.deepEqual([wired.i2c, wired.spi, wired.wire, wired.gpio, wired.leds, wired.watchdog], [['lm75'], ['jedec,spi-nor'], '1 sensor', '32 pins', ['green:power'], 'Example Watchdog']);
  assert.deepEqual(flashOf(m).facts.map((f) => [f.name, f.value]), [['u-boot', '524 kB'], ['firmware', '16.3 MB']]); assert.deepEqual(facts(scriptsOf(m)), { scripts: ['network', 'sshd'], 'scripts.start': ['network', 'sshd'] }); assert.doesNotMatch(JSON.stringify([boardOf(m), partsOf(m)]), /SN1234|0316a2/);
});
test('a computer shows none of it, and a report says each part', (t) => { const { m, ctx } = world(t); assert.deepEqual([boardOf(m), partsOf(m), flashOf(m)].map((g) => g.facts.length), [0, 0, 0]); const text = reportText(stateOf(ctx), { memory: { key: 'memory', refused: 'Access denied' } }, 120); for (const word of ['DEVICES AND DRIVERS', 'KERNEL', 'STORAGE', 'SERVICES', 'It could not be read: Access denied']) assert.match(text, new RegExp(word)); });
test('the script names nothing that is private', () => { const code = COLLECT.replace(/^\s*#.*$/gm, ''); assert.doesNotMatch(code, /cmdline|environ|shadow|serial|wwid|\/address|smaps|curl|wget/); });
test('this machine, copied by the script, is read as itself', { skip: !existsSync('/proc/self/stat') || !existsSync('/sys/bus'), timeout: 120_000 }, async (t) => {
  const at = mkdtempSync(join(tmpdir(), 'sonde-copy-')); t.after(() => rmSync(at, { recursive: true, force: true })); const own = join(at, 'tmp'); mkdirSync(own); const r = spawnSync('/bin/sh', [], { input: COLLECT, env: { PATH: process.env.PATH, TMPDIR: own }, maxBuffer: 256 * 1024 ** 2, timeout: 100_000 }); assert.equal(r.status, 0, String(r.stderr)); assert.deepEqual(readdirSync(own), [], 'nothing of it stays');
  const copy = join(at, 'copy'); mkdirSync(copy); spawnSync('tar', ['-xf', '-', '-C', copy], { input: r.stdout }); const said = []; assert.equal(await main(['report', '--json', '--root', copy], { print: (x) => said.push(x), env: {} }), 0); const s = JSON.parse(said.at(-1));
  assert.equal(s.machine.kernel, readFileSync('/proc/sys/kernel/osrelease', 'utf8').trim()); assert.ok(s.explored.processes.facts.find((f) => f.id === 'count').value > 0); assert.ok(s.explored.devices.parts.length > 0); assert.ok(s.explored.memory.parts.length > 3);
});
