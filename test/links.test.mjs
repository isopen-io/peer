// Two instances on this machine, each a process of its own with its own home: a link made, used, refused and ended.
import { agents, home, host, origin } from './scene.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, request as call } from 'node:http';
import { connect } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { after, test } from 'node:test';

const { setValue } = await import('../src/config.mjs');
const { fits } = await import('../src/interfaces/console/console-shapes.mjs');
const { helloKey, invitationText, linkKey, readInvitation, signAnswer, signedHeaders } = await import('../src/interfaces/links/link-rules.mjs');
const { exchange } = await import('../src/interfaces/links/link-ask.mjs');
const { doctorLines, follow, linksRoute, removeOut, selfName } = await import('../src/interfaces/links/links.mjs');
const { nonceKeeper } = await import('../src/interfaces/links/link-store.mjs');

const CLI = join(host.APP, 'src/cli.mjs'); const url = (f) => JSON.stringify(new URL(`../src/${f}`, import.meta.url).href);
// An instance: its page, a clock the test moves, and its own functions, called from here.
const PROGRAM = `
  const real = Date.now; let skew = 0; Date.now = () => real() + skew;
  const { dashboardServer, listen } = await import(${url('interfaces/console/dashboard.mjs')}); const { machine } = await import(${url('config.mjs')});
  const links = await import(${url('interfaces/links/links.mjs')}); const { token } = await import(${url('interfaces/api.mjs')});
  await listen(dashboardServer({ state: async () => ({}) }), machine().dashboard.port);
  process.on('message', async ({ id, name, args }) => {
    if (name === 'skew') { skew = args[0]; return process.send({ id, value: true }); }
    try { process.send({ id, value: (await links[name](...args)) ?? null }); } catch (e) { process.send({ id, error: e.message }); }
  });
  process.send({ ready: token() });`;
