// What was given and taken, as files that only grow: read again from the events, whoever wrote them, and however often they come.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

const home = mkdtempSync(join(tmpdir(), 'peer-desk-')); after(() => rmSync(home, { recursive: true, force: true })); process.env.PEER_HOME = home; writeFileSync(join(home, 'peer.yaml'), 'projects: { shop: { repo: me/shop }, other: { repo: me/other } }\n');
const desk = await import('../src/team/desk.mjs'); const { cancel, requestOf, requests, unanswered } = await import('../src/requests.mjs'); const { checkText } = await import('../src/config.mjs');
const HOUR = 3_600_000; const A = 'a'.repeat(40);
const offer = (more = {}) => ({ id: desk.newOfferId(), repo: 'me/shop', title: 'Import orders', goal: 'Orders come in from a file.', criteria: ['a file of 10 orders gives 10 orders'], without: [], commit: A, zones: ['src/import/**'], build: false, needs: { os: null, memory_gb: 0, programs: [] }, until: Date.now() + 24 * HOUR, lease_hours: 6, above: [{ id: '1'.repeat(16), name: 'atlas' }], depth: 0, ...more });
const ATLAS = { name: 'atlas', key: 'link 1', circle: 'fleet' };

test('this Peer has one number, which two programs that start together agree on', async () => {
  const program = `const { myId } = await import(${JSON.stringify(new URL('../src/team/desk.mjs', import.meta.url).href)}); console.log(myId());`;
  const all = await Promise.all([1, 2, 3].map(() => new Promise((done) => { let text = ''; const p = spawn(process.execPath, ['--input-type=module', '-e', program], { env: { ...process.env, PEER_HOME: home } }); p.stdout.on('data', (b) => { text += b; }); p.on('close', () => done(text.trim())); })));
  assert.match(all[0], /^[0-9a-f]{16}$/); assert.deepEqual(new Set([...all, desk.myId()]).size, 1); assert.match(desk.machineId(), /^[0-9a-f]{16}$/); assert.equal(statSync(join(home, 'team')).mode & 0o077, 0);
});

