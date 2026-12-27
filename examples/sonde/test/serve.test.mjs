import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { kernel, laptop, tree } from '../src/demo.mjs';
import { machineAt } from '../src/root.mjs';
import { handler } from '../src/serve.mjs';

const TOKEN = 'a-token-of-the-right-size'; const READER = '0000:08:00.0'; const DISK = '0000:04:00.0';
const world = async (t, token) => {
  const root = tree(laptop()); const m = machineAt(root); const server = createServer(handler(m, { token, played: kernel(m.base) }));
  await new Promise((done) => server.listen(0, '127.0.0.1', done)); const { port } = server.address();
  t.after(() => { server.close(); server.closeAllConnections(); rmSync(root, { recursive: true, force: true }); });
  // Started with a token, reading asks for it too: this browser has it, unless a test says otherwise.
  const call = (path, { method = 'GET', headers: given = {}, body } = {}) => new Promise((done, fail) => {
    const headers = { ...(token ? { authorization: `Bearer ${token}` } : {}), ...given };
    const q = request({ port, host: '127.0.0.1', path, method, headers }, (r) => { let text = ''; r.on('data', (b) => { text += b; }); r.on('end', () => done({ code: r.statusCode, headers: r.headers, text, json: () => JSON.parse(text) })); });
    q.on('error', fail); q.end(body);
  });
  const act = (body, headers = {}) => call('/api/action', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}`, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
  return { root, m, call, act, wrote: () => readFileSync(join(root, 'sys/bus/pci/drivers/rtsx_pci/bind'), 'utf8') };
};
const bind = { verb: 'bind', bus: 'pci', device: READER };

test('it reads: the page, the whole state, and one part of it', async (t) => {
  const { call } = await world(t, null); const page = await call('/');
  assert.equal(page.code, 200); assert.match(page.headers['content-security-policy'], /default-src 'none'/); assert.doesNotMatch(page.text, /https?:\/\//, 'no outside resource');
  assert.equal((await call('/api/state')).json().may, false); assert.equal((await call('/api/devices')).json().length, 22);
  for (const [path, code] of [['/app.js', 200], ['/style.css', 200], ['/icon.svg', 200], ['/../package.json', 404], ['/api/nothing', 404], ['/api/constructor', 404], ['/%2e%2e/src/cli.mjs', 404]]) assert.equal((await call(path)).code, code, path);
  assert.equal((await call('/api/state', { method: 'DELETE' })).code, 405);
});

test('a page of another site, or another name for this machine, gets nothing', async (t) => {
  const { call, act, wrote } = await world(t, TOKEN);
  for (const host of ['evil.example', 'evil.example:7333', '127.0.0.1.evil.example', '192.168.1.4']) assert.equal((await call('/api/state', { headers: { host } })).code, 403, host);
  assert.equal((await call('/api/state', { headers: { host: 'localhost:9000' } })).code, 200, 'an SSH tunnel may use another port');
  assert.equal((await call('/api/state')).headers['access-control-allow-origin'], undefined);
  assert.equal((await act({ ...bind, apply: true }, { 'content-type': 'text/plain' })).code, 415); assert.equal(wrote(), '');
});

test('it writes nothing when it only reads, nor without the token', async (t) => {
  const closed = await world(t, null); assert.equal((await closed.act({ ...bind, apply: true })).code, 403); assert.equal(closed.wrote(), '');
  const { act, call, wrote } = await world(t, TOKEN);
  for (const authorization of ['', 'Bearer', 'Bearer wrong', TOKEN]) assert.equal((await act({ ...bind, apply: true }, { authorization })).code, 401);
  assert.equal((await call('/api/action')).code, 405);
  for (const body of ['', '{', '[]', 'null', JSON.stringify({ verb: 'x'.repeat(5000) }), { verb: 'format' }]) assert.equal((await act(body)).code, 400);
  assert.equal(wrote(), '');
});

test('with the token: what it would write, the write, the undo, and the same refusals as the command line', async (t) => {
  const { act, call, wrote } = await world(t, TOKEN);
  const would = await act(bind); assert.equal(would.code, 200); assert.equal(would.json().write.text, READER); assert.equal(wrote(), '');
  assert.equal((await act({ ...bind, apply: true })).json().now, 'rtsx_pci'); assert.equal(wrote(), READER);
  assert.equal((await call('/api/actions')).json()[0].state, 'done');
  assert.equal((await act({ verb: 'undo', apply: true })).json().now, null); assert.equal((await act({ verb: 'undo', apply: true })).code, 409);
  const disk = { verb: 'unbind', bus: 'pci', device: DISK, apply: true };
  for (const knows of [undefined, true, READER]) assert.equal((await act({ ...disk, knows })).code, 409);
  assert.equal((await act({ ...bind, device: `../${READER}`, apply: true })).code, 409); assert.equal((await act({ ...bind, device: { a: 1 }, apply: true })).code, 409);
});
