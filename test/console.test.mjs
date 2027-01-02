// The console's addresses: this instance and the ones it follows, for the owner, a person and a hub.
import { agents, home, host, origin, put } from './scene.mjs';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer, request as call } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';

const { Refused, refuse, token } = await import('../src/interfaces/api.mjs');
const { setValue, Stop } = await import('../src/config.mjs');
const { consoleWith } = await import('../src/interfaces/console/console.mjs');
const { fits } = await import('../src/interfaces/console/console-shapes.mjs');
const { journal } = await import('../src/interfaces/console/console-journal.mjs');
const { dashboardServer, listen, stateNow, viewOf } = await import('../src/interfaces/console/dashboard.mjs');
const { note, openRequest, requestOf } = await import('../src/requests.mjs');

const ON = { port: 0, write: true, hosts: ['desk.example.net'] };
const ALL = ['read', 'talk', 'control', 'admin'];
const running = async () => ({ ...await stateNow(), loop: 'running' });
// The services belong to the machine, not to the made-up home: where Peer works for real, its own loop would answer.
const resting = async () => ({ ...await stateNow(), loop: 'off' });
const sent = (port, method, path, { body, headers = {} } = {}) => new Promise((done, fail) => {
  const r = call({ host: '127.0.0.1', port, method, path, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers } }, (a) => { let text = ''; a.on('data', (b) => { text += b; }); a.on('end', () => done({ code: a.statusCode, body: JSON.parse(text), text })); });
  r.on('error', fail); r.end(body && JSON.stringify(body));
});
const closing = async (server, work) => { const port = await listen(server, 0); try { return await work(port); } finally { server.close(); server.closeAllConnections(); } };

// What src/interfaces/console/dashboard.mjs does around the console, with a caller that the test names instead of proving it.
const CODE = '123456';
const served = (route, { settings = () => ON, state = running, clock = Date.now, asks = () => {} } = {}) => createServer(async (request, response) => {
  const send = (code, body) => { if (response.destroyed) return; response.writeHead(code, { 'content-type': 'application/json' }); response.end(JSON.stringify(body)); };
  const caller = { person: null, hub: null, projects: null, ...JSON.parse(request.headers['x-caller']) };
  caller.code = (right) => { asks(right); if (request.headers['x-peer-code'] !== CODE) refuse(401, 'a code'); return caller.may.includes(right) ? caller.person ?? 'eve' : refuse(403, 'no'); };
  if (caller.kind !== 'owner') caller.spend = (what) => { (caller.left ?? 1) > 0 || what !== 'talk' || refuse(429, `no more ${what}`); };
  try { send(...await route(request, new URL(request.url, 'http://localhost'), caller, { settings, look: state, gone: () => response.destroyed, clock }) ?? [404, { error: 'no such address' }]); } catch (e) {
    if (e instanceof Refused || e instanceof Stop) return send(e.code ?? 409, { error: e.message });
    console.error(e); return send(500, { error: e.message });
  }
  return undefined;
});
const as = (caller, code) => ({ headers: { 'x-caller': JSON.stringify(caller), ...(code ? { 'x-peer-code': code } : {}) } });
const OWNER = { kind: 'owner', from: 'here', may: ALL }; const person = (name, ...may) => ({ kind: 'person', from: 'tunnel', person: name, may });
const hub = (may, more = {}) => ({ kind: 'link', from: 'link', hub: 'desk', may, projects: ['me/demo'], ...more });
// A followed instance, "tower", that answers through a real server; the others are made up by `also`.
const linked = (port, { may = ['read', 'talk', 'control'], also = {}, projects = null } = {}) => ({
  self: () => 'desk', patience: 1000, followed: () => [{ name: 'tower', me: 'desk', address: 'http://tower', may, projects, since: 1, fingerprint: 'f' }, ...Object.keys(also).map((name) => ({ name, address: `http://${name}`, may, projects: [], since: 1, fingerprint: 'f' }))],
  ask: async (name, { method = 'GET', path, body, person: who = null }) => {
    if (also[name]) return also[name]({ method, path, body });
    const a = await sent(port, method, path, { body, ...as(hub(may, { person: who, projects })) }); return { state: 'ok', status: a.code, body: a.body, ms: 3 };
  },
});
const both = (options, work, tower = {}) => closing(served(consoleWith({ self: () => 'tower', followed: () => [] }), tower), (far) => closing(served(consoleWith(linked(far, options)), options), (port) => work((method, path, caller, body, code) => sent(port, method, path, { body, ...as(caller, code) }), far)));
const propose = (id, body = '## Context\nsrc/double.mjs returns 0') => note('demo', id, { type: 'proposed', revision: 1, title: 'Double', body, read: 99 });
const fresh = () => { agents({}); origin(`console-${Math.random()}`); rmSync(join(home, 'console'), { recursive: true, force: true }); };
const said = () => journal().lines.map((l) => [l.who, l.hub, l.what, l.instance]);

