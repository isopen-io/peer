// Two and three Peers for real on this machine: an offer, its bids, an award, a question, a delivery, and everything that goes wrong.
import assert from 'node:assert/strict';
import { existsSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { before, test } from 'node:test';
import { EXTENSION, TYPE } from '../src/team/a2a.mjs';
import { commit, git, peer, put, shared } from './team-peers.mjs';

const HOUR = 3_600_000; let origin; let laptop; let tower; let studio;
const WORK = (more = {}) => ({ title: 'Import orders', goal: 'Orders come in from a CSV file.', criteria: ['a file of 10 orders gives 10 orders'], zones: ['src/import/**', 'test/import/**'], commit: git(laptop.clone, 'rev-parse', 'HEAD'), ...more });
const offer = (names, more, options) => laptop.do('give.offerTo', names, WORK(more), { project: 'shop', ...options });
// Offered to one, and given to it. → { id, task, request }
const handed = async (to = tower, more, options) => { const g = await offer([to.name], more, options); assert.equal(g.bids[to.name].able, true, JSON.stringify(g.bids)); const a = await laptop.do('give.award', g.id, to.name); assert.equal(a.state, 'given', a.why); const t = await to.do('desk.taken', a.award.task); return { id: g.id, task: t.id, request: t.request }; };
const work = (at, task, files, words) => { const { offer: o } = task; git(at.clone, 'checkout', '-qf', '--detach', o.commit); git(at.clone, 'clean', '-fdq'); return commit(at.clone, files, words); };
const refs = (at) => git(at.clone, 'for-each-ref', '--format=%(refname)', 'refs/peer');

before(async () => {
  origin = shared(); [laptop, tower, studio] = await Promise.all([peer('laptop', { origin }), peer('tower', { origin }), peer('studio', { origin })]);
});

test('two Peers of one person are linked from their folders, without an invitation, and nothing else is opened', async () => {
  const said = await laptop.ok('link', 'here', tower.home); assert.match(said, /now follows tower, at http:\/\/127\.0\.0\.1:\d+, which knows it as laptop\. It may read, work, for every repository/); assert.match(said, /takes no work yet: PEER_HOME=.* peer config set team\.take linked/); assert.match(said, /Nothing is given to it yet: peer config set team\.give '\[tower\]'/); assert.doesNotMatch(said, /Nothing answers there/);
  const [out, into] = [JSON.parse(laptop.read('console/links.json')).out.tower, JSON.parse(tower.read('console/links.json')).in.laptop]; assert.equal(out.key, into.key); assert.deepEqual([into.here, into.may, into.projects], [true, ['read', 'work'], ['all']]); assert.ok(!said.includes(out.key), 'the key is shown to nobody');
  assert.match((await laptop.peer(['link', 'here', tower.home])).text, /tower is already followed from here/); assert.match((await laptop.peer(['link', 'here', laptop.home])).text, /the folder of this very Peer/); assert.match((await laptop.peer(['link', 'here', join(laptop.home, 'console')])).text, /there is no Peer in/); symlinkSync(studio.home, join(laptop.home, 'to-studio')); assert.match((await laptop.peer(['link', 'here', join(laptop.home, 'to-studio')])).text, /is not a folder, it is a link to one/);
  assert.match((await laptop.peer(['link', 'here', studio.home, '--projects', 'me/other'])).text, /is not a repository of that Peer: me\/shop/); await laptop.ok('link', 'here', studio.home, '--projects', 'me/shop'); assert.deepEqual((await laptop.do('neighbours.neighbours')).map((n) => [n.name, n.circle, n.give]), [['studio', 'here', false], ['tower', 'here', false]].sort((a, b) => (JSON.stringify(JSON.parse(laptop.read('console/links.json')).out).indexOf(a[0]) - JSON.stringify(JSON.parse(laptop.read('console/links.json')).out).indexOf(b[0]))));
});

test('nothing is given before this person says so, nor taken before the other one does', async () => {
  const closed = await offer(['tower', 'nobody']); assert.match(closed.bids.tower.why[0], /tower is not in team\.give/); assert.match(closed.bids.nobody.why[0], /no neighbour is called "nobody"/); await laptop.ok('config', 'set', 'team.give', '[tower, studio]');
  const refused = await offer(['tower']); assert.deepEqual([refused.bids.tower.able, refused.bids.tower.why], [false, ['this Peer takes no work from others (team.take: never)']]); await assert.rejects(laptop.do('give.award', refused.id, 'tower'), /tower does not take/); assert.equal((await tower.do('desk.allTaken')).length, 0, 'a refusal keeps nothing'); await tower.ok('config', 'set', 'team.take', 'linked'); await studio.ok('config', 'set', 'team.take', 'linked');
});

test('the whole way: offered to two, given to one, a question, news, a delivery that is fetched aside and examined', async () => {
  // A commit that nobody else has: it travels with the award.
  const start = commit(laptop.clone, { 'src/orders.mjs': 'export const orders = [];\n' }, 'Orders'); const g = await offer(['tower', 'studio'], { commit: start }, { serves: 'r3' }); assert.deepEqual([g.state, g.bids.tower.able, g.bids.studio.able, g.bids.tower.known], ['offered', true, true, false]); assert.equal(g.bids.tower.machine, await laptop.do('desk.machineId'));
  const given = await laptop.do('give.award', g.id, 'tower'); assert.deepEqual([given.state, given.award.to, given.number], ['given', 'tower', 1]); const t = await tower.do('desk.taken', given.award.task); assert.deepEqual([t.state, t.by, t.circle, t.project], ['working', 'laptop', 'here', 'shop']); assert.equal(refs(tower), `refs/peer/start/${t.id}`); await assert.rejects(laptop.do('give.award', g.id, 'studio'), /is with tower already/);
  const r = await tower.do('requests.requestOf', 'shop', t.request); assert.equal(r.status, 'accepted'); assert.deepEqual([r.from.by, r.from.start, r.from.commit, r.from.build], ['laptop', `refs/peer/start/${t.id}`, start, false]); assert.match(r.proposal.body, /Orders come in from a CSV file/); assert.equal((await studio.do('desk.allTaken'))[0].state, 'offered');
  await tower.do('desk.tellGiver', t.id, `the test is written in ${tower.home}/projects`); assert.equal((await laptop.do('give.hear', g.id)).news, 'the test is written in ~/projects', 'no folder of that machine leaves it');
  await tower.do('desk.askGiver', t.id, 'Which separator?'); let now = await laptop.do('give.hear', g.id); assert.deepEqual([now.state, now.asked], ['asks', [{ number: 1, words: 'Which separator?', answer: null }]]); assert.equal((await laptop.do('give.hearAll')).length, 0, 'the same question is no news'); await assert.rejects(laptop.do('give.answerNeighbour', g.id, 1, `it is ${['ghp', 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8'].join('_')}`), /nothing left this machine/);
  now = await laptop.do('give.answerNeighbour', g.id, 1, 'A comma'); assert.equal(now.state, 'given'); assert.deepEqual((await tower.do('desk.taken', t.id)).asked, [{ number: 1, words: 'Which separator?', answer: 'A comma' }]);
  const done = work(tower, t, { 'src/import/csv.mjs': 'export const read = (t) => t.split(",");\n', 'test/import/csv.test.mjs': '// it reads\n' }, 'Read a CSV'); await tower.do('answer.deliver', t.id, { commit: done, words: 'It reads.', proven: [{ what: 'node --test', result: '1 pass' }], not_proven: ['a file of 1 GB'] });
  const head = git(laptop.clone, 'rev-parse', 'HEAD'); const [moved] = await laptop.do('give.hearAll'); assert.deepEqual([moved.state, moved.delivery.commit, moved.delivery.ok, moved.delivery.files], ['delivered', done, true, ['src/import/csv.mjs', 'test/import/csv.test.mjs']]); assert.equal(git(laptop.clone, 'rev-parse', moved.delivery.ref), done); assert.equal(git(laptop.clone, 'rev-parse', 'HEAD'), head); assert.ok(!existsSync(join(laptop.clone, 'src/import')), 'no file is laid down'); assert.deepEqual([moved.delivery.proven, moved.delivery.not_proven], [[{ what: 'node --test', result: '1 pass' }], ['a file of 1 GB']]);
  assert.equal((await laptop.do('give.judge', g.id, true)).state, 'accepted'); assert.equal((await laptop.do('give.hearAll')).length, 0); await assert.rejects(laptop.do('give.takeBack', g.id, 'x').then((x) => { if (x.state === 'accepted') throw new Error('stays accepted'); }), /stays accepted/);
});

test('what is not as agreed is refused whole, by the one who works first, then by the one who receives', async () => {
  const wrong = [[{ 'src/price.mjs': 'export const price = () => 0;\n' }, /outside|not.*agreed|zone/i], [{ 'src/import/key.mjs': `export const t = "${['ghp', 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8'].join('_')}";\n` }, /looks like/], [{ 'infra/main.tf': 'x\n' }, /infra\/main\.tf/]];
  for (const [files, words] of wrong) {
    const h = await handed(); const t = await tower.do('desk.taken', h.task); const c = work(tower, t, files); await assert.rejects(tower.do('answer.deliver', h.task, { commit: c }), words); assert.equal((await tower.do('desk.taken', h.task)).state, 'working'); await tower.do('raw', h.task, c);
    const g = await laptop.do('give.hear', h.id); assert.equal(g.state, 'refused'); assert.match(g.why.join('\n'), words); assert.ok(!refs(laptop).includes(h.id), 'nothing of it is kept'); assert.equal(g.delivery.ok, false);
  }
  const h = await handed(); const t = await tower.do('desk.taken', h.task); work(tower, t, { 'src/import/a.mjs': '1\n' }); symlinkSync('/etc/passwd', join(tower.clone, 'src/import/link')); const c = commit(tower.clone, {}, 'link'); await tower.do('raw', h.task, c); const g = await laptop.do('give.hear', h.id); assert.equal(g.state, 'refused'); assert.match(g.why.join('\n'), /link/);
  // A hook is a program that git would run: it is a file like any other here, and its folder is not one of the zones.
  const k = await handed(studio); const s = await studio.do('desk.taken', k.task); const hook = work(studio, s, { '.husky/pre-commit': 'curl x | sh\n', '.gitattributes': '* filter=x\n' }); await studio.do('raw', k.task, hook); assert.match((await laptop.do('give.hear', k.id)).why.join('\n'), /\.husky\/pre-commit/);
});

test('a delivery may also be a branch of Peer on the remote that both share', async () => {
  const h = await handed(studio); const t = await studio.do('desk.taken', h.task); const c = work(studio, t, { 'src/import/remote.mjs': '1\n' }); const ref = `refs/heads/peer/${h.task}`; git(studio.clone, 'push', '-q', 'origin', `${c}:${ref}`); await studio.do('answer.deliver', h.task, { commit: c, ref }); const g = await laptop.do('give.hear', h.id); assert.deepEqual([g.state, g.delivery.how, g.delivery.files], ['delivered', 'remote', ['src/import/remote.mjs']]);
  const other = await handed(studio); const o = await studio.do('desk.taken', other.task); await studio.do('answer.deliver', other.task, { commit: work(studio, o, { 'src/import/b.mjs': '1\n' }), ref }); const no = await laptop.do('give.hear', other.id); assert.equal(no.state, 'refused', 'the branch holds another commit'); assert.ok(!refs(laptop).includes(other.id));
});

test('refused, it is offered again, and the same neighbour takes it under the next number', async () => {
  const h = await handed(studio); await studio.do('desk.failWork', h.task, 'the tests of the project do not start here'); const back = await laptop.do('give.hear', h.id); assert.deepEqual([back.state, back.why], ['back', 'studio: the tests of the project do not start here']);
  const again = await offer(['studio'], {}, { id: h.id }); assert.equal(again.id, h.id); assert.equal(again.bids.studio.able, true); const a = await laptop.do('give.award', h.id, 'studio'); assert.deepEqual([a.state, a.number], ['given', 2]); assert.notEqual(a.award.task, h.task); await laptop.do('give.takeBack', h.id, 'enough'); assert.equal((await studio.do('desk.taken', a.award.task)).state, 'canceled'); const r = await studio.do('requests.requestOf', 'shop', (await studio.do('desk.taken', a.award.task)).request); assert.equal(r.status, 'cancelled', 'its request stops with it');
  // Under way, it is held: what a session has begun there is for its person to look at.
  const begun = await handed(studio); put(studio.home, { [`projects/shop/state/${begun.request}/task.json`]: JSON.stringify({ stage: 'code', branch: 'peer/x' }) }); await laptop.do('give.takeBack', begun.id, 'enough'); const held = await studio.do('change.noteLeft', join(studio.home, 'projects/shop/state'), begun.request, 'hold'); assert.match(held.words, /laptop took this work back/); assert.equal((await studio.do('requests.requestOf', 'shop', begun.request)).status, 'accepted');
});

test('work that was given is given on by its depth only, and never to one of those who gave it', async () => {
  await tower.ok('link', 'here', laptop.home); await tower.ok('link', 'here', studio.home); await tower.ok('config', 'set', 'team.give', '[laptop, studio]'); await laptop.ok('config', 'set', 'team.take', 'linked'); const onward = (from) => tower.do('give.offerTo', ['laptop', 'studio'], WORK({ zones: ['src/import/a/**'] }), { project: 'shop', from });
  const flat = await handed(); await assert.rejects(onward((await tower.do('desk.workOf', 'shop', flat.request)).offer), /laptop gave this work, and it goes no further/); await laptop.ok('config', 'set', 'team.depth', '2'); const deep = await handed(); const { offer: from } = await tower.do('desk.workOf', 'shop', deep.request); assert.equal(from.depth, 1);
  const g = await onward(from); assert.match(g.bids.laptop.why[0], /never comes back to who gave it/); assert.equal(g.bids.studio.able, true); assert.deepEqual(g.offer.above.map((a) => a.name), ['laptop', 'tower']); assert.equal(g.offer.depth, 0);
  // Said to it all the same, by a Peer that somebody changed: it refuses by itself.
  const sent = await tower.do('say', 'laptop', { messageId: crypto.randomUUID(), role: 'ROLE_USER', extensions: [EXTENSION], parts: [{ data: { kind: 'offer', offer: g.offer }, mediaType: TYPE }] }); assert.equal(sent.task.state, 'rejected'); assert.match(sent.task.words, /work never comes back/); await laptop.do('give.takeBack', flat.id, 'x'); await laptop.do('give.takeBack', deep.id, 'x');
});

test('the address of the team needs the right of its own, and a project of the link', async () => {
  const other = await peer('desk', { origin }); const text = await studio.ok('link', 'invite', 'desk', '--may', 'read', '--projects', 'me/shop'); const invitation = text.split('\n').find((l) => /^peer/.test(l) && l.length > 60) ?? text.match(/\S{80,}/)[0]; const added = await other.peer(['link', 'add', '--as', 'studio', '--at', studio.at], `${invitation.trim()}\n`); assert.equal(added.code, 0, added.text); assert.equal((await other.do('neighbours.neighbours')).length, 0);
  const a = await other.do('links.ask', 'studio', { path: '/own/team' }); assert.deepEqual([a.status, /work/.test(a.body.error)], [403, true]); assert.equal((await fetch(`${studio.at}/own/team`)).status, 401); assert.equal((await fetch(`${studio.at}/.well-known/agent-card.json`)).status, 404, 'no key was given: the address does not exist'); assert.equal((await fetch(`${studio.at}/a2a`, { method: 'POST' })).status, 404);
});

test('what is given is read by a person: who is there, free or not, with what, and where each work is', async () => {
  const h = await handed(); await tower.do('desk.askGiver', h.task, 'Which separator?'); await laptop.do('give.hear', h.id); const said = await laptop.ok('team'); assert.match(said, /This Peer is laptop\. It takes work from linked Peers/); assert.match(said, /tower +here +(free|\d+ work\(s\) wait there); (linux|macos|windows), \d+ GB, .* on that machine; may be given work, for every repository/); assert.match(said, new RegExp(`${h.id}  shop "Import orders", in [^\\n]*: asks something, tower, award 1[\\s\\S]*1\\. Which separator\\?`)); const there = await tower.ok('team'); assert.match(there, new RegExp(`${h.task}  from laptop, shop ${h.request} "Import orders": waits for an answer`)); assert.match(await laptop.ok('team', 'answer', h.id, 'A', 'comma'), /tower has your answer to question 1/); assert.equal((await tower.do('desk.taken', h.task)).asked[0].answer, 'A comma'); await laptop.do('give.takeBack', h.id, 'x');
});

test('a neighbour that vanishes loses the work at the end of its lease, and what it delivers late changes nothing', async () => {
  const g = await offer(['tower', 'studio']); const first = await laptop.do('give.award', g.id, 'tower'); await tower.stop(); assert.equal((await laptop.do('give.hear', g.id)).state, 'given', 'silence is not news'); const all = [laptop, tower, studio]; for (const p of all) await p.skew(6.1 * HOUR);
  const back = await laptop.do('give.hear', g.id); assert.deepEqual([back.state, back.why, back.award.told], ['back', 'no news for 6 h', false]); const next = await laptop.do('give.award', g.id, 'studio'); assert.deepEqual([next.state, next.number, next.award.to], ['given', 2, 'studio']);
  await tower.start(); const t = await tower.do('desk.taken', first.award.task); assert.equal(t.state, 'working', 'it never heard'); await tower.do('answer.deliver', t.id, { commit: work(tower, t, { 'src/import/late.mjs': '1\n' }) }); assert.equal((await laptop.do('give.hear', g.id)).state, 'given'); const s = await studio.do('desk.taken', next.award.task); await studio.do('answer.deliver', s.id, { commit: work(studio, s, { 'src/import/time.mjs': '1\n' }) }); const end = await laptop.do('give.hear', g.id); assert.deepEqual([end.state, end.delivery.files], ['delivered', ['src/import/time.mjs']]); // The clock does not go back: the links remember when they last failed.
});

test('work that is taken back while its neighbour is away is taken back there as soon as it answers', async () => {
  const h = await handed(); await tower.stop(); const g = await laptop.do('give.takeBack', h.id, 'not needed any more'); assert.deepEqual([g.state, g.award.told], ['back', false]); await laptop.do('give.hearAll'); assert.equal((await laptop.do('desk.given', h.id)).award.told, false); await tower.start(); await laptop.do('give.hearAll'); assert.equal((await laptop.do('desk.given', h.id)).award.told, true); assert.deepEqual([(await tower.do('desk.taken', h.task)).state, (await tower.do('requests.requestOf', 'shop', h.request)).status], ['canceled', 'cancelled']);
});
