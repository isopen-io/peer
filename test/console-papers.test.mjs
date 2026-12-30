// The documents on the page, on a real server: who may read and change them, and what is said when two people write at once.
import { agents, home, origin } from './scene.mjs';
import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { connect } from 'node:net';
import { join } from 'node:path';
import { test } from 'node:test';

const { token } = await import('../src/interfaces/api.mjs'); const { fits } = await import('../src/interfaces/console/console-shapes.mjs'); const { journal } = await import('../src/interfaces/console/console-journal.mjs');
const { dashboardServer, listen, stateNow } = await import('../src/interfaces/console/dashboard.mjs'); const { consoleRoute } = await import('../src/interfaces/console/console.mjs'); const { Refused } = await import('../src/interfaces/api.mjs');
const { inspect } = await import('../src/office/inspect.mjs');
const serving = async (work, settings = { port: 0, write: true, hosts: ['desk.example.net'] }) => {
  agents({}); origin(`papers-${Math.random()}`); rmSync(join(home, 'console'), { recursive: true, force: true }); rmSync(join(home, 'projects/demo/papers'), { recursive: true, force: true });
  const server = dashboardServer({ settings: () => settings, state: async () => ({ ...await stateNow(), loop: 'off' }), people: () => [] }); const port = await listen(server, 0);
  const ask = async (path, body, more = {}) => { const r = await fetch(`http://127.0.0.1:${port}${path}`, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${token()}`, ...(body ? { 'content-type': 'application/json' } : {}), ...more }, body: body && JSON.stringify(body) }); return { code: r.status, body: await r.json() }; };
  try { return await work(ask, port); } finally { server.close(); server.closeAllConnections(); }
};
const good = (shape, a, code = 200) => { assert.equal(a.code, code, JSON.stringify(a.body)); assert.deepEqual(fits(shape, a.body), []); return a.body; };

test('a document is made, written, found again with what it was, and had as a file', () => serving(async (ask) => {
  assert.deepEqual(good('papers', await ask('/papers.json')), { papers: [] });
  const made = good('paper', await ask('/papers/demo', { kind: 'document', title: 'Offer 👩‍💻' }), 201); const at = `/papers/demo/${made.id}`; assert.deepEqual([made.repo, made.by, made.title, made.open.settings], ['me/demo', { owner: true, hub: null }, 'Offer 👩‍💻', { title: 'Offer 👩‍💻' }]);
  const text = good('paper', await ask(at, { revision: 1, settings: made.open.settings, body: '# One\n\nTwo **words**, a \\u{200b} and an \u202e invisible one.\n' })); assert.match(text.open.body, /a \\u\{200b\} and an {2}invisible one/); assert.equal(text.revision, 2);
  const late = await ask(at, { revision: 1, text: '# Mine' }); assert.equal(late.code, 412); assert.match(late.body.error, /changed by somebody else/);
  assert.deepEqual(good('versions', await ask(`${at}/versions`)).versions.map((v) => [v.revision, v.why]), [[2, 'written'], [1, 'made']]); assert.match(good('paper', await ask(`${at}?revision=1`)).text, /Write here/);
  const file = good('file', await ask(`${at}/file?as=docx`)); assert.equal(file.name, 'Offer 👩‍💻.docx'); assert.deepEqual(inspect(Buffer.from(file.data, 'base64'), 'docx').problems, []);
  assert.match(good('paper', await ask(`${at}/back`, { to: 1, revision: 2 })).text, /Write here/); assert.equal(good('paper', await ask(`${at}/remove`, {})).gone, true); assert.equal((await ask(at, { revision: 3, text: '# x' })).code, 409); assert.equal(good('paper', await ask(`${at}/recover`, {})).gone, false);
  assert.deepEqual(good('papers', await ask('/papers.json')).papers.map((p) => [p.id, p.title, p.revision]), [[made.id, 'Offer 👩‍💻', 3]]);
  assert.deepEqual(journal().lines.map((l) => l.what), ['brought back d1 in me/demo', 'removed d1 in me/demo', 'brought back a version of d1 in me/demo', 'made d1 in me/demo'], 'and never a word of it');
}));
test('a new one may start from a text, whatever state it is in', () => serving(async (ask) => {
  const made = good('paper', await ask('/papers/demo', { kind: 'document', text: '---\ntitle: Kept\n---\n\n# One\n' }), 201); assert.deepEqual([made.title, made.problems, made.ai], ['Kept', [], false]); assert.ok(good('paper', await ask('/papers/demo', { kind: 'sheet', text: 'sheets: 3' }), 201).problems.length > 0); assert.equal((await ask('/papers/demo', { kind: 'document', text: 7 })).code, 409);
}));
test('what was chosen over the other stays beside it, for the same person too', () => serving(async (ask) => {
  const { id } = good('paper', await ask('/papers/demo', { kind: 'document', title: 'Twice' }), 201); const at = `/papers/demo/${id}`; for (const [revision, apart] of [[1], [2, true], [3]]) good('paper', await ask(at, { revision, text: `# ${revision}`, apart }));
  assert.deepEqual(good('versions', await ask(`${at}/versions`)).versions.map((v) => v.revision), [4, 2, 1]); assert.equal(good('paper', await ask(`${at}/back`, { to: 2, revision: 4 })).text, '# 1');
}));
test('a workbook goes and comes as its sheets, and a large one passes', () => serving(async (ask) => {
  const made = good('paper', await ask('/papers/demo', { kind: 'sheet', title: 'Costs' }), 201); const { book } = made.open; book.sheets[0].rows = Array.from({ length: 6000 }, (_, i) => [`Item number ${i}`, i, 1.5]);
  const saved = good('paper', await ask(`/papers/demo/${made.id}`, { revision: 1, book })); assert.deepEqual(saved.open.book, book); assert.deepEqual(saved.problems, []); assert.equal((await ask(`/papers/demo/${made.id}`, { revision: 2, text: 'x'.repeat(3_000_000) })).code, 413);
}));
test('a page that sends too much reads why, even when it listens only once everything is sent', () => serving(async (ask, port) => {
  const { id } = good('paper', await ask('/papers/demo', { kind: 'document', title: 'Long' }), 201); const body = JSON.stringify({ revision: 1, text: 'x'.repeat(12_000_000) });
  const said = await new Promise((done, fail) => {
    let t = ''; const c = connect({ port, host: '127.0.0.1' }); c.pause(); c.on('error', fail); c.on('data', (b) => { t += b; }); c.on('end', () => done(t)); c.write(`POST /papers/demo/${id} HTTP/1.1\r\nhost: 127.0.0.1:${port}\r\nauthorization: Bearer ${token()}\r\ncontent-type: application/json\r\ncontent-length: ${body.length}\r\nconnection: close\r\n\r\n`);
    (async () => { for (let at = 0; at < body.length; at += 600_000) { c.write(body.slice(at, at + 600_000)); await new Promise((r) => { setTimeout(r, 10); }); } c.resume(); })();
  });
  assert.match(said, /^HTTP\/1\.1 413 /); assert.match(said, /the message is too long/); assert.equal(good('paper', await ask(`/papers/demo/${id}`)).revision, 1);
}));
test('what is wrong, or not there, is said with its status', () => serving(async (ask) => {
  for (const [path, body, code] of [['/papers/none', { kind: 'document' }, 404], ['/papers/demo/d1', null, 404], ['/papers/demo/..%2f..', null, 404], ['/papers/demo/constructor/versions', null, 404], ['/papers/demo', { kind: 'film' }, 409], ['/papers/demo', null, 405], ['/papers/demo/d1/print', null, 404], ['/papers/demo/d1/file/x', null, 404]]) assert.equal((await ask(path, body)).code, code, path);
  const { body: { id } } = await ask('/papers/demo', { kind: 'document' }); for (const [end, body, code] of [['?revision=x', null, 400], ['?revision=9', null, 409], ['/file?as=exe', null, 409], ['/file', null, 409], ['/back', { to: 7, revision: 1 }, 409], ['', { text: '# x' }, 409], ['', { revision: 1 }, 409]]) assert.equal((await ask(`/papers/demo/${id}${end}`, body)).code, code, end);
  assert.ok(!existsSync(join(home, 'projects/none')));
}));
test('who may not read sees none, who may not talk changes none, and no link carries them', () => serving(async (ask) => {
  const { body: { id } } = await ask('/papers/demo', { kind: 'slides', title: 'Talk' }); const url = (p) => new URL(p, 'http://localhost'); const ground = { settings: () => ({ write: true }), look: async () => ({}), gone: () => false, clock: Date.now };
  const as = async (caller, method, path) => { try { return (await consoleRoute({ method, headers: { 'content-type': 'application/json' }, async* [Symbol.asyncIterator]() { yield Buffer.from('{"revision":1,"text":"# x"}'); } }, url(path), { person: 'ana', hub: null, projects: null, kind: 'person', from: 'tunnel', code: () => 'ana', ...caller }, ground))?.[0] ?? null; } catch (e) { if (!(e instanceof Refused)) throw e; return e.code; } };
  const at = `/papers/demo/${id}`; assert.deepEqual(await Promise.all([['read'], ['talk'], ['control']].map((may) => as({ may }, 'GET', at))), [200, 403, 403]);
  assert.deepEqual([await as({ may: ['read'] }, 'POST', at), await as({ may: ['talk'] }, 'POST', at), await as({ may: ['read', 'talk'] }, 'POST', at)], [403, 403, 200]);
  for (const path of ['/papers.json', at, `/own${at}`, '/own/papers.json']) assert.equal(await as({ kind: 'link', hub: 'desk', may: ['read', 'talk', 'control'] }, 'GET', path), null, path);
  // Through a tunnel, the key of the machine reads; each change takes a code.
  assert.equal((await ask(at, null, { host: 'desk.example.net' })).code, 200);
}));
test('a page that is read-only keeps its documents as they are', () => serving(async (ask) => { const a = await ask('/papers/demo', { kind: 'document' }); assert.equal(a.code, 403); assert.match(a.body.error, /dashboard.write/); }, { port: 0, write: false, hosts: [] }));
