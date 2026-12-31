// The server of the page and "Keep it?": what is put back when it ends, and what it leaves to others. And Explore, behind its key.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { handler, serve } from '../src/serve.mjs';
import { actionsOf, apply, contextOf, heldOf, kernel, madeUp } from '../src/tool.mjs';
import { world } from '../../../tools/sonde/test/help.mjs';

const MTU = 'network.mtu.enp0s31f6'; const CABLE = 'sys/class/net/enp0s31f6/mtu'; const set = (value, more) => ({ verb: 'set', setting: MTU, value, ...more });
const until = async (is, ms = 10_000) => { const end = Date.now() + ms; while (!is()) { if (Date.now() > end) return false; await new Promise((r) => { setTimeout(r, 20); }); } return true; };

test('a terminal that is closed ends the server as a person does', async (t) => {
  const w = world(t); const said = []; let port; const ended = serve(w.m, { port: 0, allow: ['network'], played: kernel(w.base), ...madeUp(), guard: () => {}, close: () => {}, print: (x) => { said.push(x); port ??= x.match(/^http:\/\/127\.0\.0\.1:(\d+)\/#(.+)$/)?.slice(1); } });
  while (!port) await new Promise((r) => setTimeout(r, 5));
  await fetch(`http://127.0.0.1:${port[0]}/api/action`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${port[1]}` }, body: JSON.stringify(set(9000, { apply: true })) }); assert.equal(w.file(CABLE), '9000');
  process.emit('SIGHUP'); assert.equal(await ended, 0); assert.equal(w.file(CABLE), '1500'); assert.match(said.join('\n'), /was put back/); assert.equal(process.listenerCount('SIGHUP'), 0);
});

test('a server that ends puts back what its page asked, and leaves to its own time what a terminal asked', async (t) => {
  const w = world(t); const ctx = contextOf(w.m, { guard: () => {} }); const page = contextOf(w.m, { guard: () => {}, by: 'page' });
  const served = () => { const said = []; let up; const ready = new Promise((r) => { up = r; }); return { said, ready, ended: serve(w.m, { port: 0, allow: ['network'], played: kernel(w.base), ...madeUp(), guard: () => {}, close: () => {}, print: (x) => { said.push(x); if (/Ctrl/.test(x)) up(); } }) }; };
  const first = served(); await first.ready; apply(ctx, set(9000)); process.emit('SIGTERM'); assert.equal(await first.ended, 0);
  assert.equal(w.file(CABLE), '9000'); assert.notEqual(heldOf(ctx), null); assert.doesNotMatch(first.said.join('\n'), /was put back/);
  apply(ctx, { verb: 'keep', action: heldOf(ctx).action }); const second = served(); await second.ready; apply(page, set(1400)); process.emit('SIGTERM'); assert.equal(await second.ended, 0);
  assert.equal(w.file(CABLE), '9000', 'what the page asked is back with its server'); assert.equal(heldOf(ctx), null); assert.match(second.said.join('\n'), /was put back/);
});

test('a server that ends puts back what its own page asked, never what another server\'s page did', async (t) => {
  const w = world(t); const up = async () => { let at; const before = new Set(process.listeners('SIGTERM')); const ended = serve(w.m, { port: 0, allow: ['network'], played: kernel(w.base), ...madeUp(), guard: () => {}, close: () => {}, print: (x) => { at ??= x.match(/:(\d+)\/#(.+)$/); } }); assert.ok(await until(() => process.listeners('SIGTERM').some((f) => !before.has(f)))); const end = process.listeners('SIGTERM').find((f) => !before.has(f)); return { at, end: () => { end(); return ended; } }; };
  const one = await up(); const two = await up(); const r = await fetch(`http://127.0.0.1:${one.at[1]}/api/action`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${one.at[2]}` }, body: JSON.stringify(set(9000, { apply: true })) }); assert.equal(r.status, 200);
  assert.deepEqual([(await r.json()).held.by, actionsOf(w.m)[0].by], ['page', 'page']); await two.end(); assert.equal(w.file(CABLE), '9000'); assert.notEqual(heldOf(contextOf(w.m, { guard: () => {} })), null, 'read with the clock of the machine, as the servers do'); await one.end(); assert.equal(w.file(CABLE), '1500');
});

test('the page gets an object only with the key, and with the key alone changes nothing', async (t) => {
  const { m } = world(t); const token = 'a-token-of-the-right-size'; const start = async (more) => { const s = createServer(handler(m, more)); await new Promise((done) => { s.listen(0, '127.0.0.1', done); }); t.after(() => { s.close(); s.closeAllConnections(); }); return (path, options = {}) => fetch(`http://127.0.0.1:${s.address().port}${path}`, options); };
  const look = async (key) => ({ key, kind: 'world' }); const own = { authorization: `Bearer ${token}` }; const get = await start({ token, allow: [], atlas: look });
  assert.equal((await get('/api/object?key=processes')).status, 401); const r = await get('/api/object?key=processes', { headers: own }); assert.deepEqual([r.status, (await r.json()).kind], [200, 'world']); const s = await (await get('/api/state', { headers: own })).json(); assert.deepEqual([s.explore, s.may], [true, false]);
  assert.equal((await get('/api/action', { method: 'POST', headers: { ...own, 'content-type': 'application/json' }, body: '{"verb":"undo"}' })).status, 403);
  const open = await start({ token: null }); assert.equal((await open('/api/object?key=processes')).status, 403); assert.equal((await (await open('/api/state')).json()).explore, false); const bare = await start({ token: null, atlas: look }); assert.equal((await bare('/api/object')).status, 403);
});
