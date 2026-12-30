// People at the console: a real dashboard, a home of its own, a clock and an authenticator that this file holds.
import { home, host, put } from './scene.mjs';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { chmodSync, existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { request as call } from 'node:http';
import { join } from 'node:path';
import { beforeEach, test } from 'node:test';

const { token } = await import('../src/interfaces/api.mjs');
const { checkText, machine, MACHINE_FILE } = await import('../src/config.mjs');
const { fits } = await import('../src/interfaces/console/console-shapes.mjs');
const { dashboardServer, listen, pairedPeople, viewOf } = await import('../src/interfaces/console/dashboard.mjs');
const { forgetCommand, inviteCommand, personCaller, proofFor } = await import('../src/interfaces/console/people.mjs');
const { EMPTY, judge } = await import('../src/interfaces/remote/remote-rules.mjs');
const { remoteCommand, stateNow } = await import('../src/interfaces/remote/remote.mjs');
const { codeAt, stepAt } = await import('../src/interfaces/totp.mjs');

const ANA = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; const BOB = 'MFRGGZDFMZTWQ2LKMFRGGZDFMZTWQ2LK'; const NUMBER = '+33600000001';
const MINUTE = 60_000; const HOUR = 60 * MINUTE; const FILE = join(home, 'console/people.json');
let at; const clock = () => at;
const code = (secret = ANA) => codeAt(secret, stepAt(at));
const wrong = () => { const good = [ANA, BOB].flatMap((s) => [-1, 0, 1].map((d) => codeAt(s, stepAt(at) + d))); return ['000000', '111111', '222222', '333333', '444444', '555555', '666666'].find((c) => !good.includes(c)); };
const settings = (ana = 'read, talk, control, admin') => writeFileSync(MACHINE_FILE, `limits: { build_lock: "${home}/lock" }
projects: { demo: { repo: me/demo, base: main } }
dashboard: { port: 8012, write: true, hosts: [mac.example.net] }
remote:
  people:
    ana: { sms: "${NUMBER}", may: [${ana}] }
    bob: { may: [talk] }
`);
const pair = (all = { ana: ANA, bob: BOB }) => { put(home, 'remote/state.json', JSON.stringify({ ...EMPTY, paired: Object.fromEntries(Object.entries(all).map(([n, secret]) => [n, { secret, since: 0, lastStep: -1, wrong: 0, numbers: n === 'ana' ? { sms: NUMBER } : false }])) })); chmodSync(join(home, 'remote/state.json'), 0o600); };
// What the machine's screen shows meanwhile.
const heard = async (work) => { const log = console.log; const said = []; console.log = (t) => said.push(t); try { await work(); } finally { console.log = log; } return said.join('\n'); };
const invite = async (name, options) => { const said = await heard(() => inviteCommand([name], { screen: true, clock, ...options })); const [, key] = new RegExp(`127\\.0\\.0\\.1:8012/#p=${name}\\.([0-9a-f]{64})\n`).exec(said); return { said, key, address: `${name}.${key}` }; };
const sha = (t) => createHash('sha256').update(t).digest('hex');
const mac = (key, where, n) => createHmac('sha256', key).update(`peer dashboard ${JSON.stringify([where, n])}`).digest('hex');

const serving = async (work) => {
  const server = dashboardServer({ clock, state: async () => viewOf({ engine: 'running', loop: 'running', paused: false, hindrances: [], now: null, projects: [] }) }); const port = await listen(server, 0);
  const send = (method, path, { as, body, ...headers } = {}) => new Promise((done, fail) => {
    const r = call({ host: '127.0.0.1', port, method, path, headers: { ...(as ? { authorization: as } : {}), ...(body ? { 'content-type': 'application/json' } : {}), ...headers } }, (a) => { let text = ''; a.on('data', (b) => { text += b; }); a.on('end', () => done({ code: a.statusCode, body: JSON.parse(text) })); });
    r.on('error', fail); r.end(body && JSON.stringify(body));
  });
  const enter = (address, digits, headers = {}) => send('POST', '/signin', { as: `Person ${address}`, body: { code: digits }, ...headers });
  try { return await work({ send, enter, port }); } finally { server.close(); server.closeAllConnections(); }
};
// The caller the rest of the console is given, for a session opened at 127.0.0.1.
const callerOf = (session, digits, headers = { host: '127.0.0.1' }) => personCaller({ headers: { ...headers, ...(digits ? { 'x-peer-code': digits } : {}) } }, null, { given: session, from: 'here', clock });
const refused = (status, words = /./) => (e) => { assert.equal(e.code, status, e.message); assert.match(e.message, words); return true; };

beforeEach(() => { at = Date.now(); settings(); pair(); for (const f of ['console', 'dashboard-codes.json', 'paused']) rmSync(join(home, f), { recursive: true, force: true }); });

test('an address of their own is printed once for each address of the dashboard, and only its SHA-256 is kept', async () => {
  const { said, key } = await invite('ana');
  assert.match(said, new RegExp(`https://mac\\.example\\.net/#p=ana\\.${key}`)); assert.ok(!said.includes(token()), 'the key of the machine is not theirs');
  const kept = readFileSync(FILE, 'utf8'); assert.ok(!kept.includes(key)); assert.equal(JSON.parse(kept).ana.key, sha(key)); assert.equal(statSync(FILE).mode & 0o077, 0);
  await assert.rejects(inviteCommand(['ana'], { screen: false }), /in a terminal/); await assert.rejects(inviteCommand(['eve'], { screen: true }), /ana or bob/); await assert.rejects(inviteCommand([], { screen: true }), /usage/); await assert.rejects(forgetCommand(['eve']), /no address/);
});
test('the server proves itself before the key, with what it keeps of it, and an unknown name cannot be told', async () => {
  const { key, address } = await invite('ana');
  await serving(async ({ send, enter, port }) => {
    const where = `127.0.0.1:${port}`; const ask = async (more, n = 'abc') => (await send('GET', `/who?at=${encodeURIComponent(where)}&n=${n}${more}`));
    const mine = await ask('&as=ana'); assert.deepEqual(fits('proof', mine.body), []); assert.equal(mine.body.proof, mac(sha(key), where, 'abc'));
    assert.equal((await ask('')).body.proof, mac(token(), where, 'abc'), 'the owner, as before');
    const [eve, eve2, bob, odd] = await Promise.all(['&as=eve', '&as=eve', '&as=bob', '&as=__proto__'].map((q) => ask(q)));
    assert.deepEqual([eve.code, bob.code, odd.code], [200, 200, 200]); assert.deepEqual(Object.keys(eve.body), ['proof']); assert.match(eve.body.proof, /^[0-9a-f]{64}$/); assert.equal(eve.body.proof, eve2.body.proof); assert.notEqual(eve.body.proof, bob.body.proof);
    const { body: { session } } = await enter(address, code()); const [id, secret] = session.split('.');
    assert.equal((await ask(`&session=${id}`)).body.proof, mac(sha(secret), where, 'abc')); assert.match((await ask('&session=nobody')).body.proof, /^[0-9a-f]{64}$/);
    assert.equal((await send('GET', '/who?at=127.0.0.1:1&n=a&as=ana')).code, 409, 'never for another port');
  });
  assert.equal(proofFor(new URL('http://localhost/who?at=a&n=b')), null);
});
test('one code opens a session of twelve hours, which reads without another', async () => {
  const { address } = await invite('ana');
  await serving(async ({ send, enter }) => {
    assert.equal((await enter(address, undefined)).code, 401); assert.equal((await enter(`eve.${'0'.repeat(64)}`, code())).code, 401); assert.equal((await enter(`ana.${'0'.repeat(64)}`, code())).body.error, (await enter(`eve.${'0'.repeat(64)}`, code())).body.error);
    const { code: status, body } = await enter(address, code()); assert.equal(status, 200); assert.deepEqual(fits('signin', body), []); assert.equal(body.until, at + 12 * HOUR); assert.match(body.session, /^[0-9a-f]+\.[0-9a-f]{64}$/);
    const as = `Session ${body.session}`; const people = await send('GET', '/people.json', { as }); assert.deepEqual(fits('people', people.body), []);
    assert.deepEqual(people.body.people, [{ name: 'ana', may: ['read', 'talk', 'control', 'admin'], paired: true, console: true, media: ['sms'] }, { name: 'bob', may: ['talk'], paired: true, console: false, media: [] }]);
    assert.ok(!JSON.stringify(people.body).includes(NUMBER)); assert.ok((await send('GET', '/people.json', { as: `Bearer ${token()}` })).code === 200); assert.equal((await send('GET', '/people.json')).code, 401);
    assert.equal((await send('GET', '/people.json', { as: `Session ${body.session.slice(0, -1)}${body.session.endsWith('0') ? '1' : '0'}` })).code, 401);
    assert.equal((await send('GET', '/state.json', { as })).code, 404, 'the old addresses are the owner\'s');
    at += 12 * HOUR; assert.equal((await send('GET', '/people.json', { as })).code, 401); assert.equal((await send('GET', '/signin')).code, 405);
  });
});
test('a session is good only under the name it was given at, and leaving ends it', async () => {
  const { address } = await invite('ana');
  await serving(async ({ send, enter }) => {
    const as = `Session ${(await enter(address, code(), { host: 'mac.example.net' })).body.session}`;
    assert.equal((await send('GET', '/people.json', { as })).code, 401); assert.equal((await send('GET', '/people.json', { as, host: 'mac.example.net' })).code, 200);
    assert.deepEqual((await send('DELETE', '/signin', { as, host: 'mac.example.net' })).body, { done: true }); assert.equal((await send('GET', '/people.json', { as, host: 'mac.example.net' })).code, 401);
    assert.equal((await send('DELETE', '/signin', { as })).code, 401);
  });
});
test('a change asks for a fresh code of this very person, once, also on the machine itself', async () => {
  const [ana, bob] = [await invite('ana'), await invite('bob')];
  await serving(async ({ enter }) => {
    const { session } = (await enter(ana.address, code())).body; const caller = (digits) => callerOf(session, digits);
    const c = await caller(); assert.deepEqual([c.kind, c.person, c.hub, c.projects, c.from, c.may], ['person', 'ana', null, null, 'here', ['read', 'talk', 'control', 'admin']]);
    assert.throws(() => c.code('talk'), refused(401, /fresh/)); await caller(code()).then((x) => assert.throws(() => x.code('talk'), refused(401, /already used/), 'the code that signed in'));
    at += MINUTE; const fresh = code(); assert.equal((await caller(fresh)).code('talk'), 'ana'); const twice = await caller(fresh); assert.throws(() => twice.code('talk'), refused(401, /already used/));
    at += MINUTE; const theirs = await caller(code(BOB)); assert.throws(() => theirs.code('talk'), refused(401, /wrong/));
    assert.equal((await enter(bob.address, code(BOB))).code, 200, 'and it is not spent for bob');
    const hers = (await enter(bob.address, code(ANA))).code; assert.equal(hers, 401);
  });
});
test('a code used here opens nothing by phone, and one used by phone opens nothing here', async () => {
  const { address } = await invite('ana');
  await serving(async ({ enter }) => {
    const { session } = (await enter(address, code())).body; assert.equal(stateNow().paired.ana.lastStep, stepAt(at));
    const by = judge({ id: 'm', from: NUMBER, text: `pause ${code()}`, at }, stateNow(), { remote: machine().remote, medium: 'sms', at }); assert.match(by.reply, /already used/);
    at += MINUTE; const state = judge({ id: 'n', from: NUMBER, text: `pause ${code()}`, at }, stateNow(), { remote: machine().remote, medium: 'sms', at }); assert.equal(state.act.verb, 'pause'); put(home, 'remote/state.json', JSON.stringify(state.state));
    const c = await callerOf(session, code()); assert.throws(() => c.code('control'), refused(401, /already used/));
  });
});
test('a right that peer.yaml does not give spends no code, and what it says counts at the next request', async () => {
  const { address } = await invite('bob');
  await serving(async ({ send, enter }) => {
    const { session } = (await enter(address, code(BOB))).body; at += MINUTE; const c = await callerOf(session, code(BOB));
    assert.throws(() => c.code('control'), refused(403, /remote\.people\.bob\.may/)); assert.equal(c.code('talk'), 'bob'); assert.equal((await send('GET', '/people.json', { as: `Session ${session}` })).code, 403);
    writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace('may: [talk]', 'may: [admin]')); assert.equal((await send('GET', '/people.json', { as: `Session ${session}` })).code, 200);
  });
});
test('five wrong codes close that console for a quarter of an hour, and the owner still acts on the machine', async () => {
  const [ana, bob] = [await invite('ana'), await invite('bob')];
  await serving(async ({ send, enter }) => {
    const { session } = (await enter(ana.address, code())).body; const as = `Session ${session}`; at += MINUTE;
    const said = await heard(async () => { for (let i = 0; i < 5; i += 1) { const c = await callerOf(session, wrong()); assert.throws(() => c.code('control'), refused(i < 4 ? 401 : 429)); } });
    assert.match(said, /5 wrong codes for ana/); assert.equal((await send('GET', '/people.json', { as })).code, 429); assert.equal((await enter(ana.address, code())).code, 429);
    assert.equal((await send('POST', '/pause', { as: `Bearer ${token()}`, body: {} })).code, 200); assert.ok(existsSync(host.PAUSE_FILE));
    assert.equal((await enter(bob.address, code(BOB))).code, 200, 'nor does it close another person\'s');
    at += 15 * MINUTE + 1; assert.equal((await send('GET', '/people.json', { as })).code, 200); assert.equal((await callerOf(session, code())).code('control'), 'ana');
    assert.match(readFileSync(join(home, 'console/journal.jsonl'), 'utf8'), /"who":"ana".*closed/);
  });
});
test('twenty wrong codes in a day remove the address, and the screen says so', async () => {
  const { address } = await invite('ana');
  await serving(async ({ send, enter }) => {
    const as = `Session ${(await enter(address, code())).body.session}`; let last;
    const said = await heard(async () => { for (let i = 0; i < 20; i += 1) { last = (await enter(address, wrong())).code; at += (i + 1) % 5 === 0 ? 16 * MINUTE : 1; } });
    assert.equal(last, 401); assert.match(said, /address of the console is removed/); assert.equal(JSON.parse(readFileSync(FILE, 'utf8')).ana, undefined);
    assert.equal((await enter(address, code())).code, 401); assert.equal((await send('GET', '/people.json', { as })).code, 401); assert.equal(pairedPeople().length, 2, 'the pairing stays');
  });
});
test('unpairing, forgetting, a new address, another authenticator or peer.yaml end a session at its next request', async () => {
  const ends = { unpair: () => remoteCommand(['unpair', 'ana']), forget: () => forgetCommand(['ana']), again: () => invite('ana'), app: () => pair({ ana: BOB }), yaml: () => writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace(/ {4}ana:.*\n/, '')) };
  await serving(async ({ send, enter }) => {
    for (const [why, end] of Object.entries(ends)) {
      at += MINUTE; settings(); pair(); const { address } = await invite('ana'); const r = await enter(address, code()); assert.equal(r.code, 200, why); const as = `Session ${r.body.session}`; assert.equal((await send('GET', '/people.json', { as })).code, 200);
      await heard(end); assert.equal((await send('GET', '/people.json', { as })).code, 401, why);
      settings(); pair(); assert.equal((await send('GET', '/people.json', { as })).code, 401, `${why}: it does not come back`);
    }
  });
  const { address } = await invite('ana'); await heard(() => remoteCommand(['unpair', 'ana'])); await serving(async ({ enter }) => assert.equal((await enter(address, code())).code, 403));
});
test('a wait that a forgotten person left open ends at once, and hears nothing said since', async () => {
  const { note, openRequest } = await import('../src/requests.mjs'); const { address } = await invite('ana'); const r = openRequest('demo', 'first words', undefined, { by: { person: 'ana', hub: null } });
  await serving(async ({ send, enter }) => {
    const as = `Session ${(await enter(address, code())).body.session}`; const path = `/own/requests/demo/${r.number}`; const first = await send('GET', path, { as }); assert.equal(first.code, 200, JSON.stringify(first.body));
    const began = Date.now(); const waiting = send('GET', `${path}?after=${first.body.count}&wait=30`, { as }); await new Promise((done) => setTimeout(done, 300));
    await heard(() => forgetCommand(['ana'])); note('demo', r.number, { type: 'said', text: 'said after ana was forgotten' });
    const a = await waiting; assert.deepEqual([a.code, a.body], [401, { error: 'this session is over: open your address again' }]); assert.ok(Date.now() - began < 10_000);
  });
});
test('a restart ends every session', async () => {
  const { address } = await invite('ana'); const { session } = await serving(async ({ enter }) => (await enter(address, code())).body);
  assert.equal((await callerOf(session)).person, 'ana'); const another = await import('../src/interfaces/console/people.mjs?another-process');
  await assert.rejects(another.personCaller({ headers: { host: '127.0.0.1' } }, null, { given: session, from: 'here', clock }), refused(401, /over/));
});
test('twenty questions and answers an hour, without a code, in all the sessions of a person', async () => {
  const { address } = await invite('ana');
  await serving(async ({ enter }) => {
    const one = (await enter(address, code())).body.session; at += MINUTE; const two = (await enter(address, code())).body.session;
    for (let i = 0; i < 20; i += 1) assert.equal((await callerOf(i % 2 ? one : two)).spend('talk'), undefined);
    const c = await callerOf(one); assert.throws(() => c.spend('talk'), refused(429, /20/)); at += HOUR; (await callerOf(one)).spend('talk');
  });
});
test('a person who is not paired is paired in the terminal, once the app has shown a good code, and nothing opens by phone', async () => {
  pair({ bob: BOB }); let secret; let typed = 0; const texts = [];
  const terminal = (answers) => () => ({ ask: async (t) => { texts.push(t); return answers[Math.min(typed++, answers.length - 1)](); }, close: () => { texts.push('closed'); } });
  const watched = async (answers) => { typed = 0; const log = console.log; const said = []; console.log = (t) => { said.push(t); secret = /secret=(\w+)/.exec(t)?.[1] ?? secret; }; try { await inviteCommand(['ana'], { screen: true, clock, terminal: terminal(answers) }); } finally { console.log = log; } return said.join('\n'); };
  await assert.rejects(watched([() => '12345']), /not paired/); assert.equal(typed, 5); await assert.rejects(watched([() => null]), /not paired/); assert.ok(!existsSync(FILE)); assert.equal(stateNow().paired.ana, undefined);
  const said = await watched([() => 'no', () => code(secret).replace(/^(...)/, '$1 ')]); assert.match(said, /otpauth:\/\/totp\/Peer:ana\?secret=/); assert.equal(texts.at(-1), 'closed');
  const kept = stateNow().paired.ana; assert.deepEqual([kept.secret, kept.lastStep, kept.numbers], [secret, stepAt(at), false]); assert.ok(stateNow().paired.bob, 'the others stay'); assert.ok(pairedPeople().some((p) => p.name === 'ana'));
  const address = /#p=(ana\.[0-9a-f]{64})/.exec(said)[1];
  await serving(async ({ enter }) => { assert.equal((await enter(address, code(secret))).code, 401, 'the code of the pairing is spent'); at += MINUTE; assert.equal((await enter(address, code(secret))).code, 200); });
  at += MINUTE; const by = judge({ id: 'm', from: NUMBER, text: `pause ${code(secret)}`, at }, stateNow(), { remote: machine().remote, medium: 'sms', at }); assert.equal(by.act ?? by.reply, undefined);
});
test('the right "admin" gives nothing by SMS or WhatsApp', () => {
  settings('admin'); const { remote } = machine(); const alone = (text) => judge({ id: 'm', from: NUMBER, text, at }, stateNow(), { remote, medium: 'sms', at });
  for (const text of ['status', 'waiting', 'read r1', 'help', `pause ${code()}`, `resume ${code()}`, `talk demo x ${code()}`, `go r1 ${code()}`, `approve 4 ${code()}`]) { const r = alone(text); assert.equal(r.act, undefined, text); assert.match(r.reply, /may not do that/, text); }
  assert.match(alone(`people ${code()}`).reply, /do not know this word/); assert.throws(() => checkText('machine', 'remote: { people: { ana: { may: [root] } } }'), /may/);
});
test('a file that others can read, or that is broken, opens nothing and is not written over', async () => {
  const { address } = await invite('ana'); const good = readFileSync(FILE, 'utf8');
  await serving(async ({ send, enter }) => {
    for (const [text, mode] of [[good, 0o644], ['{"ana":', 0o600]]) {
      writeFileSync(FILE, text); chmodSync(FILE, mode); let r; const said = await heard(async () => { r = await enter(address, code()); await enter(address, code()); });
      assert.equal(r.code, 401); assert.doesNotMatch(r.body.error, /people\.json/); assert.equal(said.match(/people\.json/g).length, 1, 'said once, here'); assert.equal((await send('GET', '/who?at=x&n=y&as=ana')).code, 200);
      await assert.rejects(inviteCommand(['ana'], { screen: true }), /people\.json/); assert.equal(readFileSync(FILE, 'utf8'), text);
    }
  });
});
