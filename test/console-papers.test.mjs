// The documents on the page, on a real server: who may read and change them, and what is said when two people write at once.
import { agents, home, origin, put } from './scene.mjs';
import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { connect } from 'node:net';
import { join } from 'node:path';
import { test } from 'node:test';

const { token } = await import('../src/interfaces/api.mjs'); const { Stop } = await import('../src/config.mjs'); const { fits } = await import('../src/interfaces/console/console-shapes.mjs'); const { journal } = await import('../src/interfaces/console/console-journal.mjs');
const { dashboardServer, listen, stateNow } = await import('../src/interfaces/console/dashboard.mjs'); const { consoleRoute } = await import('../src/interfaces/console/console.mjs'); const { Refused } = await import('../src/interfaces/api.mjs');
const { inspect } = await import('../src/office/inspect.mjs'); const { makeDocument } = await import('../src/documents.mjs'); const { requestOf } = await import('../src/requests.mjs'); const { FILE_MAX } = await import('../src/files.mjs');
const serving = async (work, settings = { port: 0, write: true, hosts: ['desk.example.net'] }) => {
  agents({}); origin(`papers-${Math.random()}`); rmSync(join(home, 'console'), { recursive: true, force: true }); for (const of of ['papers', 'files', 'made', 'asks', 'state']) rmSync(join(home, 'projects/demo', of), { recursive: true, force: true });
  const server = dashboardServer({ settings: () => settings, state: async () => ({ ...await stateNow(), loop: 'off' }), people: () => [] }); const port = await listen(server, 0);
  const ask = async (path, body, more = {}) => { const r = await fetch(`http://127.0.0.1:${port}${path}`, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${token()}`, ...(body ? { 'content-type': 'application/json' } : {}), ...more }, body: body && JSON.stringify(body) }); return { code: r.status, body: await r.json() }; };
  ask.send = async (name, bytes, more = {}) => { const r = await fetch(`http://127.0.0.1:${port}/files/demo`, { method: 'POST', headers: { authorization: `Bearer ${token()}`, 'content-type': 'application/octet-stream', 'x-peer-name': encodeURIComponent(name), ...more }, body: bytes }); return { code: r.status, body: await r.json() }; };
  try { return await work(ask, port); } finally { server.close(); server.closeAllConnections(); }
};
const good = (shape, a, code = 200) => { assert.equal(a.code, code, JSON.stringify(a.body)); assert.deepEqual(fits(shape, a.body), []); return a.body; };

test('a document is made, written, found again with what it was, and had as a file', () => serving(async (ask) => {
  assert.deepEqual(good('papers', await ask('/papers.json')), { papers: [], files: [], made: [], asks: [], loop: 'off' });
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
  assert.deepEqual([await as({ may: ['read'] }, 'POST', at), await as({ may: ['read', 'talk'] }, 'POST', at), await as({ may: ['talk', 'admin'] }, 'POST', at)], [403, 200, 412]);
  for (const path of ['/papers.json', at, `/own${at}`, '/own/papers.json']) assert.equal(await as({ kind: 'link', hub: 'desk', may: ['read', 'talk', 'control'] }, 'GET', path), null, path);
  // Through a tunnel, the key of the machine reads; each change takes a code.
  assert.equal((await ask(at, null, { host: 'desk.example.net' })).code, 200);
}));
// Another caller than the key of the machine, asked in the program itself.
const ground = { settings: () => ({ write: true }), look: async () => ({ projects: [] }), gone: () => false, clock: Date.now };
const person = (name, ...may) => async (path, body, more = {}) => {
  const request = { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', ...more }, async* [Symbol.asyncIterator]() { yield Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body ?? {})); } };
  try { const [code, said] = await consoleRoute(request, new URL(path, 'http://localhost'), { person: name, hub: null, projects: null, kind: 'person', from: 'tunnel', code: () => name, may }, ground) ?? [null]; return { code, body: said }; } catch (e) { if (!(e.code >= 400) && !(e instanceof Stop)) throw e; return { code: e.code ?? 409, body: { error: e.message } }; }
};
const SENT = { 'content-type': 'application/octet-stream', 'x-peer-name': 'notes.md' };
test('a file is sent, listed, read and had again as it came, and says what it hides', () => serving(async (ask) => {
  const word = makeDocument('document', 'docx', '# Offer\n\nTwelve baskets.\n'); const f = good('sent', await ask.send('Offre d’été 👩‍💻.docx', word), 201); assert.deepEqual([f.id, f.name, f.kind, f.format, f.size, f.owner, f.sessions, f.notes], ['f1', 'Offre d’été 👩‍💻.docx', 'document', 'docx', word.length, { owner: true, hub: null }, [], []]);
  assert.deepEqual(good('papers', await ask('/papers.json')).files, [f]); assert.deepEqual(good('either', await ask('/files/demo/f1')), f); assert.match(good('words', await ask('/files/demo/f1/words')).text, /Twelve baskets/);
  const back = good('file', await ask('/files/demo/f1/file')); assert.deepEqual([back.name, Buffer.from(back.data, 'base64').equals(word)], [f.name, true]); assert.match(back.type, /wordprocessingml/);
  assert.equal(good('sent', await ask('/files/demo/f1/remove', {})).gone, true); assert.equal(good('sent', await ask('/files/demo/f1/recover', {})).gone, false); assert.deepEqual(journal().lines.map((l) => l.what), ['brought back f1 in me/demo', 'removed f1 in me/demo', 'sent f1 in me/demo'], 'and never its name');
  for (const [name, bytes, more, code] of [['a.exe', Buffer.from([0, 1, 2]), {}, 409], ['a.doc', Buffer.from('x'), {}, 409], ['a.txt', Buffer.alloc(FILE_MAX + 1, 'a'), {}, 413], ['a.txt', Buffer.from('a'), { 'content-type': 'text/plain' }, 415], ['', Buffer.from('a'), {}, 400], ['a.txt', Buffer.from('a'), { 'x-peer-name': '%E0%A4%A' }, 400]]) assert.equal((await ask.send(name, bytes, more)).code, code, name);
  for (const path of ['/files/demo/f9', '/files/demo/r9.1', '/files/demo/..', '/files/none/f1']) assert.equal((await ask(path)).code, 404, path); assert.equal((await ask('/files/demo/f1/print')).code, 404); assert.equal((await ask('/files/demo')).code, 405); assert.equal((await ask('/papers/demo/f1')).code, 404);
}));
test('a document is private to whoever made it and to who runs the platform, and to the sessions it was given to', () => serving(async (ask) => {
  const [ana, leo, all, reader] = [person('ana', 'talk'), person('leo', 'talk'), person('zoe', 'read', 'talk', 'admin'), person('max', 'read', 'talk')]; const list = async (who) => Object.fromEntries(Object.entries(good('papers', await who('/papers.json'))).filter(([k]) => ['papers', 'files', 'made'].includes(k)).map(([k, l]) => [k, l.map((x) => x.id)]));
  const mine = good('paper', await ana('/papers/demo', { kind: 'document', title: 'Mine' }), 201); assert.equal(good('sent', await ana('/files/demo', Buffer.from('hello'), SENT), 201).id, 'f1'); await ask('/papers/demo', { kind: 'document', title: 'The owner’s' }); assert.equal((await leo('/files/demo', Buffer.from('hello'), SENT)).body.id, 'f2');
  assert.deepEqual([await list(ana), await list(leo)], [{ papers: ['d1'], files: ['f1'], made: [] }, { papers: [], files: ['f2'], made: [] }]); for (const who of [all, ask, reader, person('ned', 'read')]) assert.deepEqual(await list(who), { papers: ['d2', 'd1'], files: ['f2', 'f1'], made: [] });
  // One's own is read and changed with "talk" alone; that of somebody else takes "read" too, and nobody learns whether there is one.
  assert.equal((await ana(`/papers/demo/${mine.id}`, { revision: 1, text: '# Changed' })).code, 200); assert.equal((await all(`/papers/demo/${mine.id}`, { revision: 2, text: '# By zoe' })).code, 200); assert.deepEqual(good('paper', await ana('/papers/demo/d1')).by, { person: 'zoe', hub: null }, 'it stays hers whoever writes in it');
  for (const path of ['/papers/demo/d2', '/papers/demo/d9', '/papers/demo/d2/versions', '/files/demo/f2', '/files/demo/f2/file', '/files/demo/f9']) { const a = await ana(path); assert.deepEqual([a.code, a.body.error], [403, 'this document is not one of yours'], path); } for (const more of ['/remove', '/recover']) { assert.equal((await reader(`/files/demo/f1${more}`, {})).code, 200); assert.equal((await person('ned', 'read')(`/files/demo/f1${more}`, {})).code, 403, 'to read is not to write'); } assert.equal((await person('ned', 'read')('/files/demo', Buffer.from('x'), SENT)).code, 403);
  // Given to a session: by who may read it, and from then on whoever opened the session reads it.
  const open = (who, given) => who('/own/requests/demo', { text: 'make it', given }); for (const given of [['d2'], ['f2'], ['f9']]) { const a = await open(ana, given); assert.deepEqual([a.code, a.body.error], [403, `${given} is not one of your documents`]); } assert.equal((await open(ana, 'f1')).code, 400); assert.equal((await open(all, ['f9'])).code, 409);
  const r = await open(ana, ['f1', 'd1']); assert.equal(r.code, 201, JSON.stringify(r.body)); assert.deepEqual(requestOf('demo', r.body.id).given.map((g) => [g.id, g.name, g.revision]), [['f1', 'notes.md', undefined], ['d1', 'By zoe', 3]]); assert.equal((await ask(`/own/requests/demo/${r.body.id}/messages`, { text: 'and this', given: ['d2'] })).code, 200);
  const hers = good('papers', await ana('/papers.json')); assert.deepEqual(hers.papers.map((p) => [p.id, p.sessions]), [['d1', [r.body.id]], ['d2', [r.body.id]]]); assert.deepEqual(hers.files.map((f) => f.sessions), [[r.body.id]]); assert.equal((await ana('/papers/demo/d2')).code, 200); assert.equal((await ana('/papers/demo/d2', { revision: 1, text: '# x' })).code, 403, 'to read is not to change');
  // Who runs the platform reads her session, and what was given to it.
  const names = async (who) => (await who(`/own/requests/demo/${r.body.id}`)).body.events.flatMap((e) => (e.given ?? []).map((g) => g.name)); assert.deepEqual([await names(ana), await names(reader)], Array(2).fill(['notes.md', 'By zoe', 'The owner’s']));
  // What the task made is hers too, through her session; that of an issue is for who runs the platform.
  const task = (n, more) => { put(home, `projects/demo/state/${n}/task.json`, JSON.stringify({ stage: 'open', url: 'https://github.example/pull/7', assets: [{ path: 'docs/a.md', kind: 'document', words: 'the offer', copy: 'a.md' }], ...more })); put(home, `projects/demo/state/${n}/assets/a.md`, '# Made\n'); }; task(r.body.id); task('12');
  assert.deepEqual(good('papers', await ana('/papers.json')).made.map((m) => [m.id, m.session, m.owner?.person, m.url]), [[`${r.body.id}.1`, r.body.id, 'ana', 'https://github.example/pull/7']]); assert.deepEqual(good('papers', await reader('/papers.json')).made.map((m) => m.id).sort(), ['12.1', `${r.body.id}.1`]); assert.deepEqual((await list(all)).made.sort(), ['12.1', `${r.body.id}.1`]); assert.deepEqual((await list(leo)).made, []);
  assert.equal(good('words', await ana(`/files/demo/${r.body.id}.1/words`)).text, '# Made\n'); assert.equal((await ana('/files/demo/12.1')).code, 403); assert.equal(good('file', await reader('/files/demo/12.1/file')).name, 'a.md');
}));
test('one gesture opens a document to everybody here, to be read, and closes it again', () => serving(async (ask) => {
  const [ana, leo] = [person('ana', 'talk'), person('leo', 'talk')]; good('paper', await ana('/papers/demo', { kind: 'document', title: 'Mine' }), 201); await ana('/files/demo', Buffer.from('hello'), SENT); put(home, 'projects/demo/state/12/task.json', JSON.stringify({ assets: [{ path: 'a.md', kind: 'document' }] }));
  for (const at of ['/papers/demo/d1', '/files/demo/f1']) {
    assert.equal((await leo(at)).code, 403); assert.equal((await leo(`${at}/share`, {})).code, 403, 'only whoever made it opens it'); assert.equal((await ana(`${at}/share`, {})).body.shared, true); assert.equal((await ana(`${at}/share`, {})).code, 200, 'twice is once');
    assert.equal((await leo(at)).code, 200); assert.equal((await leo(`${at}/remove`, {})).code, 403, 'open is to be read'); assert.equal((await leo('/papers.json')).body[at.split('/')[1]].length, 1); assert.equal((await ana(`${at}/unshare`, {})).body.shared, false); assert.equal((await leo(at)).code, 403);
  }
  assert.equal((await ask('/files/demo/12.1/share', {})).code, 409); assert.match(journal().lines.map((l) => l.what).join('\n'), /made private again f1 in me\/demo\nopened to everybody f1/);
  const { body: { id } } = await ana('/own/requests/demo', { text: 'make it' }); put(home, `projects/demo/state/${id}/task.json`, JSON.stringify({ assets: [{ path: 'b.md', kind: 'document' }] })); const at = `/files/demo/${id}.1`; assert.equal((await leo(at)).code, 403); assert.equal((await ana(`${at}/share`, {})).body.shared, true); assert.equal((await leo(at)).code, 200); await ana(`${at}/unshare`, {}); assert.equal((await leo(at)).code, 403);
}));
test('a session that is given documents is opened where they are', () => serving(async (ask) => {
  const { body: { id } } = await ask.send('a.txt', Buffer.from('a')); const placed = good('placed', await ask('/sessions', { repo: 'me/demo', text: 'make it', given: [id] }), 201); assert.equal(requestOf('demo', placed.session.id).given[0].id, id); assert.equal((await ask('/sessions', { repo: 'me/demo', text: 'x', given: ['f9'] })).code, 409);
  const away = await ask('/sessions', { repo: 'me/demo', text: 'x', given: [id], instance: 'elsewhere' }); assert.equal(away.code, 409); assert.match(away.body.error, /stays there/); assert.equal((await ask('/sessions', { repo: 'me/demo', text: 'x', given: [] })).code, 201);
  // A hub reaches none of it.
  const hub = async (path, body) => { try { return (await consoleRoute({ method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json' }, async* [Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify(body)); } }, new URL(path, 'http://localhost'), { kind: 'link', person: null, hub: 'desk', projects: null, from: 'link', may: ['read', 'talk', 'control'], code: () => null }, ground))?.[0] ?? null; } catch (e) { return `${e.code} ${e.message}`; } };
  assert.match(await hub('/own/requests/demo', { text: 'x', given: [id] }), /^403 documents stay on their machine/); for (const path of ['/files/demo/f1', '/own/files/demo/f1', '/own/papers.json']) assert.equal(await hub(path), null, path);
}));
test('a page that is read-only keeps its documents as they are', () => serving(async (ask) => { const a = await ask('/papers/demo', { kind: 'document' }); assert.equal(a.code, 403); assert.match(a.body.error, /dashboard.write/); }, { port: 0, write: false, hosts: [] }));
