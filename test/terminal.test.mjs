// A program in a terminal, played by the driver for real: by pipes, and in tmux where it is installed.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { screen } from '../tools/screen.mjs';
import { cut, keyOf } from '../tools/terminal.mjs';

const { hasProgram } = await import('../src/elsewhere.mjs');
const { OS } = await import('../src/platform.mjs');
const work = mkdtempSync(join(tmpdir(), 'peer-terminal-')); after(() => rmSync(work, { recursive: true, force: true }));
const drive = async (options, play) => {
  const port = 18500 + Math.floor(Math.random() * 200);
  const child = spawn('node', [join(import.meta.dirname, '../tools/terminal.mjs'), JSON.stringify({ work, port, ...options })], { stdio: 'ignore', env: { ...process.env, TMPDIR: work } });
  const over = new Promise((ok) => { child.on('exit', ok); });
  const says = (...line) => screen(port, ...line);
  try { for (let i = 0; i < 100 && !(await says('wait', '0')).ok; i += 1) await new Promise((r) => setTimeout(r, 100)); await play(says); } finally { child.kill(); await over; }
};

test('keys have the names a person writes', () => {
  assert.deepEqual([keyOf('Ctrl+C').bytes, keyOf('ArrowUp').tmux, keyOf('F5').tmux, keyOf('F5').bytes, keyOf('q').bytes], ['\u0003', 'Up', 'F5', null, 'q']);
  for (const name of ['', 'hyper', 'ctrl-1', 'constructor', '; ls']) assert.equal(keyOf(name), null, name);
});
test('a long output keeps its beginning and its end, and says what is missing', () => {
  const text = cut(`first${'x'.repeat(50_000)}last`); assert.ok(text.length < 21_000); assert.match(text, /^first/); assert.match(text, /last$/); assert.match(text, /characters left out/); assert.equal(cut('short'), 'short');
});
test('a command line says how it ended, reads what is typed, and is stopped', { skip: OS === 'windows' }, () => drive({}, async (says) => {
  assert.match((await says('read')).text, /nothing was run yet/); assert.equal((await says('type', 'x')).ok, false, 'nobody is there to read it');
  assert.deepEqual(await says('run', "printf '\\033[31mred\\033[0m'; echo oops >&2; exit 3"), { ok: true, text: "exit code 3: printf '\\033[31mred\\033[0m'; echo oops >&2; exit 3\nredoops\n" });
  assert.match((await says('run', 'kill -9 $$')).text, /^ended by SIGKILL/);
  writeFileSync(join(work, 'ask.sh'), 'printf "name? "; read n; echo "hello $n" > said; echo done; sleep 60\n');
  const asked = says('run', 'sh ask.sh'); assert.match((await asked).text, /^still running: sh ask\.sh\nname\?/);
  assert.match((await says('run', 'ls')).text, /still running: sh ask\.sh\. End it first/);
  await says('type', 'Ada'); await says('key', 'enter'); assert.match((await says('read')).text, /done/); assert.equal(readFileSync(join(work, 'said'), 'utf8'), 'hello Ada\n');
  await says('key', 'ctrl-c'); assert.match((await says('read')).text, /^ended by SIGINT/); assert.equal((await says('key', 'hyper')).ok, false); assert.equal((await says('shot', 'x.png')).ok, false);
}));
test('a program that draws the whole screen is seen as a person sees it', { skip: !hasProgram('tmux', process.env.PATH) }, () => {
  writeFileSync(join(work, 'draw.sh'), `printf '\\033[2J\\033[3;5HMENU'; stty -icanon -echo; k=$(dd bs=1 count=1 2>/dev/null); printf '\\033[5;5Hgot %s' "$k"; exit 7\n`);
  return drive({ screen: true, start: 'sleep 1.5; sh draw.sh' }, async (says) => {
    assert.match((await says('read')).text, /^\n\n {4}MENU/); assert.ok((await says('key', 'q')).ok); await says('wait', '1');
    const { text } = await says('read'); assert.match(text, /got q/); assert.match(text, /\[the program ended with code 7\]/); assert.match((await says('type', 'x')).text, /^absent: the program ended with code 7/);
    // Again, with one that is stopped from the keyboard.
    await says('run', 'echo again; sleep 60'); assert.ok((await says('key', 'ctrl-c')).ok); await says('wait', '1'); assert.match((await says('read')).text, /again[\s\S]*\[the program ended with code 130\]/);
  });
});