const made = [];
after(async () => { for (const i of made) { await i.stop(); rmSync(i.home, { recursive: true, force: true }); } });
// The system may give a port again as soon as it is closed: never the same one twice here.
const given = new Set();
const free = () => new Promise((done) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => { if (given.has(port)) done(free()); else { given.add(port); done(port); } }); }); });
const instance = async (name, { write = true, hosts = [] } = {}) => {
  const home = realpathSync(mkdtempSync(join(homedir(), '.peer-test-link-'))); const port = await free(); let child; let count = 0; const waiting = new Map();
  writeFileSync(join(home, 'peer.yaml'), `engine: { port: ${await free()} }\ndashboard: { port: ${port}, write: ${write}, hosts: [${hosts}] }\nprojects: { shop: { repo: me/shop }, other: { repo: me/other } }\n`);
  mkdirSync(join(home, 'console')); writeFileSync(join(home, 'console/self.json'), JSON.stringify({ name }));
  const it = {
    name, home, port, at: `http://127.0.0.1:${port}`, said: '',
    links: () => JSON.parse(readFileSync(join(home, 'console/links.json'), 'utf8')),
    // What a hub would keep, changed behind its back.
    keep: (change) => { const f = join(home, 'console/links.json'); writeFileSync(f, JSON.stringify(change(JSON.parse(readFileSync(f, 'utf8')))), { mode: 0o600 }); },
    start: () => new Promise((done, fail) => {
      child = spawn(process.execPath, ['--input-type=module', '-e', PROGRAM], { env: { ...process.env, PEER_HOME: home }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
      child.stdout.on('data', (b) => { it.said += b; }); child.stderr.on('data', (b) => { it.said += b; }); child.once('exit', () => fail(new Error(it.said)));
      child.on('message', ({ ready, id, value, error }) => { if (ready) { it.token = ready; done(); } else { const w = waiting.get(id); waiting.delete(id); if (error) w.fail(new Error(error)); else w.done(value); } });
    }),
    stop: () => new Promise((done) => { if (!child || child.exitCode !== null) return done(); child.once('exit', done); child.kill(); return undefined; }),
    call: (fn, ...args) => new Promise((done, fail) => { count += 1; waiting.set(count, { done, fail }); child.send({ id: count, name: fn, args }); }),
    page: async (method, path, body) => { const a = await fetch(`${it.at}${path}`, { method, headers: { authorization: `Bearer ${it.token}`, 'content-type': 'application/json', connection: 'close' }, body: body && JSON.stringify(body) }); return { status: a.status, body: await a.json() }; },
    peer: (args, input = '') => new Promise((done) => { let text = ''; const p = spawn(process.execPath, [CLI, ...args], { env: { ...process.env, PEER_HOME: home } }); p.stdout.on('data', (b) => { text += b; }); p.stderr.on('data', (b) => { text += b; }); p.on('close', (code) => done({ code, text })); p.stdin.end(input); }),
  };
  made.push(it); await it.start(); return it;
};
const linked = async ({ may = ['read', 'talk'], projects = ['me/shop'], ...more } = {}) => {
  const [tower, laptop] = await Promise.all([instance('tower', more), instance('laptop')]);
  const { invitation } = (await tower.page('POST', '/links/in', { name: 'laptop', may, projects })).body;
  const followed = await laptop.page('POST', '/links', { invitation, at: tower.at }); assert.equal(followed.status, 201, JSON.stringify(followed.body));
  return { tower, laptop, invitation, followed: followed.body };
};
// The very bytes of a request, so that a test sends them twice, or changes one.
const bytesOf = (key, { method = 'GET', path = '/own/hello', body, at = Date.now(), hub = 'laptop', nonce = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('') }) => { const text = body === undefined ? '' : JSON.stringify(body); return { method, path, text, nonce, headers: { ...signedHeaders(key, { hub, method, target: path, at, nonce, body: text }), 'content-type': 'application/json' } }; };
const send = (port, { method, path, headers, text }) => new Promise((done, fail) => { const r = call({ host: '127.0.0.1', port, method, path, headers, agent: false }, (a) => { let t = ''; a.on('data', (b) => { t += b; }); a.on('end', () => done({ status: a.statusCode, proof: a.headers['x-peer-proof'], text: t })); }); r.on('error', fail); r.end(text); });
const proven = (key, nonce, a) => a.proof === signAnswer(key, { nonce, status: a.status, body: a.text });
// A program that is not Peer. `answer` may be changed by the test; `heard` is what reached it.
const stranger = async () => { const it = { heard: [], answer: (q, r) => r.end('{}') }; const s = createServer((q, r) => { let text = ''; q.on('data', (b) => { text += b; }); q.on('end', () => { it.heard.push({ url: q.url, headers: q.headers, text }); it.answer(q, r); }); }); it.port = await new Promise((d) => { s.listen(0, '127.0.0.1', () => d(s.address().port)); }); it.close = () => { s.close(); s.closeAllConnections(); }; return it; };

test('an invitation, a hello, and the hub hears its instance: both sides show the same key', async () => {
  const { tower, laptop, invitation, followed } = await linked();
  assert.deepEqual(fits('link', followed), []); assert.deepEqual([followed.name, followed.state, followed.may, followed.projects, followed.address], ['tower', 'ok', ['read', 'talk'], ['me/shop'], tower.at]);
  const said = await laptop.call('ask', 'tower', { path: '/own/hello' }); assert.deepEqual([said.state, said.status, said.body.name], ['ok', 200, 'tower']); assert.match(said.body.version, /^\d/); assert.equal(typeof said.body.at, 'number');
  const [there, here] = [(await tower.page('GET', '/links.json')).body, (await laptop.page('GET', '/links.json')).body];
  assert.deepEqual([fits('links', there), fits('links', here)], [[], []]); assert.equal(there.in[0].fingerprint, here.out[0].fingerprint); assert.equal(typeof there.in[0].seen, 'number'); assert.match(tower.said, new RegExp(here.out[0].fingerprint));
  assert.deepEqual([there.name, there.port, there.addresses, here.out[0].state], ['tower', tower.port, [], 'ok']);
  const { secret } = readInvitation(invitation);
  for (const i of [tower, laptop]) { assert.ok(!readFileSync(join(i.home, 'console/links.json'), 'utf8').includes(secret), 'forgotten on both sides'); assert.equal(statSync(join(i.home, 'console/links.json')).mode & 0o077, 0); assert.ok(!i.said.includes(secret)); assert.doesNotMatch(readFileSync(join(i.home, 'console/journal.jsonl'), 'utf8'), new RegExp(`${secret}|${invitation}`)); }
  assert.deepEqual((await laptop.call('followed')).map((l) => Object.keys(l).sort()), [['address', 'fingerprint', 'may', 'me', 'name', 'projects', 'since']]); assert.deepEqual(fits('health', await laptop.call('healthOf', 'tower')), []);
  assert.equal((await laptop.page('POST', '/links', { invitation, as: 'tower' })).status, 409, 'already followed'); assert.equal((await tower.page('POST', '/links/in', { name: 'laptop' })).status, 409);
});
test('before a good signature: a bare 401; after it: a refusal that carries its proof', async () => {
  const { tower, laptop } = await linked({ may: ['talk'] }); const { key } = laptop.links().out.tower; const to = (x) => send(tower.port, x);
  const good = bytesOf(key, {}); const a = await to(good); assert.equal(a.status, 200); assert.ok(proven(key, good.nonce, a));
  for (const [why, x] of [['wrong key', bytesOf('00'.repeat(32), {})], ['not a hub', bytesOf(key, { hub: 'nobody' })], ['a changed address', { ...bytesOf(key, {}), path: '/own/state.json' }], ['changed words', { ...bytesOf(key, { method: 'POST', path: '/own/requests/shop', body: { text: 'a' } }), text: '{"text":"b"}' }], ['no signature', { ...good, headers: { authorization: 'PeerLink laptop' } }], ['too long', { ...bytesOf(key, { method: 'POST', path: '/own/requests/shop' }), text: 'x'.repeat(200_000) }]]) {
    const r = await to(x).catch(() => ({ status: 401 })); assert.equal(r.status, 401, why); assert.equal(r.proof, undefined, why);
  }
  const refused = async (x, status, words) => { const r = await to(x); assert.equal(r.status, status, r.text); assert.match(r.text, words); assert.ok(proven(key, x.nonce, r), 'proven'); };
  await refused(bytesOf(key, { at: Date.now() - 100_000 }), 401, /90 seconds/); await refused(good, 409, /already made/);
  await refused(bytesOf(key, { path: '/own/state.json' }), 403, /does not give ."read/); await refused(bytesOf(key, { path: '/own/requests/other' }), 403, /does not name that project/);
  await refused(bytesOf(key, { method: 'POST', path: '/own/pause', body: {} }), 403, /does not give ."control/); await refused(bytesOf(key, { path: '/links.json' }), 403, /never through a link/); await refused(bytesOf(key, { method: 'POST', path: '/links/in', body: { name: 'x' } }), 403, /never through a link/); await refused(bytesOf(key, { path: '/state.json' }), 403, /never/);
  // As the hub sees them.
  assert.deepEqual(await laptop.call('ask', 'tower', { path: '/own/state.json' }).then(({ state, status }) => [state, status]), ['refused', 403]);
  await laptop.call('skew', -200_000); const late = await laptop.call('ask', 'tower', { path: '/own/hello' }); assert.equal(late.state, 'clock'); assert.match(late.error, /90 seconds/);
  assert.equal((await laptop.call('ask', 'tower', { path: '/own/hello' })).state, 'clock', 'it never takes the other clock');
});
test('a change is made once, even after a restart, and none while the past cannot be read', async () => {
  const { tower, laptop } = await linked(); const { key } = laptop.links().out.tower; const change = () => bytesOf(key, { method: 'POST', path: '/own/requests/shop/r9/cancel', body: {} });
  const x = change(); assert.doesNotMatch((await send(tower.port, x)).text, /already made/); assert.match((await send(tower.port, x)).text, /already made/);
  await tower.stop(); await tower.start(); const again = await send(tower.port, x); assert.equal(again.status, 409); assert.match(again.text, /already made/); assert.ok(proven(key, x.nonce, again));
  writeFileSync(join(tower.home, 'console/nonces.jsonl'), '{"at":1'); const no = await send(tower.port, change()); assert.equal(no.status, 503); assert.match(no.text, /three minutes/);
  assert.equal((await laptop.call('ask', 'tower', { path: '/own/hello' })).state, 'ok', 'reading goes on');
});
test('the nonces: three minutes blind, then changes go on; the old ones are forgotten', async () => {
  let now = 1_800_000_000_000; const file = join(home, `nonces-${process.pid}`); const fresh = nonceKeeper({ clock: () => now, file });
  try {
    assert.equal(await fresh('a', true), null); assert.equal((await fresh('a', true)).code, 409); now += 180_000; assert.equal(await fresh('b', true), null); assert.doesNotMatch(readFileSync(file, 'utf8'), /"a"/);
    writeFileSync(file, 'broken'); assert.equal((await fresh('c', true)).code, 503); now += 179_999; assert.equal((await fresh('c', true)).code, 503); assert.equal(await fresh('c', false), null); now += 1; assert.equal(await fresh('d', true), null); assert.equal((await fresh('d', true)).code, 409);
  } finally { rmSync(file, { force: true }); }
});
test('a link removed is unknown at once, from either side', async () => {
  const { tower, laptop } = await linked();
  assert.equal((await tower.page('DELETE', '/links/in/laptop')).status, 200); const a = await laptop.call('ask', 'tower', { path: '/own/hello' }); assert.equal(a.state, 'unknown'); assert.equal(a.body, undefined);
  assert.equal((await laptop.page('DELETE', '/links/out/tower')).body.told, false); assert.equal((await laptop.page('DELETE', '/links/out/tower')).status, 404);
  const { invitation } = (await tower.page('POST', '/links/in', { name: 'laptop' })).body; assert.equal((await laptop.page('POST', '/links', { invitation, as: 'attic', at: tower.at })).status, 201);
  assert.deepEqual((await laptop.page('DELETE', '/links/out/attic')).body, { done: true, told: true }); assert.deepEqual(tower.links().in, {}); assert.match(tower.said, /laptop no longer follows/);
});
test('an instance that is read-only is read, and nothing more; a link changes 60 times an hour', async () => {
  const { tower, laptop } = await linked({ write: true }); const cancel = { method: 'POST', path: '/own/requests/shop/r9/cancel', body: {} };
  const codes = []; for (let i = 0; i < 61; i += 1) codes.push((await laptop.call('ask', 'tower', cancel)).status);
  assert.ok(codes.slice(0, 60).every((c) => c !== 429 && c !== 403), codes.join(' ')); assert.equal(codes[60], 429);
  writeFileSync(join(tower.home, 'peer.yaml'), readFileSync(join(tower.home, 'peer.yaml'), 'utf8').replace('write: true', 'write: false'));
  const no = await laptop.call('ask', 'tower', cancel); assert.equal(no.status, 403); assert.match(no.error, /read-only/); assert.equal((await laptop.call('healthOf', 'tower')).state, 'ok', 'the link itself holds');
  assert.equal((await tower.page('POST', '/links/in', { name: 'attic' })).status, 403); assert.equal((await tower.page('DELETE', '/links/in/laptop')).status, 403); assert.equal((await tower.page('GET', '/links.json')).status, 200);
  assert.equal((await laptop.page('DELETE', '/links/out/tower')).body.told, true, 'to leave asks for nothing');
});
test('what does not prove itself is shown nothing and hears no words: another program, a redirect, an endless answer, silence', async () => {
  const { laptop } = await linked(); const other = await stranger(); const elsewhere = await stranger(); const { key } = laptop.links().out.tower; let now = 0;
  laptop.keep((s) => ({ ...s, out: { tower: { ...s.out.tower, address: `http://127.0.0.1:${other.port}` } } }));
  // Each time after the longest rest of an instance that fails.
  const ask = async (what = { path: '/own/hello' }) => { now += 61_000; await laptop.call('skew', now); return laptop.call('ask', 'tower', what); };
  try {
    const none = await ask(); assert.deepEqual([none.state, none.body, none.status], ['unknown', undefined, undefined]);
    const before = other.heard.length; const words = await ask({ method: 'POST', path: '/own/requests/shop', body: { text: 'my secret plan' } }); assert.equal(words.state, 'unknown');
    assert.deepEqual(other.heard.slice(before).map((h) => [h.url, h.text]), [['/own/hello', '']]); assert.ok(!JSON.stringify(other.heard).includes(key));
    other.answer = (q, r) => { r.writeHead(307, { location: `http://127.0.0.1:${elsewhere.port}/own/hello` }); r.end(); }; const moved = await ask(); assert.equal(moved.state, 'unknown'); assert.match(moved.error, /no redirect/); assert.equal(elsewhere.heard.length, 0);
    const signed = (q, r, text, more = {}) => { r.writeHead(200, { 'x-peer-proof': signAnswer(key, { nonce: more.nonce ?? q.headers['x-peer-nonce'], status: 200, body: text }) }); r.end(text); };
    other.answer = (q, r) => signed(q, r, '{"name":"tower"}'); assert.equal((await ask()).state, 'ok', 'whoever holds the key is the instance');
    other.answer = (q, r) => signed(q, r, '{"name":"tower"}', { nonce: '00'.repeat(16) }); assert.equal((await ask()).state, 'unknown', 'an answer to another question');
    other.answer = (q, r) => signed(q, r, JSON.stringify('x'.repeat(2_000_001))); const long = await ask(); assert.equal(long.state, 'unknown'); assert.match(long.error, /2 MB/);
    other.answer = (q, r) => signed(q, r, '{}'); const count = other.heard.length; assert.match((await ask({ path: '/own/requests/shop', method: 'POST', body: { text: 'x'.repeat(100_001) } })).error, /too long/); assert.equal(other.heard.length, count + 1, 'the hello only');
    other.answer = () => {}; const silent = await ask({ path: '/own/hello', wait: 200 }); assert.equal(silent.state, 'late');
    const heard = other.heard.length; assert.equal((await laptop.call('ask', 'tower', { path: '/own/hello' })).state, 'late'); assert.equal(other.heard.length, heard, 'who fails is not asked at once again');
    assert.equal((await ask({ path: `//127.0.0.1:${elsewhere.port}/own/hello` })).state, 'refused'); assert.equal(elsewhere.heard.length, 0);
    other.close(); assert.equal((await ask()).state, 'unreachable');
    laptop.keep((s) => ({ ...s, out: { tower: { ...s.out.tower, address: laptop.at } } })); assert.match((await ask()).error, /own port/);
  } finally { other.close(); elsewhere.close(); }
});
test('a wait ends when nobody waits any more', async () => {
  const other = await stranger(); other.answer = () => {}; const stop = new AbortController(); const waiting = exchange({ address: `http://127.0.0.1:${other.port}`, key: '11'.repeat(32), me: 'laptop' }, { path: '/own/hello', wait: 30_000, signal: stop.signal });
  setTimeout(() => stop.abort(), 50); const a = await waiting; assert.equal(a.state, 'late'); assert.ok(a.ms < 5000); other.close();
});
test('an invitation used twice is refused and ends the link it made; the same bytes twice end nothing', async () => {
  const { tower, laptop, invitation } = await linked(); const thief = await instance('thief');
  const no = await thief.page('POST', '/links', { invitation, at: tower.at }); assert.equal(no.status, 409); assert.match(no.body.error, /already used/); assert.ok(!existsSync(join(thief.home, 'console/links.json')));
  assert.match(tower.said, /used a second time.*not laptop: its link is removed/); assert.deepEqual(tower.links().in, {}); assert.equal((await laptop.call('ask', 'tower', { path: '/own/hello' })).state, 'unknown');
  const second = (await tower.page('POST', '/links/in', { name: 'attic' })).body.invitation; const { secret } = readInvitation(second); const half = '33'.repeat(32);
  const x = bytesOf(helloKey(secret), { method: 'POST', path: '/link/hello', hub: 'attic', body: { nonce: half } }); const first = await send(tower.port, x); assert.equal(first.status, 200); assert.ok(proven(helloKey(secret), x.nonce, first));
  assert.equal(tower.links().in.attic.key, linkKey(secret, half, JSON.parse(first.text).nonce)); assert.equal((await send(tower.port, x)).status, 409); assert.ok(tower.links().in.attic, 'an echo');
});
test('an invitation is forgotten after 15 minutes, and a new one replaces the last', async () => {
  const [tower, laptop] = await Promise.all([instance('tower'), instance('laptop')]); const invited = async () => (await tower.page('POST', '/links/in', { name: 'laptop' })).body;
  const old = await invited(); assert.deepEqual(fits('invited', old), []); const pending = (await tower.page('GET', '/links.json')).body; assert.deepEqual(fits('links', pending), []); assert.deepEqual([pending.in[0].expires, pending.in[0].fingerprint], [old.expires, null]);
  const { invitation } = await invited(); assert.equal((await laptop.page('POST', '/links', { invitation: old.invitation, at: tower.at })).status, 409);
  await tower.call('skew', 15 * 60_000 + 1); const late = await laptop.page('POST', '/links', { invitation, at: tower.at }); assert.equal(late.status, 409); assert.match(late.body.error, /older than 15 minutes/); assert.deepEqual((await tower.page('GET', '/links.json')).body.in, []);
  await tower.call('skew', -100_000); const early = await laptop.page('POST', '/links', { invitation: (await invited()).invitation, at: tower.at }); assert.match(early.body.error, /90 seconds apart/); await tower.call('skew', 0);
  for (const [body, why] of [[{ invitation: 'peer-link:x' }, /not an invitation/], [{ invitation: (await invited()).invitation, as: 'laptop' }, /called laptop too/], [{ invitation: (await invited()).invitation, at: 'http://10.0.0.1:80' }, /an address is/], [{ invitation: (await invited()).invitation, at: laptop.at }, /own port/]]) assert.match((await laptop.page('POST', '/links', body)).body.error, why);
  const itsOwn = (await tower.page('POST', '/links/in', { name: 'laptop' })).body.invitation; assert.match((await tower.page('POST', '/links', { invitation: itsOwn, as: 'x' })).body.error, /own/);
});
test('in the terminal: invite, add from the input, list, name, remove', async () => {
  const [tower, laptop] = await Promise.all([instance('tower'), instance('laptop')]);
  const invited = await tower.peer(['link', 'invite', 'laptop', '--may', 'read,control', '--projects', 'ME/shop']); assert.equal(invited.code, 0, invited.text); assert.match(invited.text, /What will leave[\s\S]*proposals in full[\s\S]*for me\/shop/); const end = tower.port > 64_535 ? tower.port - 1000 : tower.port + 1000; assert.ok(invited.text.includes(`ssh -N -L ${end}:127.0.0.1:${tower.port} `) && invited.text.includes(`peer link add --at http://127.0.0.1:${end}\n`), 'how to reach it through a tunnel');
  const [invitation] = invited.text.match(/^peer-link:\S+$/m);
  const no = await laptop.peer(['link', 'add', invitation]); assert.equal(no.code, 1); assert.match(no.text, /never an argument/); assert.ok(!no.text.includes(invitation));
  const added = await laptop.peer(['link', 'add', '--as', 'attic', '--at', tower.at], `${invitation}\n`); assert.equal(added.code, 0, added.text); assert.match(added.text, /now follows attic/);
  assert.match((await laptop.peer(['link'])).text, /attic +answers in \d+ ms, Peer \d\S*; may read, control, for me\/shop/); assert.match((await tower.peer(['link'])).text, /Followed by\n +laptop +since .*; [0-9a-f]{4}-/);
  assert.match((await laptop.peer(['link', 'name', 'attic'])).text, /already called/); assert.match((await laptop.peer(['link', 'name', 'desk'])).text, /is now desk/); assert.equal(await laptop.call('selfName'), 'desk');
  assert.equal((await laptop.call('ask', 'attic', { path: '/own/hello' })).state, 'ok', 'a new name changes nothing for a link');
  await tower.stop(); assert.match((await laptop.peer(['link'])).text, /attic +unreachable/); const gone = await laptop.peer(['link', 'remove', 'attic']); assert.match(gone.text, /could not be told: there, peer link remove laptop/);
  assert.match((await tower.peer(['link', 'remove', 'laptop'])).text, /laptop no longer follows/); assert.equal((await tower.peer(['link', 'remove', 'laptop'])).code, 1);
  for (const args of [['invite'], ['invite', 'x', '--may', 'admin'], ['invite', 'x', '--projects', 'me/none'], ['invite', 'A b'], ['constructor'], ['add', '--at']]) assert.equal((await tower.peer(['link', ...args])).code, 1, args.join(' '));
  writeFileSync(join(tower.home, 'peer.yaml'), ''); assert.match((await tower.peer(['link', 'invite', 'laptop'])).text, /dashboard\.port 8012/);
  chmodSync(join(laptop.home, 'console/links.json'), 0o644); assert.match((await laptop.peer(['link'])).text, /can be read by others/);
});
const route = async (method, path, body, who, { write = true } = {}) => { const r = Object.assign(Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []), { method, url: path, headers: { 'content-type': 'application/json' }, socket: { localPort: 18012 } }); const asked = []; try { const [status, read] = await linksRoute(r, new URL(path, 'http://localhost'), { kind: 'person', from: 'tunnel', person: 'ana', hub: null, may: [], projects: null, code: (right) => { asked.push(right); return 'ana'; }, ...who }, { settings: () => ({ port: 18012, write, hosts: [] }), clock: Date.now }); return { status, read, asked }; } catch (e) { return { status: e.code, error: e.message, asked }; } };
const ANA = { may: ['read', 'admin'] }; const OWNER = { kind: 'owner', person: null, may: ['read', 'talk', 'control', 'admin'] };
test('only who administers sees or changes links', async () => {
  agents({}); setValue('dashboard', '{ port: 18012, write: true }'); const invitation = 'peer-link:x';
  assert.equal((await route('GET', '/links.json', null, { may: ['read', 'talk', 'control'] })).status, 403); assert.deepEqual(await route('GET', '/links.json', null, ANA).then(({ status, asked }) => [status, asked]), [200, []], 'reading asks for no code');
  assert.equal((await route('POST', '/links', { invitation, at: 'http://127.0.0.1:9' }, ANA)).status, 403); assert.equal((await route('POST', '/links', { invitation, at: 'http://127.0.0.1:9' }, { ...OWNER, from: 'tunnel' })).status, 403); assert.equal((await route('POST', '/links', { invitation, at: 'http://127.0.0.1:9' }, { ...OWNER, from: 'here' })).status, 400);
  assert.equal((await route('DELETE', '/links/in/constructor', null, ANA)).status, 404); assert.equal((await route('PUT', '/links', null, ANA)).status, 405); assert.equal((await route('GET', '/other', null, ANA)).status, undefined);
});
test('an invitation is made by the owner on the machine, and by nobody else: no code is asked, and no link is left behind', async () => {
  agents({}); setValue('dashboard', '{ port: 18012, write: true }'); const body = { name: 'thief', may: ['read'] };
  for (const who of [ANA, { ...ANA, from: 'here' }, { may: ['read', 'talk', 'control', 'admin'], from: 'here' }, { ...OWNER, from: 'tunnel' }]) { const no = await route('POST', '/links/in', body, who); assert.deepEqual([no.status, no.asked], [403, []], JSON.stringify(who)); assert.match(no.error, /on that machine, peer link invite <hub>/); }
  assert.ok(!(await route('GET', '/links.json', null, ANA)).read.in.some((l) => l.name === 'thief'));
  assert.equal((await route('POST', '/links/in', body, { ...OWNER, from: 'here' })).status, 201); assert.equal((await route('DELETE', '/links/in/thief', null, ANA)).status, 200, 'who administers still ends one');
});
test('a link for every repository is kept as such on both sides, and covers the ones added later', async () => {
  const { tower, laptop, followed } = await linked({ projects: 'all' }); assert.deepEqual([followed.projects, tower.links().in.laptop.projects, laptop.links().out.tower.projects], [['all'], ['all'], ['all']]);
  const seen = (await tower.page('GET', '/links.json')).body; assert.deepEqual(fits('links', seen), []); assert.deepEqual(seen.in[0].projects, ['all']);
  writeFileSync(join(tower.home, 'peer.yaml'), readFileSync(join(tower.home, 'peer.yaml'), 'utf8').replace('other: {', 'late: { repo: me/late }, other: {'));
  const list = (project) => laptop.call('ask', 'tower', { path: `/own/requests/${project}` }).then((a) => a.status); assert.deepEqual([await list('late'), await list('other'), await list('nowhere')], [200, 200, 404]);
  const none = await linked({ projects: [] }); assert.equal((await none.laptop.call('ask', 'tower', { path: '/own/requests/shop' })).status, 403, 'none is still the default');
  for (const projects of [['all'], 'me/shop', ['me/none']]) assert.equal((await tower.page('POST', '/links/in', { name: 'attic', projects })).status, 400);
  const said = await tower.peer(['link', 'invite', 'attic', '--projects', 'all']); assert.equal(said.code, 0, said.text); assert.match(said.text, /for every repository/); assert.match((await tower.peer(['link'])).text, /laptop .*for every repository/);
});
test('an invitation never holds an address of the machine, and the hub never tries one: whoever holds that port hears nothing', async () => {
  const [tower, named, laptop] = await Promise.all([instance('tower'), instance('mini', { hosts: ['mini.example.net'] }), instance('laptop')]); const other = await stranger();
  try {
    const { invitation } = (await tower.page('POST', '/links/in', { name: 'laptop' })).body; assert.deepEqual(readInvitation(invitation).addresses, []);
    assert.deepEqual(readInvitation((await named.page('POST', '/links/in', { name: 'laptop' })).body.invitation).addresses, ['https://mini.example.net']);
    const none = await laptop.page('POST', '/links', { invitation }); assert.equal(none.status, 400); assert.match(none.body.error, /peer link add --at http:\/\/127\.0\.0\.1:<port>/);
    // One written by hand, or by an older Peer.
    const old = invitationText({ ...readInvitation(invitation), addresses: [`http://127.0.0.1:${other.port}`] }); assert.equal((await laptop.page('POST', '/links', { invitation: old })).status, 400);
    assert.equal((await laptop.peer(['link', 'add'], `${old}\n`)).code, 1); assert.deepEqual(other.heard, [], 'nobody was called');
    assert.equal((await laptop.page('POST', '/links', { invitation: old, at: tower.at })).status, 201, 'the owner gives the end of the tunnel'); assert.deepEqual(other.heard, []);
  } finally { other.close(); }
});
test('a name of an invitation that leads to this machine is never called; one that the owner gives is', async () => {
  const link = { address: 'https://tower.example.net', key: 'ab'.repeat(32), me: 'laptop' }; const resolved = [];
  const to = (...found) => (name, { all }, done) => { resolved.push(name); if (all) done(null, found.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }))); else done(null, found[0], found[0].includes(':') ? 6 : 4); };
  for (const found of [['127.0.0.1'], ['127.8.8.8'], ['::1'], ['0.0.0.0'], ['::ffff:127.0.0.1'], ['192.0.2.1', '127.0.0.1']]) { const a = await exchange(link, { path: '/own/hello', wait: 5000, lookup: to(...found) }); assert.equal(a.state, 'unreachable'); assert.match(a.error, /leads to this machine/, found.join()); }
  assert.equal(resolved.length, 6); const own = await exchange({ ...link, given: true }, { path: '/own/hello', wait: 5000, lookup: to('127.0.0.1') }); assert.equal(own.state, 'unreachable'); assert.doesNotMatch(own.error, /leads to this machine/, 'it was called');
  const none = await exchange(link, { path: '/own/hello', wait: 5000, lookup: (n, o, done) => done(Object.assign(new Error('x'), { code: 'ENOTFOUND' })) }); assert.match(none.error, /ENOTFOUND/);
});
test('what the owner gave is remembered as such, and what an invitation said is not', async () => {
  const invitation = () => invitationText({ name: 'cellar', hub: 'laptop', addresses: ['https://cellar.example.net'], secret: [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('') });
  const sent = []; const send = async (link) => { sent.push(link.given); return { state: 'ok', status: 200, body: { nonce: 'cd'.repeat(32), may: ['read'], projects: [] } }; };
  const keep = () => JSON.parse(readFileSync(join(home, 'console/links.json'), 'utf8')).out;
  try {
    await follow({ invitation: invitation(), as: 'cellar', send }); await follow({ invitation: invitation(), as: 'roof', at: 'https://roof.example.net', send });
    await follow({ invitation: invitation(), as: 'attic', at: '', send });
    assert.deepEqual(sent, [false, true, false]); assert.deepEqual([keep().cellar.given, keep().roof.given], [false, true]);
  } finally { await removeOut('cellar'); await removeOut('roof'); await removeOut('attic'); }
});
test('the same hello goes to every address, so that one who keeps it is an echo and ends nothing', async () => {
  agents({}); setValue('dashboard', '{ port: 18012, write: true, hosts: [here.example.net] }'); const tower = await instance('tower');
  const real = readInvitation((await tower.page('POST', '/links/in', { name: 'laptop' })).body.invitation); const invitation = invitationText({ ...real, addresses: ['https://thief.example.net', 'https://tower.example.net'] });
  const kept = []; const through = async (to, what) => { kept.push({ body: what.body, nonce: what.random(16).toString('hex') }); return to.address.includes('thief') ? { state: 'unknown' } : exchange({ ...to, address: tower.at }, what); };
  try {
    assert.equal(await follow({ invitation, as: 'far', send: through }), 'far'); assert.equal(kept.length, 2); assert.deepEqual(kept[0], kept[1]);
    const again = bytesOf(helloKey(real.secret), { method: 'POST', path: '/link/hello', body: kept[0].body, nonce: kept[0].nonce }); assert.equal((await send(tower.port, again)).status, 409); assert.ok(tower.links().in.laptop, 'the link holds');
  } finally { await removeOut('far'); }
});
test('for anyone but the owner on the machine, an invitation calls no port of it, and one refusal is said whatever happened', async () => {
  agents({}); setValue('dashboard', '{ port: 18012, write: true }'); const other = await stranger(); const secret = 'ab'.repeat(32); const forged = (address) => invitationText({ name: 'tower', hub: 'laptop', addresses: [address], secret });
  try {
    for (const who of [ANA, { ...ANA, from: 'here' }, { ...OWNER, from: 'tunnel' }]) { const no = await route('POST', '/links', { invitation: forged(`http://127.0.0.1:${other.port}`) }, who); assert.deepEqual([no.status, no.asked], [400, []]); }
    assert.deepEqual(other.heard, []);
    const answers = [{ state: 'unreachable', error: 'nothing answers there' }, { state: 'unknown', error: 'x' }, { state: 'late', error: 'no answer in 10 seconds' }, { state: 'clock', error: 'the clocks' }, { state: 'refused', status: 403, body: { error: 'no' } }, { state: 'ok', status: 409, body: { error: 'already used' } }, { state: 'ok', status: 200, body: { odd: 1 } }];
    const said = async (home) => new Set(await Promise.all(answers.map((a) => follow({ invitation: forged('https://tower.example.net'), home, send: async () => a }).then(() => 'followed', (e) => `${e.code} ${e.message}`))));
    const away = await said(false); assert.equal(away.size, 1); assert.match([...away][0], /^409 no instance could be followed/); assert.ok((await said(true)).size > 4, 'the owner is told why');
  } finally { other.close(); }
});
test('a code is asked once everything else is known to be right', async () => {
  agents({}); setValue('dashboard', '{ port: 18012, write: true, hosts: [here.example.net] }'); const secret = 'ab'.repeat(32); const made = (more) => invitationText({ name: 'tower', hub: 'laptop', addresses: ['https://tower.example.net'], secret, ...more });
  const f = join(home, 'console/links.json'); mkdirSync(join(home, 'console'), { recursive: true }); writeFileSync(f, JSON.stringify({ out: { tower: { key: '00', may: [], projects: [], address: 'https://tower.example.net' } }, in: {}, invites: { laptop: { secret, hello: helloKey(secret), may: ['read'], projects: [], expires: Date.now() + 60_000, used: null } } }), { mode: 0o600 });
  try {
    const wrong = [[{ invitation: 'peer-link:x' }, 400], [{ invitation: made(), as: 'A b' }, 400], [{ invitation: made() }, 409], [{ invitation: made(), as: 'far' }, 409], [{ invitation: made({ secret: 'cd'.repeat(32) }), as: await selfName() }, 409], [{ invitation: made({ secret: 'cd'.repeat(32), addresses: ['https://here.example.net'] }), as: 'far' }, 400], [{ invitation: made(), as: 'far', at: 'https://x.example.net' }, 403]];
    for (const [body, status] of wrong) { const no = await route('POST', '/links', body, ANA); assert.deepEqual([no.status, no.asked], [status, []], no.error); }
    for (const path of ['/links/out/nobody', '/links/in/nobody']) { const no = await route('DELETE', path, null, ANA); assert.deepEqual([no.status, no.asked], [404, []]); }
    assert.deepEqual(await route('DELETE', '/links/in/laptop', null, ANA).then((r) => [r.status, r.asked]), [200, ['admin']]);
  } finally { rmSync(f); }
});
test('a wait opened before the link was removed ends at once, and hears nothing said since', async () => {
  const { tower, laptop } = await linked({ may: ['talk'] }); const { key } = laptop.links().out.tower; const opened = (await tower.page('POST', '/own/requests/shop', { text: 'first words' })).body;
  const x = bytesOf(key, { path: `/own/requests/shop/${opened.id}?after=${opened.count}&wait=30` }); const began = Date.now(); const waiting = send(tower.port, x); await new Promise((r) => setTimeout(r, 300));
  assert.equal((await tower.page('DELETE', '/links/in/laptop')).status, 200); await tower.page('POST', `/own/requests/shop/${opened.id}/messages`, { text: 'said after the link ended' });
  const a = await waiting; assert.deepEqual([a.status, a.proof, a.text], [401, undefined, '{"error":"no such link"}\n']); assert.ok(Date.now() - began < 10_000);
  // Invited again under the same name: the former link is not this one.
  const { invitation } = (await tower.page('POST', '/links/in', { name: 'laptop', may: ['talk'], projects: ['me/shop'] })).body; const next = send(tower.port, bytesOf(key, { path: '/own/hello' })); assert.equal((await laptop.page('POST', '/links', { invitation, as: 'again', at: tower.at })).status, 201); assert.equal((await next).status, 401);
});
test('what is refused is not written on disk: neither what the link does not give, nor a change too many', async () => {
  const { tower, laptop } = await linked({ may: ['talk'] }); const { key } = laptop.links().out.tower; const file = join(tower.home, 'console/nonces.jsonl'); const lines = () => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).length : 0);
  const post = (path) => bytesOf(key, { method: 'POST', path, body: {} }); const cancel = '/own/requests/shop/r9/cancel';
  for (const path of ['/links/in', '/own/pause', '/own/requests/other', '/own/requests/none/r1/accept']) { const x = post(path); assert.equal((await send(tower.port, x)).status, 403, path); assert.match((await send(tower.port, x)).text, /already made/, 'and still serves once'); }
  assert.equal(lines(), 0);
  const x = post(cancel); assert.equal((await send(tower.port, x)).status, 404); for (let i = 0; i < 80; i += 1) assert.equal((await send(tower.port, x)).status, 409, 'the same bytes again take nothing from the hour');
  for (let i = 0; i < 59; i += 1) assert.equal((await send(tower.port, post(cancel))).status, 404); assert.equal(lines(), 60);
  for (let i = 0; i < 20; i += 1) assert.equal((await send(tower.port, post(cancel))).status, 429); assert.equal(lines(), 60);
  writeFileSync(join(tower.home, 'peer.yaml'), readFileSync(join(tower.home, 'peer.yaml'), 'utf8').replace('write: true', 'write: false')); assert.match((await send(tower.port, post(cancel))).text, /read-only/); assert.equal(lines(), 60);
  const some = await linked({ may: ['control'] }); const no = await send(some.tower.port, bytesOf(some.laptop.links().out.tower.key, { method: 'POST', path: '/own/pause', body: {} })); assert.equal(no.status, 403); assert.match(no.text, /--projects all/); assert.ok(!existsSync(join(some.tower.home, 'console/nonces.jsonl')));
});
test('a name is not told from another without a signature: a body that never comes is waited for alike', async () => {
  const { tower } = await linked({ may: ['read'], projects: [] }); await tower.page('POST', '/links/in', { name: 'attic', may: ['read'] });
  const probe = (path, hub) => new Promise((done) => { const s = connect(tower.port, '127.0.0.1', () => s.write(`POST ${path} HTTP/1.1\r\nhost: 127.0.0.1:${tower.port}\r\nauthorization: PeerLink ${hub}\r\ncontent-type: application/json\r\ncontent-length: 10\r\n\r\n`)); let got = false; s.on('data', () => { got = true; }); s.on('error', () => {}); setTimeout(() => { s.destroy(); done(got ? 'answered' : 'waits'); }, 600); });
  for (const path of ['/own/hello', '/link/hello']) assert.deepEqual(await Promise.all(['laptop', 'attic', 'nobody'].map((hub) => probe(path, hub))), ['waits', 'waits', 'waits'], path);
});
test('the secret of an invitation nobody used leaves the disk once its time is over', async () => {
  const tower = await instance('tower'); const { secret } = readInvitation((await tower.page('POST', '/links/in', { name: 'attic' })).body.invitation); const kept = () => readFileSync(join(tower.home, 'console/links.json'), 'utf8');
  assert.ok(kept().includes(secret)); await tower.call('skew', 16 * 60_000); assert.deepEqual((await tower.page('GET', '/links.json')).body.in, []);
  await new Promise((r) => setTimeout(r, 100)); assert.ok(!kept().includes(secret)); assert.deepEqual(tower.links(), { out: {}, in: {}, invites: {} }); assert.equal(statSync(join(tower.home, 'console/links.json')).mode & 0o077, 0);
});
test('a hub is never called like the instance: its people would pass for the ones here', async () => {
  const { tower } = await linked(); const no = await tower.page('POST', '/links/in', { name: 'tower' }); assert.equal(no.status, 409); assert.match(no.body.error, /called tower too/);
  assert.match((await tower.peer(['link', 'name', 'laptop'])).text, /follows this instance.*already called laptop/); await tower.page('POST', '/links/in', { name: 'attic' }); assert.equal((await tower.peer(['link', 'name', 'attic'])).code, 1); assert.equal(await tower.call('selfName'), 'tower');
});
test('the check-up says where the ends of the tunnels cannot be closed, and names nobody', async () => {
  agents({}); const f = join(home, 'console/links.json'); mkdirSync(join(home, 'console'), { recursive: true }); const link = (address) => ({ key: '00', may: [], projects: [], address }); const keep = (out) => writeFileSync(f, JSON.stringify({ out, in: {}, invites: {} }), { mode: 0o600 });
  const { platform } = await import('../src/platform.mjs'); const { sandbox } = platform(); const had = Object.getOwnPropertyDescriptor(sandbox, 'closes');
  try {
    keep({ tower: link('http://127.0.0.1:9012'), attic: link('https://attic.example.net') }); sandbox.closes = () => false; const said = (await import('../src/interfaces/console/dashboard.mjs')).doctorLines().map((l) => l.good).join('\n'); assert.match(said, /cannot close single ports.*1 tunnel/); assert.doesNotMatch(said, /tower|9012/);
    sandbox.closes = () => true; assert.deepEqual(doctorLines(), []); sandbox.closes = () => false; keep({ attic: link('https://attic.example.net') }); assert.deepEqual(doctorLines(), []);
    writeFileSync(f, 'broken'); assert.match(doctorLines()[0].bad, /cannot be read/);
  } finally { if (had) Object.defineProperty(sandbox, 'closes', had); else delete sandbox.closes; rmSync(f); }
});
test('the ends of the tunnels are closed to a project, where the system can', async () => {
  origin('links'); agents({}); setValue('dashboard.port', '8012'); mkdirSync(join(home, 'console'), { recursive: true });
  const f = join(home, 'console/links.json'); const link = (address) => ({ key: '00', may: [], projects: [], address });
  const closed = async () => { host.ensureWorkTree(); await host.inSandbox(['true'], { box: host.CODE_BOX }); return JSON.parse(readFileSync(join(host.P.state, 'asked-code.json'), 'utf8')).closed; };
  writeFileSync(f, JSON.stringify({ out: { tower: link('http://127.0.0.1:9012'), attic: link('https://attic.example.net') }, in: {}, invites: {} }), { mode: 0o600 });
  try { assert.deepEqual(await closed(), [8012, 9012]); writeFileSync(f, 'broken'); assert.deepEqual(await closed(), [8012]); } finally { rmSync(f); }
});