test('an offer that is awarded becomes one request, already accepted, however often the award comes', () => {
  const o = offer(); const t = desk.noteOffer(o, ATLAS, 'shop'); assert.equal(t.state, 'offered'); assert.equal(desk.noteOffer(o, ATLAS, 'shop').id, t.id, 'offered twice, it is one'); assert.equal(requests('shop').length, 0, 'nothing is done for an offer');
  const { work } = desk.takeWork(t.id, 1); assert.deepEqual([work.state, work.number], ['working', 1]); assert.equal(desk.takeWork(t.id, 1).work.request, work.request); assert.equal(requests('shop').length, 1); assert.match(desk.takeWork(t.id, 0).why, /award 0 is over/);
  const r = requestOf('shop', work.request); assert.equal(r.status, 'accepted'); assert.deepEqual([r.from.work, r.from.offer, r.from.by, r.from.zones, r.from.commit, r.from.number], [t.id, o.id, 'atlas', ['src/import/**'], A, 1]); assert.match(r.proposal.body, /## Done when\n\n- a file of 10 orders/); assert.equal(unanswered('shop').length, 0); assert.equal(desk.workOf('shop', work.request).id, t.id); assert.equal(desk.workOf('shop', 'r99'), null);
  // Taken back and given again before this side heard it: the same work goes on, under the new number.
  const again = desk.takeWork(t.id, 2).work; assert.deepEqual([again.number, again.request], [2, work.request]); assert.match(desk.takeWork(t.id, 1).why, /award 1 is over: the last one is 2/); assert.equal(requests('shop').length, 1);
});

test('news, a question, its answer and the delivery are read by the one who gave the work, and the end is an end', () => {
  const t = desk.noteOffer(offer(), ATLAS, 'shop'); assert.throws(() => desk.tellGiver(t.id, 'x'), /nobody gave this work yet/); const { work } = desk.takeWork(t.id, 1); desk.tellGiver(t.id, 'the test is written'); assert.equal(desk.taken(t.id).news, 'the test is written');
  assert.equal(desk.askGiver(t.id, 'Which separator?').state, 'asks'); assert.match(desk.answerTaken(t.id, 2, 'x').why, /no question has the number 2/); assert.equal(desk.answerTaken(t.id, 1, 'a comma').work.state, 'working'); desk.answerTaken(t.id, 1, 'a dot'); assert.equal(desk.taken(t.id).asked[0].answer, 'a comma', 'the first answer stands');
  desk.askGiver(t.id, 'And the header?'); assert.equal(desk.taken(t.id).asked[1].number, 2); desk.answerTaken(t.id, 2, 'there is one');
  assert.equal(desk.handIn(t.id, { commit: A, how: 'bundle', ref: null, words: 'done', proven: [], not_proven: [] }).state, 'delivered'); assert.throws(() => desk.tellGiver(t.id, 'more'), /is over: delivered/); assert.equal(desk.cancelTaken(t.id, 'too late').state, 'delivered'); assert.match(desk.takeWork(t.id, 2).why, /is over here: delivered/); void work;
});

test('a request that a person gives up here ends the work, and the one who gave it reads why', () => {
  const t = desk.noteOffer(offer(), ATLAS, 'shop'); const { work } = desk.takeWork(t.id, 1); cancel('shop', work.request); const now = desk.taken(t.id); assert.deepEqual([now.state, now.why], ['canceled', 'a person gave it up there']);
});

test('offered again after it is over, it is another work; what another one offered is not the same', () => {
  const o = offer(); const t = desk.noteOffer(o, ATLAS, 'shop'); desk.takeWork(t.id, 1); desk.cancelTaken(t.id, 'taken back'); const again = desk.noteOffer(o, ATLAS, 'shop'); assert.notEqual(again.id, t.id);
  assert.match(desk.takeWork(again.id, 1).why, /award 1 is over/, 'the award of the first one does not serve for the second'); assert.equal(desk.takeWork(again.id, 2).work.state, 'working'); assert.notEqual(desk.noteOffer(o, { ...ATLAS, key: 'link 2' }, 'shop').id, again.id);
});

test('nobody fills this disk with offers, and one that is never given is forgotten after a day', () => {
  const by = { ...ATLAS, key: 'link 3' }; const old = desk.noteOffer(offer(), by, 'shop', { now: Date.now() - 30 * HOUR }); for (let i = 0; i < 50; i += 1) desk.noteOffer(offer(), by, 'shop'); assert.throws(() => desk.taken(old.id), /nothing was taken/); assert.throws(() => desk.noteOffer(offer(), by, 'shop'), /50 offers wait/); desk.noteOffer(offer(), ATLAS, 'shop');
});

test('a question of another agent waits, is answered once, and five wait at most', () => {
  const q = desk.askHere('shop', 'Where is the price?', ATLAS, 'm1'); assert.equal(desk.askHere('shop', 'Where is the price?', ATLAS, 'm1').id, q.id, 'sent twice, it is one question'); assert.deepEqual(desk.waitingQuestions('shop').map((x) => x.id), [q.id]); assert.equal(desk.waitingQuestions('other').length, 0);
  assert.equal(desk.answerHere(q.id, 'In src/price.mjs').state, 'answered'); assert.equal(desk.noAnswer(q.id, 'late').answer, 'In src/price.mjs'); for (const m of ['2', '3', '4', '5', '6']) desk.askHere('shop', 'x', ATLAS, m); assert.throws(() => desk.askHere('shop', 'x', ATLAS, '7'), /5 of your questions wait/);
  const [one] = desk.waitingQuestions('shop'); assert.equal(desk.giveUpQuestion(one.id).state, 'canceled'); assert.equal(desk.askHere('shop', 'x', ATLAS, '7').state, 'waits');
});

test('what was given is read again from its events: only the last award counts', () => {
  const o = offer(); desk.noteGiven(o.id, { type: 'offered', offer: o, project: 'shop', serves: 'r3' }); desk.noteGiven(o.id, { type: 'bid', from: 'tower', bid: { able: true }, task: 't-1' }); assert.deepEqual([desk.given(o.id).state, desk.given(o.id).serves, desk.given(o.id).bids.tower.task], ['offered', 'r3', 't-1']);
  desk.noteGiven(o.id, { type: 'awarded', to: 'tower', number: 1, task: 't-1' }); desk.noteGiven(o.id, { type: 'asked', number: 1, question: 1, words: 'Which?' }); assert.equal(desk.given(o.id).state, 'asks'); desk.noteGiven(o.id, { type: 'answered', number: 1, question: 1, words: 'This', by: null }); assert.equal(desk.given(o.id).state, 'given');
  desk.noteGiven(o.id, { type: 'back', number: 1, why: 'no news for 6 h' }); assert.deepEqual([desk.given(o.id).state, desk.given(o.id).award.told], ['back', false]); desk.noteGiven(o.id, { type: 'told', number: 1 }); assert.equal(desk.given(o.id).award.told, true);
  desk.noteGiven(o.id, { type: 'awarded', to: 'studio', number: 2, task: 't-2' }); desk.noteGiven(o.id, { type: 'delivered', number: 1, ok: true, delivery: { commit: A } }); assert.equal(desk.given(o.id).state, 'given', 'the first one is late: it changes nothing');
  desk.noteGiven(o.id, { type: 'delivered', number: 2, ok: true, delivery: { commit: A }, ref: 'refs/peer/given/x', files: ['src/import/a'] }); assert.equal(desk.given(o.id).state, 'delivered'); desk.noteGiven(o.id, { type: 'judged', number: 2, accepted: false, why: ['the suite fails'] }); assert.deepEqual([desk.given(o.id).state, desk.given(o.id).why], ['refused', ['the suite fails']]);
  appendFileSync(join(home, 'team/given', `${o.id}.jsonl`), '\n{"at":1,"type":"jud'); assert.equal(desk.given(o.id).state, 'refused', 'a line that was cut is passed over'); desk.noteGiven(o.id, { type: 'closed', why: 'enough' }); assert.equal(desk.given(o.id).state, 'closed');
  assert.throws(() => desk.given('o-../../x'), /not a name of the desk/); assert.throws(() => desk.given(desk.newOfferId()), /nothing was given/);
});

test('several programs write at once, and nothing is lost; a lock left by a crash is taken over', async () => {
  const o = offer({ zones: ['src/**'] }); const at = JSON.stringify(new URL('../src/team/desk.mjs', import.meta.url).href); const program = `const d = await import(${at}); const o = ${JSON.stringify(o)}; const by = ${JSON.stringify({ ...ATLAS, key: 'link 9' })}; const t = d.noteOffer(o, by, 'other'); const { work } = d.takeWork(t.id, 1); for (let i = 0; i < 10; i += 1) d.tellGiver(t.id, 'n'); console.log(work.request);`;
  const all = await Promise.all([1, 2, 3, 4].map(() => new Promise((done) => { let text = ''; const p = spawn(process.execPath, ['--input-type=module', '-e', program], { env: { ...process.env, PEER_HOME: home } }); p.stdout.on('data', (b) => { text += b; }); p.stderr.on('data', (b) => { text += b; }); p.on('close', () => done(text.trim())); })));
  assert.deepEqual(new Set(all), new Set(['r1']), 'four programs took it at once: it is one request'); assert.equal(requests('other').length, 1); assert.ok(!existsSync(join(home, 'team/desk.lock')));
  const lock = join(home, 'team/desk.lock'); writeFileSync(lock, ''); utimesSync(lock, new Date(Date.now() - 60_000), new Date(Date.now() - 60_000)); desk.atDesk(() => {});
  const { pid } = spawnSync(process.execPath, ['-e', '']); writeFileSync(lock, String(pid)); const from = Date.now(); desk.atDesk(() => {}); assert.ok(Date.now() - from < 5000, 'its holder is dead: nobody waits'); assert.deepEqual(readdirSync(join(home, 'team')).filter((f) => f.startsWith('desk.lock')), []); assert.ok(!existsSync(lock));
});

test('the commits that wait have a name of this Peer, and no other', () => {
  desk.keepParcel('t-1-1', Buffer.from('x')); assert.equal(desk.parcelOf('t-1-1').toString(), 'x'); assert.equal(desk.parcelOf('t-1-2'), null); assert.throws(() => desk.keepParcel('../x', Buffer.from('x')), /not the name of a parcel/); assert.deepEqual(readdirSync(join(home, 'team/parcels')), ['t-1-1.bundle']); mkdirSync(join(home, 'x'), { recursive: true });
});

test('the settings of the team are checked, and an agent of somebody else plays no step', () => {
  const wrong = (raw) => { try { checkText('machine', JSON.stringify({ projects: { shop: { repo: 'me/shop' } }, ...raw })); return ''; } catch (e) { return e.message; } }; assert.equal(wrong({ team: { take: 'linked', give: ['tower'], depth: 2, lease_hours: 12 }, agents: { partner: { a2a: 'https://agents.example.com', may: ['consult', 'work'], projects: ['me/shop'] } } }), '');
  assert.match(wrong({ team: { take: 'all' } }), /team\.take/); assert.match(wrong({ team: { depth: 9 } }), /team\.depth: expected a whole number from 0 to 5/); assert.match(wrong({ team: { lease_hours: 0 } }), /team\.lease_hours/); assert.match(wrong({ team: { give: ['The Tower'] } }), /team\.give: "The Tower"/);
  const agent = (a, name = 'partner') => wrong({ agents: { [name]: a } }); assert.match(agent({ a2a: 'http://agents.example.com' }), /expected an address such as https/); assert.match(agent({ a2a: 'https://me:secret@agents.example.com' }), /without a password/); assert.match(agent({ a2a: 'https://agents.example.com', model: 'x' }), /has only "a2a", "may" and "projects"/); assert.match(agent({ a2a: 'https://agents.example.com', may: ['work'] }), /name the projects/); assert.match(agent({ a2a: 'https://agents.example.com' }, 'builder'), /is an agent of this Peer/); assert.match(agent({ tool: 'claude', may: ['work'] }), /only with "a2a"/);
  assert.match(wrong({ agents: { partner: { a2a: 'https://agents.example.com' } }, flow: [{ step: 'code', agent: 'partner' }] }), /partner/); assert.match(wrong({ projects: { shop: { repo: 'me/shop', agents: { partner: { a2a: 'https://agents.example.com' } } } } }), /named once, for the whole machine/);
});
