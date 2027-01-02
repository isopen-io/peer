// The page of the console: the files that are served, and what it works out before it draws anything.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { FILES, HEADERS, movedTo, pageFile } from '../src/interfaces/console/console-page.mjs';
import { APP } from '../src/host.mjs';
import { NAMES } from '../templates/dashboard/icons.js';
import { addressOf, answers, answerText, blocksOf, choices, counted, diffOf, figuresOf, fleetLine, groups, hashFor, hashOf, inOrder, inviteSays, isMine, itemState, knowsState, lookLine, mayGoOn, mayInvite, mayRead, merged, missingLine, nameLine, needsCode, news, ownerHere, partOf, pieceStand, placeHint, placeName, placesFor, rank, reposLine, restLine, routeOf, runsIt, sameRoute, sieve, sondeOf, spent, standing, stateOf, track, underName, upTo, waitLine, waysOf, when, WHERE, whoOpened, whoSaid, whyClosed, whyLine } from '../templates/dashboard/words.js';
import { changesIn, changesInWords, GIVEN, inWords, isOwn, kindByName, kindOfGiven, LARGEST, lineOf, lookOf, mayChange, mayWrite, PAPER_KINDS, savedLine, shelfFound, shelfOf, sizeLine, tooMuch, wheres, writtenBy } from '../templates/dashboard/shelf.js';

const read = (name) => pageFile(name).bytes.toString('utf8');
const me = (more = {}) => ({ instance: { name: 'desk', version: '1', os: 'linux' }, as: { owner: true }, from: 'here', may: ['read', 'talk', 'control', 'admin'], write: true, code: false, links: 2, ...more });
const session = (id, more = {}) => ({ instance: 'desk', project: 'shop', repo: 'acme/shop', id, kind: 'software', status: 'asks', title: `Title ${id}`, by: { person: 'ana', hub: null }, at: 1, turn: 'yours', task: null, issue: null, production: null, ahead: 0, count: 2, ...more });
const instance = (name, more = {}) => ({ name, self: false, link: { state: 'ok', seen: 1, ms: 9, error: null, may: [] }, loop: 'idle', paused: false, now: [], held: [], waiting: 0, stopped: 0, sessions: { yours: 0, thinking: 0, accepted: 0 }, projects: [], may: ['read'], ...more });

