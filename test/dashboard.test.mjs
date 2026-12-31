// The page of this machine: what it says, who may read it, and who may change something from it.
import { agents, file, home, host, origin, put } from './scene.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, request as call } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';

const { token } = await import('../src/interfaces/api.mjs');
const { checkText, MACHINE_FILE, setValue } = await import('../src/config.mjs');
const { answerAll } = await import('../src/clarify.mjs');
const { note, openRequest } = await import('../src/requests.mjs');
const { addresses, cameFrom, dashboardServer, doctorLines, keep, listen, pairedPeople, recent, stateNow, viewOf } = await import('../src/interfaces/console/dashboard.mjs');
const { codeAt, stepAt } = await import('../src/interfaces/totp.mjs');
const { FILES } = await import('../src/interfaces/console/console-page.mjs');
const { fits } = await import('../src/interfaces/console/console-shapes.mjs');
const { asking } = await import('../templates/dashboard/key.js');
const { graphOf } = await import('../src/graph.mjs');
const { layout, saidOf } = await import('../templates/dashboard/graph.js');
const SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const EMPTY = { engine: 'running', loop: 'running', paused: false, hindrances: [], now: null, projects: [] };

const serving = async (options, work) => {
  const server = dashboardServer({ settings: () => ({ port: 0, write: false, hosts: [] }), state: async () => viewOf(EMPTY), people: () => [], ...options });
  const port = await listen(server, 0);
  const send = (method, path, { body, key = token(), ...headers } = {}) => new Promise((done, fail) => {
    const r = call({ host: '127.0.0.1', port, method, path, headers: { ...(key ? { authorization: `Bearer ${key}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}), ...headers } }, (a) => {
      let text = ''; a.on('data', (b) => { text += b; }); a.on('end', () => { let read = {}; try { read = JSON.parse(text); } catch { /* a page */ } done({ code: a.statusCode, headers: a.headers, text, ...read, status: read.status }); });
    });
    r.on('error', fail); r.end(body && JSON.stringify(body));
  });
  try { return await work(send, server, port); } finally { server.close(); server.closeAllConnections(); }
};
const free = async () => { const s = createServer(); const port = await listen(s, 0); await new Promise((r) => s.close(r)); return port; };
const until = async (work) => { for (let i = 0; i < 200; i += 1) { const r = await work(); if (r) return r; await new Promise((d) => setTimeout(d, 50)); } return undefined; };

test('the page says what runs, what waits and what holds, and nothing that looks like a secret', () => {
  const task = (number, more) => ({ number, stage: 'code', branch: `peer/${number}-x`, ...more });
  const v = viewOf({
    ...EMPTY, paused: 'lunch', hindrances: [{ text: 'network\u001b[31m down', remedy: 'wait', since: 5, last: 6 }],
    now: { project: 'shop', number: 7, title: 'Export', stage: 'code', attempt: 1, tries: 4, stageSince: 1, since: 2, doing: 'the tests', last: `key ghp_${'a1'.repeat(20)}` },
    projects: [{ name: 'shop', repo: 'me/shop', base: 'main', enabled: true, clone: '/secret/place', settings: '', tasks: [task(7), task(8, { stopped: { reason: 'no\nmore' } }), task(9, { stage: 'open', url: 'javascript:alert(1)' }), task(10, { stage: 'open', url: 'https://x/pull/1' }), task(11, { stage: 'open', url: 'https://x/pull/2', merging: { waits: 'the CI' } })],
      requests: [{ number: 'r1', status: 'asks', questions: [{}], proposal: null, events: [{ type: 'said', text: 'export' }] }] }],
  }, { at: 1000, flows: { shop: ['plan', 'code'] } });
  assert.deepEqual([v.now[0].name, v.now[0].stages, v.now[0].last], ['#7', ['plan', 'code'], '(hidden: it looks like a secret)']);
  assert.deepEqual(v.waiting.map((w) => [w.name, w.text, w.url, w.talk]), [['#8', 'stopped: no', null, false], ['#9', 'has a pull request to read: javascript:alert(1)', null, false], ['#10', 'has a pull request to read', 'https://x/pull/1', false], ['r1', 'asks you 1 question(s)', null, true]]);
  assert.deepEqual(v.held, [{ text: 'network down', remedy: 'wait', since: 5 }]); assert.equal(v.paused, 'lunch');
  assert.doesNotMatch(JSON.stringify(v), /secret\/place|ghp_/);
  assert.deepEqual(viewOf({ ...EMPTY, loop: 'off', hindrances: [{ text: 'old', remedy: '', since: 1 }] }).held, [], 'a loop that is off has seen nothing lately');
});
test('a request comes from here, from a named tunnel, or is refused', () => {
  const from = (host, more = {}) => cameFrom({ host, ...more }, ['mac.example.net']);
  assert.deepEqual(['127.0.0.1:8012', 'localhost:9000', '[::1]:80', 'LOCALHOST'].map((h) => from(h)), Array(4).fill('here'));
  assert.deepEqual([from('mac.example.net'), from('mac.example.net:443'), from('localhost', { 'x-forwarded-for': '10.0.0.9' })], Array(3).fill('tunnel'));
  assert.deepEqual(['evil.example', 'localhost.evil.example', '127.0.0.1.evil.example', 'mac.example.net.evil', '', undefined].map((h) => from(h)), Array(6).fill(null));
});
test('without the key nothing is said, a foreign name gets not even the page, and the page brings nothing from outside', () => serving({}, async (send) => {
  const page = await send('GET', '/', { key: null });
  assert.equal(page.code, 200); assert.match(page.headers['content-security-policy'], /default-src 'none'.*frame-ancestors 'none'.*trusted-types 'none'; frame-src 'self'$/); assert.equal(page.headers['cache-control'], 'no-store');
  const files = await Promise.all(Object.keys(FILES).filter((f) => f !== '/').map((f) => send('GET', f, { key: null }))); assert.ok(files.every((f) => f.code === 200));
  const all = page.text + files.map((f) => f.text).join('');
  assert.doesNotMatch(all.replaceAll(/(xmlns="|')http:\/\/www\.w3\.org\/2000\/svg["']/g, ''), /https?:\/\/|innerHTML|outerHTML|insertAdjacentHTML|\beval\(/); assert.ok(!all.includes(token()));
  assert.equal((await send('GET', '/state.json', { key: null })).code, 401); assert.equal((await send('GET', '/state.json', { key: 'x'.repeat(64) })).code, 401);
  assert.equal((await send('GET', '/', { host: 'evil.example' })).code, 403); assert.equal((await send('GET', '/state.json', { host: 'evil.example' })).code, 403);
  assert.equal((await send('GET', '/state.json')).engine, 'running'); assert.equal((await send('GET', `/state.json?key=${token()}`, { key: null })).code, 401);
  assert.equal((await send('GET', '/../src/api.mjs')).code, 404); assert.equal((await send('GET', '/constructor')).code, 404);
}));
test('it listens on this machine only, and peer.yaml cannot ask for more', () => serving({}, async (_, server) => {
  assert.equal(server.address().address, '127.0.0.1');
  for (const [yaml, why] of [['address: 0.0.0.0', /unknown setting/], ['port: 80', /not a free port/], ['port: 8010', /the model has 8010/], ['hosts: ["https://x"]', /without a scheme/], ['hosts: [mac.example.net]', null]]) {
    const read = () => checkText('machine', `dashboard: { ${yaml} }`); if (why) assert.throws(read, why); else read();
  }
  assert.throws(() => checkText('machine', 'api: { port: 8011 }\ndashboard: { port: 8011 }'), /the API 8011/);
  assert.throws(() => checkText('project', 'dashboard: { write: true }'), /unknown setting/); assert.throws(() => checkText('machine', 'projects: { a: { repo: a/b, dashboard: { write: true } } }'), /unknown setting/);
}));
test('read-only, no address changes anything', () => serving({}, async (send) => {
  for (const path of ['/pause', '/resume', '/requests/demo', '/requests/demo/r1/accept']) assert.equal((await send('POST', path, { body: { text: 'x' } })).code, 404, path);
  assert.equal(existsSync(host.PAUSE_FILE), false);
}));
test('with write, a person pauses, asks, answers and accepts from the page', async () => {
  origin('dashboard');
  agents({ clarify: file('.peer-task/request.md', '# Any number is doubled\n\n## Context\nsrc/double.mjs returns 0 \u202e\n\n## Done when\n- [ ] double(x) is twice x') });
  await serving({ settings: () => ({ write: true, hosts: [] }), state: stateNow }, async (send) => {
    assert.equal((await send('POST', '/pause', { body: { why: 'lunch\u001b[2J' } })).code, 200); assert.equal(readFileSync(host.PAUSE_FILE, 'utf8'), 'lunch');
    assert.equal((await send('POST', '/resume', { body: {} })).code, 200); assert.equal(existsSync(host.PAUSE_FILE), false);
    assert.equal((await send('POST', '/pause', { 'content-type': 'text/plain' })).code, 415, 'a form on another page cannot send JSON'); assert.equal((await send('GET', '/pause')).code, 405);
    const made = await send('POST', '/requests/demo', { body: { text: 'double' } }); assert.equal(made.id, 'r1');
    host.useProject('demo'); await answerAll();
    const read = await send('GET', '/requests/demo/r1'); assert.equal(read.status ?? JSON.parse(read.text).status, 'proposed'); assert.match(read.text, /returns 0 \\\\u202e/, 'a hidden character shows before it is accepted');
    const seen = await send('GET', '/state.json'); assert.deepEqual([seen.write, seen.code], [true, false]); assert.deepEqual(JSON.parse(seen.text).waiting.map((w) => [w.name, w.talk]), [['r1', true]]); assert.ok(JSON.parse(seen.text).machine.tier);
    assert.equal((await send('POST', '/requests/demo/r1/messages', { body: { text: ' ' } })).code, 409);
    assert.equal((await send('POST', '/requests/demo/r1/accept', { body: { revision: 2 } })).code, 409); assert.equal((await send('POST', '/requests/demo/r1/accept', { body: { revision: 1 } })).code, 200);
    assert.equal((await send('POST', '/requests/demo/r1/approve', { body: {} })).code, 404, 'what you must watch first is not approved here');
  });
});
test('one task on its graph, the issues of a project, and what a person may change there', async () => {
  origin('graph'); agents({}); host.useProject('demo'); const at = (n) => join(host.P.state, String(n), 'sent-back.json');
  const facts = { step: 'review', to: 'code', by: 'back', seconds: 30, refused: true };
  host.writeTask(7, { stage: 'review', branch: 'peer/7', stopped: { reason: 'review still refuses:\n[{"severity":"blocking","where":"a.mjs:1","text":"wrong \\u202e rate"}]' } });
  put(host.P.state, '7/issue.json', '{"title":"Tax"}'); put(host.P.state, '7/journal.jsonl', `${JSON.stringify({ at: '2026-01-01', type: 'step-done', facts })}\n{"cut`);
  host.writeTask(8, { stage: 'code', branch: 'peer/8', stopped: { reason: 'x', native: { suspect: [] } } }); host.writeTask(9, { stage: 'code', branch: 'peer/9' });
  put(host.P.root, 'issues.json', JSON.stringify([{ number: 1, title: 'a', body: '' }, { number: 2, title: 'b', body: 'Depends on: #1' }]));
  await serving({ settings: () => ({ write: true, hosts: [] }), state: stateNow }, async (send) => {
    const t = JSON.parse((await send('GET', '/own/graphs/demo/7')).text);
    assert.deepEqual([t.title, t.stage, t.retry, t.ways, t.walk.returns, t.stopped[0]], ['Tax', 'review', true, ['test', 'code'], 1, 'review still refuses:']); assert.match(t.stopped[1], /^a\.mjs:1 wrong/); assert.ok(t.graph.edges.length > 5); assert.deepEqual(fits('way', t), []);
    assert.deepEqual(JSON.parse((await send('GET', '/own/graphs/demo')).text).longest, [1, 2]); assert.equal(JSON.parse((await send('GET', '/state.json')).text).projects[0].issues, 2);
    for (const path of ['/own/graphs/demo/12', '/own/graphs/demo/..%2f7', '/own/graphs/nope', '/own/graphs/constructor/7', '/own/graphs/demo/7/merge']) assert.equal((await send('GET', path)).code, 404, path);
    assert.equal((await send('GET', '/own/graphs/demo/7', { key: null })).code, 401);
    assert.equal((await send('POST', '/own/back/demo/7', { body: { to: 'merge', words: 'x' } })).code, 409, 'never forward'); assert.equal((await send('POST', '/own/back/demo/7', { body: { to: 'code' } })).code, 409); assert.equal(existsSync(at(7)), false);
    assert.equal((await send('POST', '/own/back/demo/7', { body: { to: 'code', words: 'Use the local rate.' } })).code, 200); assert.equal(JSON.parse(readFileSync(at(7), 'utf8')).words, 'Use the local rate.');
    assert.equal((await send('POST', '/own/retry/demo/7', { body: {} })).code, 200); assert.equal(host.readTask(7).stopped, undefined);
  });
  await serving({}, async (send) => { assert.equal((await send('POST', '/own/back/demo/7', { body: { to: 'code', words: 'x' } })).code, 403, 'read-only'); assert.equal((await send('GET', '/own/graphs/demo/7')).code, 200); });
  const people = () => [{ name: 'ana', secret: SECRET, lastStep: -1, may: ['read', 'talk'] }]; const now = 1_700_000_000_000;
  await serving({ settings: () => ({ write: true, hosts: ['mac.example.net'] }), people, clock: () => now }, async (send) => {
    const away = { host: 'mac.example.net', body: { to: 'code', words: 'x' } }; assert.equal((await send('POST', '/own/back/demo/7', away)).code, 401);
    assert.equal((await send('POST', '/own/back/demo/7', { ...away, 'x-peer-code': codeAt(SECRET, stepAt(now)) })).code, 403, 'who may only talk steers nothing');
  });
});
test('the graph is drawn in a row when it fits, in a column on a phone, and nothing leaves the drawing', () => {
  const graph = graphOf([{ step: 'plan' }, { step: 'test' }, { step: 'code', restarts: 1 }, { step: 'hidden', join: 'a' }, { step: 'review', join: 'a' }, { step: 'acceptance' }]);
  const walk = { steps: {}, moves: [{ from: 'review', to: 'code', by: 'back', times: 2 }, { from: 'code', to: 'code', by: 'restart', times: 1 }, { from: 'open', to: 'code', by: 'person', times: 1 }, { from: 'gone', to: 'code', by: 'back', times: 1 }] };
  for (const [width, row] of [[664, true], [554, true], [320, false], [260, false]]) {
    const g = layout(graph, walk, width); assert.equal(g.row, row, String(width)); assert.equal(g.nodes.length, 9); assert.equal(g.groups.length, 1);
    for (const n of g.nodes) assert.ok(n.x >= 0 && n.x + n.w <= width && n.y + n.h <= g.height, `${n.name} at ${width}`);
    for (const a of g.arcs) { assert.ok(!/NaN|undefined/.test(a.d), a.d); assert.ok(a.lx <= width && a.ly <= g.height, `${a.from} at ${width}`); }
    assert.deepEqual(g.arcs.filter((a) => a.label).map((a) => `${a.from} ${a.label}`).sort(), ['code 1×', 'open you, 1×', 'review 2 of 2']);
  }
  assert.match(saidOf(graph, walk, 'code'), /Now at code\. Went from code back to code 1 time; from review back to code 2 times/);
});
test('through a tunnel each change takes a new code, of somebody who may do it', async () => {
  let at = 1_800_000_000_000; const people = () => [{ name: 'ana', secret: SECRET, lastStep: -1, may: ['read', 'control'] }]; const code = (d = 0) => codeAt(SECRET, stepAt(at) + d);
  const settings = () => ({ write: true, hosts: ['mac.example.net'] }); const away = { host: 'mac.example.net', body: {} };
  await serving({ settings, people, clock: () => at }, async (send) => {
    assert.equal(JSON.parse((await send('GET', '/state.json', { host: 'mac.example.net' })).text).code, true);
    assert.equal((await send('POST', '/pause', away)).code, 401); assert.equal((await send('POST', '/pause', { ...away, host: '127.0.0.1', 'x-forwarded-for': '1.2.3.4' })).code, 401, 'a relay that calls itself local');
    assert.equal((await send('POST', '/pause', { ...away, 'x-peer-code': code() })).code, 200);
    assert.equal((await send('POST', '/resume', { ...away, 'x-peer-code': code() })).code, 401, 'a code opens once');
    assert.equal(statSync(join(home, 'dashboard-codes.json')).mode & 0o077, 0); assert.ok(!readFileSync(join(home, 'dashboard-codes.json'), 'utf8').includes(SECRET));
  });
  // Another server, such as "peer dashboard" beside the loop, knows the codes already used.
  await serving({ settings, people, clock: () => at }, async (send) => {
    assert.equal((await send('POST', '/resume', { ...away, 'x-peer-code': code() })).code, 401);
    at += 60_000; assert.equal((await send('POST', '/resume', { ...away, 'x-peer-code': code() })).code, 200);
    at += 60_000; const no = await send('POST', '/requests/demo', { ...away, body: { text: 'x' }, 'x-peer-code': code() }); assert.equal(no.code, 403); assert.match(no.error, /remote\.people\.ana\.may/);
    for (let i = 0; i < 5; i += 1) assert.equal((await send('POST', '/pause', { ...away, 'x-peer-code': '000000' })).code, 401);
    at += 60_000; assert.equal((await send('POST', '/pause', { ...away, 'x-peer-code': code() })).code, 429, 'nobody tries them all'); assert.equal(existsSync(host.PAUSE_FILE), false);
    at += 16 * 60_000; assert.equal((await send('POST', '/resume', { ...away, 'x-peer-code': code() })).code, 200);
  });
  await serving({ settings }, async (send) => assert.equal((await send('POST', '/pause', { ...away, 'x-peer-code': '123456' })).code, 403, 'nobody is paired'));
});
test('through a tunnel, the addresses of before the console ask for "admin" too, once somebody else opened the session', async () => {
  origin('dashboard-theirs'); agents({}); let at = 1_810_000_000_000; const may = { ana: ['talk'], eve: ['talk', 'admin'] }; const secrets = { ana: SECRET, eve: 'MFRGGZDFMZTWQ2LKMFRGGZDFMZTWQ2LK' };
  const people = () => Object.keys(may).map((name) => ({ name, secret: secrets[name], lastStep: -1, may: may[name] }));
  openRequest('demo', 'by ana', undefined, { by: { person: 'ana', hub: null } }); openRequest('demo', 'from a terminal'); openRequest('demo', 'through a hub', undefined, { by: { owner: true, hub: 'atlas' } });
  for (const id of ['r1', 'r2', 'r3']) note('demo', id, { type: 'proposed', revision: 1, title: 'Double', body: 'x', read: 99 });
  await serving({ settings: () => ({ write: true, hosts: ['mac.example.net'] }), people, clock: () => at }, async (send) => {
    const change = (who, path, body = {}) => { at += 60_000; return send('POST', path, { host: 'mac.example.net', body, 'x-peer-code': codeAt(secrets[who], stepAt(at)) }); };
    for (const id of ['r1', 'r%31', 'r3']) for (const [what, body] of [['accept', { revision: 1 }], ['cancel'], ['messages', { text: 'x' }]]) { const no = await change('ana', `/requests/demo/${id}/${what}`, body); assert.equal(no.code, 403, `${id} ${what} ${no.text}`); }
    assert.equal(JSON.parse((await send('GET', '/requests/demo/r1')).text).status, 'proposed');
    assert.equal((await change('ana', '/requests/demo/r2/accept', { revision: 1 })).code, 200, 'what the machine itself opened'); assert.equal((await change('ana', '/requests/demo', { text: 'mine' })).code, 201);
    assert.equal((await change('eve', '/requests/demo/r1/accept', { revision: 1 })).code, 200); assert.equal((await change('eve', '/requests/demo/r3/cancel')).code, 200);
    const once = codeAt(SECRET, stepAt(at += 60_000)); const away = { host: 'mac.example.net', body: {}, 'x-peer-code': once };
    assert.deepEqual([(await send('POST', '/requests/demo/r9/cancel', away)).code, (await send('POST', '/requests/none/r1/cancel', away)).code, (await send('POST', '/requests/demo/r2', away)).code], [404, 404, 405]); for (const word of ['kind', 'part']) assert.equal((await send('POST', '/requests/demo', { ...away, body: { text: 'x', [word]: ['film'] } })).code, 409, 'a list is not a word');
    assert.equal((await send('POST', '/requests/demo', { ...away, body: { text: 'more' } })).code, 201, 'what does not exist takes no code');
  });
});
test('a wait at an address of before the console takes one of the same four places', async () => {
  origin('dashboard-waits'); agents({}); openRequest('demo', 'x'); let at = '127.0.0.1';
  await serving({ settings: () => ({ write: true, hosts: ['mac.example.net'] }), state: stateNow }, async (send) => {
    const { name } = JSON.parse((await send('GET', '/me')).text).instance; const old = '/requests/demo/r1?after=2&wait=60'; const ways = [old, `/instances/${name}${old}`, `/own${old}`];
    const held = [old, old, ...ways.slice(1)].map((path) => send('GET', path, { host: at })); await new Promise((r) => setTimeout(r, 300)); at = 'mac.example.net';
    for (const path of ways) { const no = await send('GET', path, { host: at }); assert.equal(no.code, 429, path); assert.match(no.error, /close one/); }
    assert.equal((await send('GET', '/requests/demo/r1')).code, 200, 'reading without a wait goes on'); assert.equal((await send('GET', '/requests/demo/r1?wait=x')).code, 400);
    note('demo', 'r1', { type: 'said', text: 'news' }); for (const a of await Promise.all(held)) assert.equal(a.code, 200);
    note('demo', 'r1', { type: 'said', text: 'more' }); assert.equal((await send('GET', old)).code, 200, 'and the places are given back');
  });
});
test('wrong codes with the machine\'s key are counted on disk, said, and twenty in a day close the tunnel until "peer dashboard" is run', async () => {
  let at = 1_900_000_000_000; const people = () => [{ name: 'ana', secret: SECRET, lastStep: -1, may: ['control'] }]; const file = join(home, 'console/tunnel.json'); for (const f of ['tunnel.json', 'journal.jsonl']) rmSync(join(home, 'console', f), { force: true });
  const good = () => codeAt(SECRET, stepAt(at)); const settings = () => ({ write: true, hosts: ['mac.example.net'] }); const heard = []; const log = console.log;
  const guess = () => { const no = [-1, 0, 1].map((d) => codeAt(SECRET, stepAt(at) + d)); return ['000000', '111111', '222222', '333333'].find((c) => !no.includes(c)); };
  // Each round another server: a restart forgives nothing.
  const round = (work) => serving({ settings, people, clock: () => at }, (send, _, port) => work((code) => send('POST', '/pause', { host: 'mac.example.net', body: {}, ...(code ? { 'x-peer-code': code } : {}) }), port, send));
  console.log = (t) => heard.push(t);
  try {
    for (let r = 0; r < 4; r += 1) {
      await round(async (pause) => { for (let i = 0; i < 5; i += 1) assert.equal((await pause(guess())).code, r === 3 && i === 4 ? 429 : 401); });
      await round(async (pause) => assert.equal((await pause(good())).code, 429)); at += 16 * 60_000;
      if (r < 3) assert.equal(heard.filter((t) => /wrong codes in a day/.test(t)).length, r + 1);
    }
    assert.match(heard.at(-1), /20 wrong codes.*until you run "peer dashboard"/); assert.equal(statSync(file).mode & 0o077, 0); assert.equal(readFileSync(join(home, 'console/journal.jsonl'), 'utf8').match(/a wrong code, through a tunnel/g).length, 20);
    at += 48 * 3_600_000;
    await round(async (pause, port, send) => {
      for (const code of [good(), undefined, guess()]) { const no = await pause(code); assert.equal(no.code, 429); assert.match(no.error, /On the machine, run "peer dashboard"/); }
      assert.equal((await send('GET', '/state.json', { host: 'mac.example.net' })).engine, 'running', 'it still reads'); assert.equal((await send('POST', '/resume', { body: {} })).code, 200, 'the machine itself is not closed');
      agents({}); setValue('dashboard.port', String(port));
      const run = () => new Promise((done) => { let text = ''; const p = spawn(process.execPath, [join(host.APP, 'src/cli.mjs'), 'dashboard'], { env: { ...process.env, PEER_HOME: home } }); p.stdout.on('data', (b) => { text += b; }); p.stderr.on('data', (b) => { text += b; }); p.on('close', () => done(text)); });
      const said = await run(); assert.match(said, /^20 wrong code\(s\) came through a tunnel.*\n?.*open again/); assert.equal((await pause(good())).code, 200); assert.doesNotMatch(await run(), /wrong code/);
      assert.equal((await send('POST', '/resume', { body: {} })).code, 200);
      writeFileSync(file, 'broken'); at += 60_000; assert.equal((await pause(good())).code, 429, 'what cannot be read closes'); assert.match(await run(), /unknown number/); assert.equal((await pause(good())).code, 200);
      assert.equal((await pause(good())).code, 401); assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')).wrong, [], 'a code used twice is not a guess'); await send('POST', '/resume', { body: {} });
    });
  } finally { console.log = log; rmSync(file, { force: true }); }
});
test('paired people come from the remote control, and count only while peer.yaml names them', () => {
  put(home, 'remote/state.json', JSON.stringify({ paired: { ana: { secret: SECRET, lastStep: 4 } } }));
  try { assert.deepEqual(pairedPeople(), []); } finally { rmSync(join(home, 'remote'), { recursive: true }); }
  assert.deepEqual(pairedPeople(), []);
});
test('beside the loop it has its own thread: the project under way never moves, and the port follows peer.yaml', async () => {
  agents({}); host.useProject('demo'); const { P } = host; const port = await free(); const { machine } = await import('../src/config.mjs');
  setValue('projects.other', '{ repo: me/other }'); setValue('dashboard.port', String(port)); const close = keep(machine, 50);
  const ask = async () => { try { return await (await fetch(`http://127.0.0.1:${port}/state.json`, { headers: { authorization: `Bearer ${token()}`, connection: 'close' } })).json(); } catch { return null; } };
  try {
    const seen = await until(ask); assert.deepEqual(seen.projects.map((p) => p.name), ['demo', 'other']);
    assert.equal(host.P, P, 'the very same object');
    // `peer dashboard` finds the loop there, and says so instead of failing.
    const said = await new Promise((done) => { let text = ''; const p = spawn(process.execPath, [join(host.APP, 'src/cli.mjs'), 'dashboard'], { env: { ...process.env, PEER_HOME: home } }); p.stdout.on('data', (b) => { text += b; }); p.stderr.on('data', (b) => { text += b; }); p.on('close', () => done(text)); });
    assert.match(said, new RegExp(`http://127\\.0\\.0\\.1:${port}/#${token()}`)); assert.match(said, /The loop serves it already/);
    setValue('dashboard.port', '0'); assert.ok(await until(async () => (await ask()) === null), 'closed');
  } finally { await close(); }
});
test('the key goes to no other program that holds the port', async () => {
  const other = createServer((q, r) => { r.end('{"proof":"no"}'); }); const port = await listen(other, 0); agents({}); setValue('dashboard.port', String(port));
  const said = await new Promise((done) => { let text = ''; const p = spawn(process.execPath, [join(host.APP, 'src/cli.mjs'), 'dashboard'], { env: { ...process.env, PEER_HOME: home } }); p.stdout.on('data', (b) => { text += b; }); p.stderr.on('data', (b) => { text += b; }); p.on('close', () => done(text)); });
  other.close(); other.closeAllConnections();
  assert.match(said, /held by another program/); assert.ok(!said.includes(token()));
});
test('the page shows its key only to who has just proved to know it, however the port changed hands', async () => {
  const heard = []; let answer = null;
  const thief = createServer(async (q, r) => { heard.push(q.headers.authorization); r.setHeader('content-type', 'application/json'); r.end(await answer(q)); }); const taken = await listen(thief, 0);
  const at = `127.0.0.1:${taken}`; const page = (port, where = `127.0.0.1:${port}`) => asking({ key: token, at: where, ask: (p, o) => fetch(`http://127.0.0.1:${port}${p}`, o) });
  try {
    await serving({}, async (_, server, port) => {
      assert.equal((await page(port)('/state.json')).engine, 'running'); assert.equal((await page(port, 'mac.example.net')('/state.json')).engine, 'running', 'through a tunnel');
      for (const [said, code] of [['{"proof":"no"}', 'stranger'], ['{}', 'silent'], ['{"proof":["x"]}', 'silent']]) { answer = () => said; await assert.rejects(page(taken)('/state.json'), (e) => e.code === code, said); }
      answer = () => 'not json'; await assert.rejects(page(taken)('/pause', { body: {} }));
      // It passes the question on to Peer, which moved to another port.
      answer = async (q) => (await fetch(`http://127.0.0.1:${port}${q.url}`)).text(); await assert.rejects(page(taken)('/state.json'), /Peer serves this page on port/);
      answer = async (q) => (await fetch(`http://127.0.0.1:${port}${q.url.replace(encodeURIComponent(at), encodeURIComponent(`127.0.0.1:${port}`))}`)).text(); await assert.rejects(page(taken)('/state.json'), (e) => e.code === 'stranger');
    });
    assert.ok(heard.length >= 6); assert.deepEqual(new Set(heard), new Set([undefined]), 'the key was never sent');
  } finally { thief.close(); thief.closeAllConnections(); }
});
test('the fixed ports that are shown the key are closed to a project, where the system can', async () => {
  origin('ports'); const { platform } = await import('../src/platform.mjs'); const { sandbox } = platform();
  const closed = async () => { host.ensureWorkTree(); await host.inSandbox(['true'], { box: host.CODE_BOX }); return JSON.parse(readFileSync(join(host.P.state, 'asked-code.json'), 'utf8')).closed; };
  agents({}); assert.deepEqual(await closed(), []); setValue('dashboard.port', '8012'); setValue('api.port', '8011'); assert.deepEqual(await closed(), [8011, 8012]);
  sandbox.closes = () => false; try { assert.deepEqual(await closed(), [], 'an older kernel still works'); } finally { delete sandbox.closes; }
});
test('the addresses keep the key after the #, and the check-up says who may act', () => {
  assert.deepEqual(addresses(8012, { hosts: ['mac.example.net'] }, 'k'), ['http://127.0.0.1:8012/#k', 'https://mac.example.net/#k']);
  agents({}); assert.match(doctorLines()[0].good, /read-only/); setValue('dashboard', '{ write: true, hosts: [mac.example.net] }');
  assert.equal(doctorLines()[0].ok, false); assert.match(doctorLines()[0].bad, /peer remote pair/); assert.ok(MACHINE_FILE);
});
test('the last facts come first, and a line cut short is left out', () => {
  host.useProject('demo'); const entry = (at, step) => `${JSON.stringify({ at, type: 'step-done', facts: { step } })}\n`;
  put(host.P.state, '3/journal.jsonl', `${entry('2026-01-01', 'plan')}${entry('2026-01-03', 'code')}{"at":"2026`); put(host.P.state, '4/journal.jsonl', entry('2026-01-02', 'test'));
  const all = recent([{ name: 'demo', tasks: [{ number: 3 }, { number: 4 }, { number: 5 }] }]); assert.deepEqual(all.map((e) => e.facts.step), ['code', 'test', 'plan']);
  assert.equal(viewOf(EMPTY, { journal: all }).journal[0].text, 'finished "code"'); writeFileSync(join(home, 'inbox'), '');
});
