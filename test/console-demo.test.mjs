// The invented fleet: it answers like the real server, in each role, and moves in memory only.

import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

const home = mkdtempSync(join(tmpdir(), 'peer-demo-')); process.env.PEER_HOME = home;
const { ANA, demo, demoServer, INVITATION } = await import('../src/interfaces/console/console-demo.mjs');
const { ANSWERS, fits } = await import('../src/interfaces/console/console-shapes.mjs');
const { listen } = await import('../src/interfaces/console/dashboard.mjs');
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
  const PATHS = Object.keys(ANSWERS).filter((a) => a.startsWith('GET ') && a !== 'GET /who' && !a.includes('/asks/') && !a.includes('/:item') && !a.includes('/terminal/')).map((a) => [a, a.slice(4).replace(':name', 'desk').replace(':project', 'handbook').replace(':number', 'r2').replace(/^\/files\/handbook\/:id/, '/files/shop/f1').replace(/^\/papers\/handbook\/:id(.*)$/, (_, end) => `/papers/shop/d1${end}${end === '/file' ? '?as=docx' : ''}`)]);
  for (const [role, sees] of [['owner', PATHS.length], ['tunnel', PATHS.length], ['admin', PATHS.length], ['user', 10]]) {
    let n = 0; for (const [address, path] of PATHS) { try { fit(ANSWERS[address], await as(`demo=${role}`)(path)); n += 1; } catch (e) { if (e.code !== 403) throw e; } }
    assert.equal(n, sees, role);
  }
}));
test('a project is started from nothing, its pull request is read and merged by who runs it, and nobody else sees the place', () => serving(async (as) => {
  const call = as('demo=admin'); const all = await call('/projects.json'); assert.deepEqual(all.projects.map((p) => [p.name, p.where]), [['shop', 'github'], ['handbook', 'github'], ['market-stall', 'here']]); assert.ok(all.help.every((x) => x.why));
  const one = await call('/projects/market-stall/4'); fit('one', one); assert.match(one.change.text, /\+export const change/); const task = await call('/projects/market-stall/5'); fit('one', task); assert.deepEqual([task.change, task.taken], [null, false]);
  await assert.rejects(call('/projects/market-stall/4/merge', { body: { sha: one.change.sha } }), refused(401)); await assert.rejects(call('/projects/market-stall/4/merge', { body: {}, code: '100001' }), refused(400)); assert.deepEqual(await call('/projects/market-stall/4/merge', { body: { sha: one.change.sha }, code: '100002' }), { done: true });
  assert.equal((await call('/projects/market-stall/4')).state, 'merged'); await assert.rejects(call('/projects/market-stall/4/refuse', { body: {}, code: '100003' }), refused(409)); fit('item', await call('/projects/market-stall/tasks', { body: { title: 'Sort them', body: 'x' } }));
  const made = await call('/projects', { body: { title: 'Été 2027', kind: 'node' }, code: '100004' }); fit('home', made); assert.deepEqual([made.name, made.where], ['ete-2027', 'here']); assert.equal((await call('/projects/ete-2027/link', { body: { to: 'github' }, code: '100005' })).where, 'github');
  for (const path of ['/projects.json', '/projects/market-stall', '/projects/market-stall/4']) await assert.rejects(as('demo=user')(path), refused(403), path); await assert.rejects(as('demo=user')('/projects', { body: { title: 'x' }, code: '100006' }), refused(403));
}));
test('the fleet shows every state, and one silent instance hides nothing of the others', () => serving(async (as) => {
  const call = as('demo=owner'); const { instances } = await call('/fleet.json'); const { sessions, missing } = await call('/sessions.json');
  assert.deepEqual(instances.map((i) => i.link?.state ?? i.loop), ['working', 'ok', 'ok', 'ok', 'unreachable', 'clock', 'none']); assert.deepEqual(new Set(instances.map((i) => i.loop)), new Set(['working', 'idle', 'paused', null])); assert.deepEqual(missing, ['loft', 'van']);
  assert.deepEqual(new Set(sessions.map((s) => s.turn)), new Set(['yours', 'peer', 'work', 'over'])); assert.deepEqual(new Set(sessions.map((s) => s.status)), new Set(['asks', 'proposed', 'thinking', 'failed', 'accepted', 'cancelled']));
  for (const s of sessions) { const read = await call(`/instances/${s.instance}/requests/${s.project}/${s.id}`); assert.deepEqual([read.status, read.count, read.events.length], [s.status, s.count, s.count], s.id); fit('by?', read.by); }
  const state = await call('/instances/desk/state.json'); assert.equal(state.now[0].stage, 'code'); assert.ok(state.waiting.some((w) => w.talk)); assert.ok(state.projects[0].tasks.length > 0); await assert.rejects(call('/instances/loft/state.json'), refused(502)); await assert.rejects(call('/instances/nowhere/state.json'), refused(404));
}));
test('a session is opened without naming a machine, answered, accepted, and followed to its pull request', () => serving(async (as, later) => {
  const call = as('demo=user'); const made = await call('/sessions', { body: { repo: 'acme/shop', text: 'Let people save a cart for later' } }); fit('placed', made); assert.equal(made.instance, 'tower'); assert.equal(made.why, 'it went to tower', 'without "read", where it went and nothing of the others'); assert.deepEqual(made.session.by, { person: 'leo', hub: 'desk' }); await assert.rejects(call('/sessions', { body: { repo: 'acme/none', text: 'x' } }), (e) => e.message === 'no instance can take it'); assert.equal(made.session.turn, 'peer');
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
test('an administrator follows by https only and removes, pauses and retries, with a code each time, and invites nobody', () => serving(async (as) => {
  const call = as('demo=admin'); const one = (path, code, more = {}) => call(path, { body: {}, code, ...more });
  await assert.rejects(one('/links', '100001', { body: { invitation: 'hello' } }), refused(400)); await assert.rejects(one('/links', '100011', { body: { invitation: INVITATION, at: 'http://127.0.0.1:8013' } }), refused(403), 'an address is the owner’s to give');
  await assert.rejects(one('/links/in', '100003', { body: { name: 'shed', may: ['read'], projects: [] } }), (e) => e.code === 403 && /peer link invite/.test(e.message));
  await one('/links', '100002', { body: { invitation: INVITATION } }); let links = await call('/links.json'); fit('links', links); assert.equal(links.out.find((l) => l.name === 'nook').address, 'https://nook.example.net');
  fit('fleet', await call('/fleet.json')); await one('/links/out/nook', '100004', { method: 'DELETE', body: null }); links = await call('/links.json'); assert.ok(!links.out.some((l) => l.name === 'nook')); await assert.rejects(one('/links/out/tower', '100004', { method: 'DELETE', body: null }), refused(401), 'a code serves once');
  await one('/instances/tower/pause', '100005'); assert.equal((await call('/fleet.json')).instances.find((i) => i.name === 'tower').loop, 'paused'); await one('/instances/tower/resume', '100006');
  await one('/instances/desk/retry/handbook/r2', '100007'); assert.equal((await call('/sessions.json')).sessions.find((s) => s.project === 'handbook' && s.id === 'r2').task.stopped, null); const { lines } = await call('/journal.json'); assert.match(lines[0].what, /retried r2/);
}));
test('a person signs in with a code from their own address, after the server has proved to know them; a session ends', () => serving(async (as, later) => {
  const door = as({ person: `${ANA.person}.${ANA.key}` }); await assert.rejects(door('/signin', { body: { code: '000000' } }), refused(401)); const made = await door('/signin', { body: { code: '654321' } }); fit('signin', made);
  const mine = as({ session: made.session }); assert.deepEqual((await mine('/me')).as, { person: 'ana' }); await assert.rejects(as({ person: 'ana.another-key-altogether' })('/signin', { body: { code: '654322' } }), refused('stranger')); await assert.rejects(as('demo=nobody')('/me'), refused(401));
  later(13 * 3_600_000); await assert.rejects(mine('/me'), refused(401)); const again = as({ session: (await door('/signin', { body: { code: '654323' } })).session }); await again('/signin', { method: 'DELETE' }); await assert.rejects(again('/me'), (e) => [401, 'stranger'].includes(e.code));
}));
test('a task is seen on its graph and sent back to a step behind it, and the issues say what holds what', () => serving(async (as) => {
  const call = as('demo=owner'); const at = '/instances/desk/graphs/handbook/r2'; const way = await call(at); fit('way', way); assert.deepEqual([way.walk.returns, way.retry, way.ways], [2, true, ['plan', 'test', 'code']]);
  const back = (body) => call('/instances/desk/back/handbook/r2', { body }); await assert.rejects(back({ to: 'merge', words: 'x' }), refused(409)); await assert.rejects(back({ to: 'code', words: ' ' }), refused(409)); await back({ to: 'code', words: 'Leave the archive out' });
  const tell = (words) => call('/instances/desk/tell/handbook/r2', { body: { words } }); await assert.rejects(tell(' '), refused(409)); await tell('The archive stays'); assert.match((await call('/journal.json')).lines[0].what, /told the mind of r2 in handbook/);
  const now = await call(at); assert.deepEqual([now.stage, now.stopped], ['code', null]); await assert.rejects(as('demo=user')(at), refused(403));
  const map = await call('/instances/desk/graphs/shop'); fit('map', map); assert.deepEqual([map.longest, map.circles], [[220, 221, 224], [230, 231]]); const state = await call('/instances/desk/state.json'); assert.equal(state.projects[0].issues, 7); assert.ok(state.now[0].graph.nodes.length > 5);
}));
test('each work shows what its mind decided and the way that it really went, and who only talks sees their own without its cost', () => serving(async (as, later) => {
  const call = as('demo=owner'); const at = '/instances/desk/mind/shop/r5'; const m = await call(at); fit('mind', m); assert.deepEqual([m.led, m.sum.decisions, m.sum.refused, m.cost.limit], [true, 3, 1, 2]); const way = await call('/instances/desk/graphs/shop/r5');
  assert.deepEqual(way.trail[1], { from: 'plan', to: 'one-price', by: 'turn', who: 'mind', act: null, foreseen: 'test', why: m.moments[0].why }); assert.ok(way.graph.nodes.some((n) => n.name === 'one-price')); assert.ok(!way.foreseen.includes('one-price')); assert.equal(way.graph.nodes.length, way.foreseen.length + 1);
  // It goes on: one decision for each step that is over, and each names the step that the graph shows next.
  later(4 * 60_000); const on = await call(at); assert.ok(on.sum.decisions > m.sum.decisions); assert.equal(on.moments.at(-1).to, on.stage);
  const leo = await as('demo=user')(at); fit('mind', leo); assert.equal(leo.cost, null); assert.doesNotMatch(JSON.stringify(leo), /cloud/); await assert.rejects(as('demo=user')('/instances/desk/mind/handbook/r2'), refused(403));
  // A question waits, and the words that answer it are heard a moment later: the work goes on.
  const asks = '/instances/desk/mind/handbook/r5'; const q = await call(asks); fit('mind', q); assert.deepEqual([q.waits.options.length, q.moments.at(-1).asks], [3, true]); await assert.rejects(as('demo=user')('/instances/desk/tell/handbook/r5', { body: { words: 'x' }, code: '123123' }), refused(403));
  await call('/instances/desk/tell/handbook/r5', { body: { words: 'The one of the style guide' } }); const told = await call(asks); assert.deepEqual([told.waits, told.unread, told.moments.at(-1).by], [null, true, 'mind']); later(5000); const heard = await call(asks); assert.deepEqual([heard.unread, ...heard.moments.slice(-2).map((m) => m.by)], [false, 'person', 'mind']); assert.match(heard.moments.at(-1).words, /style guide/);
}));
test('a fact is forgotten once and for good, and the models and the neighbours are for who runs the instance', () => serving(async (as) => {
  const call = as('demo=owner'); const at = '/instances/desk/memory/shop'; const { facts } = await call(at); assert.ok(facts.length > 2); await assert.rejects(as('demo=admin')(`/instances/desk/forget/shop/${facts[0].n}`, { body: {} }), refused(401)); await call(`/instances/desk/forget/shop/${facts[0].n}`, { body: {} });
  assert.equal((await call(at)).facts.length, facts.length - 1); await assert.rejects(call(`/instances/desk/forget/shop/${facts[0].n}`, { body: {} }), refused(409)); assert.match((await call('/journal.json')).lines[0].what, /forgot fact 1 in shop/);
  for (const name of ['desk', 'tower', 'studio']) { fit('models', await call(`/instances/${name}/models.json`)); fit('team', await call(`/instances/${name}/team.json`)); }
  const { models, keys } = await call('/instances/desk/models.json'); assert.ok(models.some((m) => m.away) && models.some((m) => !m.away)); assert.deepEqual(keys.map((k) => [k.here, k.run]), [[true, null], [false, 'peer keys add nimbus']]); for (const path of ['models.json', 'team.json', 'memory/shop']) await assert.rejects(as('demo=user')(`/instances/desk/${path}`), refused(403), path);
}));
test('a project shows its phases and what comes next, and an address that names nothing is refused', () => serving(async (as) => {
  const call = as('demo=owner'); const s = await call('/instances/desk/standing/shop'); fit('standing', s); assert.deepEqual(s.phases.map((p) => p.phase), ['frame', 'design', 'build', 'verify', 'release', 'operate']); assert.equal(s.phases[1].items.find((i) => i.name === 'screens').seen, 'design/cart.html');
  assert.deepEqual(s.phases[5].items.filter((i) => !i.seen).map((i) => i.name), ['runbook', 'monitoring', 'support']); assert.equal(s.next.length, 3); fit('standing', await call('/instances/desk/standing/handbook'));
  await assert.rejects(call('/instances/desk/standing/nothing'), refused(404)); await assert.rejects(call('/instances/desk/standing'), refused(404)); await assert.rejects(as('demo=user')('/instances/desk/standing/shop'), refused(403));
}));
test('a message about a task under way is a proposal like another, until it is accepted; a button stops one task', () => serving(async (as, later) => {
  const call = as('demo=owner'); const running = (await call('/sessions.json')).sessions.find((s) => s.instance === 'desk' && s.kind === 'software' && s.task && !s.task.stopped && !['open', 'closed'].includes(s.task.stage)); assert.ok(running);
  const { repo, project, id } = running; const at = (r) => `/instances/desk/requests/${project}/${r}`; const stage = async () => (await call(`/instances/desk/graphs/${project}/${id}`));
  const { session } = await call('/sessions', { body: { repo, instance: 'desk', text: `stop ${id}, please` } }); later(5000); const read = await call(at(session.id));
  assert.deepEqual([read.status, read.proposal.about, (await stage()).stopped], ['proposed', { number: id, do: 'stop' }, null]); assert.match(read.proposal.body, /^\*\*Stops r\d+\*\*/);
  const done = await call(`${at(session.id)}/accept`, { body: { revision: 1 } }); assert.deepEqual([done.status, done.events.at(-1).text, (await stage()).stopped], ['cancelled', `${id} stops`, ['you stopped it']]);
  await assert.rejects(call(`/instances/desk/hold/${project}/${id}`, { body: {} }), refused(409)); await call(`/instances/desk/retry/${project}/${id}`, { body: {} }); await call(`/instances/desk/hold/${project}/${id}`, { body: {} }); assert.deepEqual((await stage()).stopped, ['you stopped it']);
}));
test('it writes nothing in the home of Peer, and says what it expects', async () => { await assert.rejects(demo(['--port', 'x']), /--demo \[--port/); await assert.rejects(demo(['x']), /--demo/); assert.deepEqual(readdirSync(home), []); });
test('the owner on the machine invites for no repository, one, or every one; through a tunnel nobody does', () => serving(async (as) => {
  const call = as('demo=owner'); const invite = (name, projects) => call('/links/in', { body: { name, may: ['read', 'control'], projects } });
  const made = await invite('shed', 'all'); fit('invited', made); assert.doesNotMatch(Buffer.from(made.invitation.slice(10), 'base64url').toString(), /127\.0\.0\.1/, 'no address of this machine leaves in it'); await invite('barn', ['acme/shop']); await invite('hut', []); await assert.rejects(invite('desk', 'all'), refused(400));
  const { in: all } = await call('/links.json'); assert.deepEqual(['shed', 'barn', 'hut', 'atlas', 'annex'].map((n) => all.find((l) => l.name === n).projects), [['all'], ['acme/shop'], [], ['all'], ['acme/handbook']]);
  await assert.rejects(as('demo=tunnel')('/links/in', { body: { name: 'mill', may: ['read'], projects: [] }, code: '100001' }), refused(403));
  const follow = (body) => call('/links', { body }); for (const at of ['nook.example.net', 'http://203.0.113.4:8010']) await assert.rejects(follow({ invitation: INVITATION, at }), refused(400), 'as the real one refuses it');
  await follow({ invitation: INVITATION, at: 'http://127.0.0.1:8019' }); assert.equal((await call('/links.json')).out.at(-1).address, 'http://127.0.0.1:8019'); await assert.rejects(call('/instances/nook/pause', { body: {} }), (e) => e.code === 403 && /names only some of its repositories/.test(e.message));
}));
test('a machine paused by its owner is not resumed through a link; one that a link paused is', () => serving(async (as) => {
  const call = as('demo=owner'); const go = (what) => call(what, { body: {} }); await assert.rejects(go('/instances/studio/resume'), (e) => e.code === 409 && /not set through this link/.test(e.message)); await go('/instances/tower/pause'); await go('/instances/tower/resume'); await go('/instances/desk/pause'); await go('/instances/desk/resume');
}));
test('a link without "read" shows one word for the loop: two counts, no title and no reason', () => serving(async (as) => {
  const call = as('demo=owner'); const cabin = (await call('/fleet.json')).instances.find((i) => i.name === 'cabin'); fit('summary', cabin);
  assert.deepEqual([cabin.may, cabin.loop, cabin.paused, cabin.now, cabin.held, cabin.machine, cabin.waiting, cabin.stopped, cabin.projects.length], [['talk'], 'idle', false, [], [], null, 1, 0, 1]); await assert.rejects(call('/instances/cabin/state.json'), refused(403));
}));
test('sessions opened at another hub are there, by its owner and by one of its people, and only the owner here goes on with them', () => serving(async (as) => {
  const { sessions } = await as('demo=admin')('/sessions.json'); const by = (id, project) => sessions.find((s) => s.instance === 'desk' && s.project === project && s.id === id).by;
  assert.deepEqual([by('r8', 'shop'), by('r4', 'handbook'), by('r7', 'shop')], [{ person: 'mia', hub: 'atlas' }, { owner: true, hub: 'atlas' }, { person: 'leo', hub: null }]);
  const say = (role) => as(`demo=${role}`)('/instances/desk/requests/shop/r8/messages', { body: { text: 'And in part?' } }); await assert.rejects(say('admin'), refused(403)); await say('owner');
}));
test('twenty wrong codes in a day close the changes made with the owner’s key through a tunnel, a right code included', () => serving(async (as) => {
  const call = as('demo=tunnel'); const pause = (code) => call('/instances/desk/pause', { body: {}, code }); await assert.rejects(call('/instances/desk/requests/shop/r8/messages', { body: { text: 'x' } }), refused(401), 'each change asks for one');
  await assert.rejects(pause('000000'), refused(401)); await assert.rejects(pause('000000'), refused(401)); const shut = (e) => e.code === 429 && /peer dashboard/.test(e.message); await assert.rejects(pause('000000'), shut); await assert.rejects(pause('123456'), shut); assert.equal((await call('/me')).from, 'tunnel', 'reading goes on'); await as('demo=owner')('/instances/desk/pause', { body: {} });
}));
test('the documents are read, written and kept by the rules of the real ones, and no longer than the demo', () => serving(async (as) => {
  const owner = as('demo=owner'); const { papers } = await owner('/papers.json'); assert.deepEqual(papers.map((p) => [p.id, p.kind, p.by.person ?? 'owner']), [['d1', 'document', 'ana'], ['d2', 'slides', 'ana'], ['d3', 'sheet', 'owner']]);
  for (const { id } of papers) assert.deepEqual((await owner(`/papers/shop/${id}`)).problems, [], id);
  const made = await owner('/papers/shop', { body: { kind: 'document', title: 'Minutes' } }); fit('paper', made); assert.equal(made.id, 'd4'); const body = { settings: made.open.settings, body: '# Changed\n', revision: 1 };
  const saved = await owner('/papers/shop/d4', { body }); fit('paper', saved); assert.equal(saved.text, '---\ntitle: Minutes\n---\n\n# Changed\n'); await assert.rejects(owner('/papers/shop/d4', { body }), refused(412)); await assert.rejects(owner('/papers/shop/d9'), refused(404)); await assert.rejects(owner('/papers/none', { body: {} }), refused(404));
  await assert.rejects(as('demo=tunnel')('/papers/shop/d4', { body: { ...body, revision: 2 } }), refused(401)); fit('paper', await as('demo=admin')('/papers/shop/d4', { body: { text: '# Ana', revision: 2 } }));
}));
test('a change is asked in words and looked at; what is open to everybody is copied, never changed', () => serving(async (as, later) => {
  const owner = as('demo=owner'); const leo = as('demo=user'); const text = async (id) => (await owner(`/papers/shop/${id}`)).text; const before = await text('d1'); const a = await owner('/asks/shop', { body: { of: 'd1', words: 'shorter' } }); fit('asked', a); assert.equal(a.state, 'waits'); const b = await leo('/asks/shop', { body: { of: 'd1', words: 'for me' } }); const c = await leo('/asks/shop', { body: { of: 'f1', words: 'for me' } });
  later(5000); const ready = await owner(`/asks/shop/${a.id}`); assert.equal(ready.state, 'ready'); assert.equal(await text('d1'), before); for (const x of [b, c]) { const { made } = await leo(`/asks/shop/${x.id}`); const p = await leo(`/papers/shop/${made}`); assert.deepEqual([p.owner.person, p.shared], ['leo', false]); }
  const { revision } = await owner('/papers/shop/d1'); await owner(`/asks/shop/${a.id}/keep`, { body: { revision } }); assert.equal(await text('d1'), ready.text); assert.deepEqual((await owner('/papers.json')).asks, []);
}));
test('files are sent, given to a session and found from it; each one sees theirs', () => serving(async (as) => {
  const owner = as('demo=owner'); const leo = as('demo=user'); const all = await owner('/papers.json'); assert.deepEqual([all.files.map((f) => `${f.project}/${f.id}`), all.made.map((m) => [m.id, m.session, m.url])], [['shop/f1', 'shop/f2', 'handbook/f1', 'shop/f3'], [['r4.1', 'r4', 'https://github.com/acme/shop/pull/207'], ['r4.3', 'r4', 'https://github.com/acme/shop/pull/207']]]);
  for (const it of [...all.files, ...all.made]) { const at = `/files/${it.project}/${it.id}`; fit('either', await owner(at)); assert.equal(Buffer.from((await owner(`${at}/file`)).data, 'base64').length, it.size, it.id); const { text, problem } = await owner(`${at}/words`); assert.ok(it.kind === 'image' ? /picture/.test(problem) : text.length > 20, it.id); }
  // Every session that has documents says which, and each of them leads back to it.
  for (const it of [...all.papers, ...all.files]) for (const id of it.sessions) { const { events } = await owner(`/instances/desk/requests/${it.project}/${id}`); const g = events.flatMap((e) => e.given ?? []).find((x) => x.id === it.id); assert.equal(g.name, it.title ?? it.name); }
  assert.deepEqual((({ papers, files, made }) => [papers.length, files.map((f) => f.id), made.length])(await leo('/papers.json')), [1, ['f1'], 0]); await assert.rejects(leo('/files/shop/f2'), refused(403));
  const f = await leo('/files/shop', { bytes: Buffer.from('a,b\n1,2\n'), name: 'new.csv' }); fit('sent', f); const placed = await leo('/sessions', { body: { repo: 'acme/shop', text: 'Use these prices', given: [f.id] } }); assert.equal(placed.instance, 'desk'); assert.deepEqual((await leo(`/files/shop/${f.id}`)).sessions, [placed.session.id]);
  await assert.rejects(leo('/sessions', { body: { repo: 'acme/shop', text: 'x', given: ['f2'] } }), refused(403)); await assert.rejects(leo('/sessions', { body: { repo: 'acme/shop', text: 'x', given: [f.id], instance: 'tower' } }), refused(409)); await assert.rejects(leo('/files/shop', { bytes: Buffer.from([0, 1]), name: 'a.exe' }), refused(409));
}));

test('an invented machine is walked, and its terminal answers and runs nothing', () => serving(async (as) => {
  const call = as('demo=owner'); const seen = new Set(); const walk = async (key) => { if (seen.has(key)) return; seen.add(key); const o = await call(`/instances/tower/machine?key=${encodeURIComponent(key)}`); fit('thing', o); assert.notEqual(o.kind, 'none', key); for (const n of [...o.road, ...o.parts, ...o.doors.flatMap((x) => x.items)]) await walk(n.key); }; await walk('machine'); assert.ok(seen.size > 15); assert.equal((await call('/instances/tower/machine')).name, 'tower');
  const t = await call('/instances/tower/terminal', { body: { admin: true } }); fit('terminal', t); assert.deepEqual([t.user, t.admin], ['root', true]); const at = `/instances/tower/terminal/${t.id}`; const first = await call(`${at}?after=0`); fit('screen', first);
  fit('done', await call(at, { body: { text: 'whoami\rexit\r' } })); const then = await call(`${at}?after=${first.count}&wait=5`); assert.match(Buffer.from(then.data, 'base64').toString(), /root/); assert.equal(then.ended, 0); await call(`${at}/end`, { body: {} }); await assert.rejects(call(at), refused(404));
  await assert.rejects(call('/instances/studio/terminal', { body: {} }), (e) => e.code === 403 && /--may read,talk,control,machine,terminal --projects all/.test(e.message)); await assert.rejects(as('demo=user')('/instances/tower/machine'), refused(403)); await assert.rejects(as('demo=admin')('/instances/tower/terminal', { body: {} }), refused(401), 'a code each time');
}));
