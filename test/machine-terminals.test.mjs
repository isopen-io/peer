// A terminal of this machine, opened by the page: a real one, with a small shell in it.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { lacksTerminal, terminalsWith } from '../src/interfaces/machine/terminals.mjs';

const skip = lacksTerminal() ?? false; const opened = []; after(() => opened.forEach((t) => t.closeAll()));
const made = (words, more) => { const t = terminalsWith({ words, ...more }); opened.push(t); return t; };
const until = async (t, id, whose, wanted) => { let said = ''; let count = 0; let r; const end = Date.now() + 15_000; do { r = await t.read(id, whose, { after: count, wait: 5 }); count = r.count; said += Buffer.from(r.data, 'base64').toString('utf8'); } while (!wanted.test(said) && r.ended === null && Date.now() < end); assert.match(said, wanted); return { said, count, ended: r.ended }; };

test('it is a real terminal: it has the size of the window, follows it, and takes what is typed', { skip }, async () => {
  const t = made(['/bin/sh']); const { id } = t.open({ whose: 'a', columns: 91, rows: 17 });
  t.type(id, 'a', { text: 'stty size; echo "é$((40+2))"\r' }); await until(t, id, 'a', /17 91[\s\S]*é42/);
  t.type(id, 'a', { columns: 40, rows: 9 }); t.type(id, 'a', { text: 'stty size; test -t 0 && echo yes-$((1+1))\r' }); await until(t, id, 'a', /9 40[\s\S]*yes-2/);
});
test('it says how it ended, once, then it is over', { skip }, async () => {
  const t = made(['/bin/sh', '-c', 'echo bye; exit 3']); const { id } = t.open({ whose: 'a' }); const r = await until(t, id, 'a', /bye/);
  const last = r.ended === null ? await t.read(id, 'a', { after: r.count, wait: 5 }) : r; assert.equal(last.ended, 3); await assert.rejects(t.read(id, 'a', {}), /over/); assert.equal(t.size(), 0);
});
test('nobody types in, reads or ends the terminal of somebody else', { skip }, async () => {
  const t = made(['/bin/cat']); const { id } = t.open({ whose: 'a' }); assert.throws(() => t.type(id, 'b', { text: 'x' }), /over/); assert.throws(() => t.end(id, 'b'), /over/); await assert.rejects(t.read(id, 'b', {}), /over/); assert.equal(t.size(), 1);
});
test('closing it hangs up what runs in it, and one that nobody looks at is closed', { skip }, async () => {
  const t = made(['/bin/sh', '-c', 'echo pid=$$; exec sleep 300']); const { id } = t.open({ whose: 'a' }); const pid = Number((await until(t, id, 'a', /pid=\d+/)).said.match(/pid=(\d+)/)[1]); process.kill(pid, 0); t.end(id, 'a');
  for (let i = 0; i < 60; i += 1) { try { process.kill(pid, 0); } catch { break; } await new Promise((r) => setTimeout(r, 100)); } assert.throws(() => process.kill(pid, 0));
  let now = 0; const late = made(['/bin/cat'], { clock: () => now, alone: 1000 }); late.open({ whose: 'a' }); now = 5000; late.open({ whose: 'a' }); assert.equal(late.size(), 1);
});
test('what Peer was given is not given to the shell, and a folder that is not one is refused', { skip }, async () => {
  process.env.PEER_TEST_SECRET = 'do-not-show'; const t = made(['/usr/bin/env']); const { id } = t.open({ whose: 'a', at: '/' }); const { said } = await until(t, id, 'a', /TERM=xterm-256color/); delete process.env.PEER_TEST_SECRET;
  assert.doesNotMatch(said, /do-not-show/); assert.throws(() => t.open({ whose: 'a', at: '/no/such/folder' }), /cannot be opened/); assert.throws(() => t.open({ whose: 'a', at: '../x' }), /path of a folder/); assert.throws(() => t.open({ whose: 'a', columns: '80' }), /numbers/);
});
test('eight at the same time, and no more', { skip }, () => { const t = made(['/bin/cat']); for (let i = 0; i < 8; i += 1) t.open({ whose: 'a' }); assert.throws(() => t.open({ whose: 'a' }), /8 terminals/); });
test('a machine that cannot give one says why', () => { assert.match(lacksTerminal({ system: 'win32' }), /Windows/); assert.match(lacksTerminal({ system: 'linux', find: () => null }), /python3/); assert.equal(lacksTerminal({ system: 'linux', find: () => '/x' }), null); });
