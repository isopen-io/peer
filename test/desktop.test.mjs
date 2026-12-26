// A window program: what is asked of xdotool, and the picture that Peer reads itself.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { desktop, keyName } from '../tools/desktop.mjs';
import { screen } from '../tools/screen.mjs';

const { hasProgram } = await import('../src/elsewhere.mjs');
const { OS } = await import('../src/platform.mjs');
const { readXwd } = await import('../src/xwd.mjs');
const work = mkdtempSync(join(tmpdir(), 'peer-desktop-')); after(() => rmSync(work, { recursive: true, force: true }));

test('keys and points are checked before they reach the screen', { skip: OS === 'windows' }, async () => {
  assert.deepEqual(['Enter', 'ctrl-s', 'Ctrl+Shift-F5', 'ArrowUp', 'a'].map(keyName), ['Return', 'ctrl+s', 'ctrl+shift+F5', 'Up', 'a']); for (const k of ['', '--clearmodifiers x', 'a b', '$(ls)']) assert.equal(keyName(k), null, k);
  const log = join(work, 'log'); const fake = join(work, 'xdotool');
  writeFileSync(fake, `#!/bin/sh\necho "$DISPLAY $*" >> ${log}\ncase "$1" in search) printf '11\\n12\\n';; getwindowname) [ "$2" = 11 ] && echo "Notes - draft" || echo;; getwindowgeometry) printf 'X=10\\nY=20\\nWIDTH=100\\nHEIGHT=50\\n';; esac\n`); chmodSync(fake, 0o755);
  const { actions } = desktop({ display: ':7', work, xdotool: fake });
  assert.match(await actions.tree(), /^window \(60,45\) "Notes - draft" 100x50\n.*look at the picture/);
  const asked = async (act) => { writeFileSync(log, ''); const said = await act(); return [said, readFileSync(log, 'utf8').split('\n').filter((l) => l && !/ (search|getwindow)/.test(l))]; };
  assert.deepEqual(await asked(() => actions.tapc('notes')), ['ok', [':7 mousemove 60 45 click 1']]); assert.match(await actions.tap('Notes'), /^absent/);
  assert.deepEqual(await asked(() => actions.xy('3 4.6')), ['ok', [':7 mousemove 3 5 click 1']]); assert.deepEqual(await asked(() => actions.type('--help')), ['ok', [':7 type --delay 20 -- --help']]);
  for (const [verb, line] of [['xy', '3'], ['xy', '-1 2'], ['xy', '1 x'], ['drag', '1 2 3'], ['press', '1 2'], ['type', ''], ['key', 'a b']]) assert.match((await asked(() => actions[verb](line)))[0], /^absent/, `${verb} ${line}`);
});

const picture = ({ width = 2, height = 1, order = 0, bits = 32, line = width * 4, colours = 1, masks = [0xff0000, 0xff00, 0xff], cutAt } = {}) => {
  const head = Buffer.alloc(100); [100, 7, 2, 24, width, height, 0, order, 32, 0, 32, bits, line, 4, ...masks, 8, 256, colours].forEach((v, i) => head.writeUInt32BE(v >>> 0, i * 4));
  const pixels = Buffer.alloc(8); [[1, 2, 3], [4, 5, 6]].slice(0, width).forEach(([r, g, b], i) => { const p = (r << 16) | (g << 8) | b; if (order === 0) pixels.writeUInt32LE(p, i * 4); else pixels.writeUInt32BE(p, i * 4); });
  return Buffer.concat([head, Buffer.alloc(colours * 12), pixels]).subarray(0, cutAt);
};
test('a picture of the screen is read in both byte orders, and refused when it lies', () => {
  for (const order of [0, 1]) assert.deepEqual(readXwd(picture({ order })), { width: 2, height: 1, data: Buffer.from([1, 2, 3, 255, 4, 5, 6, 255]) });
  for (const [more, words] of [[{ cutAt: 40 }, /too short/], [{ cutAt: 115 }, /cut before/], [{ bits: 16 }, /16 bits/], [{ width: 0 }, /0×1/], [{ width: 100_000, height: 100_000 }, /100000×100000/], [{ line: 4 }, /2×1/], [{ masks: [0x7c00, 0x3e0, 0x1f] }, /8 bits each/]]) assert.throws(() => readXwd(picture(more)), words, JSON.stringify(more));
  const lies = picture(); lies.writeUInt32BE(0xfffffff0, 19 * 4); assert.throws(() => readXwd(lies), /cut before/);
});
const missing = ['Xvfb', 'xdotool', 'xwd', 'xterm'].filter((p) => !hasProgram(p, process.env.PATH));
test('a real window is read, typed in and photographed', { skip: missing.length > 0 && `${missing.join(', ')} missing` }, async () => {
  const port = 18900 + Math.floor(Math.random() * 200); const child = spawn('node', [join(import.meta.dirname, '../tools/desktop.mjs'), JSON.stringify({ work, port, start: 'xterm -T Notes -e sh', viewport: [640, 480] })], { stdio: 'ignore' }); const over = new Promise((ok) => { child.on('exit', ok); });
  const says = (...line) => screen(port, ...line);
  try {
    for (let i = 0; i < 200 && !(await says('wait', '0')).ok; i += 1) await new Promise((r) => setTimeout(r, 100));
    assert.match((await says('read')).text, /window \(\d+,\d+\) "Notes"/); await says('type', 'echo typed > said'); await says('key', 'enter');
    for (let i = 0; i < 50 && !existsSync(join(work, 'said')); i += 1) await new Promise((r) => setTimeout(r, 100)); assert.equal(readFileSync(join(work, 'said'), 'utf8'), 'typed\n');
    assert.ok((await says('shot', join(work, 'x.xwd'))).ok); const { width, height, data } = readXwd(readFileSync(join(work, 'x.xwd'))); assert.deepEqual([width, height], [640, 480]); assert.ok(new Set(data).size > 1, 'it is not one flat colour');
  } finally { child.kill(); await over; }
});
