// The invented fleet: it answers like the real server, in each role, and moves in memory only.

import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

const home = mkdtempSync(join(tmpdir(), 'peer-demo-')); process.env.PEER_HOME = home;
const { ANA, demo, demoServer } = await import('../src/console-demo.mjs');
const { ANSWERS, fits } = await import('../src/console-shapes.mjs');
const { listen } = await import('../src/dashboard.mjs');
const { asking } = await import('../templates/dashboard/key.js');
after(() => rmSync(home, { recursive: true, force: true }));

const serving = async (work) => {
  let at = 1_800_000_000_000; const server = demoServer({ clock: () => at, wait: 5 }); const port = await listen(server, 0);
  const as = (key) => asking({ key: () => key, at: `127.0.0.1:${port}`, ask: (p, o) => fetch(`http://127.0.0.1:${port}${p}`, o) });
  try { return await work(as, (ms) => { at += ms; }); } finally { server.close(); server.closeAllConnections(); }
};
const fit = (shape, value) => assert.deepEqual(fits(shape, value), []);
const refused = (code) => (e) => e.code === code;

test('every address answers what its shape says, in each role, or refuses what the role may not see', () => serving(async (as) => {
  const PATHS = Object.keys(ANSWERS).filter((a) => a.startsWith('GET ') && a !== 'GET /who').map((a) => [a, a.slice(4).replace(':name', 'desk')]);
  for (const [role, sees] of [['owner', PATHS.length], ['admin', PATHS.length], ['user', 3]]) {
    let n = 0; for (const [address, path] of PATHS) { try { fit(ANSWERS[address], await as(`demo=${role}`)(path)); n += 1; } catch (e) { if (e.code !== 403) throw e; } }
    assert.equal(n, sees, role);
  }
}));
test('the fleet shows every state, and one silent instance hides nothing of the others', () => serving(async (as) => {
  const call = as('demo=owner'); const { instances } = await call('/fleet.json'); const { sessions, missing } = await call('/sessions.json');
  assert.deepEqual(instances.map((i) => i.link?.state ?? i.loop), ['working', 'ok', 'ok', 'unreachable', 'clock', 'none']); assert.deepEqual(new Set(instances.map((i) => i.loop)), new Set(['working', 'idle', 'paused', null])); assert.deepEqual(missing, ['loft', 'van']);
  assert.deepEqual(new Set(sessions.map((s) => s.turn)), new Set(['yours', 'peer', 'work', 'over'])); assert.deepEqual(new Set(sessions.map((s) => s.status)), new Set(['asks', 'proposed', 'thinking', 'failed', 'accepted', 'cancelled']));
  for (const s of sessions) { const read = await call(`/instances/${s.instance}/requests/${s.project}/${s.id}`); assert.deepEqual([read.status, read.count, read.events.length], [s.status, s.count, s.count], s.id); fit('by?', read.by); }
  const state = await call('/instances/desk/state.json'); assert.equal(state.now[0].stage, 'code'); assert.ok(state.waiting.some((w) => w.talk)); assert.ok(state.projects[0].tasks.length > 0); await assert.rejects(call('/instances/loft/state.json'), refused(502)); await assert.rejects(call('/instances/nowhere/state.json'), refused(404));
}));
test('a session is opened without naming a machine, answered, accepted, and followed to its pull request', () => serving(async (as, later) => {
  const call = as('demo=user'); const made = await call('/sessions', { body: { repo: 'acme/shop', text: 'Let people save a cart for later' } }); fit('placed', made); assert.equal(made.instance, 'tower'); assert.match(made.why, /less waiting than desk/); assert.equal(made.session.turn, 'peer');
  const path = `/instances/tower/requests/storefront/${made.session.id}`; const early = await call(path); assert.equal(early.status, 'thinking');
  later(5000); const asks = await call(`${path}?after=${early.count}&wait=30`); assert.equal(asks.status, 'asks'); assert.equal(asks.questions.length, 2);
  await call(`${path}/messages`, { body: { text: 'Everybody' } }); later(5000); const plan = await call(path); assert.equal(plan.status, 'proposed');
  await call(`${path}/messages`, { body: { text: 'Shorter please' } }); later(5000); assert.equal((await call(path)).proposal.revision, 2, 'a change asked for makes another revision');
  await assert.rejects(call(`${path}/accept`, { body: { revision: 1 }, code: '111111' }), refused(409)); await assert.rejects(call(`${path}/accept`, { body: { revision: 2 } }), refused(401)); await assert.rejects(call(`${path}/accept`, { body: { revision: 2 }, code: '000000' }), refused(401));
  assert.equal((await call(`${path}/accept`, { body: { revision: 2 }, code: '123456' })).status, 'accepted'); later(20_000);
  const mine = async () => { const all = await call('/sessions.json'); fit('sessions', all); return all.sessions.find((s) => s.id === made.session.id && s.instance === 'tower'); };
  assert.equal((await mine()).turn, 'work'); later(60_000); const end = await mine(); assert.equal(end.task.stage, 'open'); assert.match(end.task.url, /^https:\/\//); fit('session', end);
}));
test('who may only talk sees their own sessions, and nothing else moves', () => serving(async (as) => {
  const call = as('demo=user'); const { sessions } = await call('/sessions.json'); assert.ok(sessions.length > 3); assert.ok(sessions.every((s) => s.by.person === 'leo'));
  await assert.rejects(call('/instances/tower/requests/api/r9'), refused(403)); await assert.rejects(call('/instances/desk/pause', { body: {}, code: '222222' }), refused(403)); await assert.rejects(call('/links/out/tower', { method: 'DELETE', code: '222222' }), refused(403));
}));
test('an administrator follows, invites and removes, pauses and retries, with a code each time', () => serving(async (as) => {
  const call = as('demo=admin'); const one = (path, code, more = {}) => call(path, { body: {}, code, ...more });
  await assert.rejects(one('/links', '100001', { body: { invitation: 'hello' } }), refused(400)); for (const [at, code] of [['nook.example.net', '100011'], ['http://203.0.113.4:8010', '100012']]) await assert.rejects(one('/links', code, { body: { invitation: 'peer-link:abcdefghij', as: 'nook', at } }), refused(400), 'as the real one refuses it'); await one('/links', '100002', { body: { invitation: 'peer-link:abcdefghij', as: 'nook' } });
  const invited = await one('/links/in', '100003', { body: { name: 'shed', may: ['read'], projects: [] } }); fit('invited', invited); let links = await call('/links.json'); fit('links', links); assert.ok(links.out.some((l) => l.name === 'nook')); assert.ok(links.in.some((l) => l.name === 'shed' && l.expires));
  fit('fleet', await call('/fleet.json')); await one('/links/out/nook', '100004', { method: 'DELETE', body: null }); links = await call('/links.json'); assert.ok(!links.out.some((l) => l.name === 'nook')); await assert.rejects(one('/links/out/tower', '100004', { method: 'DELETE', body: null }), refused(401), 'a code serves once');
  await one('/instances/tower/pause', '100005'); assert.equal((await call('/fleet.json')).instances.find((i) => i.name === 'tower').loop, 'paused'); await one('/instances/tower/resume', '100006');
  await one('/instances/desk/retry/handbook/r2', '100007'); assert.equal((await call('/sessions.json')).sessions.find((s) => s.project === 'handbook' && s.id === 'r2').task.stopped, null); const { lines } = await call('/journal.json'); assert.match(lines[0].what, /retried r2/);
}));
test('a person signs in with a code from their own address, after the server has proved to know them; a session ends', () => serving(async (as, later) => {
  const door = as({ person: `${ANA.person}.${ANA.key}` }); await assert.rejects(door('/signin', { body: { code: '000000' } }), refused(401)); const made = await door('/signin', { body: { code: '654321' } }); fit('signin', made);
  const mine = as({ session: made.session }); assert.deepEqual((await mine('/me')).as, { person: 'ana' }); await assert.rejects(as({ person: 'ana.another-key-altogether' })('/signin', { body: { code: '654322' } }), refused('stranger')); await assert.rejects(as('demo=nobody')('/me'), refused(401));
  later(13 * 3_600_000); await assert.rejects(mine('/me'), refused(401)); const again = as({ session: (await door('/signin', { body: { code: '654323' } })).session }); await again('/signin', { method: 'DELETE' }); await assert.rejects(again('/me'), (e) => [401, 'stranger'].includes(e.code));
}));
test('it writes nothing in the home of Peer, and says what it expects', async () => { await assert.rejects(demo(['--port', 'x']), /--demo \[--port/); await assert.rejects(demo(['x']), /--demo/); assert.deepEqual(readdirSync(home), []); });
