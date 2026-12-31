// A SMALL DEVICE: what a router, a board or a camera has and a computer mostly has not. Every group is empty, and not
// shown, on a machine without it. Nothing here is set, and a serial number is never read.

import { fact, group, size } from './facts.mjs';

const count = (n, one, many = `${one}s`) => (n === 0 ? null : `${n} ${n === 1 ? one : many}`);
const said = (list) => [...new Set(list.filter(Boolean))];
// "allwinner,sun50i-a64" from the board itself to the family of its chip, one after the other.
const compatible = (m) => (m.raw('proc/device-tree/compatible') ?? '').split('\0').map((x) => x.trim()).filter((x) => /^[\w,.+-]{1,80}$/.test(x));
const named = (m, folder, form, file = 'name') => m.list(folder).filter((x) => form.test(x)).map((x) => m.shown(`${folder}/${x}/${file}`) ?? x);

export const boardOf = (m) => {
  const soc = m.list('sys/bus/soc/devices').find((x) => /^soc\d+$/.test(x)); const of = (f) => (soc ? m.shown(`sys/bus/soc/devices/${soc}/${f}`) : null); const tree = compatible(m);
  return group('board', 'The board', [
    tree.length > 0 && fact('board', 'Board', m.shown('proc/device-tree/model') ?? tree[0], { detail: tree.join(', ') }),
    fact('chip', 'System on a chip', said([of('family'), of('soc_id'), of('revision') && `revision ${of('revision')}`]).join(', ')),
    fact('distribution', 'Made with', m.lines('etc/openwrt_release').find((l) => l.startsWith('DISTRIB_TARGET='))?.slice(15).replace(/^["']|["']$/g, '')),
  ]);
};
export const partsOf = (m) => {
  const at = (bus, form) => m.list(`sys/bus/${bus}/devices`).filter((x) => form.test(x)); const chips = m.list('sys/class/gpio').filter((x) => /^gpiochip\d+$/.test(x)); const lines = chips.reduce((s, x) => s + (m.number(`sys/class/gpio/${x}/ngpio`) ?? 0), 0);
  const i2c = at('i2c', /^\d+-[0-9a-f]{4}$/); const leds = m.list('sys/class/leds');
  return group('parts', 'Wired to the board', [
    fact('i2c', 'I²C', said(i2c.map((x) => m.shown(`sys/bus/i2c/devices/${x}/name`) ?? x)), { kind: 'list', detail: count(at('i2c', /^i2c-\d+$/).length, 'bus', 'buses') }), fact('spi', 'SPI', at('spi', /^spi\d+\.\d+$/).map((x) => m.shown(`sys/bus/spi/devices/${x}/modalias`)?.replace(/^spi:/, '') ?? x), { kind: 'list' }),
    // The name of a sensor on this wire is its serial number: they are counted.
    fact('wire', '1-Wire', count(at('w1', /^[0-9a-f]{2}-[0-9a-f]+$/).length, 'sensor')), fact('sdio', 'SDIO and memory cards', count(at('mmc', /^mmc\d+:/).length + at('sdio', /^mmc\d+:/).length, 'device')),
    fact('gpio', 'Pins (GPIO)', count(lines, 'pin') ?? count(chips.length || at('gpio', /^gpiochip\d+$/).length, 'group'), { detail: said(chips.map((x) => m.shown(`sys/class/gpio/${x}/label`))).join(', ') || null }), fact('pwm', 'PWM', count(m.list('sys/class/pwm').filter((x) => /^pwmchip\d+$/.test(x)).length, 'group')),
    fact('sensors', 'Sensors', named(m, 'sys/bus/iio/devices', /^iio:device\d+$/), { kind: 'list' }), fact('leds', 'Lights', leds, { kind: 'list' }), fact('watchdog', 'Watchdog', said(m.list('sys/class/watchdog').map((x) => m.shown(`sys/class/watchdog/${x}/identity`) ?? x)).join(', '), { detail: 'Restarts the device when its system stops answering' }),
    fact('helpers', 'Other processors', named(m, 'sys/class/remoteproc', /^remoteproc\d+$/), { kind: 'list' }),
  ].map((f) => (f && f.kind === 'list' && f.value.length === 0 ? null : f)));
};
// Flash that is not behind a disk: its parts, as the kernel cuts it.
export const flashOf = (m) => group('flash', 'Flash memory', m.lines('proc/mtd').map((l) => l.match(/^(mtd\d+): ([0-9a-f]+) [0-9a-f]+ "(.*)"$/)).filter(Boolean).map(([, id, bytes, name]) => fact(`flash.${id}`, name || id, size(parseInt(bytes, 16)), { detail: id })));
// Without systemd, a service is a script: those there are, and those that are called at startup.
export const scriptsOf = (m) => {
  const all = m.list('etc/init.d').filter((x) => /^[\w.@-]{1,64}$/.test(x) && !/^(README|skeleton|rcS|rcK|functions)$/.test(x)); if (all.length === 0) return null;
  const called = new Set([...['etc/rc.d', ...['S', '2', '3', '4', '5'].map((n) => `etc/rc${n}.d`)].flatMap((d) => m.list(d)), ...all].map((x) => x.match(/^S\d+(.+)$/)?.[1]).filter(Boolean)); const bare = (x) => x.replace(/^S\d+/, '');
  return group('scripts', 'Services by script', [fact('scripts', 'Scripts of /etc/init.d', all.map(bare), { kind: 'list' }), fact('scripts.start', 'Called at startup', all.map(bare).filter((x) => called.has(x)), { kind: 'list' })]);
};
