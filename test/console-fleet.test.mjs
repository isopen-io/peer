// A small fleet as people live it: a desk that follows a tower and a silent-by-choice mini, each a process of its own with its own
// home, joined by real invitations. Asked exactly as the page asks, with its own client: the owner, an administrator, and
// somebody who may only talk. What each part does alone is tested beside it; here, that they fit together.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { ANSWERS, fits } from '../src/interfaces/console/console-shapes.mjs';
import { codeAt, stepAt } from '../src/interfaces/totp.mjs';
import { asking } from '../templates/dashboard/key.js';

const url = (f) => JSON.stringify(new URL(`../src/${f}`, import.meta.url).href);
// The real server of an instance. Only three things are invented: the clock, a loop that is said to run, and what a model would
// have answered.
const PROGRAM = `
  const real = Date.now; let skew = Number(process.env.SKEW); Date.now = () => real() + skew;
  const { dashboardServer, listen, stateNow } = await import(${url('interfaces/console/dashboard.mjs')}); const { machine } = await import(${url('config.mjs')});
  const { note, requestOf } = await import(${url('requests.mjs')}); const { inviteCommand } = await import(${url('interfaces/console/people.mjs')}); const { codeAt, stepAt } = await import(${url('interfaces/totp.mjs')}); const { token } = await import(${url('interfaces/api.mjs')});
  const does = {
    skew: (ms) => { skew = ms; },
    says: (project, id, event) => note(project, id, { read: requestOf(project, id).events.length, ...event }),
    invite: async (name) => {
      const log = console.log; const said = []; let secret; console.log = (t) => { said.push(t); secret = /secret=(\\w+)/.exec(t)?.[1] ?? secret; };
      try { await inviteCommand([name], { screen: true, terminal: () => ({ ask: async () => codeAt(secret, stepAt(Date.now())), close: () => {} }) }); } finally { console.log = log; }
      return { secret, address: /#p=(\\S+)/.exec(said.join(' '))[1] };
    },
  };
  await listen(dashboardServer({ state: async () => ({ ...await stateNow(), loop: 'running', engine: 'running' }) }), machine().dashboard.port);
  process.on('message', async ({ id, name, args }) => { try { process.send({ id, value: (await does[name](...args)) ?? null }); } catch (e) { process.send({ id, error: e.message }); } });
  process.send({ ready: token() });`;