test('a large request, on a real server and from a hub: its pieces, what they wait for, and what is left given up', async () => {
  const { tendGoals } = await import('../src/goal.mjs'); fresh(); const { number } = openRequest('demo', 'all of it', undefined, {}); const body = '## Done when\n- [ ] one\n- [ ] two'; const piece = (n, title, needs = []) => ({ n, title, kind: 'new', needs, serves: [n], body: `## Done when\n- [ ] ${title}` });
  note('demo', number, { type: 'proposed', revision: 1, read: 2, title: 'All of it', body, goal: { body, pieces: [piece(1, 'First'), piece(2, 'Second', [1])] } }); note('demo', number, { type: 'accepted', revision: 1 }); tendGoals();
  await both({}, async (ask) => {
    const { body: all } = await ask('GET', '/sessions.json', OWNER); assert.deepEqual(fits('sessions', all), []);
    for (const at of ['desk', 'tower']) assert.deepEqual(all.sessions.filter((s) => s.instance === at).map((s) => [s.id, s.turn, s.task?.stage ?? null, s.task?.stages ?? null, s.ahead]).sort(), [['r1', 'work', 'goal', [], 0], ['r2', 'work', null, null, 0], ['r3', 'work', null, null, 1]], at);
    const read = async (at, id) => (await ask('GET', `/instances/${at}/requests/demo/${id}`, OWNER)).body; assert.deepEqual((await read('tower', 'r1')).goal.pieces.map((p) => p.state), ['waits', 'waits']); assert.deepEqual((await read('desk', 'r3')).piece, { of: 'r1', state: 'waits', waits: ['r2'] });
    assert.equal((await ask('GET', '/instances/desk/graphs/demo/r1', OWNER)).code, 404, 'a goal has pieces, and no steps');
    for (const at of ['desk', 'tower']) {
      const press = (what) => ask('POST', `/instances/${at}/${what}/demo/r1`, OWNER, {}, CODE); const held = await press('hold'); assert.equal(held.code, 200, held.text); assert.deepEqual((await read(at, 'r2')).piece, { of: 'r1', state: 'waits', waits: [], held: true });
      tendGoals(); assert.equal((await press('hold')).code, 409, 'it is stopped already'); assert.match((await read(at, 'r1')).task.stopped, /you stopped it/); assert.equal((await press('retry')).code, 200); assert.equal((await read(at, 'r2')).piece.held, undefined);
    }
    assert.equal((await ask('POST', '/instances/tower/requests/demo/r1/cancel', OWNER, {}, CODE)).body.status, 'cancelled'); assert.deepEqual((await read('desk', 'r1')).goal.pieces.map((p) => p.state), ['given up', 'given up']);
  });
});
test('on a real server, every address answers the owner with its shape, and the old ones still answer', async () => {
  fresh(); openRequest('demo', 'double', undefined, {});
  const key = { headers: { authorization: `Bearer ${token()}` } };
  await closing(dashboardServer({ settings: () => ON, state: resting, people: () => [] }), async (port) => {
    const get = async (path) => { const a = await sent(port, 'GET', path, key); assert.equal(a.code, 200, `${path} ${a.text}`); return a.body; };
    const me = await get('/me'); assert.deepEqual(fits('me', me), []); assert.deepEqual([me.as, me.from, me.write, me.code, me.may], [{ owner: true }, 'here', true, false, [...ALL, 'machine', 'terminal']]); const { name } = me.instance;
    for (const [path, shape] of [['/fleet.json', 'fleet'], ['/sessions.json', 'sessions'], ['/repos.json', 'repos'], ['/journal.json', 'journal'], [`/instances/${name}/doctor.json`, 'doctor'], ['/own/summary.json', 'summary'], ['/own/sessions.json', 'sessions'], ['/own/doctor.json', 'doctor'], ['/own/repos.json', 'repos']]) assert.deepEqual(fits(shape, await get(path)), [], path);
    const [session] = (await get('/sessions.json')).sessions; assert.deepEqual([session.id, session.by, session.turn, session.repo, session.title], ['r1', null, 'peer', 'me/demo', 'double']);
    assert.equal((await get('/fleet.json')).instances[0].loop, 'off'); assert.ok((await get('/repos.json')).repos[0].instances[0].kinds.includes('software'));
    const placed = await sent(port, 'POST', '/sessions', { ...key, body: { repo: 'me/demo', text: 'halve' } }); assert.equal(placed.code, 201, placed.text); assert.deepEqual(fits('placed', placed.body), []); assert.deepEqual(placed.body.session.by, { owner: true, hub: null }); assert.match(placed.body.why, /only instance; its loop is off/);
    const talk = `/instances/${name}/requests/demo/r2`; assert.equal((await get(talk)).by.owner, true); propose('r2');
    const state = await get(`/instances/${name}/state.json`); const old = await get('/state.json'); assert.deepEqual(Object.keys(state).sort(), Object.keys(old).sort()); assert.deepEqual([old.write, old.code], [true, false]);
    assert.equal((await sent(port, 'POST', `${talk}/accept`, { ...key, body: { revision: 1 } })).body.status, 'accepted');
    assert.equal((await get('/requests/demo')).requests.length, 2); assert.equal((await get('/requests/demo/r1')).by, null);
    assert.equal((await sent(port, 'POST', '/requests/demo/r1/messages', { ...key, body: { text: 'more' } })).code, 200); assert.equal((await sent(port, 'POST', '/pause', { ...key, body: {} })).code, 200); assert.ok(existsSync(host.PAUSE_FILE)); await sent(port, 'POST', '/resume', { ...key, body: {} });
    for (const path of ['/me', '/fleet.json', '/own/state.json']) assert.equal((await sent(port, 'GET', path)).code, 401);
    assert.equal((await sent(port, 'GET', '/nothing.json', key)).code, 404); assert.equal((await sent(port, 'GET', '/sessions', key)).code, 405); assert.equal((await sent(port, 'POST', '/own/requests/demo/r1/approve', { ...key, body: {} })).code, 404);
    assert.equal((await sent(port, 'GET', `/instances/${name}/summary.json`, key)).code, 404); assert.equal((await sent(port, 'GET', '/instances/nobody/state.json', key)).code, 404); assert.equal((await sent(port, 'GET', '/own/%ff', key)).code, 400);
  });
  assert.deepEqual(said().map((l) => l[2]), ['resumed', 'paused', 'answered r1 in demo', 'accepted r2 in me/demo', 'opened r2 in me/demo'], 'never the words');
});
test('the check-up of a page asks nothing twice in a minute', async () => {
  fresh(); let at = Date.now() + 3_600_000; const route = consoleWith({ self: () => 'desk', followed: () => [] });
  await closing(served(route, { clock: () => at }), async (port) => {
    const ask = async () => (await sent(port, 'GET', '/own/doctor.json', as(OWNER))).body; const first = await ask(); assert.ok(first.lines.some((l) => /demo: its description is valid/.test(l.text))); assert.doesNotMatch(JSON.stringify(first), /generates|sees pictures|GitHub: /);
    setValue('projects.other', '{ repo: me/other }'); at += 30_000; assert.deepEqual(await ask(), first); at += 31_000; assert.ok((await ask()).lines.some((l) => /other/.test(l.text)));
    const seen = await sent(port, 'GET', '/own/doctor.json', as(hub(['read']))); assert.doesNotMatch(seen.text, /\bother\b/, 'a project the link does not name'); assert.ok(!seen.text.includes(home));
  });
});
test('a person who may only talk sees their own sessions, opens and answers without a code, and gives one to accept', async () => {
  fresh(); const ana = person('ana', 'talk'); const bob = person('bob', 'read', 'talk'); openRequest('demo', 'from a terminal');
  await both({}, async (send) => {
    const made = await send('POST', '/sessions', ana, { repo: 'ME/demo', text: 'double', instance: 'desk' }); assert.equal(made.code, 201, made.text); assert.deepEqual([made.body.instance, made.body.why, made.body.session.by], ['desk', 'it went to desk', { person: 'ana', hub: null }]);
    assert.equal((await send('POST', '/sessions', bob, { repo: 'me/demo', text: 'halve', instance: 'desk' })).body.session.id, 'r3');
    const list = async (who) => { const a = await send('GET', '/sessions.json', who); assert.deepEqual(fits('sessions', a.body), []); assert.deepEqual(a.body.missing, []); return a.body.sessions.filter((s) => s.instance === 'desk').map((s) => s.id).sort(); };
    assert.deepEqual([await list(ana), await list(bob), await list(OWNER)], [['r2'], ['r1', 'r2', 'r3'], ['r1', 'r2', 'r3']]);
    const at = (id) => `/instances/desk/requests/demo/${id}`;
    assert.deepEqual((await send('GET', '/instances/desk/requests/demo', ana)).body.requests.map((r) => r.id), ['r2']);
    assert.deepEqual([(await send('GET', at('r3'), ana)).code, (await send('GET', at('r2'), bob)).code, (await send('POST', `${at('r2')}/messages`, bob, { text: 'x' })).code, (await send('GET', at('r9'), ana)).code], [403, 200, 403, 403]);
    const more = await send('POST', `${at('r2')}/messages`, ana, { text: 'twice' }); assert.equal(more.code, 200); assert.equal(more.body.events.at(-1).person, 'ana'); propose('r2');
    assert.equal((await send('POST', `${at('r2')}/accept`, ana, { revision: 1 })).code, 401); assert.equal((await send('POST', `${at('r2')}/accept`, ana, { revision: 1 }, CODE)).body.status, 'accepted');
    for (const path of ['/fleet.json', '/journal.json', '/instances/desk/state.json', '/instances/desk/doctor.json', '/own/summary.json']) assert.equal((await send('GET', path, ana)).code, 403, path);
    assert.deepEqual([(await send('POST', '/instances/desk/pause', ana, {}, CODE)).code, (await send('GET', '/repos.json', ana)).code, (await send('GET', '/sessions.json', person('eve', 'control'))).code], [403, 200, 403]);
    assert.equal((await send('POST', '/sessions', { ...ana, left: 0 }, { repo: 'me/demo', text: 'x' })).code, 429);
    assert.deepEqual((await send('GET', '/me', person('ana', 'talk', 'approve'))).body.may, ['talk'], 'a right of the remote control is not one of the console');
  });
  assert.deepEqual(said().map((l) => l[0]), ['ana', 'ana', 'bob', 'ana']);
});
test('who may only talk cannot count the sessions of others: one of somebody else and none at all are told alike', async () => {
  fresh(); openRequest('demo', 'by bob', undefined, { by: { person: 'bob', hub: null } }); openRequest('demo', 'by bob, through the hub', undefined, { by: { person: 'bob', hub: 'desk' } }); const ana = person('ana', 'talk'); const reader = person('ana', 'read', 'talk');
  await both({}, async (send, far) => {
    const ways = [['GET', ''], ['GET', '?after=9&wait=1'], ['POST', '/messages', { text: 'x' }], ['POST', '/accept', { revision: 1 }], ['POST', '/cancel', {}]];
    for (const at of ['desk', 'tower']) for (const [method, end, body] of ways) {
      const [one, two, none] = await Promise.all(['r1', 'r2', 'r9'].map((id) => send(method, `/instances/${at}/requests/demo/${id}${end}`, ana, body, CODE)));
      assert.equal(none.code, 403, none.text); assert.deepEqual([one.code, one.text, two.code, two.text], [403, none.text, 403, none.text], `${at} ${method} ${end}`);
    }
    assert.equal((await send('GET', '/instances/desk/requests/demo/r9', reader)).code, 404, 'who reads them all is told'); assert.equal((await send('GET', '/instances/tower/requests/demo/r9', reader)).code, 404); assert.equal((await send('GET', '/instances/desk/requests/demo/r9?mine=1', OWNER)).code, 404);
    assert.equal((await sent(far, 'GET', '/own/requests/demo/r9', as(hub(['talk'])))).code, 404);
  });
});
test('through a hub: opened without naming a machine, answered and accepted there, with who asked', async () => {
  fresh(); const ana = person('ana', 'talk'); const paused = async () => ({ ...await running(), paused: 'lunch' });
  await both({ state: paused }, async (send) => {
    const made = await send('POST', '/sessions', ana, { repo: 'me/demo', text: 'double' }); assert.equal(made.code, 201, made.text); assert.deepEqual(fits('placed', made.body), []);
    assert.deepEqual([made.body.instance, made.body.project, made.body.why, made.body.session.by], ['tower', 'demo', 'it went to tower', { person: 'ana', hub: 'desk' }]);
    const at = '/instances/tower/requests/demo/r1'; assert.equal((await send('GET', at, ana)).body.by.person, 'ana'); assert.equal((await send('GET', at, person('bob', 'talk'))).code, 403);
    assert.equal((await send('POST', `${at}/messages`, ana, { text: 'twice', person: 'bob' })).body.events.at(-1).person, 'ana'); assert.equal((await send('POST', `${at}/messages`, person('bob', 'read', 'talk'), { text: 'mine' })).code, 403);
    propose('r1'); assert.equal((await send('POST', `${at}/accept`, ana, { revision: 1 })).code, 401); assert.equal((await send('POST', `${at}/accept`, ana, { revision: 2 }, CODE)).code, 409); assert.equal((await send('POST', `${at}/accept`, ana, { revision: 1 }, CODE)).body.status, 'accepted');
    const mine = (await send('GET', '/sessions.json', ana)).body; // Both servers of this test share one home: the same request is there twice.
    assert.deepEqual(mine.sessions.filter((s) => s.instance === 'tower').map((s) => [s.id, s.turn]), [['r1', 'work']]); assert.deepEqual((await send('GET', '/sessions.json', person('bob', 'talk'))).body.sessions, []);
    assert.equal((await send('POST', '/instances/tower/pause', OWNER, { why: 'lunch' })).code, 200); assert.equal(readFileSync(host.PAUSE_FILE, 'utf8'), 'lunch'); assert.equal((await send('POST', '/instances/tower/resume', OWNER, {})).code, 200);
    put(host.P.state, '7/task.json', JSON.stringify({ stage: 'code', branch: 'x', stopped: { reason: 'no' }, retries: 2 })); assert.equal((await send('POST', '/instances/tower/retry/demo/7', OWNER, {})).code, 200); assert.equal(JSON.parse(readFileSync(join(host.P.state, '7/task.json'), 'utf8')).stopped, undefined);
    assert.equal((await send('POST', '/instances/tower/retry/demo/8', OWNER, {})).code, 409); assert.equal((await send('POST', '/instances/tower/retry/demo/..%2f7', OWNER, {})).code, 404);
    const bare = (await send('GET', '/instances/tower/standing/demo', OWNER)).body; assert.deepEqual([fits('standing', bare), bare.at, bare.phases, bare.next], [[], null, [], []]);
    // What a model wrote is one line, without a secret; a step that holds one cannot be asked for from here.
    put(host.P.root, 'standing.json', JSON.stringify({ sha: 'a', at: 5, kinds: ['web'], phases: [{ phase: 'verify', items: [{ name: 'tests', what: 'x', ask: 'y', seen: 'test/a.mjs' }] }] })); put(host.P.root, 'lead.json', JSON.stringify({ sha: 'b', at: 6, state: 'It\nworks', taken: { 1: 'r1' }, next: [{ title: 'One', text: `x ghp_${'a'.repeat(36)}`, why: 'w', phase: 'build', kind: 'software' }] }));
    const read = (await send('GET', '/instances/tower/standing/demo', OWNER)).body; assert.deepEqual(fits('standing', read), []); assert.deepEqual([read.moved, read.state, read.next[0].text, read.next[0].taken, read.phases[0].items[0].seen], [true, 'It works', '', 'r1', 'test/a.mjs']); ['standing.json', 'lead.json'].forEach((f) => rmSync(join(host.P.root, f)));
    assert.equal((await send('GET', '/instances/tower/standing/none', OWNER)).code, 404); const way = await send('GET', '/instances/tower/graphs/demo/7', OWNER); assert.deepEqual(fits('way', way.body), [], way.text); assert.deepEqual(fits('map', (await send('GET', '/instances/tower/graphs/demo', OWNER)).body), []);
    const eve = person('eve', 'read', 'control'); const back = (who, body, code) => send('POST', '/instances/tower/back/demo/7', who, body, code); const good = { to: 'code', words: 'Use the local rate.', by: 'x' }; assert.equal((await back(eve, good)).code, 401, 'a fresh code'); assert.equal((await back(person('ana', 'read', 'talk'), good, CODE)).code, 403); assert.equal((await back(eve, { ...good, to: 'merge' }, CODE)).code, 409, 'never forward');
    assert.equal(existsSync(join(host.P.state, '7/sent-back.json')), false); assert.equal((await back(eve, good, CODE)).code, 200); assert.equal(JSON.parse(readFileSync(join(host.P.state, '7/sent-back.json'), 'utf8')).words, 'Use the local rate.');
    const say = (who, body, code) => send('POST', '/instances/tower/tell/demo/7', who, body, code); const word = { words: 'The rate is the local one.' }; assert.equal((await say(eve, word)).code, 401, 'a fresh code, as to send it back'); assert.equal((await say(person('ana', 'read', 'talk'), word, CODE)).code, 403); const alone = await say(eve, word, CODE); assert.equal(alone.code, 409); assert.match(alone.text, /no model leads this work/); setValue('decide', 'model'); assert.equal((await say(eve, { words: ' ' }, CODE)).code, 409); assert.equal(existsSync(join(host.P.state, '7/said.jsonl')), false);
    assert.equal((await say(eve, word, CODE)).code, 200); const { at: when, ...kept } = JSON.parse(readFileSync(join(host.P.state, '7/said.jsonl'), 'utf8')); assert.deepEqual(kept, { words: word.words, by: 'eve' }); assert.ok(when);
    assert.equal((await send('GET', '/instances/tower/state.json', OWNER)).body.projects[0].name, 'demo'); assert.deepEqual(fits('doctor', (await send('GET', '/instances/tower/doctor.json', OWNER)).body), []);
  });
  const lines = said(); assert.ok(lines.some((l) => l.join() === 'ana,desk,opened r1 in me/demo,tower'), 'kept by the instance'); assert.ok(lines.some((l) => l.join() === 'ana,,opened r1 in me/demo,tower'), 'and by the hub'); assert.ok(lines.some((l) => l[2] === 'retried #7 in me/demo')); assert.ok(lines.some((l) => l[2] === 'sent back #7 to code in me/demo')); assert.ok(lines.some((l) => l[2] === 'told the mind of #7 in me/demo'));
});
test('one instance answers, one is late, one refuses, one is not Peer: none holds up the others, and each says what it is', async () => {
  fresh(); let asks = 0; let at = Date.now();
  const also = { slow: () => { asks += 1; return new Promise(() => {}); }, gone: () => { asks += 1; return { state: 'unreachable', error: 'connection refused' }; }, shut: () => ({ state: 'refused', status: 403, body: { error: 'no' }, error: 'no' }), odd: () => ({ state: 'ok', status: 200, body: { hello: '<b>' }, ms: 1 }) };
  setValue('fleet', '{ name: desk, machines: { desk: { role: writer }, tower: { role: writer }, big: { role: bench } } }');
  await both({ also, clock: () => at }, async (send) => {
    const start = Date.now(); const { instances } = (await send('GET', '/fleet.json', OWNER)).body; assert.ok(Date.now() - start < 3000);
    assert.deepEqual(fits('[summary]', instances), []); assert.deepEqual(instances.map((i) => [i.name, i.self, i.link?.state]), [['desk', true, undefined], ['tower', false, 'ok'], ['slow', false, 'late'], ['gone', false, 'unreachable'], ['shut', false, 'refused'], ['odd', false, 'unknown'], ['big', false, 'none']]);
    assert.deepEqual([instances[1].loop, instances[1].projects.map((p) => p.repo), instances[1].may], ['idle', ['me/demo'], ['read', 'talk', 'control']]); assert.match(instances[5].link.error, /not one this Peer reads/);
    const all = (await send('GET', '/sessions.json', OWNER)).body; assert.deepEqual(all.missing, ['slow', 'gone', 'shut', 'odd']);
    const before = asks; at += 2000; await send('GET', '/fleet.json', OWNER); assert.equal(asks, before, 'one that fails rests'); at += 4000; await send('GET', '/fleet.json', OWNER); assert.equal(asks, before + 1, 'then is asked again; the slow one is still being asked');
    const no = await send('POST', '/sessions', OWNER, { repo: 'me/other', text: 'x' }); assert.equal(no.code, 409); assert.match(no.body.error, /desk does not work on it.*slow has not answered in time.*gone cannot be reached.*big is not linked/);
    assert.equal((await send('GET', '/instances/gone/state.json', OWNER)).code, 502); assert.equal((await send('GET', '/instances/odd/requests/demo/r1', OWNER)).code, 502); assert.equal((await send('GET', '/instances/shut/state.json', OWNER)).code, 403);
  });
  await both({ also: { lost: () => ({ state: 'ok', status: 401, body: {} }) } }, async (send) => assert.equal((await send('GET', '/instances/lost/state.json', OWNER)).code, 502, 'a 401 of another machine is not about this key'));
});
test('an answer that comes too late to an opening is said, and nothing is opened twice', async () => {
  fresh(); let slow = false; let opened = 0;
  await closing(served(consoleWith({ self: () => 'tower', followed: () => [] })), (far) => {
    const given = linked(far); const ask = async (name, o) => { if (o.method === 'POST') { opened += 1; return { state: 'late', error: 'nothing in 10 s' }; } return given.ask(name, o); };
    return closing(served(consoleWith({ ...given, ask }), { state: async () => { slow = true; return { ...await stateNow(), loop: 'off' }; } }), async (port) => {
      const a = await sent(port, 'POST', '/sessions', { body: { repo: 'me/demo', text: 'x' }, ...as(OWNER) }); assert.equal(a.code, 504); assert.match(a.body.error, /may have opened it: look at its sessions/); assert.equal(opened, 1); assert.ok(slow);
    });
  });
  assert.deepEqual(said(), []);
});
test('a link reaches its repositories alone, never a folder, and accepts nothing with a hole in it', async () => {
  fresh(); setValue('projects.bank', '{ repo: me/bank }'); openRequest('bank', 'the vault'); openRequest('demo', `see ${home}/x and /home/me/y`); propose('r1', `## Context\nread ${home}/secret`);
  await closing(served(consoleWith({ self: () => 'tower', followed: () => [] })), async (port) => {
    const send = (method, path, caller, body) => sent(port, method, path, { body, ...as(caller) }); const desk = hub(['read', 'talk', 'control']);
    for (const path of ['/own/state.json', '/own/summary.json', '/own/sessions.json', '/own/repos.json', '/own/doctor.json', '/own/requests/demo/r1']) { const a = await send('GET', path, desk); assert.equal(a.code, 200, a.text); assert.doesNotMatch(a.text, /bank|vault/, path); assert.ok(!a.text.includes(home) && !a.text.includes('/home/me'), path); }
    assert.deepEqual([(await send('GET', '/own/requests/bank/r1', desk)).code, (await send('POST', '/own/requests/bank', desk, { text: 'x' })).code, (await send('POST', '/own/retry/bank/7', desk, {})).code], [403, 403, 403]);
    assert.equal((await send('GET', '/own/requests/none', desk)).body.error.replace('none', 'bank'), 'no project "bank" here for you', 'whether it exists is not said');
    const hole = await send('POST', '/own/requests/demo/r1/accept', desk, { revision: 1 }); assert.equal(hole.code, 409); assert.match(hole.body.error, /held back/);
    assert.deepEqual([(await send('GET', '/own/requests/demo/r1', hub(['read']))).code, (await send('POST', '/own/pause', hub(['read', 'talk']), {})).code, (await send('GET', '/own/sessions.json', hub([]))).code], [403, 403, 403]);
    for (const path of ['/me', '/fleet.json', '/sessions.json', '/repos.json', '/journal.json', '/instances/tower/state.json']) assert.equal((await send('GET', path, desk)).code, 404, path); assert.equal((await send('POST', '/sessions', desk, { repo: 'me/demo', text: 'x' })).code, 404);
    assert.equal((await send('POST', '/own/requests/demo', { ...desk, left: 0 }, { text: 'x' })).code, 429);
  });
});
test('with dashboard.write off nothing changes, here or through the hub, on either side', async () => {
  fresh(); openRequest('demo', 'x'); const off = () => ({ ...ON, write: false });
  const changes = [['/sessions', { repo: 'me/demo', text: 'x' }], ...['desk', 'tower'].flatMap((n) => [[`/instances/${n}/requests/demo`, { text: 'x' }], [`/instances/${n}/requests/demo/r1/messages`, { text: 'x' }], [`/instances/${n}/requests/demo/r1/accept`, { revision: 1 }], [`/instances/${n}/requests/demo/r1/cancel`, {}], [`/instances/${n}/pause`, {}], [`/instances/${n}/resume`, {}], [`/instances/${n}/retry/demo/7`, {}]])];
  await both({ settings: off }, async (send) => { for (const [path, body] of changes) assert.equal((await send('POST', path, OWNER, body)).code, 403, path); assert.equal((await send('GET', '/me', OWNER)).body.write, false); assert.ok((await send('GET', '/fleet.json', OWNER)).body.instances.every((i) => !i.write)); });
  await both({}, async (send) => { for (const [path, body] of changes.slice(8)) assert.equal((await send('POST', path, OWNER, body)).code, 403, path); assert.equal((await send('POST', '/sessions', OWNER, { repo: 'me/demo', text: 'x', instance: 'tower' })).code, 409); }, { settings: off });
  assert.equal(existsSync(host.PAUSE_FILE), false); assert.deepEqual(said(), []);
});
test('a wait ends with news, with the page, and four at most are held for one caller', async () => {
  fresh(); openRequest('demo', 'x');
  await both({}, async (send) => {
    const at = (n) => `/instances/${n}/requests/demo/r1?after=2&wait=30`; const start = Date.now(); const held = ['tower', 'tower', 'desk', 'desk'].map((n) => send('GET', at(n), OWNER)); await new Promise((r) => setTimeout(r, 200));
    assert.equal((await send('GET', at('tower'), OWNER)).code, 429); assert.equal((await send('GET', '/instances/tower/requests/demo/r1', OWNER)).code, 200, 'reading without a wait goes on'); assert.equal((await send('GET', '/instances/tower/requests/demo/r1?wait=x', OWNER)).code, 400);
    propose('r1'); for (const a of await Promise.all(held)) assert.equal(a.body.status, 'proposed'); assert.ok(Date.now() - start < 5000);
    assert.equal((await send('GET', '/instances/tower/requests/demo/r1?after=3&wait=0.2', OWNER)).code, 200, 'the places are free again');
  });
  let asks = 0; const also = { still: () => { asks += 1; return { state: 'ok', status: 200, body: { status: 'thinking', events: [], count: 1 }, ms: 1 }; } };
  await closing(served(consoleWith(linked(0, { also }))), async (port) => {
    const r = call({ host: '127.0.0.1', port, path: '/instances/still/requests/a/r1?after=1&wait=30', ...as(OWNER) }); r.on('error', () => {}); r.end(); await new Promise((d) => setTimeout(d, 700)); r.destroy(); await new Promise((d) => setTimeout(d, 700)); const then = asks; await new Promise((d) => setTimeout(d, 800)); assert.equal(asks, then, 'the page left'); assert.ok(asks <= 4, 'one that answers at once is not asked a thousand times');
  });
});
test('a link without "read" learns where a session can go, and nothing of what the machine does', async () => {
  fresh(); openRequest('demo', 'x'); const view = await stateNow(); const [demo] = view.projects;
  const state = async () => ({ ...view, loop: 'running', paused: 'dentist until 4', held: [{ text: 'GitHub refuses the token of acme-bot', remedy: 'gh auth login', since: 1 }], now: [{ project: 'demo', number: 41, name: '#41', title: 'Rotate the payment keys', stage: 'code', stages: [], stageSince: 1 }], projects: [{ ...demo, tasks: [{ number: 41, name: '#41', branch: 'b', stage: 'code', url: null, stopped: 'billing fails', refused: false, later: false }] }] });
  await both({}, async (send, far) => {
    const get = async (may) => { const a = await sent(far, 'GET', '/own/summary.json', as(hub(may))); assert.equal(a.code, 200, a.text); assert.deepEqual(fits('summary', a.body), []); return a; };
    const bare = await get(['talk']); assert.doesNotMatch(bare.text, /dentist|acme-bot|gh auth|payment|#41|billing/); const { body } = bare;
    assert.deepEqual([body.loop, body.paused, body.now, body.held, body.stopped, body.machine], ['paused', true, [], [], 0, null]); assert.deepEqual([body.write, body.sessions.thinking, body.projects.map((p) => p.repo)], [true, 1, ['me/demo']]);
    assert.match((await get(['read'])).text, /dentist.*payment.*acme-bot/); assert.equal((await send('POST', '/sessions', OWNER, { repo: 'me/demo', text: 'x', instance: 'tower' })).code, 201, 'and it is enough to place one');
  }, { state });
  await closing(served(consoleWith({ self: () => 'tower', followed: () => [] }), { state }), (far) => closing(served(consoleWith(linked(far, { may: ['talk'] }))), async (port) => assert.equal((await sent(port, 'POST', '/sessions', { body: { repo: 'me/demo', text: 'x', instance: 'tower' }, ...as(OWNER) })).body.instance, 'tower')));
});
test('who may only talk learns where a session went, not the state of the machines', async () => {
  fresh(); setValue('fleet', '{ name: desk, machines: { desk: { role: writer }, vault: { role: bench } } }'); const held = async () => ({ ...await running(), held: [{ text: 'GitHub refuses the token of acme-bot', remedy: 'x', since: 1 }] });
  await both({ state: held }, async (send) => {
    const ana = person('ana', 'talk'); const eve = person('eve', 'read', 'talk'); const ask = (who, more) => send('POST', '/sessions', who, { repo: 'me/demo', text: 'x', ...more });
    for (const more of [{ repo: 'me/none' }, { instance: 'vault' }, { instance: 'nobody' }, { kind: 'film' }]) { const a = await ask(ana, more); assert.deepEqual([a.code, a.body.error], [409, 'no instance can take it'], JSON.stringify(more)); }
    assert.equal((await ask(ana)).body.why, 'it went to tower'); assert.equal((await ask(ana, { instance: 'desk' })).body.why, 'it went to desk', 'nor what holds it back');
    assert.match((await ask(eve, { repo: 'me/none' })).body.error, /desk does not work on it.*vault is not linked/); assert.match((await ask(eve)).body.why, /nothing holds it back, and desk waits: GitHub refuses/); assert.equal((await ask(eve, { instance: 'nobody' })).code, 404);
  });
});
test('a hub named like the instance is never taken for its own people, and a new name of the instance loses nobody\'s session', async () => {
  fresh(); let name = 'desk'; const ana = person('ana', 'talk'); const through = { ...hub(['talk'], { person: 'ana' }), hub: 'desk' };
  await closing(served(consoleWith({ self: () => name, followed: () => [] })), async (port) => {
    const send = async (method, path, caller, body) => (await sent(port, method, path, { body, ...as(caller) })); const ids = async (path, caller) => (await send('GET', path, caller)).body.sessions.map((s) => s.id).sort();
    assert.equal((await send('POST', '/sessions', ana, { repo: 'me/demo', text: 'mine' })).body.session.by.hub, null); const far = await send('POST', '/own/requests/demo', through, { text: 'theirs' }); assert.deepEqual(far.body.by, { person: 'ana', hub: 'desk' }); assert.doesNotMatch(far.text, /"link"/);
    openRequest('demo', 'from before'); note('demo', 'r3', { type: 'said', text: 'x' }); const file = join(host.P.state, 'r3/talk.jsonl'); put(host.P.state, 'r3/talk.jsonl', readFileSync(file, 'utf8').replace('"type":"opened"', '"type":"opened","by":{"person":"ana","hub":"desk"}'));
    const seen = async () => [await ids('/sessions.json', ana), (await send('GET', '/instances/' + name + '/requests/demo', ana)).body.requests.map((r) => r.id), await ids('/own/sessions.json?mine=1', through)];
    assert.deepEqual(await seen(), [['r1', 'r3'], ['r1', 'r3'], ['r2']]); assert.equal((await send('GET', '/instances/desk/requests/demo/r2', ana)).code, 403); assert.equal((await send('GET', '/own/requests/demo/r1?mine=1', through)).code, 403); assert.equal((await send('GET', '/instances/desk/requests/demo/r3', ana)).body.by.hub, null);
    name = 'office'; assert.deepEqual((await seen()).slice(0, 2), [['r1'], ['r1']], 'only what was written under the former name, before, is no longer known as hers'); assert.equal((await send('POST', '/instances/office/requests/demo/r1/messages', ana, { text: 'more' })).code, 200);
  });
});
test('a link for one repository pauses nothing, and no link lifts a pause that it did not set', async () => {
  fresh(); const { pause, resume } = await import('../src/loop.mjs'); const paused = () => existsSync(host.PAUSE_FILE);
  await closing(served(consoleWith({ self: () => 'tower', followed: () => [] })), async (port) => {
    const send = async (what, caller, body = {}, code) => { const a = await sent(port, 'POST', `/own/${what}`, { body, ...as(caller, code) }); return a.code; }; const whole = (name) => ({ ...hub(['control'], { projects: null }), hub: name });
    assert.deepEqual([await send('pause', hub(['control'])), paused()], [403, false]); assert.deepEqual([await send('pause', whole('desk')), paused(), await send('resume', whole('shed')), await send('resume', hub(['control'])), paused()], [200, true, 409, 403, true]);
    assert.equal(statSync(join(home, 'console/pause.json')).mode & 0o777, 0o600); assert.deepEqual([await send('resume', whole('desk')), paused()], [200, false], 'the one that set it lifts it');
    // In a terminal, after a hub's: it is the owner's from then on.
    await send('pause', whole('desk'), { why: 'lunch' }); await new Promise((r) => setTimeout(r, 20)); pause('lunch'); assert.deepEqual([await send('resume', whole('desk')), await send('pause', whole('desk')), paused()], [409, 409, true]); resume();
    await send('pause', OWNER); assert.equal(await send('resume', whole('desk')), 409); await send('resume', OWNER); await send('pause', whole('desk')); assert.deepEqual([await send('resume', person('ana', 'control'), {}, CODE), paused()], [200, false], 'at its own page, a person lifts any');
  });
});
test('to stop or change a task from a session takes the right to steer it, here and through the hub', async () => {
  fresh(); const ana = person('ana', 'talk', 'read'); const eve = person('eve', 'talk', 'read', 'control'); const hold = join(host.P.state, '7/hold.json');
  const about = (id) => note('demo', id, { type: 'proposed', revision: 1, title: 'Stop #7', body: '**Stops #7**, under way: "Tax". x\n\nenough', about: { number: 7, do: 'stop', hash: 'h' }, read: 9 });
  await both({}, async (send) => {
    put(host.P.state, '7/issue.json', '{"title":"Tax","body":"x"}');
    for (const at of ['desk', 'tower']) {
      put(host.P.state, '7/task.json', JSON.stringify({ stage: 'code', branch: 'x' })); rmSync(hold, { force: true });
      const open = async (who) => (await send('POST', '/sessions', who, { repo: 'me/demo', text: 'stop the tax', instance: at })).body.session.id; const accept = (who, id) => send('POST', `/instances/${at}/requests/demo/${id}/accept`, who, { revision: 1 }, CODE);
      const one = await open(ana); assert.equal(requestOf('demo', one).apart, true, 'the task of somebody else is not even looked for'); about(one); const no = await accept(ana, one); assert.equal(no.code, 403, no.text); assert.match(no.body.error, /control/); assert.equal(existsSync(hold), false);
      const two = await open(eve); assert.equal(requestOf('demo', two).apart, at === 'desk' ? undefined : true); about(two); const yes = await accept(eve, two); assert.deepEqual([yes.code, yes.body.status, JSON.parse(readFileSync(hold, 'utf8')).words], [200, 'cancelled', 'enough'], yes.text); rmSync(hold);
      const stop = (who, code) => send('POST', `/instances/${at}/hold/demo/7`, who, { words: 'later' }, code); assert.equal((await stop(ana, CODE)).code, 403); assert.equal((await stop(eve)).code, 401); assert.equal((await stop(eve, CODE)).code, 200); assert.equal(JSON.parse(readFileSync(hold, 'utf8')).words, 'later');
    }
    for (const about of ['../7', '..', '9', {}]) assert.equal((await send('POST', '/instances/desk/requests/demo', OWNER, { text: 'x', about })).code, 409); assert.equal((await send('POST', '/instances/desk/requests/demo', ana, { text: 'x', about: 7 })).code, 403);
  });
});
test('an effort goes with the session wherever it is opened, and a merge without a safeguard is accepted only with "control"', async () => {
  fresh(); const ana = person('ana', 'talk', 'read'); const eve = person('eve', 'talk', 'read', 'control'); const free = (id) => note('demo', id, { type: 'proposed', revision: 1, title: 'Tax', body: 'x\n\nMerge: without ci, tests', read: 9 });
  await both({}, async (send) => {
    for (const at of ['desk', 'tower']) {
      const open = (who, more) => send('POST', '/sessions', who, { repo: 'me/demo', text: 'add the tax', instance: at, ...more }); const accept = (who, id) => send('POST', `/instances/${at}/requests/demo/${id}/accept`, who, { revision: 1 }, CODE);
      const one = (await open(ana, { effort: 'max' })).body.session.id; assert.equal(requestOf('demo', one).effort, 'max', at); assert.equal((await open(ana, { effort: 'huge' })).code, 400); assert.equal((await open(ana, { effort: ['max'] })).code, 400);
      free(one); const no = await accept(ana, one); assert.equal(no.code, 403, no.text); assert.match(no.body.error, /without one of its safeguards/); assert.equal(requestOf('demo', one).status, 'proposed');
      const two = (await open(eve)).body.session.id; free(two); const yes = await accept(eve, two); assert.deepEqual([yes.code, yes.body.status], [200, 'accepted'], yes.text);
    }
    assert.equal((await send('POST', '/instances/desk/requests/demo', OWNER, { text: 'x', effort: 'low' })).code, 201); assert.equal((await send('POST', '/instances/tower/requests/demo', OWNER, { text: 'x', effort: 'huge' })).code, 400);
  });
});
test('a code is asked only for what would be done with it, here and through the hub', async () => {
  fresh(); let codes = 0; const ana = person('ana', 'talk', 'control'); const bob = person('bob', 'talk', 'control'); const away = { ...OWNER, from: 'tunnel' }; const off = [];
  await both({ asks: () => { codes += 1; } }, async (send) => {
    for (const [at, id] of [['desk', 'r1'], ['tower', 'r2']]) {
      const made = await send('POST', '/sessions', ana, { repo: 'me/demo', text: 'x', instance: at }); assert.equal(made.body.session.id, id); const path = `/instances/${at}/requests/demo/${id}`; codes = 0;
      const no = async (code, caller, where, body, words = /./) => { const a = await send('POST', where, caller, body, CODE); assert.equal(a.code, code, `${where} ${a.text}`); assert.match(a.body.error, words); assert.equal(codes, 0, `${where} took a code`); };
      await no(409, ana, `${path}/accept`, { revision: 1 }, /no proposal to accept yet: it is thinking/); propose(id); await no(409, ana, `${path}/accept`, { revision: 2 }, /read proposal 1 first/); await no(400, ana, `${path}/accept`, {});
      await no(403, bob, `${path}/accept`, { revision: 1 }, /not one of yours/); await no(403, bob, `${path}/cancel`, {}); await no(403, ana, `/instances/${at}/requests/demo/r9/cancel`, {}, /not one of yours/); await no(404, ana, `/instances/${at}/retry/none/7`, {});
      await no(409, away, `${path}/messages`, { text: ' ' }); await no(409, away, '/sessions', { repo: 'me/demo', text: 'x'.repeat(20_001), instance: at });
      assert.equal((await send('POST', `${path}/accept`, ana, { revision: 1 }, CODE)).body.status, 'accepted'); assert.equal(codes, 1); codes = 0; await no(409, away, `${path}/messages`, { text: 'more' }, /is accepted/);
      put(host.P.state, `${id}/task.json`, JSON.stringify({ stage: 'code', branch: 'x' })); await no(409, ana, `${path}/cancel`, {}, /has started/);
    }
    codes = 0; assert.equal((await send('POST', '/instances/desk/retry/demo/8', ana, {}, CODE)).code, 409); assert.equal(codes, 0);
  });
  await both({ asks: () => { off.push(1); } }, async (send) => { assert.equal((await send('POST', '/instances/tower/pause', ana, {}, CODE)).code, 403); assert.deepEqual(off, [], 'that instance changes nothing'); }, { settings: () => ({ ...ON, write: false }) });
  await closing(served(consoleWith({ self: () => 'tower', followed: () => [] })), (far) => closing(served(consoleWith(linked(far, { projects: ['me/demo'] })), { asks: () => { off.push(1); } }), async (port) => {
    const a = await sent(port, 'POST', '/instances/tower/pause', { body: {}, ...as(ana, CODE) }); assert.equal(a.code, 403); assert.match(a.body.error, /--projects all/); assert.deepEqual(off, []);
  }));
});
test('a link holds four waits however many people it names, and the whole server sixty-four', async () => {
  fresh(); openRequest('demo', 'x');
  await closing(served(consoleWith({ self: () => 'tower', followed: () => [] })), async (port) => {
    const wait = (caller) => sent(port, 'GET', '/own/requests/demo/r1?after=2&wait=30', as(caller)); const of = (n, person) => ({ ...hub(['talk'], { person }), hub: `h${n}` });
    const held = []; for (let i = 0; i < 4; i += 1) held.push(wait(of(0, `p${i}`))); await new Promise((r) => setTimeout(r, 200));
    assert.equal((await wait(of(0, 'p4'))).code, 429, 'a name the hub made up gives no other place');
    for (let i = 4; i < 64; i += 1) held.push(wait(of(Math.floor(i / 4), 'ana'))); await new Promise((r) => setTimeout(r, 300));
    const full = await wait(OWNER); assert.equal(full.code, 429); assert.match(full.body.error, /on this instance/); assert.equal((await sent(port, 'GET', '/own/requests/demo/r1', as(OWNER))).code, 200);
    propose('r1'); for (const a of await Promise.all(held)) assert.equal(a.body.status, 'proposed'); assert.equal((await sent(port, 'GET', '/own/requests/demo/r1?after=3&wait=0.2', as(OWNER))).code, 200, 'the places are free again');
  });
});
test('more people than the link has places look at another instance: nobody is refused', async () => {
  fresh(); openRequest('demo', 'x');
  await both({}, async (send) => {
    const held = ['a', 'b', 'c', 'd', 'e', 'f'].map((n) => send('GET', '/instances/tower/requests/demo/r1?after=2&wait=20', person(n, 'read'))); await new Promise((r) => setTimeout(r, 700)); propose('r1');
    for (const a of await Promise.all(held)) assert.deepEqual([a.code, a.body.status], [200, 'proposed']);
  });
});
test('a wait ends as soon as its link is gone, before what is said next', async () => {
  fresh(); openRequest('demo', 'x'); let gone = false; const route = consoleWith({ self: () => 'tower', followed: () => [] });
  await closing(served((request, url, caller, ground) => route(request, url, caller, { ...ground, gone: () => gone })), async (port) => {
    const start = Date.now(); const waiting = sent(port, 'GET', '/own/requests/demo/r1?after=2&wait=30', as(hub(['talk']))); await new Promise((r) => setTimeout(r, 300)); gone = true; await waiting; assert.ok(Date.now() - start < 3000);
  });
});
test('one that refuses to say what it can make is still asked for software, and what a link does not give is not asked', async () => {
  fresh(); const paths = [];
  await closing(served(consoleWith({ self: () => 'tower', followed: () => [] })), (far) => {
    const given = (may) => { const g = linked(far, { may }); return { ...g, ask: async (name, o) => { paths.push(o.path); return o.path === '/own/repos.json' ? { state: 'refused', status: 403, body: { error: 'never' }, error: 'never' } : g.ask(name, o); } }; };
    const get = (route, path) => closing(served(route), async (port) => (await sent(port, 'GET', path, as(OWNER))).body);
    return (async () => {
      const [{ instances }] = (await get(consoleWith(given(['read', 'talk'])), '/repos.json')).repos; assert.deepEqual(instances.map((i) => [i.name, i.kinds]).at(-1), ['tower', ['software']]);
      const route = consoleWith(given(['read', 'talk'])); await get(route, '/repos.json'); assert.equal((await get(route, '/fleet.json')).instances[1].link.state, 'ok');
      paths.length = 0; const seen = await get(consoleWith(given(['read'])), '/sessions.json'); assert.deepEqual([seen.missing, paths], [[], []]);
    })();
  });
});
test('through a tunnel, the owner\'s key gives a code for each change', () => { fresh(); return both({}, async (send) => {
  const away = { ...OWNER, from: 'tunnel' }; const body = { repo: 'me/demo', text: 'x', instance: 'desk' };
  assert.equal((await send('GET', '/me', away)).body.code, true); assert.equal((await send('POST', '/sessions', away, body)).code, 401); assert.equal((await send('POST', '/sessions', away, body, CODE)).code, 201); assert.equal(said()[0][0], 'eve', 'the journal names who gave the code');
}); });
test('through a tunnel, what somebody else opened goes on only with the code of who administers', async () => {
  fresh(); const asked = []; openRequest('demo', 'from a terminal'); openRequest('demo', 'by ana', undefined, { by: { person: 'ana', hub: null } }); openRequest('demo', 'through a hub', undefined, { by: { owner: true, hub: 'atlas' } }); for (const id of ['r1', 'r2', 'r3']) propose(id);
  await closing(served(consoleWith({ self: () => 'desk', followed: () => [] }), { asks: (r) => asked.push(r) }), async (port) => {
    const away = { ...OWNER, from: 'tunnel' };
    for (const id of ['r1', 'r2', 'r3']) { const a = await sent(port, 'POST', `/own/requests/demo/${id}/accept`, { body: { revision: 1 }, ...as(away, CODE) }); assert.equal(a.code, 200, a.text); }
    assert.deepEqual(asked, ['talk', 'admin', 'admin']);
  });
});
test('through a tunnel of the hub, what this hub\'s own key did not open there goes on only with the code of who administers', async () => {
  fresh(); const asked = []; const away = { ...OWNER, from: 'tunnel' }; const by = [undefined, { person: 'ana', hub: null }, { owner: true, hub: null }, { person: 'ana', hub: 'desk' }, { owner: true, hub: 'atlas' }, { owner: true, hub: 'desk' }];
  by.forEach((b, i) => { openRequest('demo', 'x', undefined, { by: b }); propose(`r${i + 1}`); });
  await both({ asks: (r) => asked.push(r) }, async (send) => {
    const rights = async (what, body) => { asked.length = 0; for (let i = 1; i <= by.length; i += 1) { const a = await send('POST', `/instances/tower/requests/demo/r${i}/${what}`, away, body, CODE); assert.equal(a.code, 200, a.text); } return [...asked]; };
    const theirs = ['admin', 'admin', 'admin', 'admin', 'admin', 'talk'];
    assert.deepEqual(await rights('accept', { revision: 1 }), theirs); assert.deepEqual(await rights('cancel', {}), theirs); asked.length = 0;
    assert.equal((await send('POST', '/instances/tower/requests/demo', away, { text: 'x' }, CODE)).code, 201); assert.deepEqual(asked, ['talk'], 'a new one is its own');
  });
});
test('to try again what a session started asks who opened it, here and through the hub; an issue belongs to nobody', async () => {
  fresh(); const asked = []; const away = { ...OWNER, from: 'tunnel' }; const stopped = JSON.stringify({ stage: 'code', branch: 'x', stopped: { reason: 'no' } });
  openRequest('demo', 'x', undefined, { by: { person: 'ana', hub: 'desk' } }); openRequest('demo', 'x', undefined, { by: { owner: true, hub: null } }); openRequest('demo', 'x', undefined, { by: { owner: true, hub: 'desk' } }); for (const n of ['r1', 'r2', 'r3', '7']) put(host.P.state, `${n}/task.json`, stopped);
  const rights = async (send, at, caller) => { asked.length = 0; for (const n of ['r1', 'r2', 'r3', '7']) { const a = await send('POST', `/instances/${at}/retry/demo/${n}`, caller, {}, CODE); assert.equal(a.code, 200, a.text); } return [...asked]; };
  await both({ asks: (r) => asked.push(r) }, async (send) => {
    assert.deepEqual(await rights(send, 'desk', away), ['admin', 'control', 'admin', 'control']); assert.deepEqual(await rights(send, 'tower', away), ['admin', 'admin', 'control', 'control']);
    assert.deepEqual(await rights(send, 'tower', person('bob', 'control')), Array(4).fill('control'), 'a person has their own right');
  });
  await both({ may: ['control'], asks: (r) => asked.push(r) }, async (send) => assert.deepEqual(await rights(send, 'tower', away), ['admin', 'admin', 'admin', 'control'], 'a link that does not tell its sessions'));
});
test('to send back what a session started asks who opened it, as trying again does', async () => {
  fresh(); const asked = []; const away = { ...OWNER, from: 'tunnel' }; const going = JSON.stringify({ stage: 'code', branch: 'x' });
  openRequest('demo', 'x', undefined, { by: { person: 'ana', hub: 'desk' } }); openRequest('demo', 'x', undefined, { by: { owner: true, hub: null } }); openRequest('demo', 'x', undefined, { by: { owner: true, hub: 'desk' } }); for (const n of ['r1', 'r2', 'r3', '7']) put(host.P.state, `${n}/task.json`, going);
  const rights = async (send, at, caller) => { asked.length = 0; for (const n of ['r1', 'r2', 'r3', '7']) { const a = await send('POST', `/instances/${at}/back/demo/${n}`, caller, { to: 'code', words: 'Use the local rate.' }, CODE); assert.equal(a.code, 200, a.text); } return [...asked]; };
  await both({ asks: (r) => asked.push(r) }, async (send) => {
    assert.deepEqual(await rights(send, 'desk', away), ['admin', 'control', 'admin', 'control']); assert.deepEqual(await rights(send, 'tower', away), ['admin', 'admin', 'control', 'control']);
    assert.deepEqual(await rights(send, 'tower', person('bob', 'control')), Array(4).fill('control'), 'a person has their own right');
  });
});
test('a word of a body that is not a string is refused at every address, before a code and before anything is written', async () => {
  fresh(); let codes = 0; const away = { ...OWNER, from: 'tunnel' }; const odd = [['film'], ['software'], { film: 1 }, 7, null, true]; let forwarded = 0;
  await closing(served(consoleWith({ self: () => 'tower', followed: () => [] })), (far) => {
    const given = linked(far); const ask = (name, o) => { if (o.method === 'POST') forwarded += 1; return given.ask(name, o); };
    return closing(served(consoleWith({ ...given, ask }), { asks: () => { codes += 1; } }), async (port) => {
      for (const kind of odd) for (const [path, more] of [['/instances/desk/requests/demo', {}], ['/instances/tower/requests/demo', {}], ['/own/requests/demo', {}], ['/sessions', { repo: 'me/demo' }]]) for (const word of ['kind', 'part']) {
        const a = await sent(port, 'POST', path, { body: { text: 'x', ...more, [word]: kind }, ...as(away, CODE) }); assert.ok([400, 409].includes(a.code), `${path} ${word} ${JSON.stringify(kind)} ${a.text}`);
      }
      for (const kind of odd) assert.equal((await sent(far, 'POST', '/own/requests/demo', { body: { text: 'x', kind }, ...as(hub(['talk'])) })).code, 409);
    });
  });
  assert.deepEqual([codes, forwarded, existsSync(host.P.state) ? readdirSync(host.P.state).filter((n) => n.startsWith('r')) : []], [0, 0, []]);
});
test('a request that is wrong on disk is lost alone: its instance answers, and its hub shows the others', async () => {
  fresh(); openRequest('demo', 'good'); const wrong = (id, opened) => put(host.P.state, `${id}/talk.jsonl`, [{ type: 'opened', at: 'x', ...opened }, { type: 'said', text: 'odd' }].map((e) => JSON.stringify(e)).join('\n'));
  wrong('r2', { kind: ['film'] }); wrong('r3', { issue: 'seven' }); wrong('r4', { by: { person: 'ana' }, link: true }); wrong('r5', {}); put(host.P.state, 'r5/task.json', '{"stage":');
  await both({}, async (send) => {
    const { sessions, missing } = (await send('GET', '/sessions.json', OWNER)).body; assert.deepEqual(missing, []); assert.deepEqual(sessions.map((s) => [s.instance, s.id]).sort(), [['desk', 'r1'], ['tower', 'r1']]);
    const { instances } = (await send('GET', '/fleet.json', OWNER)).body; assert.deepEqual(fits('[summary]', instances), []); assert.equal(instances[1].link.state, 'ok');
    assert.equal((await send('POST', '/sessions', OWNER, { repo: 'me/demo', text: 'more', instance: 'tower' })).code, 201);
  });
});
test('a hub loses one line that it cannot read, and says so of an instance that sends no other', async () => {
  fresh(); openRequest('demo', 'x'); let bad = (all) => [...all, { ...all[0], id: 'r7', kind: ['film'] }, 'r8'];
  await closing(served(consoleWith({ self: () => 'tower', followed: () => [] })), (far) => {
    const given = linked(far); const ask = async (name, o) => { const a = await given.ask(name, o); return o.path.startsWith('/own/sessions.json') ? { ...a, body: { ...a.body, sessions: bad(a.body.sessions) } } : a; };
    const read = () => closing(served(consoleWith({ ...given, ask })), async (port) => (await sent(port, 'GET', '/sessions.json', as(OWNER))).body);
    return (async () => {
      const some = await read(); assert.deepEqual(some.missing, []); assert.deepEqual(some.sessions.map((s) => s.id), ['r1', 'r1']);
      bad = (all) => all.map((s) => ({ ...s, more: 1 })); assert.deepEqual((await read()).missing, ['tower'], 'another version, not an odd line');
      bad = () => []; assert.deepEqual((await read()).missing, []);
    })();
  });
});
test('what the state holds is enough: an instance without a project answers too', () => { agents({}); return closing(served(consoleWith({ self: () => 'desk', followed: () => [] }), { state: async () => viewOf({ engine: 'off', loop: 'off', paused: false, hindrances: [], now: null, projects: [] }) }), async (port) => assert.deepEqual(fits('fleet', (await sent(port, 'GET', '/fleet.json', as(OWNER))).body), [])); });
