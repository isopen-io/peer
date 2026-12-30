// The API follows peer.yaml while the loop is busy with a task.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { home, put } from './scene.mjs';

const { keepApi } = await import('../src/interfaces/api.mjs');
const free = async () => { const s = createServer().listen(0, '127.0.0.1'); await new Promise((r) => s.once('listening', r)); const { port } = s.address(); await new Promise((r) => s.close(r)); return port; };
const answers = async (port) => { try { return (await fetch(`http://127.0.0.1:${port}/projects`)).status; } catch { return null; } };
const until = async (work, wanted) => { for (let i = 0; i < 100; i += 1) { if (await work() === wanted) return true; await new Promise((r) => setTimeout(r, 30)); } return false; };

test('it opens, survives an unreadable file, and closes, without waiting for a round of the loop', async () => {
  const at = await free(); let port = () => 0; const watch = keepApi(() => port(), 20);
  try {
    port = () => at; assert.ok(await until(() => answers(at), 401), 'open, and refuses whoever has no token');
    port = () => { throw new Error('unreadable'); }; await new Promise((r) => setTimeout(r, 60)); assert.equal(await answers(at), 401);
    port = () => 0; assert.ok(await until(() => answers(at), null));
  } finally { clearInterval(watch); }
});
test('a connection the model server has just closed does not mean the model is gone', async () => {
  const { engineReady } = await import('../src/host.mjs'); let calls = 0;
  const server = createServer((q, r) => { calls += 1; if (calls === 1) { q.socket.destroy(); return; } r.end('{"choices":[]}'); }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r)); const url = `http://127.0.0.1:${server.address().port}`;
  try { assert.equal(await engineReady({ agent: { url, model: 'm' } }), true); assert.equal(calls, 2); } finally { server.close(); server.closeAllConnections(); }
  assert.equal(await engineReady({ agent: { url, model: 'm' } }), false, 'a server that is not there is still said');
});
test('a command that waits for the model takes the short moment between two tasks', async () => {
  const { alone } = await import('../src/host.mjs');
  put(home, 'other/src/cli.mjs', 'setTimeout(() => {}, 1500);');
  const other = spawn(process.execPath, [join(home, 'other/src/cli.mjs')]); await new Promise((r) => other.once('spawn', r));
  writeFileSync(join(home, 'busy.pid'), String(other.pid));
  await assert.rejects(alone(() => 'done'), /already running/);
  const start = Date.now(); assert.equal(await alone(() => 'done', { wait: true }), 'done');
  assert.ok(Date.now() - start < 5000);
});
test('a model that a task keeps busy is said to be at work, and only a silent idle one is broken', async () => {
  const { modelSaid } = await import('../src/setup.mjs');
  assert.equal(modelSaid({ ready: true, busy: true }).ok, true);
  assert.equal(modelSaid({ ready: false, busy: true }).ok, null);
  assert.match(modelSaid({ ready: false, busy: true }).text, /at work/);
  assert.equal(modelSaid({ ready: false, busy: false }).ok, false);
});