// The system may give a port again as soon as it is closed: never the same one twice here.
const given = new Set();
const free = () => new Promise((done) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => { if (given.has(port)) done(free()); else { given.add(port); done(port); } }); }); });
const made = []; let skew = 0;
const instance = async (name, projects, more = '', write = true) => {
  const home = realpathSync(mkdtempSync(join(homedir(), '.peer-test-fleet-'))); const port = await free(); const at = `127.0.0.1:${port}`; let child; let count = 0; const waiting = new Map();
  writeFileSync(join(home, 'peer.yaml'), `engine: { port: ${await free()} }\ndashboard: { port: ${port}, write: ${write} }\nprojects: { ${Object.entries(projects).map(([n, r]) => `${n}: { repo: ${r} }`).join(', ')} }\n${more}`);
  mkdirSync(join(home, 'console')); writeFileSync(join(home, 'console/self.json'), JSON.stringify({ name }));
  const it = {
    name, home, at, said: '',
    start: () => new Promise((done, fail) => {
      child = spawn(process.execPath, ['--input-type=module', '-e', PROGRAM], { env: { ...process.env, PEER_HOME: home, SKEW: skew }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
      for (const s of [child.stdout, child.stderr]) s.on('data', (b) => { it.said += b; }); child.once('exit', () => fail(new Error(it.said)));
      child.on('message', ({ ready, id, value, error }) => { if (ready) { it.token = ready; done(); } else { const w = waiting.get(id); waiting.delete(id); if (error) w.fail(new Error(error)); else w.done(value); } });
    }),
    stop: () => new Promise((done) => { if (!child || child.exitCode !== null || child.signalCode) return done(); child.once('exit', done); child.kill(); return undefined; }),
    does: (what, ...args) => new Promise((done, fail) => { count += 1; waiting.set(count, { done, fail }); child.send({ id: count, name: what, args }); }),
    // The page's own client: it asks for the proof before it shows a key.
    as: (held) => { const call = asking({ key: () => held, at, ask: (path, o) => fetch(`http://${at}${path}`, { ...o, headers: { ...o.headers, connection: 'close' } }) }); return async (path, { body, code, method } = {}) => call(path, { method, body, code }); },
  };
  made.push(it); await it.start(); return it;
};
after(async () => { for (const i of made) { await i.stop(); rmSync(i.home, { recursive: true, force: true }); } });

const fit = (shape, value) => { assert.deepEqual(fits(shape, value), [], shape); return value; };
const refused = (code, words = /./) => (e) => { assert.equal(e.code, code, e.message); assert.match(e.message, words); return true; };
const sooner = async (find, what) => { for (const end = Date.now() + 10_000; Date.now() < end; await new Promise((d) => setTimeout(d, 50))) { const r = await find(); if (r) return r; } return assert.fail(what); };
// All the clocks go on together: the next code of the app, without waiting for it.
const minute = async () => { skew += 60_000; await Promise.all(made.map((i) => i.does('skew', skew).catch(() => {}))); };
const codeOf = (person) => codeAt(person.secret, stepAt(Date.now() + skew));
const wrongFor = (person) => ['000000', '111111', '222222', '333333'].find((c) => ![-1, 0, 1].some((d) => codeAt(person.secret, stepAt(Date.now() + skew) + d) === c));

let desk; let tower; let mini; let owner; let there; let ana; let leo; let invited;
const follow = async (from, given) => { const { invitation } = await from.as(from.token)('/links/in', { body: { name: 'desk', ...given } }); const link = await owner('/links', { body: { invitation, at: `http://${from.at}` } }); return { invitation, link }; };
const enter = async (person) => desk.as({ session: (await desk.as({ person: person.address })('/signin', { body: { code: codeOf(person) } })).session });
const inTower = (id) => `/instances/tower/requests/storefront/${id}`;
before(async () => {
  [desk, tower, mini] = await Promise.all([
    instance('desk', { shop: 'acme/shop', handbook: 'acme/handbook' }, 'remote: { people: { ana: { may: [read, talk, control, admin] }, leo: { may: [talk] } } }\n'),
    instance('tower', { storefront: 'acme/shop', vault: 'acme/vault' }), instance('mini', { api: 'acme/api' }),
  ]);
  owner = desk.as(desk.token); there = tower.as(tower.token);
  invited = await follow(tower, { may: ['read', 'talk', 'control'], projects: ['acme/shop'] }); await follow(mini, { may: ['read'], projects: [] });
  ana = await desk.does('invite', 'ana'); leo = await desk.does('invite', 'leo'); await minute();
});

test('the desk sees its three instances, every answer has its shape, and what a link does not name is never told', async () => {
  for (const [address, shape] of Object.entries(ANSWERS)) if (address.startsWith('GET ') && !/\/(papers|files|asks|projects)\/:/.test(address) && !/\/(machine|machine\/state|terminal\/:id)$/.test(address) && !['GET /who', 'GET /instances/:name/graphs/:project/:number', 'GET /instances/:name/mind/:project/:number'].includes(address)) for (const [name, project] of [['desk', 'shop'], ['tower', 'storefront'], ['mini', null]]) if (project || !address.includes(':project')) fit(shape, await owner(address.slice(4).replace(':name', name).replace(':project', project)));
  for (const path of ['/instances/tower/graphs/vault', '/instances/mini/graphs/api', '/instances/tower/graphs/vault/7', '/instances/tower/standing/vault', '/instances/mini/standing/api', '/instances/tower/memory/vault', '/instances/tower/mind/vault/7', '/instances/mini/memory/api']) await assert.rejects(owner(path), refused(403), path);
  const { instances } = await owner('/fleet.json');
  assert.deepEqual(instances.map((i) => [i.name, i.self, i.link?.state ?? null, i.may]), [['desk', true, null, ['read', 'talk', 'control', 'admin']], ['tower', false, 'ok', ['read', 'talk', 'control']], ['mini', false, 'ok', ['read']]]);
  assert.doesNotMatch(JSON.stringify([await owner('/fleet.json'), await owner('/repos.json'), await owner('/instances/tower/state.json'), await owner('/instances/tower/doctor.json'), await owner('/instances/tower/models.json'), await owner('/instances/tower/team.json')]), /vault/);
  await assert.rejects(owner('/instances/mini/pause', { body: {} }), refused(403));
});
test('a session placed on another instance: opened, read, answered, accepted, and said the same on both sides', async () => {
  const placed = fit('placed', await owner('/sessions', { body: { repo: 'acme/shop', text: 'Export the cart' } })); assert.ok(['desk', 'tower'].includes(placed.instance)); assert.ok(placed.why.length > 0);
  const { session } = fit('placed', await owner('/sessions', { body: { repo: 'acme/shop', text: 'Let people save a cart', instance: 'tower' } })); assert.deepEqual([session.instance, session.project, session.turn], ['tower', 'storefront', 'peer']);
  const path = inTower(session.id); await tower.does('says', 'storefront', session.id, { type: 'asked', questions: [{ question: 'Who saves it?', options: ['Everybody', 'Customers'] }] }); assert.equal((await owner(path)).status, 'asks');
  assert.equal((await owner(`${path}/messages`, { body: { text: 'Everybody' } })).status, 'thinking');
  await tower.does('says', 'storefront', session.id, { type: 'proposed', revision: 1, title: 'A cart kept for later', body: 'It is kept.' });
  await assert.rejects(owner(`${path}/accept`, { body: { revision: 2 } }), refused(409)); assert.equal((await owner(`${path}/accept`, { body: { revision: 1 } })).status, 'accepted');
  assert.equal((await owner('/sessions.json')).sessions.find((s) => s.instance === 'tower' && s.id === session.id).status, 'accepted', 'at once');
  // The next one comes after it, and the answer says so, not the next refresh.
  const next = (await owner('/sessions', { body: { repo: 'acme/shop', text: 'Refunds', instance: 'tower' } })).session; assert.equal(next.ahead, 1); await owner(`${inTower(next.id)}/cancel`, { body: {} });
  // Each journal names the repository, never what was written.
  const [here, far] = [await owner('/journal.json'), await there('/journal.json')]; const line = (j) => j.lines.find((l) => l.what === `accepted ${session.id} in acme/shop`); assert.equal(line(here)?.instance, 'tower'); assert.equal(line(far)?.hub, 'desk'); assert.doesNotMatch(JSON.stringify([here, far]), /save a cart|Everybody|kept/);
});
test('a link that names repositories pauses nothing, and lifts no pause of the machine; that pause shows at once', async () => {
  const loop = async () => (await owner('/fleet.json')).instances.find((i) => i.name === 'tower').loop; const state = async () => (await owner('/instances/tower/state.json')).paused; const file = join(tower.home, 'paused'); assert.equal(await state(), false);
  await assert.rejects(owner('/instances/tower/pause', { body: {} }), refused(403, /--projects all/)); assert.ok(!existsSync(file)); await there('/instances/tower/pause', { body: {} }); await new Promise((d) => setTimeout(d, 1100)); assert.deepEqual([await loop(), await state()], ['paused', true]);
  await assert.rejects(owner('/instances/tower/resume', { body: {} }), refused(403)); assert.ok(existsSync(file)); await there('/instances/tower/resume', { body: {} }); assert.ok(!existsSync(file));
  assert.deepEqual((await there('/journal.json')).lines.slice(0, 2).map((l) => [l.what, l.hub]), [['resumed', null], ['paused', null]]);
});
test('who may only talk has their own sessions wherever they are, and nothing else', async () => {
  const l = await enter(leo); assert.deepEqual((await l('/me')).may, ['talk']); assert.deepEqual((await l('/sessions.json')).sessions, []); fit('repos', await l('/repos.json'));
  for (const path of ['/fleet.json', '/links.json', '/people.json', '/journal.json', '/instances/tower/state.json', '/instances/desk/doctor.json', inTower('r1')]) await assert.rejects(l(path), refused(403), path);
  const { session } = await l('/sessions', { body: { repo: 'acme/shop', text: 'A wish list', instance: 'tower' } }); assert.deepEqual(session.by, { person: 'leo', hub: 'desk' }); const path = inTower(session.id);
  assert.deepEqual((await l('/sessions.json')).sessions.map((s) => [s.instance, s.id]), [['tower', session.id]]); await l(`${path}/messages`, { body: { text: 'By a link' } });
  await tower.does('says', 'storefront', session.id, { type: 'proposed', revision: 1, title: 'A list to share', body: 'x' });
  await assert.rejects(l(`${path}/accept`, { body: { revision: 1 } }), refused(401, /fresh/)); await assert.rejects(l('/instances/tower/pause', { body: {}, code: codeOf(leo) }), refused(403)); await minute();
  assert.equal((await l(`${path}/accept`, { body: { revision: 1 }, code: codeOf(leo) })).status, 'accepted'); assert.equal((await there('/journal.json')).lines[0].who, 'leo');
  await l('/signin', { method: 'DELETE' }); await assert.rejects(l('/me'), (e) => [401, 'stranger'].includes(e.code));
});
test('an administrator gives a fresh code for each change, and a code serves once, whatever the instance', async () => {
  await minute(); const a = await enter(ana); const made = async (instance) => { const { session } = await a('/sessions', { body: { repo: 'acme/shop', text: 'A sale', instance } }); return [session.id, `/instances/${instance}/requests/${session.project}/${session.id}/cancel`]; };
  const [first, far] = await made('tower'); const [second, near] = await made('desk'); await assert.rejects(a(far, { body: {}, code: codeOf(ana) }), refused(401, /already used/), 'the code of the way in'); await minute();
  await assert.rejects(a(far, { body: {} }), refused(401)); await assert.rejects(a(far, { body: {}, code: wrongFor(ana) }), refused(401, /wrong/));
  const code = codeOf(ana); await a(far, { body: {}, code }); await assert.rejects(a(near, { body: {}, code }), refused(401, /already used/)); assert.equal((await a(near.replace('/cancel', ''))).status, 'thinking');
  assert.deepEqual((await there('/journal.json')).lines.slice(0, 1).map((l) => [l.who, l.hub, l.what]), [['ana', 'desk', `gave up ${first} in acme/shop`]]);
  // What cannot be done is refused before the code is spent, here and there.
  await minute(); const fresh = codeOf(ana); await assert.rejects(a('/links', { body: { invitation: 'hello' }, code: fresh }), refused(400)); await assert.rejects(a('/instances/tower/pause', { body: {}, code: fresh }), refused(403)); await assert.rejects(a(far.replace('cancel', 'accept'), { body: { revision: 1 }, code: fresh }), refused(409));
  assert.equal((await a(near, { body: {}, code: fresh })).status, 'cancelled'); assert.equal((await owner('/journal.json')).lines[0].what, `gave up ${second} in acme/shop`);
});
test('a hub invited under another name is still "you" on its own page', async () => {
  const { invitation } = await mini.as(mini.token)('/links/in', { body: { name: 'laptop', may: ['read', 'talk'], projects: ['acme/api'] } }); await owner('/links/out/mini', { method: 'DELETE' }); await owner('/links', { body: { invitation, as: 'nook', at: `http://${mini.at}` } });
  assert.deepEqual((await owner('/journal.json')).lines.slice(0, 2).map((l) => [l.what, l.instance]), [['followed nook', null], ['stopped following mini', null]]);
  const l = await (await minute(), enter(leo)); const { session } = await l('/sessions', { body: { repo: 'acme/api', text: 'A search' } }); assert.deepEqual([session.instance, session.by], ['nook', { person: 'leo', hub: 'desk' }]);
  assert.deepEqual((await l(`/instances/nook/requests/api/${session.id}`)).by, { person: 'leo', hub: 'desk' }); assert.ok((await l('/sessions.json')).sessions.some((s) => s.instance === 'nook' && s.by.hub === 'desk'));
  assert.equal((await mini.as(mini.token)('/journal.json')).lines[0].hub, 'laptop', 'over there, the name that was given there');
});
test('a link for every repository pauses and resumes, lifts no pause but its own, and a hub named like the instance is refused', async () => {
  await owner('/links/out/tower', { method: 'DELETE' }); await follow(tower, { may: ['read', 'talk', 'control'], projects: 'all' }); const file = join(tower.home, 'paused');
  await owner('/instances/tower/pause', { body: {} }); assert.ok(existsSync(file)); assert.equal((await owner('/fleet.json')).instances.find((i) => i.name === 'tower').loop, 'paused'); await owner('/instances/tower/resume', { body: {} }); assert.ok(!existsSync(file));
  await there('/pause', { body: {} }); await assert.rejects(owner('/instances/tower/resume', { body: {} }), refused(409, /not set through this link/)); assert.ok(existsSync(file)); await there('/resume', { body: {} });
  await assert.rejects(there('/links/in', { body: { name: 'tower', may: ['talk'], projects: [] } }), refused(409));
});
test('an instance that stops slows nobody down, is said to be silent, and is back by itself', async () => {
  await owner('/fleet.json'); await tower.stop(); const stateOf = async () => (await owner('/fleet.json')).instances.find((i) => i.name === 'tower').link.state;
  const from = performance.now(); await owner('/fleet.json'); assert.ok(performance.now() - from < 3000); await sooner(async () => await stateOf() === 'unreachable', 'said to be silent');
  const seen = await owner('/sessions.json'); assert.ok(seen.missing.includes('tower')); assert.ok(seen.sessions.some((s) => s.instance === 'nook')); await assert.rejects(owner('/instances/tower/pause', { body: {} }), refused(502));
  // What fails is left to rest, a minute at most.
  await tower.start(); await minute(); await sooner(async () => await stateOf() === 'ok', 'back by itself'); assert.deepEqual((await owner('/sessions.json')).missing, []);
});
test('no key, no secret and no word of a session is written where it should not be', () => {
  for (const i of [desk, tower, mini]) { const text = i.said + readFileSync(join(i.home, 'console/journal.jsonl'), 'utf8'); for (const secret of [i.token, ana.secret, leo.secret, ana.address, leo.address, invited.invitation, 'wish list']) assert.ok(!text.includes(secret), i.name); }
});

const settle = (i, change) => { const f = join(i.home, 'peer.yaml'); writeFileSync(f, change(readFileSync(f, 'utf8'))); };
const shows = async (call, at, wanted) => { let count = 0; let text = ''; return sooner(async () => { const s = fit('screen', await call(`${at}?after=${count}&wait=2`)); count = s.count; text += Buffer.from(s.data, 'base64').toString(); return wanted.test(text) ? text : null; }, `never shown: ${wanted}`); };
test('a terminal on a followed machine: closed until that machine opens it, a right of its own, and shut again at once', async () => {
  const MAY = ['read', 'talk', 'control', 'machine', 'terminal']; const path = '/instances/tower/terminal';
  await assert.rejects(owner(path, { body: {} }), refused(403, /the link to tower does not give "terminal".*terminal --projects all/));
  await owner('/links/out/tower', { method: 'DELETE' }); await follow(tower, { may: MAY, projects: ['acme/shop'] }); await assert.rejects(owner(path, { body: {} }), refused(403)); await assert.rejects(owner('/instances/tower/machine'), refused(403, /whole machine/));
  await owner('/links/out/tower', { method: 'DELETE' }); await follow(tower, { may: MAY, projects: 'all' });
  await assert.rejects(owner(path, { body: {} }), refused(403, /dashboard\.terminal true/)); await assert.rejects(owner('/instances/tower/machine'), refused(403, /dashboard\.machine true/));
  settle(tower, (s) => s.replace('write: true }', 'write: true, terminal: true }')); await sooner(async () => { const t = (await owner('/fleet.json')).instances.find((i) => i.name === 'tower'); return t.may.includes('terminal') && !t.may.includes('machine'); }, 'the setting is never seen');
  const t = fit('terminal', await owner(path, { body: { columns: 90, rows: 20 } })); const at = `${path}/${t.id}`;
  await owner(at, { body: { text: 'echo $((40+2))-$(stty size | tr " " x)\r' } }); await shows(owner, at, /42-20x90/); await owner(at, { body: { columns: 70, rows: 10 } }); await owner(at, { body: { text: 'echo now-$(stty size | tr " " x)\r' } }); await shows(owner, at, /now-10x70/);
  await assert.rejects(tower.as(tower.token)(`/own/terminal/${t.id}`), refused(404), 'the owner of tower does not read what the desk opened');
  await minute(); for (const p of [ana, leo]) await assert.rejects((await enter(p))(path, { body: {} }), refused(403, /rights/));
  assert.match(JSON.stringify(await tower.as(tower.token)('/journal.json')), /opened a terminal/); assert.doesNotMatch(readFileSync(join(tower.home, 'console/journal.jsonl'), 'utf8'), /echo/);
  settle(tower, (s) => s.replace(', terminal: true', '')); await assert.rejects(owner(at, { body: { text: 'x' } }), refused(403)); settle(tower, (s) => s.replace('write: true }', 'write: true, terminal: true }')); await assert.rejects(owner(at), refused(404), 'closing the setting ended it');
});
test('Sonde of a followed machine: seen whole with "machine", tried by a plan that writes nothing, changed only where its owner opened a part', async () => {
  const path = '/instances/tower/machine'; settle(tower, (s) => s.replace('write: true', 'write: true, machine: true')); await sooner(async () => (await owner('/fleet.json')).instances.find((i) => i.name === 'tower').may.includes('machine'), 'the setting is never seen');
  const s = fit('sonde', await owner(`${path}/state`)); assert.ok(s.domains.length > 5); assert.equal(s.may, false, 'nothing is open to change yet'); assert.ok(s.domains.every((d) => !d.may));
  const plan = fit('answered', await owner(`${path}/plan`, { body: { verb: 'set', setting: 'nothing-of-that-name', value: '1' } })); assert.ok(plan.refused.length > 0);
  await assert.rejects(owner(`${path}/change`, { body: { verb: 'set', setting: 'nothing-of-that-name', value: '1' } }), refused(403, /dashboard\.change/)); await minute(); await assert.rejects((await enter(leo))(`${path}/state`), refused(403, /rights/));
});
