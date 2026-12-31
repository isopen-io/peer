// A document changed in words: asked on a real server, written by a model that is a script here, and found by whoever asked.
import { agents, home, host, origin } from './scene.mjs';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { consoleRoute } = await import('../src/interfaces/console/console.mjs'); const { fits } = await import('../src/interfaces/console/console-shapes.mjs'); const { Stop } = await import('../src/config.mjs');
const { answerAll } = await import('../src/clarify.mjs'); const { makeDocument } = await import('../src/documents.mjs'); const { someoneWaits } = await import('../src/asks.mjs'); const { paper } = await import('../src/papers.mjs'); const { plainPicture } = await import('../src/rules.mjs');

const ground = { settings: () => ({ write: true }), look: async () => ({ projects: [], loop: 'running', paused: true }), gone: () => false, clock: Date.now };
const person = (name, ...may) => async (path, body, more = {}) => {
  const request = { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', ...more }, async* [Symbol.asyncIterator]() { yield Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body ?? {})); } };
  try { const [code, said] = await consoleRoute(request, new URL(path, 'http://localhost'), { person: name, hub: null, projects: null, kind: 'person', from: 'tunnel', code: () => name, may }, ground) ?? [null]; return { code, body: said }; } catch (e) { if (!(e.code >= 400) && !(e instanceof Stop)) throw e; return { code: e.code ?? 409, body: { error: e.message } }; }
};
const good = (shape, a, code = 200) => { assert.equal(a.code, code, JSON.stringify(a.body)); assert.deepEqual(fits(shape, a.body), []); return a.body; };
// `says(messages)` → what the model answers. Everything else goes where it went.
const asked = [];
const scene = async (says, work) => {
  agents({}, { extra: 'toolbox: { download: never }\n' }); origin(`asks-${Math.random()}`); for (const of of ['papers', 'files', 'made', 'asks', 'state']) rmSync(join(home, 'projects/demo', of), { recursive: true, force: true }); asked.length = 0; const { fetch } = globalThis;
  globalThis.fetch = async (url, o) => { if (!String(url).endsWith('/chat/completions') || !/"system"/.test(o.body)) return fetch(url, o); const { messages } = JSON.parse(o.body); asked.push(messages); return { ok: true, json: async () => ({ choices: [{ message: { content: says(messages) } }] }) }; };
  try { return await work([person('ana', 'talk'), person('leo', 'talk')]); } finally { globalThis.fetch = fetch; }
};
const send = (who, name, bytes) => who('/files/demo', Buffer.from(bytes), { 'content-type': 'application/octet-stream', 'x-peer-name': name });
const SHORT = '---\ntitle: Offer\n---\n\n# Offer\n\nTen baskets.\n';

test('a change is asked in words, looked at, and becomes a version only when it is kept', () => scene(() => SHORT, async ([ana, leo]) => {
  await ana('/papers/demo', { kind: 'document', text: '---\ntitle: Offer\n---\n\n# Offer\n\nTwelve baskets.\n' }); const a = good('asked', await ana('/asks/demo', { of: 'd1', words: 'ten, not twelve' }), 201); assert.deepEqual([a.state, a.revision], ['waits', 1]); assert.ok(someoneWaits('demo'));
  assert.equal((await ana('/asks/demo', { of: 'd1', words: 'again' })).code, 409); assert.equal((await ana(`/asks/demo/${a.id}/keep`, { revision: 1 })).code, 409); assert.equal((await leo('/asks/demo', { of: 'd1', words: 'x' })).code, 403);
  const list = good('papers', await ana('/papers.json')); assert.deepEqual([list.loop, list.asks.map((x) => x.id)], ['paused', [a.id]]); assert.deepEqual((await leo('/papers.json')).body.asks, []); assert.equal((await leo(`/asks/demo/${a.id}`)).code, 404);
  await answerAll(); assert.ok(!someoneWaits('demo')); assert.match(asked[0].at(-1).content, /ten, not twelve[\s\S]*Twelve baskets/); assert.equal((await ana('/papers.json')).body.asks[0].text, null); const ready = good('asked', await ana(`/asks/demo/${a.id}`)); assert.deepEqual([ready.state, ready.text], ['ready', SHORT]); assert.equal(paper('demo', 'd1').revision, 1);
  // Somebody wrote meanwhile: nothing is taken over without a look at it.
  await ana('/papers/demo/d1', { revision: 1, text: '# Mine meanwhile' }); assert.equal((await ana(`/asks/demo/${a.id}/keep`, { revision: 1 })).code, 412); const kept = good('paper', await ana(`/asks/demo/${a.id}/keep`, { revision: 2 })); assert.deepEqual([kept.text, kept.revision, kept.ai], [SHORT, 3, true]); assert.equal(paper('demo', 'd1', { revision: 2 }).text, '# Mine meanwhile');
  assert.deepEqual((await ana('/papers.json')).body.asks, []); const b = good('asked', await ana('/asks/demo', { of: 'd1', words: 'the same' }), 201); await answerAll(); assert.match(good('asked', await ana(`/asks/demo/${b.id}`)).problem, /changed nothing/); assert.equal((await ana(`/asks/demo/${b.id}/close`, {})).body.state, 'over');
}));
test('from what somebody else opened, the result is one\'s own, and theirs stays as it is', () => scene(() => SHORT, async ([ana, leo]) => {
  await ana('/papers/demo', { kind: 'document', text: '# Offer\n\nTwelve baskets.\n' }); await ana('/papers/demo/d1/share', {}); const a = good('asked', await leo('/asks/demo', { of: 'd1', words: 'ten' }), 201); await answerAll(); const done = good('asked', await leo(`/asks/demo/${a.id}`)); assert.deepEqual([done.state, done.made], ['done', 'd2']);
  const made = good('paper', await leo('/papers/demo/d2')); assert.deepEqual([made.owner.person, made.shared, made.text], ['leo', false, SHORT]); assert.equal((await ana('/papers/demo/d2')).code, 403); assert.match(paper('demo', 'd1').text, /Twelve/);
}));
test('a new document may be written from words, unless somebody wrote in it first', () => scene(() => SHORT, async ([ana]) => {
  for (const title of ['Offer', 'Other']) good('paper', await ana('/papers/demo', { kind: 'document', title, words: 'an offer of ten baskets' }), 201); await ana('/papers/demo/d2', { revision: 1, text: '# Mine' }); await answerAll();
  assert.deepEqual([paper('demo', 'd1').text, paper('demo', 'd2').text], [SHORT, '# Mine']); assert.deepEqual((await ana('/papers.json')).body.asks.map((a) => [a.of, a.state]), [['d1', 'done'], ['d2', 'ready']]); assert.match(asked[0].at(-1).content, /^Offer\n\nan offer of ten baskets$/);
}));
test('a file that was sent stays, and the changed one is beside it', () => scene((m) => (/\.csv file/.test(m[0].content) ? 'item;price\nbasket;10' : /sys\.argv/.test(m.at(-1).content) ? 'no script' : SHORT), async ([ana]) => {
  await send(ana, 'prices.csv', 'item;price\nbasket;12\n'); await send(ana, 'offer.docx', makeDocument('document', 'docx', '# Offer\n\nTwelve baskets.\n')); await send(ana, 'a.png', plainPicture([1, 2, 3]));
  const refused = await ana('/asks/demo', { of: 'f3', words: 'x' }); assert.equal(refused.code, 409); assert.match(refused.body.error, /picture/); assert.equal((await ana('/asks/demo', { of: 'f9', words: 'x' })).code, 403); assert.equal((await ana('/asks/demo', { of: 'f1', words: ' ' })).code, 409);
  await ana('/asks/demo', { of: 'f1', words: 'ten' }); await ana('/asks/demo', { of: 'f2', words: 'ten' }); await answerAll(); const { asks, files, papers } = good('papers', await ana('/papers.json')); assert.deepEqual(asks.map((a) => [a.state, a.of, a.problem]), [['done', 'f1', null], ['done', 'f2', null]]);
  const csv = files.find((f) => f.id === asks[0].made); assert.deepEqual([csv.name, csv.owner.person], ['prices (changed).csv', 'ana']); assert.equal((await ana(`/files/demo/${csv.id}/words`)).body.text, 'item;price\nbasket;10\n'); assert.equal(files.length, 4);
  // Without a script that works, its words become a document of the page, and it is said.
  assert.deepEqual(papers.map((p) => [p.id, p.title]), [[asks[1].made, 'Offer']]); assert.match(asks[1].note, /without its first look/);
}));
test('a machine that fails leaves it waiting, and what nobody waits for is not written', () => scene(() => { throw new Error('cut'); }, async ([ana]) => {
  await ana('/papers/demo', { kind: 'document', title: 'A' }); const a = (await ana('/asks/demo', { of: 'd1', words: 'shorter' })).body; await answerAll(); assert.equal((await ana(`/asks/demo/${a.id}`)).body.state, 'waits'); await ana(`/asks/demo/${a.id}/close`, {}); asked.length = 0; await answerAll(); assert.equal(asked.length, 0); assert.ok(host.P);
}));
