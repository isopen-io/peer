import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { main } from '../src/tool.mjs';
import { kernel, madeUp } from '../src/tool.mjs';
import { handler, serve } from '../src/serve.mjs';
import { savedState } from '../src/tool.mjs';
import { world } from '../../../tools/sonde/test/help.mjs';

const TOKEN = 'a-token-of-the-right-size'; const SWAP = 'proc/sys/vm/swappiness'; const CABLE = 'sys/class/net/enp0s31f6/mtu';
const open = async (t, given = {}, more) => {
  const w = world(t, more); const answers = handler(given.saved ? null : w.m, { played: kernel(w.base), ...madeUp({ heard: w.heard }), ...w.clocks, ...given }); const server = createServer(answers);
  await new Promise((done) => server.listen(0, '127.0.0.1', done)); const base = `http://127.0.0.1:${server.address().port}`; t.after(() => { server.close(); server.closeAllConnections(); });
  const mine = given.token ? { authorization: `Bearer ${given.token}` } : {};
  const get = async (path, headers = mine) => { const r = await fetch(base + path, { headers }); return { code: r.status, text: await r.text() }; };
  const act = async (body, headers = mine) => { const r = await fetch(`${base}/api/action`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }); return { code: r.status, ...await r.json() }; };
  return { ...w, get, act, tick: answers.tick, state: async () => JSON.parse((await get('/api/state')).text) };
};
const set = (setting, value, more) => ({ verb: 'set', setting, value, ...more });

test('the state keeps its parts and gains domains, settings, services and what waits', async (t) => {
  const { state, get } = await open(t); const s = await state();
  for (const part of ['machine', 'findings', 'devices', 'drivers', 'modules', 'temperatures', 'disks', 'networks', 'actions', 'may', 'demo', 'domains', 'settings', 'services', 'held']) assert.ok(part in s, part);
  assert.deepEqual([s.may, s.held, s.domains.some((d) => d.may)], [false, null, false]); assert.equal(JSON.parse((await get('/api/settings')).text)['kernel.swappiness'].value, 10); assert.equal((await get('/api/held')).text, 'null');
});

test('set, service, keep and undo: without apply the plan, with it the change', async (t) => {
  const { act, file, state, heard } = await open(t, { token: TOKEN, allow: ['kernel', 'network', 'services'] });
  const would = await act(set('kernel.swappiness', 30)); assert.deepEqual([would.code, would.writes[0].text, would.was, file(SWAP)], [200, '30', 10, '10']);
  const done = await act(set('kernel.swappiness', 30, { apply: true, keep: true })); assert.deepEqual([done.code, done.now, done.kept, file(SWAP)], [200, 30, true, '30']);
  const back = await act({ verb: 'undo', action: done.action, apply: true }); assert.deepEqual([back.code, back.now, file(SWAP)], [200, 10, '10']);
  const mtu = await act(set('network.mtu.enp0s31f6', 9000, { apply: true })); assert.equal((await state()).held.action, mtu.action);
  assert.equal((await act({ verb: 'keep', action: mtu.action })).verb, 'keep'); assert.notEqual((await state()).held, null, 'asked without apply, nothing is answered');
  assert.equal((await act({ verb: 'keep', action: mtu.action, apply: true })).code, 200); assert.equal((await state()).held, null);
  const stop = await act({ verb: 'service', unit: 'cups.service', do: 'stop', apply: true }); assert.equal(stop.now, 'inactive'); assert.ok(heard.some((w) => w.join(' ') === 'systemctl stop -- cups.service'));
  const s = await state(); assert.equal(s.services.find((u) => u.unit === 'cups.service').runs, 'inactive'); assert.equal(s.actions[0].by, 'page'); assert.equal('texts' in s.actions[0], false);
  // Asked what it would do, a refusal is the answer; asked to do it, a failure.
  assert.equal((await act(set('kernel.swappiness', 900))).code, 200); assert.equal((await act(set('kernel.swappiness', 900, { apply: true }))).code, 409); assert.deepEqual((await act(set('network.mtu.wlan0', 1400))).confirm, 'wlan0');
});

test('a change nobody answers is put back by the server\'s own clock', async (t) => {
  const { act, file, clock, tick, state } = await open(t, { token: TOKEN, allow: ['network'] }); await act(set('network.mtu.enp0s31f6', 9000, { apply: true })); tick(); assert.equal(file(CABLE), '9000');
  clock.at += 60_000; tick(); assert.equal(file(CABLE), '1500'); const s = await state(); assert.deepEqual([s.held, s.actions[0].by, s.actions[1].undone], [null, 'clock', true]);
});