test('every file of the folder is served, every file that is asked for exists, and nothing else is', () => {
  const served = Object.values(FILES).map(([f]) => f).filter((f) => !f.includes('/')).sort(); assert.deepEqual(served, readdirSync(join(APP, 'templates/dashboard')).filter((f) => f !== 'sonde').sort());
  // What the page shares with the backend reads nothing else: no file of the computer, no other module of Peer.
  const shared = Object.entries(FILES).filter(([n, [f]]) => f.includes('/') && !n.startsWith('/sonde/')); assert.deepEqual(shared.map(([n]) => n).sort(), ['/blocks.mjs', '/cells.mjs', '/grid.mjs', '/lines.mjs', '/slides.mjs']);
  for (const [name] of shared) { assert.ok(FILES[name][0].endsWith(`src/office${name}`)); for (const [, from] of read(name).matchAll(/from '([^']+)'/g)) assert.ok(Object.hasOwn(FILES, from.replace(/^\.\//, '/')), `${name} reads ${from}`); }
  // Sonde is a part of this page: its files are Peer's own, and none comes from the application that lives in examples/.
  const sonde = Object.keys(FILES).filter((n) => n.startsWith('/sonde/')).map((n) => n.slice(7)).sort(); assert.deepEqual(sonde, readdirSync(join(APP, 'templates/dashboard/sonde')).sort());
  for (const name of sonde) for (const [, from] of read(`/sonde/${name}`).matchAll(/from '([^']+)'/g)) assert.ok(Object.hasOwn(FILES, new URL(from, 'http://x/sonde/').pathname), `${name} reads ${from}`);
  for (const [f] of Object.values(FILES)) assert.doesNotMatch(f, /examples/);
  for (const name of Object.keys(FILES)) assert.ok(pageFile(name).bytes.length > 0, name);
  const wanted = [...read('/').matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1]); for (const js of served.filter((f) => f.endsWith('.js'))) wanted.push(...[...read(`/${js}`).matchAll(/from '\.\/([^']+)'|import '\.\/([^']+)'/g)].map((m) => `/${m[1] ?? m[2]}`));
  assert.ok(wanted.length > 20); for (const w of wanted) assert.ok(Object.hasOwn(FILES, w), w);
  for (const no of ['/constructor', '/../package.json', '/words', '/README.md']) assert.equal(pageFile(no), null);
});
test('nothing comes from elsewhere, no script or style is inside the page, and no HTML is made from text', () => {
  const page = read('/');
  assert.doesNotMatch(page, /<style|\sstyle=|\son[a-z]+=|<script(?![^>]*\ssrc=)|<script[^>]*>[^<]/i);
  for (const name of Object.keys(FILES)) {
    const text = read(name).replaceAll(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"|'http:\/\/www\.w3\.org\/2000\/svg'/g, '');
    assert.doesNotMatch(text, /https?:\/\/(?!127\.0\.0\.1)|@import|url\(|innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|import\(/, name);
    if (name.endsWith('.js')) assert.doesNotMatch(text, /['"]style['"]|\bstyle:/, `${name}: a style given as an attribute is refused by the policy`);
    if (name.endsWith('.js')) assert.ok(text.split('\n').length < 400, name);
  }
  const policy = HEADERS['content-security-policy']; for (const rule of ["default-src 'none'", "script-src 'self'", "style-src 'self'", "connect-src 'self'", "img-src 'self'", "form-action 'none'", "frame-ancestors 'none'", "trusted-types 'none'"]) assert.ok(policy.includes(rule), rule);
  assert.doesNotMatch(policy, /unsafe|data:|\*|http/);
});
test('Sonde stays in its own part of the page: no frame, no message, and nothing of the page around it is looked for', () => {
  assert.match(HEADERS['content-security-policy'], /frame-ancestors 'none'/); assert.doesNotMatch(HEADERS['content-security-policy'], /frame-src/);
  for (const name of Object.keys(FILES).filter((n) => n.startsWith('/sonde/') && n.endsWith('.js'))) assert.doesNotMatch(read(name), /iframe|postMessage|onmessage|document\.(getElementById|querySelector|body|activeElement)|location\.(href|replace)|localStorage/, name);
  for (const name of Object.keys(FILES).filter((n) => n.startsWith('/sonde/') && n.endsWith('.css'))) assert.doesNotMatch(read(name), /:root|(^|[\s,}])(html|body)\b[^-]*\{/, name);
});
test('Sonde has its address inside Peer: the machine, the part and what is looked at there', () => {
  const all = me({ may: ['read', 'talk', 'control', 'machine', 'terminal', 'admin'] }); const at = (hash) => routeOf(hash, all); const sonde = { place: 'instance', instance: 'my tower', view: 'sonde' };
  assert.deepEqual(at(sondeOf('my tower')), sonde); assert.deepEqual(at(sondeOf('my tower', 'power')), { ...sonde, part: 'power' }); assert.deepEqual(at(sondeOf('my tower', 'explore', 'path:/a b/c%2F#x')), { ...sonde, part: 'explore', row: 'path:/a b/c%2F#x' });
  for (const [part, row] of [[null, null], ['power', null], ['explore', 'path:/a/b'], ['overview', 'memory']]) { const hash = sondeOf('tower', part, row); assert.equal(hashFor(at(hash)), hash); assert.deepEqual(partOf(at(hash)), { place: part ?? 'overview', aim: row }); }
  const old = (path) => movedTo(new URL(path, 'http://desk')); assert.deepEqual([old('/sonde/?node=my%20tower'), old('/sonde/?node=//evil.example'), old('/sonde/app.js'), old('/')], ['/#/fleet/my%20tower/sonde', '/#/fleet/%2F%2Fevil.example/sonde', null, null]);
  assert.equal(hashFor(at('#/fleet/tower/sonde/overview')), '#/fleet/tower/sonde', 'one address for one place'); assert.equal(hashFor(at('#/fleet/tower/sonde/..%2F..%2Fx/y')), '#/fleet/tower/sonde'); assert.ok(!sameRoute(at(sondeOf('tower', 'power')), at(sondeOf('tower', 'network'))));
  assert.deepEqual(routeOf('#/fleet/tower/sonde/power', me()), { place: 'instance', instance: 'tower' }, 'without the right, only the work'); assert.deepEqual(at('#/fleet/tower/constructor'), { place: 'instance', instance: 'tower' });
});
test('each instance says how one goes into its machine, or what opens it', () => {
  const all = me({ may: ['read', 'talk', 'control', 'machine', 'terminal', 'admin'] }); const linked = (may, given) => instance('tower', { may, write: true, link: { state: 'ok', may: given } }); const [sonde, terminal] = waysOf(linked(['read', 'machine'], ['read', 'machine']), all);
  assert.deepEqual([sonde.to, sonde.why], ['#/fleet/tower/sonde', undefined]); assert.match(terminal.why, /peer link invite desk --may read,machine,terminal --projects all/); assert.match(waysOf(linked(['read'], ['read', 'machine', 'terminal']), all)[0].why, /peer config set dashboard\.machine true/);
  assert.deepEqual([waysOf(undefined, all), waysOf(instance('van', { link: { state: 'late', may: [] } }), all)], [[], []], 'one that does not answer says so itself'); assert.match(whyClosed('machine', linked(['read'], ['read', 'machine']), me({ as: { person: 'leo' }, may: ['read'] })), /remote\.people\.leo\.may/);
});
test('each caller sees the places of their rights, and an address they do not have leads to their first', () => {
  const ids = (m) => placesFor(m).map((p) => p.id); const talker = me({ as: { person: 'leo' }, may: ['talk'] });
  assert.deepEqual(ids(me()), ['sessions', 'fleet', 'papers', 'projects', 'admin']); assert.deepEqual(ids(me({ links: 0 })), ['sessions', 'instance', 'papers', 'projects', 'admin'], 'alone, there is no fleet');
  assert.deepEqual(ids(talker), ['sessions', 'papers']); assert.deepEqual(ids(me({ may: ['read'] })), ['sessions', 'fleet', 'papers', 'projects']); assert.deepEqual(ids(me({ may: [] })), []);
  assert.deepEqual(routeOf('', me()), { place: 'fleet' }); assert.deepEqual(routeOf('', me({ links: 0 })), { place: 'instance', instance: 'desk' }); assert.deepEqual(routeOf('#/admin', talker), { place: 'sessions' }); assert.deepEqual(routeOf('#/fleet/tower', talker), { place: 'sessions' });
  assert.deepEqual(routeOf(hashOf('sessions', 'my desk', 'a/b', 'r1'), me()), { place: 'sessions', instance: 'my desk', project: 'a/b', id: 'r1' }); assert.deepEqual(routeOf('#/sessions/new', me()), { place: 'sessions', compose: true });
  assert.deepEqual(routeOf('#/%E0%A4%A', me()), { place: 'fleet' }); assert.deepEqual(routeOf('#/x', me({ may: [] })), { place: 'none' });
});
test('the projects have their place, for who runs the platform; a change is read file by file, and no line of it is mistaken', () => {
  for (const r of ['#/projects', '#/projects/new', '#/projects/shop', '#/projects/shop/4']) assert.equal(hashFor(routeOf(r, me())), r); assert.deepEqual(routeOf('#/projects/shop/4', me({ as: { person: 'leo' }, may: ['talk'] })), { place: 'sessions' });
  const { files, left } = diffOf('diff --git a/a.js b/a.js\nindex 1..2 100644\n--- a/a.js\n+++ b/a.js\n@@ -1,2 +1,2 @@\n-old\n--- sql\n+new\n same\ndiff --git a/new.md b/new.md\nnew file mode 100644\n--- /dev/null\n+++ b/new.md\n@@ -0,0 +1 @@\n+# x\n\\ No newline at end of file\ndiff --git a/p.png b/p.png\nBinary files a/p.png and b/p.png differ\n');
  assert.deepEqual(files.map((f) => [f.name, f.added, f.gone, f.what]), [['a.js', 1, 2, ''], ['new.md', 1, 0, 'new'], ['p.png', 0, 0, 'not text']]); assert.equal(files[0].lines[2].text, '--- sql'); assert.equal(left, 0); assert.equal(diffOf('diff --git a/a b/a\n@@ x\n+1\n+2\n+3', 2).left, 2);
  for (const i of [{ state: 'merged' }, { state: 'closed' }, { state: 'open', kind: 'pull' }, { state: 'open', kind: 'task', taken: true }, { state: 'open', kind: 'task' }]) { const l = itemState(i); assert.ok(NAMES.includes(l.icon) && l.text); } for (const w of Object.values(WHERE)) assert.ok(NAMES.includes(w.icon));
});
test('the documents have their place and their addresses; what is said of one is what is known of it', () => {
  assert.deepEqual(routeOf(hashOf('papers', 'my shop', 'd3'), me()), { place: 'papers', project: 'my shop', id: 'd3' }); assert.deepEqual(routeOf('#/papers/new', me()), { place: 'papers', compose: true }); assert.deepEqual(routeOf('#/papers/x', me()), { place: 'papers', project: 'x' }, 'one project'); assert.deepEqual(routeOf('#/papers/x/r7', me()), { place: 'papers', project: 'x', session: 'r7' }, 'one of its sessions');
  for (const id of ['f1', 'r7.1', '12.3']) assert.equal(routeOf(`#/papers/new/${id}`, me()).id, id, 'a project may be called "new"'); assert.deepEqual(routeOf('#/papers', me({ as: { person: 'leo' }, may: ['talk'] })), { place: 'papers' }); assert.deepEqual(routeOf('#/papers', me({ may: [] })), { place: 'none' });
  for (const r of ['#/papers', '#/papers/new', '#/papers/my%20shop/d3', '#/papers/my%20shop', '#/papers/my%20shop/r7', '#/papers/my%20shop/r7.1']) assert.equal(hashFor(routeOf(r, me())), r);
  const simple = me({ as: { person: 'leo' }, may: ['talk'] }); assert.deepEqual([runsIt(me()), runsIt(me({ may: ['read'] })), runsIt(simple)], [true, true, false]); assert.deepEqual([placeName('desk', me()), placeName('desk', simple)], ['desk', 'Peer']); assert.doesNotMatch(missingLine(['loft'], simple), /loft/); assert.match(missingLine(['loft', 'van'], me()), /^loft, van do not answer: their/);
  assert.ok(mayWrite(me())); assert.ok(mayWrite(me({ may: ['talk'] }))); for (const m of [{ write: false }, { may: ['read'] }]) assert.ok(!mayWrite(me(m)));
  const leo = me({ as: { person: 'leo' }, may: ['talk'] }); const of = (owner) => ({ owner }); assert.deepEqual([mayChange(leo, of({ person: 'leo', hub: null })), mayChange(leo, of({ person: 'ana', hub: null })), mayChange(leo, of(null)), mayChange(me(), of({ person: 'ana', hub: null })), mayChange(me({ as: { person: 'max' }, may: ['read', 'talk'] }), of({ person: 'ana', hub: null })), mayChange(me({ write: false }), of({ owner: true, hub: null }))], [true, false, false, true, true, false], 'one’s own, or any of them for who runs the platform');
  const ana = me({ as: { person: 'ana' } }); const p = (by, ai = false) => ({ by, ai }); assert.deepEqual([writtenBy(p({ person: 'ana', hub: null }), ana), writtenBy(p({ person: 'ana', hub: null }, true), me()), writtenBy(p({ owner: true, hub: null }), me()), writtenBy(p({ owner: true, hub: null }), ana), writtenBy(p(null), ana)], ['you', 'ana, with the model', 'you', 'the owner', 'Peer']);
  for (const state of ['saved', 'waits', 'saving', 'away', 'conflict', 'refused']) { const l = savedLine({ state, why: 'it was removed' }); assert.ok(NAMES.includes(l.icon) && l.text && l.tone, state); } assert.match(savedLine({ state: 'refused', why: 'it was removed' }).text, /it was removed/); assert.notEqual(savedLine({ state: 'waits' }).text, savedLine({ state: 'waits' }, { auto: false }).text);
  for (const k of Object.values(PAPER_KINDS)) assert.ok(NAMES.includes(k.icon));
});
test('what is written, sent and made is one list, with where each one leads', () => {
  const by = (person) => ({ person, hub: null }); const both = { instance: 'desk', repo: 'acme/shop', project: 'shop' }; const ana = me({ as: { person: 'ana' } });
  const all = shelfOf({
    papers: [{ ...both, id: 'd1', kind: 'document', title: 'Offer', at: 3, by: by('leo'), owner: by('ana'), ai: false, gone: false, sessions: ['r2', 'r10'] }, { ...both, id: 'd2', kind: 'slides', title: 'Old talk', at: 1, by: by('leo'), owner: by('leo'), ai: false, gone: true, sessions: [] }],
    files: [{ ...both, id: 'f1', kind: 'image', name: 'cart.png', at: 5, owner: by('leo'), gone: false, sessions: ['r2'] }, { ...both, project: 'book', repo: 'acme/book', id: 'f1', kind: 'sheet', name: 'prices.csv', at: 2, owner: by('ana'), gone: false, sessions: [] }],
    made: [{ ...both, id: 'r2.1', number: 'r2', session: 'r2', kind: 'diagram', name: 'flow.mmd', words: 'who asks whom', at: 4, url: null, owner: by('leo') }, { ...both, id: '12.1', number: '12', session: null, kind: 'toString', name: 'x.bin', words: '', at: 0, url: null, owner: null }],
  });
  assert.deepEqual(all.map((it) => it.key), ['shop/f1', 'shop/r2.1', 'shop/d1', 'book/f1', 'shop/d2', 'shop/12.1'], 'the last one first'); assert.deepEqual(shelfOf(null), []); assert.equal(new Set(all.map((it) => it.to)).size, 6); assert.deepEqual(routeOf(all[1].to, me()), { place: 'papers', project: 'shop', id: 'r2.1' });
  const found = (v) => shelfFound(all, v, ana).map((it) => it.key); assert.equal(found({}).length, 5); assert.equal(found({ gone: true }).length, 6);
  assert.deepEqual([found({ what: 'sent' }), found({ what: 'made' }), found({ what: 'image' }), found({ whose: 'mine' }), found({ project: 'book' }), found({ project: 'shop', session: 'r2' }), found({ session: 'r1' })], [['shop/f1', 'book/f1'], ['shop/r2.1', 'shop/12.1'], ['shop/f1'], ['shop/d1', 'book/f1'], ['book/f1'], ['shop/f1', 'shop/r2.1', 'shop/d1'], []]);
  assert.deepEqual([found({ text: 'WHOM' }), found({ text: 'r10' }), found({ text: 'acme picture' }), found({ text: 'made by peer flow' }), found({ text: 'zzz' })], [['shop/r2.1'], ['shop/d1'], ['shop/f1'], ['shop/r2.1'], []]);
  assert.deepEqual(all.map((it) => lineOf(it, ana)), ['Picture · acme/shop · sent by leo', 'Diagram · acme/shop · made in r2', 'Document · acme/shop · leo', 'Workbook · acme/book · sent by you', 'Presentation · acme/shop · leo · removed', 'File · acme/shop · made in #12']); for (const it of all) assert.ok(NAMES.includes(lookOf(it.kind).icon), it.kind);
  const places = wheres(all, {}, (project, id) => (id === 'r2' ? 'A cart' : null)); assert.deepEqual(places, [{ project: 'book', repo: 'acme/book', sessions: [] }, { project: 'shop', repo: 'acme/shop', sessions: [{ id: 'r10', title: '' }, { id: 'r2', title: 'A cart' }] }]);
  assert.deepEqual(wheres([], { project: 'shop', session: 'r4' }), [{ project: 'shop', repo: 'shop', sessions: [{ id: 'r4', title: '' }] }], 'the address names one with nothing in it: the list says which');
  assert.ok(isOwn(by('ana'), ana)); assert.ok(!isOwn(null, me())); assert.deepEqual([sizeLine(1), sizeLine(8), sizeLine(4096), sizeLine(3 * 1024 ** 2), sizeLine(null)], ['1 byte', '8 bytes', '4 KB', '3.0 MB', '']);
});
test('a difference shows what goes and what comes, and counts what is far from it', () => {
  const said = (a, b) => changesIn(a, b).map((l) => ({ same: ' ', gone: '-', new: '+' }[l.was]) + l.text); assert.deepEqual(said('a\nb\nc\n', 'a\nx\nc\n'), [' a', '-b', '+x', ' c']); assert.deepEqual(said('a\nb', 'a\nb\n'), [' a', ' b']); assert.deepEqual(said('b\nc', 'a\nb\nc\nd'), ['+a', ' b', ' c', '+d']);
  const both = [Array.from({ length: 3000 }, (_, i) => `a${i}`), Array.from({ length: 3000 }, (_, i) => `b${i}`)].map((l) => l.join('\n')); assert.equal(changesIn(...both).length, 6000); const far = Array.from({ length: 20 }, (_, i) => String(i)); assert.deepEqual(inWords(changesIn(far.join('\n'), far.with(10, 'x').join('\n'))).map((l) => l.skipped ?? l.text), [7, '7', '8', '9', '10', 'x', '11', '12', '13', 6]);
  assert.deepEqual([{ kind: 'image', size: 1 }, { kind: 'text', size: null }, { kind: 'diagram', size: 3 }, { kind: 'document' }].map(changesInWords), [false, false, true, true]);
});
test('what is given is looked at by its name and its size before it is sent, and by nothing else', async () => {
  assert.deepEqual(['a.DOCX', 'a.pdf', 'a.pptx', 'a.csv', 'a.JPG', 'a.md', 'a'].map(kindByName), ['document', 'document', 'slides', 'sheet', 'image', 'text', 'text']); assert.deepEqual([kindOfGiven({ id: 'd1', name: 'a.png', format: 'sheet' }), kindOfGiven({ id: 'f1', name: 'a.png', format: 'png' })], ['sheet', 'image']);
  assert.equal(tooMuch({ name: 'a.txt', size: LARGEST }), null); assert.match(tooMuch({ name: 'a.txt', size: 0 }), /is empty/); assert.match(tooMuch({ name: 'a.txt', size: LARGEST + 1 }), /20 MB at most/);
  // The page says the limits of the server.
  const { FILE_MAX } = await import('../src/files.mjs'); const given = await import('../src/given.mjs'); assert.deepEqual([LARGEST, GIVEN], [FILE_MAX, given.GIVEN]);
  // A file goes as it is, with its name; anything else stays JSON.
  const { asking } = await import('../templates/dashboard/key.js'); const { createHmac } = await import('node:crypto'); const seen = []; const key = 'an invented key';
  const call = asking({ key: () => key, at: 'here', ask: async (path, o) => { if (path.startsWith('/who')) { const q = new URL(path, 'http://127.0.0.1').searchParams; return { ok: true, json: async () => ({ proof: createHmac('sha256', key).update(`peer dashboard ${JSON.stringify([q.get('at'), q.get('n')])}`).digest('hex') }) }; } seen.push([path, o]); return { ok: true, json: async () => ({}) }; } });
  const bytes = new Uint8Array([1, 2]); await call('/files/shop', { bytes, name: 'été 👩‍💻.csv', body: {} }); await call('/x', { body: { a: 1 } }); assert.equal(seen[0][1].body, bytes); assert.deepEqual([seen[0][1].method, seen[0][1].headers['content-type'], decodeURIComponent(seen[0][1].headers['x-peer-name'])], ['POST', 'application/octet-stream', 'été 👩‍💻.csv']); assert.deepEqual([seen[1][1].body, seen[1][1].headers['content-type'], seen[1][1].headers['x-peer-name']], ['{"a":1}', 'application/json', undefined]);
});
test('a code is asked for what starts or ends work; the machine’s key through a tunnel asks for each change', () => {
  const person = me({ as: { person: 'ana' }, code: true }); const owner = me({ code: true });
  assert.deepEqual(['open', 'answer', 'send', 'accept', 'cancel', 'pause', 'retry', 'admin'].filter((a) => needsCode(person, a)), ['accept', 'cancel', 'pause', 'retry', 'admin']);
  assert.ok(needsCode(owner, 'answer')); assert.ok(!needsCode(me(), 'accept'));
});
test('sessions are grouped by whose turn it is, the last opened first, and found by words or by person', () => {
  const all = [session('r1', { turn: 'over' }), session('r2', { at: 5 }), session('r3', { at: '2026-01-01T00:00:00Z' }), session('r4', { turn: 'peer', by: null, repo: 'acme/api' })];
  assert.deepEqual(groups(all).map((g) => [g.turn, g.sessions.map((s) => s.id)]), [['yours', ['r3', 'r2']], ['peer', ['r4']], ['over', ['r1']]]);
  assert.deepEqual(sieve(all, { text: 'API title', me: me() }).map((s) => s.id), ['r4']); assert.deepEqual(sieve(all, { whose: 'mine', me: me() }).map((s) => s.id), ['r4'], 'what was opened in a terminal is the owner’s'); assert.ok(isMine(all[0], me({ as: { person: 'ana' } })));
  assert.ok(mayGoOn(all[0], me({ as: { person: 'ana' } }))); assert.ok(!mayGoOn(session('r9', { by: { person: 'ana', hub: 'atlas' } }), me({ as: { person: 'ana' } })), 'another hub’s ana is somebody else'); assert.ok(mayGoOn(all[3], me())); assert.ok(!mayGoOn(all[3], me({ write: false })));
});
test('a session says where it stands, with an icon and a word', () => {
  const at = (more) => standing(session('r1', { status: 'accepted', ...more })).text;
  assert.deepEqual([standing(session('r1')).text, at({ ahead: 2 }), at({}), at({ task: { stage: 'code', stages: [], url: null, stopped: null } }), at({ task: { stage: 'code', stages: [], url: null, stopped: 'no' } }), at({ task: { stage: 'open', stages: [], url: 'https://x', stopped: null } }), at({ production: { step: 'finished', stopped: null } })],
    ['Asks you', 'After 2 others', 'Starts next', 'At the code', 'Stopped', 'Pull request open', 'Ready to approve']);
  assert.deepEqual(track({ stage: 'b', stages: ['a', 'b', 'c'] }).map((s) => s.state), ['done', 'now', 'next']); assert.ok(track({ stage: 'open', stages: ['a', 'b'] }).every((s) => s.state === 'done')); assert.ok(track({ stage: 'elsewhere', stages: ['a'] }).every((s) => s.state === 'next'));
});
test('a large request says where each of its pieces stands, and what is still missing', () => {
  assert.deepEqual([{ state: 'delivered' }, { state: 'waits', waits: ['r2', 'r3'] }, { state: 'waits', waits: [] }, { state: 'blocked' }, { state: 'failed' }, { state: 'waits', waits: [], held: true }].map((p) => pieceStand(p).text), ['Delivered', 'After r2, r3', 'Starts next', 'Cannot start', 'Did not work', 'Waits with the rest']);
  assert.equal(merged([{ state: 'delivered' }, { state: 'open' }]), '1 of 2 pieces delivered'); assert.equal(standing(session('r1', { status: 'accepted', task: { stage: 'goal', stages: [], url: null, stopped: null } })).text, 'At its pieces');
  assert.deepEqual([lookLine({ reached: 1, criteria: 2, pieces: 1 }), lookLine({ reached: 1, criteria: 1, pieces: 0, course: 'forward' }), lookLine({ reached: 1, criteria: 2, pieces: 0, course: 'loop' })], ['Compared with your goal: 1 of 2 criteria reached, 1 more piece', 'Compared with your goal: 1 of 1 criterion reached', 'Compared with your goal: 1 of 2 criteria reached, it goes round, so it stopped']);
});
test('an open conversation that moved says it in its title before the list does', () => {
  const s = upTo(session('r1', { status: 'thinking' }), { status: 'accepted', proposal: { title: 'Refunds' }, task: null }); assert.deepEqual([s.status, s.title, s.id], ['accepted', 'Refunds', 'r1']);
});
test('the fleet is summed up in one line, filtered, and what needs a person comes first', () => {
  const lost = instance('loft', { loop: null, link: { state: 'unreachable', seen: null, ms: null, error: 'x', may: [] } }); const none = instance('attic', { loop: null, link: { state: 'none', seen: null, ms: null, error: null, may: [] } });
  const fleet = [none, lost, instance('b'), instance('a', { waiting: 1 }), instance('desk', { self: true, link: null, loop: 'working' })];
  assert.deepEqual(fleetLine(fleet), { count: '5 instances', need: '1 needs you', lost: '1 does not answer', calm: false }); assert.equal(fleetLine([instance('a')]).count, '1 instance'); assert.equal(fleetLine([instance('a')]).need, 'nothing waits for you');
  assert.deepEqual(inOrder(fleet).map((s) => s.name), ['desk', 'a', 'b', 'loft', 'attic']); assert.deepEqual(counted(fleet).map((f) => [f.id, f.count]), [['all', 5], ['you', 1], ['working', 1], ['silent', 2]]);
  assert.deepEqual([stateOf(lost).text, stateOf(instance('a', { held: [{}] })).text, stateOf(instance('a', { loop: 'paused', now: [{}] })).text, stateOf(instance('a', { loop: 'off' })).text], ['Does not answer', 'Held back', 'Pausing', 'Loop off']); assert.ok(!answers(none));
});
test('ages are short, and a moment is read as a number or as a date', () => {
  assert.deepEqual([4_000, 61_000, 3_600_000, 3_900_000, 49 * 3_600_000, -5].map(spent), ['4 s', '1 min', '1 h', '1 h 05', '2 days', '0 s']); assert.deepEqual([when(5), when('1970-01-01T00:00:01Z'), when('never'), when(null)], [5, 1000, null, null]);
});
test('picked options and typed words make one answer; a proposal keeps every one of its words', () => {
  const ask = [{ question: 'a', options: ['x', 'y'] }, { question: 'b', options: [] }, { question: 'c', options: ['z'] }];
  assert.equal(answerText(ask, { 0: 1, 2: 0 }, ' and more '), '1. y\n3. z\nand more'); assert.equal(answerText(ask.slice(0, 1), { 0: 0 }, ''), 'x'); assert.equal(answerText([], {}, '  '), '');
  const text = '## Context\none\ntwo\n\nthree\n\n- [ ] first\n  goes on\n- [x] second\n1. plain\n```\n# not a title\n```\n<b>odd</b>'; const blocks = blocksOf(text);
  assert.deepEqual(blocks.map((b) => b.type), ['title', 'text', 'text', 'list', 'code', 'text']); assert.deepEqual(blocks[3].items.map((i) => [i.box, i.text]), [[true, 'first goes on'], [true, 'second'], [false, 'plain']]);
  const kept = JSON.stringify(blocks); for (const w of text.match(/\w+/g).filter((x) => !['x', '1'].includes(x))) assert.ok(kept.includes(w), w);
});
test('the composer offers what the machines named can make, and the palette finds by the start of words', () => {
  const repo = { repo: 'acme/shop', instances: [{ name: 'desk', project: 'shop', parts: ['web'], kinds: ['software'] }, { name: 'tower', project: 's', parts: [], kinds: ['software', 'film'] }] };
  assert.deepEqual(choices(repo).kinds, ['software', 'film']); assert.deepEqual(choices(repo, 'desk'), { places: repo.instances, kinds: ['software'], parts: ['web'] }); assert.deepEqual(choices(undefined).kinds, []);
  const items = [{ group: 'Sessions', label: 'The tower of the shop', hidden: true }, { group: 'Instances', label: 'tower' }, { group: 'Places', label: 'Fleet' }];
  assert.deepEqual(rank(items, 'tow').map((i) => i.label), ['tower', 'The tower of the shop']); assert.deepEqual(rank(items, '').map((i) => i.label), ['tower', 'Fleet']); assert.deepEqual(rank(items, 'tower zzz'), []);
});
test('what changed is said in words, and a refresh that brings nothing says nothing', () => {
  const before = { sessions: [session('r1')] }; assert.equal(news(before, before), ''); assert.equal(news(undefined, before), '', 'the first reading is not news');
  assert.equal(news(before, { sessions: [session('r1', { status: 'thinking' })] }), 'Title r1: Peer reads and thinks');
  const gone = instance('b', { link: { state: 'late', seen: 1, ms: null, error: null, may: [] } }); assert.equal(news({ instances: [instance('b')] }, { instances: [gone] }), 'b stopped answering'); assert.equal(news({ instances: [gone] }, { instances: [instance('b')] }), 'b answers again');
});

test('what a machine says reads as a sentence on the page', async () => {
  const words = await import('../templates/dashboard/words.js');
  assert.equal(words.sentence('connection refused'), 'Connection refused'); assert.equal(words.sentence(''), '');
  assert.equal(words.said('asks you 3 question(s)'), 'asks you 3 questions'); assert.equal(words.said('asks you 1 question(s)'), 'asks you 1 question');
  assert.equal(words.atStep('hidden'), 'At the hidden tests'); assert.equal(words.atStep('acceptance'), 'At acceptance');
});
test('an instance whose link gives no "read" is not asked for its state, and says so', () => {
  const all = [instance('desk', { self: true }), instance('tower', { may: ['read', 'talk'] }), instance('nook', { may: ['talk'] })];
  assert.deepEqual(['desk', 'tower', 'nook'].map((n) => mayRead(all, n)), [true, true, false]); assert.ok(mayRead(null, 'desk'), 'alone, there is no fleet to ask');
  assert.match(read('/instance.js'), /Its state is not shown here/); assert.match(read('/store.js'), /mayRead\(/); assert.match(read('/store.js'), /announce\(news\(before\?\.value, value, got\('\/fleet\.json'\)\?\.instances\)\)/, 'what is said aloud knows whether the loop runs');
});
test('the end of a tunnel is typed without http, and any other address stays as it was typed', () => {
  assert.deepEqual(['127.0.0.1:8013', '127.0.0.1:8013/', 'http://127.0.0.1:8013', 'nook.example.net'].map(addressOf), ['http://127.0.0.1:8013', 'http://127.0.0.1:8013', 'http://127.0.0.1:8013', 'nook.example.net']);
});
test('a long list of sessions never pushes the answer and its buttons out of the screen', () => {
  const css = read('/places.css').replace(/\s+/g, ' '); const rule = (name) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, who]) => who.split(',').some((w) => w.trim().endsWith(name))).map((m) => m[2]).join(' ');
  assert.match(rule('.desk'), /grid-template: minmax\(0, 1fr\)/, 'the row is as high as the screen, not as the list'); assert.match(rule('.talk-pane'), /grid-template-rows: minmax\(0, 1fr\)/);
  for (const pane of ['.list-pane', '.compose', '.talk']) assert.match(rule(pane), /position: relative/, `${pane} holds what is hidden inside it`);
});
test('whoever signs in again finds the conversation of the address open', () => {
  assert.match(read('/app.js'), /if \(open !== inside\) \{ inside = open; if \(open\) \{ routeChanged\(\); restoreTerminals\(\); queueMicrotask\(terminalAsked\); \} else \{ closeTalk\(\); if \(S\.locked\) forgetTerminals\(\); \} papersChanged\(open\); \}/);
});
test('"you" is only what the person who looks opened: another hub, or another machine, is named', () => {
  const owner = me(); const ana = me({ as: { person: 'ana' } }); const says = (by, m, instance = 'desk') => whoOpened(session('r1', { by, instance }), m);
  assert.deepEqual([says({ owner: true, hub: null }, owner), says({ owner: true, hub: 'desk' }, owner, 'tower'), says({ owner: true, hub: 'atlas' }, owner), says({ person: 'mia', hub: 'atlas' }, owner), says({ person: 'ana', hub: null }, owner)], ['you', 'you', 'the owner of atlas', 'mia at atlas', 'ana']);
  assert.deepEqual([says({ person: 'ana', hub: null }, ana), says({ person: 'ana', hub: 'desk' }, ana), says({ person: 'ana', hub: 'desk' }, ana, 'tower'), says({ person: 'ana', hub: 'atlas' }, ana), says({ owner: true, hub: null }, ana), says(null, ana)], ['you', 'you', 'you', 'ana at atlas', 'the owner', 'the owner']);
  assert.deepEqual([says({ person: 'ana', hub: null }, ana, 'tower'), says({ owner: true, hub: null }, owner, 'tower'), says(null, owner, 'tower'), says(null, owner)], ['ana at tower', 'the owner of tower', 'the owner of tower', 'you'], 'the page of another machine is not this one');
  const s = session('r1', { by: { person: 'mia', hub: 'atlas' } }); assert.ok(!isMine(s, owner)); assert.ok(mayGoOn(s, owner), 'the owner goes on with everything'); assert.ok(!mayGoOn(s, me({ as: { person: 'mia' } })));
});
test('each message says who wrote it, and an owner who may be another one is not "you"', () => {
  const theirs = (by, instance = 'desk') => session('r1', { by, instance }); const mia = theirs({ person: 'mia', hub: 'atlas' });
  assert.deepEqual(whoSaid({}, true, mia, me()), { mine: false, who: 'mia at atlas' }, 'the first message is of who opened it, named or not'); assert.deepEqual(whoSaid({ person: 'mia' }, false, mia, me()).who, 'mia at atlas');
  assert.deepEqual(whoSaid({}, false, mia, me()), { mine: false, who: 'the owner' }, 'this owner, or the one of atlas'); assert.deepEqual(whoSaid({}, false, theirs({ person: 'leo', hub: null }), me()), { mine: true, who: 'you' });
  assert.deepEqual(['you', 'the owner of atlas', 'mia at atlas', 'youssef'].map(nameLine), ['You', 'The owner of atlas', 'mia at atlas', 'youssef']);
  assert.deepEqual(whoSaid({}, false, theirs({ owner: true, hub: 'atlas' }), me()), { mine: false, who: 'the owner of atlas' }); assert.deepEqual(whoSaid({}, false, theirs({ owner: true, hub: 'desk' }, 'tower'), me()).mine, true); assert.deepEqual(whoSaid({ person: 'leo' }, false, theirs({ person: 'leo', hub: null }), me({ as: { person: 'leo' } })), { mine: true, who: 'you' });
});
test('only the owner, on the machine, is offered to invite a hub and to give an address', () => {
  const admin = me({ as: { person: 'ana' }, code: true }); const tunnel = me({ from: 'tunnel', code: true });
  assert.deepEqual([me(), admin, me({ as: { person: 'ana' }, from: 'here' }), tunnel, me({ write: false })].map(mayInvite), [true, false, false, false, false]); assert.deepEqual([me(), admin, tunnel, me({ write: false })].map(ownerHere), [true, false, false, true]);
  const page = read('/admin.js'); assert.match(page, /mayInvite\(S\.me\) && act\('Invite a hub'/); assert.match(page, /!mayInvite\(S\.me\) &&[^\n]*peer link invite <hub>/); assert.match(page, /ownerHere\(S\.me\) \? \[h\('label', \{ for: 'f-at'/); assert.match(page, /projects: which === 'all' \? 'all'/);
});
test('an invitation says what each choice lets the hub do, and only every repository gives the whole machine', () => {
  const says = (may, which) => inviteSays(may, which).join(' '); const every = ['read', 'talk', 'control'];
  assert.match(says(every, 'all'), /can pause and resume this whole machine/); for (const which of ['none', 'some']) assert.match(says(every, which), /cannot pause or resume this machine: that takes every repository/); assert.match(says(['read', 'talk'], 'all'), /cannot pause, resume or retry/);
  assert.match(says(['read'], 'none'), /the name of no repository/); assert.match(says(['work'], 'some'), /Its Peer gives work to this one and asks it questions, for these repositories/); assert.match(says(['work'], 'none'), /can give no work here/); assert.match(says(['talk'], 'none'), /can ask for nothing/); assert.doesNotMatch(says(['control'], 'none'), /can retry/); assert.match(says(['control'], 'some'), /can retry a task of these/);
  assert.deepEqual([['all'], ['acme/shop', 'acme/api'], []].map(reposLine), ['every repository', 'acme/shop, acme/api', 'no repository']);
});
test('what a summary does not say is not shown: no figure that is not known, no empty reason', () => {
  const few = instance('cabin', { may: ['talk'], loop: 'working' }); assert.ok(!knowsState(few)); assert.equal(restLine(few), 'Its link does not show what it does.'); assert.equal(stateOf(few).text, 'Working');
  assert.ok(knowsState(instance('desk', { self: true, may: [] }))); assert.equal(restLine(instance('a', { loop: 'paused', paused: true })), 'Nothing new starts until it is resumed.'); assert.deepEqual([figuresOf(few), figuresOf(instance('a'))].map((f) => f.map(([, word]) => word)), [['wait for you', 'to come'], ['wait for you', 'stopped', 'to come']]);
  const place = { name: 'cabin', project: 'handbook' }; assert.deepEqual([placeHint(place, few, me()), placeHint(place, undefined, me()), placeHint(place, instance('cabin', { loop: 'paused', may: ['talk'] }), me()), placeHint({ name: 'desk', project: 'shop' }, null, me()), placeHint({ name: 'cabin' }, undefined, me())], ['As "handbook"', 'As "handbook"', 'As "handbook", paused', 'This instance', '']);
  assert.deepEqual([whyLine({ instance: 'tower', why: 'tower' }), whyLine({ instance: 'tower', why: 'it went to tower' }), whyLine({ instance: 'tower' }), whyLine({ instance: 'tower', why: 'you chose it' })], ['', '', '', 'You chose it.']);
});
test('whoever is led elsewhere than they asked reads where they are in the address', () => {
  const talker = me({ as: { person: 'leo' }, may: ['talk'] }); const said = (hash, m) => hashFor(routeOf(hash, m));
  assert.deepEqual([said('#/admin', talker), said('#/fleet/tower', talker), said('#/admin', me()), said('#/sessions/new', me()), said('#/fleet/tower', me()), said('#/sessions/desk/shop/r7', talker), said('#/x', me({ may: [] }))], ['#/sessions', '#/sessions', '#/admin', '#/sessions/new', '#/fleet/tower', '#/sessions/desk/shop/r7', '#/']);
  for (const hash of [hashOf('sessions', 'my desk', 'a/b', 'r1'), hashOf('fleet')]) assert.equal(said(hash, me()), hash, 'an address that is right stays as it is');
});
test('too many wrong codes: the box says what to do and asks for nothing more', async () => {
  const kept = new Map(); const was = { ...Object.fromEntries(['sessionStorage', 'document', 'location'].map((k) => [k, globalThis[k]])) };
  Object.assign(globalThis, { sessionStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }, document: { addEventListener: () => {}, hidden: true }, location: { host: '127.0.0.1:1', hash: '' } });
  const real = globalThis.fetch;
  try {
    const { change, codesFrom, GIVEN_UP, S, take } = await import('../templates/dashboard/store.js'); const { createHmac } = await import('node:crypto'); const key = 'k'.repeat(32); take(key); S.me = me({ from: 'tunnel', code: true });
    let sent = 0; globalThis.fetch = async (path) => { const u = new URL(path, 'http://127.0.0.1:1'); if (u.pathname === '/who') return Response.json({ proof: createHmac('sha256', key).update(`peer dashboard ${JSON.stringify([u.searchParams.get('at'), u.searchParams.get('n')])}`).digest('hex') }); sent += 1; return Response.json({ error: 'twenty wrong codes today: run "peer dashboard" on the machine' }, { status: 429 }); };
    const asked = []; codesFrom(async (q) => { asked.push(q); return q.closed ? null : '000000'; });
    assert.equal(await change('pause', '/instances/desk/pause', { what: 'Pause desk' }), GIVEN_UP); assert.equal(sent, 1); assert.equal(asked.length, 2); assert.deepEqual([asked[1].closed, asked[1].error], [true, 'twenty wrong codes today: run "peer dashboard" on the machine']);
  } finally { globalThis.fetch = real; Object.assign(globalThis, was); }
});
test('a press that takes the button away puts the keyboard on what comes next', () => {
  const talk = read('/talk.js'); assert.match(read('/pieces.js'), /land\(from, \[\.\.\.next, '#content h1'\]\)/); assert.match(talk, /press\.run\('accept'[^\n]*\['#standing'\]\)/); assert.match(talk, /press\.run\('send'[^\n]*\['#answer'\]\)/); assert.match(talk, /id: 'standing', tabindex: -1/);
});
test('the button that confirms a long form stays in sight while the form scrolls', () => {
  assert.match(read('/parts.css'), /\.row\.stays \{ position: sticky;/); assert.match(read('/places.css'), /\n\.send-row \{[^}]*position: sticky/, 'at any width'); assert.match(read('/admin.js'), /class: 'row end stays'/);
});
test('a session that Peer has to read waits while the loop of its instance is off or paused, and the state says for what', () => {
  const s = session('r1', { instance: 'tower', status: 'thinking', turn: 'peer' }); const with_ = (more) => [instance('desk', { self: true, loop: 'working' }), instance('tower', more)];
  const says = (more) => { const { tone, icon, text } = standing(s, with_(more)); return [tone, icon, text]; }; const reads = ['think', 'dots', 'Peer reads and thinks'];
  assert.deepEqual(says({ loop: 'off' }), ['calm', 'clock', 'Waits for the loop']); assert.deepEqual(says({ loop: 'paused', paused: 'a new disk' }), ['calm', 'clock', 'Waits while paused']); assert.deepEqual(says({ loop: 'paused', may: ['talk'] }), ['calm', 'clock', 'Waits while paused'], 'a link without "read" still says the word of the loop');
  assert.equal(waitLine(s, with_({ loop: 'off' })), 'tower’s loop is off: Peer reads this once "peer start" runs there.'); assert.equal(waitLine(s, with_({ loop: 'paused' })), 'tower is paused: Peer reads this once somebody resumes it.');
  for (const more of [{ loop: 'working' }, { loop: 'idle' }, { loop: null }, { loop: 'off', link: { state: 'late', seen: 1, ms: null, error: null, may: [] } }]) { assert.deepEqual(says(more), reads, JSON.stringify(more)); assert.equal(waitLine(s, with_(more)), null); }
  for (const none of [undefined, null, []]) { assert.deepEqual(standing(s, none).text, reads[2], 'what is not known is not said'); assert.equal(waitLine(s, none), null); }
  assert.equal(standing({ ...s, status: 'asks' }, with_({ loop: 'off' })).text, 'Asks you', 'only what Peer has to read waits for it'); assert.equal(waitLine({ ...s, status: 'asks' }, with_({ loop: 'off' })), null);
  const now = (project) => with_({ loop: 'paused', now: [{ project }] }); assert.equal(standing(s, now('shop')).text, reads[2], 'the task that ends before the pause still answers its project between two steps'); assert.equal(standing(s, now('api')).text, 'Waits while paused');
});
test('no title and no news says that Peer thinks about a session that waits for the loop', () => {
  const all = [session('r1', { instance: 'tower', status: 'thinking', turn: 'peer' }), session('r2', { status: 'thinking', turn: 'peer' }), session('r3')]; const fleet = [instance('desk', { self: true, link: null, loop: 'working' }), instance('tower', { loop: 'off' })];
  assert.deepEqual(groups(all, fleet).map((g) => [g.title, g.sessions.map((s) => s.id)]), [['Your turn', ['r3']], ['Peer is thinking', ['r2']], ['Waiting for the loop', ['r1']]]); assert.deepEqual(groups(all).map((g) => g.title), ['Your turn', 'Peer is thinking']);
  const before = { sessions: [session('r1', { instance: 'tower' })] }; const after = { sessions: [all[0]] }; assert.equal(news(before, after, fleet), 'Title r1: Waits for the loop'); assert.equal(news(after, after, fleet), '');
});
test('every place that shows where a session stands gives the instances it knows, and nothing moves while it waits', () => {
  for (const name of ['/sessions.js', '/talk.js', '/palette.js']) { const calls = read(name).match(/standing\([^)]*\)?/g).filter((c) => !c.startsWith('standing()')); assert.ok(calls.length > 0, name); for (const c of calls) assert.match(c, /^standing\(s, /, name); }
  assert.match(read('/sessions.js'), /groups\(shown, /); assert.match(read('/talk.js'), /waits \? h\('p', \{ class: 'mark-line'[^\n]*: h\('p', \{ class: 'thinking'/);
});
test('words brought to the composer keep their repository and their machine until the list is read', () => { const at = read('/compose.js'); assert.match(at, /export const prefill/); for (const of of ['repos', 'places', 'kinds', 'parts']) assert.match(at, new RegExp(`if \\(read && !${of}\\.(some|includes)`), of); });
test('"Nothing known yet" is only under the name of an instance that never answered', () => {
  const lost = (seen, state = 'unreachable') => instance('loft', { os: null, version: null, machine: null, loop: null, link: { state, seen, ms: null, error: 'x', may: [] } });
  assert.equal(underName(lost(null)), 'Nothing known yet'); assert.equal(underName(lost(11)), '', 'it says below when it was seen'); assert.equal(underName({ ...lost(11), os: 'linux' }), 'Linux'); assert.equal(underName(lost(null, 'none')), 'Named in "fleet"'); assert.match(read('/fleet.js'), /underName\(s\)/);
});
