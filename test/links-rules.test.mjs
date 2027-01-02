// The rules of a link, without a network: what is signed, what is checked and in which order.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addressProblem, areLinks, asksFor, backOff, covers, EVERY, fingerprint, greeted, helloKey, invitationText, isEvery, isLoopback, isRepo, judged, learned, linkKey, localPort, nameFrom, NEW_HEALTH, NO_LINKS, own, readAnswer, readInvitation, rightsProblem, signAnswer, signedBy, signedHeaders, swept } from '../src/interfaces/links/link-rules.mjs';

const SECRET = 'ab'.repeat(32); const KEY = 'cd'.repeat(32); const NOW = 1_800_000_000_000; const NONCE = '01'.repeat(16);
const INVITATION = { name: 'tower', hub: 'laptop', addresses: ['http://127.0.0.1:8012', 'https://tower.example.net'], secret: SECRET };

test('an invitation is read as it was made, even cut in several lines, and nothing else is one', () => {
  const text = invitationText(INVITATION); assert.match(text, /^peer-link:[\w-]+$/);
  assert.deepEqual(readInvitation(text), INVITATION); assert.deepEqual(readInvitation(`  ${text.slice(0, 60)}\r\n${text.slice(60)}\n`), INVITATION);
  const made = (more) => readInvitation(`peer-link:${Buffer.from(JSON.stringify({ v: 1, ...INVITATION, ...more })).toString('base64url')}`);
  assert.ok(made({}));
  for (const more of [{ v: 2 }, { name: 'A b' }, { hub: '../x' }, { secret: 'ab' }, { secret: 7 }, { addresses: 'http://x' }, { addresses: [7] }, { addresses: ['x'.repeat(301)] }]) assert.equal(made(more), null, JSON.stringify(more).slice(0, 60));
  for (const bad of [undefined, null, '', 'peer-link:', 'peer-link:****', `peer-link:${Buffer.from('[1]').toString('base64url')}`, text.slice(1), text.slice(0, -5), `${text}${'a'.repeat(9000)}`, { toString: () => text }]) assert.equal(readInvitation(bad), null);
});
test('the key takes what both sides gave, and what is kept of a used invitation does not make it', () => {
  const [a, b] = ['11'.repeat(32), '22'.repeat(32)]; const key = linkKey(SECRET, a, b);
  assert.equal(key, linkKey(SECRET, a, b)); assert.equal(new Set([key, linkKey(SECRET, b, a), linkKey(KEY, a, b), linkKey(helloKey(SECRET), a, b), helloKey(SECRET)]).size, 5);
  assert.match(fingerprint(key), /^([0-9a-f]{4}-){3}[0-9a-f]{4}$/); assert.ok(!key.includes(fingerprint(key).replaceAll('-', '')));
});
test('a signature holds for these very words, at this address, once', () => {
  const request = { method: 'POST', target: '/own/requests/shop?x=1', body: Buffer.from('{"text":"é"}') };
  const headers = signedHeaders(KEY, { ...request, hub: 'laptop', at: NOW, nonce: NONCE, person: 'ana', body: '{"text":"é"}' });
  assert.deepEqual(signedBy(KEY, { ...request, headers }), { at: NOW, nonce: NONCE, person: 'ana' });
  for (const more of [{ method: 'PUT' }, { target: '/own/requests/shop?x=2' }, { body: Buffer.from('{}') }]) assert.equal(signedBy(KEY, { ...request, headers, ...more }), null);
  for (const more of [{ 'x-peer-at': String(NOW + 1) }, { 'x-peer-nonce': '02'.repeat(16) }, { 'x-peer-person': 'bob' }, { 'x-peer-person': undefined }, { 'x-peer-sign': 'x' }, { 'x-peer-sign': undefined }, { 'x-peer-at': '' }]) assert.equal(signedBy(KEY, { ...request, headers: { ...headers, ...more } }), null, JSON.stringify(more));
  assert.equal(signedBy(SECRET, { ...request, headers }), null);
});
test('the checks come in this order: the link, the signature, the clock, the nonce, the right, the project', async () => {
  const link = { key: KEY, may: ['talk'], projects: ['me/shop'] }; const asked = [];
  const judge = (l, { key = KEY, at = NOW, method = 'POST', path = '/own/requests/shop', person = null, seen = null } = {}) => judged(l, { method, target: path, pathname: path, headers: signedHeaders(key, { hub: 'laptop', method, target: path, at, nonce: NONCE, person }) }, { now: NOW, fresh: async (n, change) => { asked.push(change); return seen; }, repoOf: (p) => ({ shop: 'Me/Shop', other: 'me/other' }[p] ?? null) });
  const wrong = { at: NOW - 90_001, seen: { code: 409, words: 'seen' }, path: '/own/pause' };
  assert.deepEqual(await judge(null, wrong), { bare: true }); assert.deepEqual(await judge(link, { ...wrong, key: SECRET }), { bare: true });
  assert.equal((await judge(link, wrong)).refused.code, 401); assert.deepEqual(asked, [], 'a nonce is not used by a request that is too old');
  assert.equal((await judge(link, { ...wrong, at: NOW + 90_001 })).refused.code, 401);
  assert.equal((await judge(link, { ...wrong, at: NOW - 90_000 })).refused.words, 'seen');
  assert.match((await judge(link, { path: '/own/pause' })).refused.words, /does not give "control"/);
  const [unnamed, absent] = [await judge(link, { path: '/own/requests/other' }), await judge(link, { path: '/own/requests/nowhere' })];
  assert.equal(unnamed.refused.code, 403); assert.deepEqual(unnamed.refused, absent.refused, 'what exists is not told');
  assert.equal((await judge(link, { person: 'A b' })).refused.code, 400);
  assert.deepEqual(await judge(link, { person: 'ana' }), { said: { at: NOW, nonce: NONCE, person: 'ana' }, refused: null });
  assert.equal((await judge(link, { method: 'GET' })).refused, null); assert.equal(asked.at(-1), false);
});
test('each address asks its right, and what no link may do has none', () => {
  const right = (m, p) => asksFor(m, p)?.right ?? null;
  assert.deepEqual(['/own/hello', '/own/summary.json', '/own/state.json', '/own/doctor.json', '/own/sessions.json', '/own/repos.json', '/own/requests/shop/r1', '/own/graphs/shop', '/own/graphs/shop/7', '/own/memory/shop', '/own/models.json', '/own/team.json', '/own/mind/shop/7'].map((p) => right('GET', p)), ['any', 'any', 'read', 'read', 'talk', 'talk', 'talk', 'read', 'read', 'read', 'read', 'read', 'any']);
  assert.deepEqual(['/own/leave', '/own/requests/shop', '/own/requests/shop/r1/accept', '/own/pause', '/own/resume', '/own/retry/shop/7', '/own/back/shop/7', '/own/hold/shop/7', '/own/forget/shop/3'].map((p) => right('POST', p)), ['any', 'talk', 'talk', 'control', 'control', 'control', 'control', 'control', 'control']);
  for (const [m, p] of [['GET', '/links.json'], ['POST', '/links'], ['DELETE', '/links/in/laptop'], ['GET', '/people.json'], ['GET', '/journal.json'], ['GET', '/state.json'], ['POST', '/own/requests/shop/r1/approve'], ['POST', '/own/state.json'], ['GET', '/own/pause'], ['GET', '/own/links.json'], ['GET', '/own/requests/%zz'], ['POST', '/own/graphs/shop'], ['GET', '/own/back/shop/7'], ['GET', '/instances/x/state.json']]) assert.equal(asksFor(m, p), null, `${m} ${p}`);
  assert.deepEqual([asksFor('GET', '/own/requests/my%20shop/r1'), asksFor('GET', '/own/graphs/my%20shop'), asksFor('POST', '/own/back/my%20shop/7'), asksFor('GET', '/own/mind/my%20shop/7'), asksFor('POST', '/own/forget/my%20shop/7')].map((a) => a.project), Array(5).fill('my shop')); assert.equal(covers(['me/shop'], 'ME/shop'), true); assert.equal(covers(['me/shop'], null), false); assert.equal(covers([], 'me/shop'), false);
});
test('a followed instance is at the end of a tunnel or behind a name, never this one', () => {
  const mine = { ports: [8010, 8012], hosts: ['mac.example.net'] };
  for (const good of ['http://127.0.0.1:9012', 'https://tower.example.net', 'https://tower']) assert.equal(addressProblem(good, mine), null, good);
  assert.match(addressProblem('http://127.0.0.1:8010', mine), /own port/); assert.match(addressProblem('https://mac.example.net', mine), /a name of this instance/);
  for (const bad of ['', null, undefined, 'http://localhost:9012', 'http://127.0.0.1', 'http://127.0.0.1:0', 'http://127.0.0.1:08012', 'http://127.0.0.1:70000', 'http://127.0.0.1:9012/', 'http://192.168.1.2:9012', 'https://127.0.0.1', 'https://a.localhost', 'https://x@tower', 'https://tower:9000', 'https://tower/x', 'https://Tower', 'ftp://tower', 'http://tower', 'http://127.0.0.1:9012\n', ['http://127.0.0.1:9012'], ['https://tower']]) assert.ok(addressProblem(bad, mine), String(bad));
  for (const bad of ['0x7f000001', '0x7f.0.0.1', '0x7f.1', '127.0.0.0x1', '0x0', 'tower.0x1', '2130706433', '127.1', 'xn--zz']) assert.ok(addressProblem(`https://${bad}`, mine), `${bad} is read as an address`); for (const good of ['xn--caf-dma.fr', '0x7f000001.example.net', '1e100.net', 'tower-1']) assert.equal(addressProblem(`https://${good}`, mine), null, good);
  assert.equal(localPort('http://127.0.0.1:9012'), 9012); assert.equal(localPort('https://tower'), null);
});
test('an address of this machine is known in every spelling', () => {
  for (const here of ['127.0.0.1', '127.9.9.9', '0.0.0.0', '::1', '0:0:0:0:0:0:0:1', '::', '::ffff:127.0.0.1', '::ffff:7f00:1']) assert.equal(isLoopback(here), true, here);
  for (const away of ['10.0.0.1', '192.168.1.2', '128.0.0.1', '2001:db8::1', '::ffff:10.0.0.1', 'fe80::1']) assert.equal(isLoopback(away), false, away);
});
test('a link never administers, and what it may do is one of a few rights', () => {
  assert.equal(rightsProblem(['read', 'talk', 'control']), null);
  assert.match(rightsProblem(['admin']), /never administers/);
  for (const bad of [[], 'read', undefined, ['root'], [7]]) assert.ok(rightsProblem(bad));
});
test('work between two Peers has a right of its own, which opens one address, and each message serves once', async () => {
  const seen = []; const judge = (may, path, method = 'POST', projects = ['me/shop']) => judged({ key: KEY, may, projects }, { method, target: path, pathname: path, headers: signedHeaders(KEY, { hub: 'laptop', method, target: path, at: NOW, nonce: NONCE }) }, { now: NOW, write: false, fresh: async (_, kept) => { seen.push(kept); return null; }, repoOf: () => 'me/shop', hourly: { take: () => { seen.push('taken'); return null; }, back: () => {} } });
  assert.equal(rightsProblem(['work']), null); assert.equal((await judge(['work'], '/own/team')).refused, null); assert.deepEqual(seen, [true], 'noted on disk, and not one of the changes of a person: dashboard.write says nothing of it'); assert.equal((await judge(['work'], '/own/team', 'GET')).refused, null);
  assert.match((await judge(['read', 'talk', 'control'], '/own/team')).refused.words, /does not give "work"/); for (const [path, method] of [['/own/requests/shop', 'GET'], ['/own/requests/shop', 'POST'], ['/own/pause', 'POST'], ['/own/state', 'GET'], ['/own/retry/shop/7', 'POST']]) assert.equal((await judge(['work'], path, method)).refused?.code, 403, path);
});
test('a link for every repository names none of them, and no list of repositories reads as one', async () => {
  const judge = (projects, path) => judged({ key: KEY, may: ['talk'], projects }, { method: 'GET', target: path, pathname: path, headers: signedHeaders(KEY, { hub: 'laptop', method: 'GET', target: path, at: NOW, nonce: NONCE }) }, { now: NOW, fresh: async () => null, repoOf: (p) => ({ shop: 'me/shop' }[p] ?? null) });
  assert.equal((await judge(EVERY, '/own/requests/shop')).refused, null); assert.equal((await judge(['me/other'], '/own/requests/shop')).refused.code, 403); assert.equal((await judge([], '/own/requests/shop')).refused.code, 403);
  assert.deepEqual([EVERY, ['all', 'me/shop'], ['me/all'], []].map(isEvery), [true, false, false, false]); assert.deepEqual(['me/shop', 'all', 'a/b/c', 7].map(isRepo), [true, false, false, false]);
});
test('a pause through a link that names repositories is refused before anything is counted or written', async () => {
  const seen = []; const judge = (projects, path, method = 'POST') => judged({ key: KEY, may: ['control'], projects }, { method, target: path, pathname: path, headers: signedHeaders(KEY, { hub: 'laptop', method, target: path, at: NOW, nonce: NONCE }) }, { now: NOW, fresh: async (_, change) => { seen.push(change); return null; }, repoOf: () => 'me/shop', hourly: { take: () => { seen.push('taken'); return null; }, back: () => {} } });
  for (const projects of [['me/shop'], []]) for (const path of ['/own/pause', '/own/resume']) assert.match((await judge(projects, path)).refused.words, /--projects all/, path);
  assert.deepEqual(seen, [false, false, false, false]); assert.equal((await judge(EVERY, '/own/pause')).refused, null); assert.equal((await judge(['me/shop'], '/own/retry/shop/7')).refused, null);
});
test('nothing of an answer without its proof is kept, and a proof holds for one answer', () => {
  const answer = (status, text, more = {}) => ({ nonce: NONCE, status, body: Buffer.from(text), proof: signAnswer(KEY, { nonce: NONCE, status, body: text }), ...more });
  assert.deepEqual(readAnswer(KEY, answer(200, '{"a":1}\n')), { state: 'ok', status: 200, body: { a: 1 } }); assert.equal(readAnswer(KEY, answer(409, '{"error":"no"}')).state, 'ok');
  assert.deepEqual(readAnswer(KEY, answer(403, '{"error":"no\\u001b[2J"}')), { state: 'refused', status: 403, body: { error: 'no\u001b[2J' }, error: 'no [2J' }); assert.equal(readAnswer(KEY, answer(401, '{}')).state, 'clock');
  for (const more of [{ proof: undefined }, { proof: 'x' }, { status: 201 }, { nonce: '02'.repeat(16) }, { body: Buffer.from('{"a":2}\n') }]) { const a = readAnswer(KEY, answer(200, '{"a":1}\n', more)); assert.equal(a.state, 'unknown'); assert.equal(a.body, undefined); }
  assert.match(readAnswer(KEY, answer(302, '', { proof: undefined })).error, /no redirect/); assert.equal(readAnswer(KEY, answer(200, 'html')).state, 'unknown');
});
test('who fails is asked less and less often, and as before once it answers', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 9].map(backOff), [0, 5000, 10_000, 30_000, 60_000, 60_000]);
  let h = learned(NEW_HEALTH, { state: 'ok', status: 200, ms: 4 }, { at: NOW, hello: true }); assert.deepEqual([h.state, h.seen, h.ms, h.proved, h.again], ['ok', NOW, 4, NOW, 0]);
  const late = { state: 'late', error: 'no answer' };
  h = learned(h, late, { at: NOW + 1 }); assert.deepEqual([h.state, h.seen, h.error, h.again, h.proved], ['late', NOW, 'no answer', NOW + 5001, null]);
  assert.equal(learned(h, late, { at: NOW + 2 }).again, NOW + 5001, 'two questions that fail together are one failure');
  h = learned(h, late, { at: NOW + 6000 }); assert.equal(h.again, NOW + 16_000);
  const refused = { state: 'refused', status: 403, error: 'no', ms: 3 }; assert.equal(learned(h, refused, { at: NOW }).state, 'refused'); assert.equal(learned(h, refused, { at: NOW, reading: false }).state, 'ok');
  h = learned(h, { state: 'ok', ms: 30_000 }, { at: NOW + 20_000, quick: false }); assert.deepEqual([h.state, h.ms, h.failures, h.error, h.proved], ['ok', 4, 0, null, null], 'only a hello proves an address');
});
test('an invitation serves one hello: the same bytes again are an echo, another hello ends the link', () => {
  const hello = helloKey(SECRET); const [fromHub, fromInstance] = ['11'.repeat(32), '22'.repeat(32)]; const how = { hello, nonce: NONCE, fromHub, fromInstance, now: NOW };
  const before = { ...NO_LINKS, invites: { laptop: { secret: SECRET, hello, may: ['read'], projects: [], expires: NOW + 1000, used: null } } };
  const first = greeted(before, 'laptop', how); assert.equal(first.link.key, linkKey(SECRET, fromHub, fromInstance)); assert.ok(areLinks(first.state)); assert.ok(!JSON.stringify(first.state).includes(SECRET), 'the secret is forgotten');
  const echo = greeted(first.state, 'laptop', how); assert.deepEqual([echo.twice, echo.cut, Boolean(echo.state.in.laptop)], [true, false, true]);
  const second = greeted(first.state, 'laptop', { ...how, nonce: '02'.repeat(16) }); assert.deepEqual([second.twice, second.cut, second.state.in], [true, true, {}]);
  assert.equal(greeted(before, 'other', how).gone, true); assert.equal(greeted(before, 'laptop', { ...how, hello: KEY }).gone, true);
  assert.deepEqual(swept(first.state, NOW + 1000).invites, {}); assert.ok(swept(first.state, NOW + 1000).in.laptop);
});
test('names come from what others can type', () => {
  assert.deepEqual(["Ana's Mac.local", 'TOWER', '--', '', undefined, 'é'].map(nameFrom), ['ana-s-mac.local', 'tower', 'peer', 'peer', 'peer', 'peer']);
  assert.equal(own({}, 'constructor'), null); assert.equal(areLinks({ out: {}, in: {} }), false); assert.equal(areLinks({ ...NO_LINKS, in: { a: {} } }), false);
});