test('a token changes only the domains it was given, whatever way it asks', async (t) => {
  const { act, file, state, ctx } = await open(t, { token: TOKEN, allow: ['kernel'] }, { past: true }); const s = await state(); assert.deepEqual(s.domains.filter((d) => d.may).map((d) => d.id), ['kernel']); assert.equal(s.may, false);
  for (const body of [set('power.turbo', false), { verb: 'service', unit: 'cups.service', do: 'stop' }, { verb: 'bind', bus: 'pci', device: '0000:08:00.0' }, { verb: 'undo', action: '91ab6e02-0000-4000-8000-000000000003' }]) for (const apply of [true, false]) { const r = await act({ ...body, apply }); assert.equal(r.code, 403, body.verb); assert.match(r.refused[0], /may change kernel, not/); }
  assert.equal((await act({ verb: 'undo', apply: true })).code, 200, 'the last one is of the kernel'); assert.equal(file(SWAP), '60'); assert.ok(ctx);
  const devices = await open(t, { token: TOKEN }); assert.equal((await devices.act(set('kernel.swappiness', 30))).code, 403, '--allow-bind means devices only');
});

test('without its token nothing is read nor changed; without any, everything is read and nothing changed', async (t) => {
  const { act, get, file } = await open(t, { token: TOKEN, allow: ['kernel'] });
  for (const headers of [{}, { authorization: 'Bearer wrong' }, { authorization: TOKEN }]) { assert.equal((await act(set('kernel.swappiness', 30, { apply: true }), headers)).code, 401); for (const path of ['/api/state', '/api/settings', '/api/devices', '/api/nothing']) assert.equal((await get(path, headers)).code, 401, path); assert.equal((await get('/', headers)).code, 200); assert.equal((await get('/app.js', headers)).code, 200); }
  const closed = await open(t); assert.equal((await closed.act(set('kernel.swappiness', 30, { apply: true }))).code, 403); assert.deepEqual([file(SWAP), closed.file(SWAP)], ['10', '10']); assert.equal((await closed.get('/api/state')).code, 200);
  for (const body of [{ verb: 'keep' }, { verb: 'undo', action: { a: 1 } }, { verb: 'undo', action: '' }, { verb: 'format' }, { verb: '__proto__' }]) assert.equal((await act({ ...body, apply: true })).code, 400, JSON.stringify(body)); assert.equal((await act(set('__proto__.x', 1))).code, 403);
});

test('a state saved by "scan --json" is shown read-only, and what is not one is not', async (t) => {
  const w = world(t); const said = []; assert.equal(await main(['scan', '--json', '--root', w.root], { print: (x) => said.push(x), env: {} }), 0);
  const saved = savedState(said[0]); const { state, act } = await open(t, { saved }); const s = await state(); assert.deepEqual([s.saved, s.machine.name, s.settings['kernel.swappiness'].value, s.settings['kernel.swappiness'].writable, s.may], [true, 'demo-laptop', 10, false, false]);
  assert.equal((await act(set('kernel.swappiness', 30, { apply: true }))).code, 403); assert.deepEqual(savedState('{"machine":{},"devices":[]}').domains, [], 'one of the first Sonde has no domains');
  for (const text of ['', '[]', 'null', '{}', '{"machine":null,"devices":[]}']) assert.throws(() => savedState(text), text);
  writeFileSync(join(w.root, 'bad.json'), 'x'); const run = (...a) => main(a, { print: () => {}, env: {}, page: serve }); assert.equal(await run('serve', '--state', join(w.root, 'bad.json')), 1); assert.equal(await run('serve', '--state', join(w.root, 'none')), 1); assert.equal(await run('serve', '--state', 'x', '--allow', 'kernel'), 2);
});

test('whoever ends the server gets back what waited for an answer', async (t) => {
  const w = world(t); const said = []; let port; const ended = serve(w.m, { port: 0, allow: ['network'], played: kernel(w.base), ...madeUp(), guard: () => {}, close: () => {}, print: (x) => { said.push(x); port ??= x.match(/^http:\/\/127\.0\.0\.1:(\d+)\/#(.+)$/)?.slice(1); } });
  while (!port) await new Promise((r) => setTimeout(r, 5));
  const r = await fetch(`http://127.0.0.1:${port[0]}/api/action`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${port[1]}` }, body: JSON.stringify(set('network.mtu.enp0s31f6', 9000, { apply: true })) }); assert.equal(r.status, 200); assert.equal(w.file(CABLE), '9000');
  process.emit('SIGTERM'); assert.equal(await ended, 0); assert.equal(w.file(CABLE), '1500'); assert.match(said.join('\n'), /was put back/); assert.match(said.join('\n'), /may change: network/);
});
