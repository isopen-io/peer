// The page of the console: the files that are served, and what it works out before it draws anything.

import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { FILES, HEADERS, pageFile } from '../src/console-page.mjs';
import { APP } from '../src/host.mjs';
import { addressOf, answers, answerText, blocksOf, choices, counted, fleetLine, groups, hashOf, inOrder, isMine, mayGoOn, mayRead, needsCode, news, placesFor, rank, routeOf, sieve, spent, standing, stateOf, track, upTo, when } from '../templates/dashboard/words.js';

const read = (name) => pageFile(name).bytes.toString('utf8');
const me = (more = {}) => ({ instance: { name: 'desk', version: '1', os: 'linux' }, as: { owner: true }, from: 'here', may: ['read', 'talk', 'control', 'admin'], write: true, code: false, links: 2, ...more });
const session = (id, more = {}) => ({ instance: 'desk', project: 'shop', repo: 'acme/shop', id, kind: 'software', status: 'asks', title: `Title ${id}`, by: { person: 'ana', hub: 'desk' }, at: 1, turn: 'yours', task: null, issue: null, production: null, ahead: 0, count: 2, ...more });
const instance = (name, more = {}) => ({ name, self: false, link: { state: 'ok', seen: 1, ms: 9, error: null, may: [] }, loop: 'idle', paused: false, now: [], held: [], waiting: 0, stopped: 0, sessions: { yours: 0, thinking: 0, accepted: 0 }, projects: [], may: ['read'], ...more });

test('every file of the folder is served, every file that is asked for exists, and nothing else is', () => {
  const served = Object.values(FILES).map(([f]) => f).sort(); assert.deepEqual(served, readdirSync(join(APP, 'templates/dashboard')).sort());
  for (const name of Object.keys(FILES)) assert.ok(pageFile(name).bytes.length > 0, name);
  const wanted = [...read('/').matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1]); for (const js of served.filter((f) => f.endsWith('.js'))) wanted.push(...[...read(`/${js}`).matchAll(/from '\.\/([^']+)'/g)].map((m) => `/${m[1]}`));
  assert.ok(wanted.length > 20); for (const w of wanted) assert.ok(Object.hasOwn(FILES, w), w);
  for (const no of ['/constructor', '/../package.json', '/words', '/README.md']) assert.equal(pageFile(no), null);
});
test('nothing comes from elsewhere, no script or style is inside the page, and no HTML is made from text', () => {
  const page = read('/');
  assert.doesNotMatch(page, /<style|\sstyle=|\son[a-z]+=|<script(?![^>]*\ssrc=)|<script[^>]*>[^<]/i);
  for (const name of Object.keys(FILES)) {
    const text = read(name).replaceAll('xmlns="http://www.w3.org/2000/svg"', '');
    assert.doesNotMatch(text, /https?:\/\/(?!127\.0\.0\.1)|@import|url\(|innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|import\(/, name);
    if (name.endsWith('.js')) assert.doesNotMatch(text, /['"]style['"]|\bstyle:/, `${name}: a style given as an attribute is refused by the policy`);
    if (name.endsWith('.js')) assert.ok(text.split('\n').length < 400, name);
  }
  const policy = HEADERS['content-security-policy']; for (const rule of ["default-src 'none'", "script-src 'self'", "style-src 'self'", "connect-src 'self'", "img-src 'self'", "form-action 'none'", "frame-ancestors 'none'", "trusted-types 'none'"]) assert.ok(policy.includes(rule), rule);
  assert.doesNotMatch(policy, /unsafe|data:|\*|http/);
});
test('each caller sees the places of their rights, and an address they do not have leads to their first', () => {
  const ids = (m) => placesFor(m).map((p) => p.id); const talker = me({ as: { person: 'leo' }, may: ['talk'] });
  assert.deepEqual(ids(me()), ['sessions', 'fleet', 'admin']); assert.deepEqual(ids(me({ links: 0 })), ['sessions', 'instance', 'admin'], 'alone, there is no fleet');
  assert.deepEqual(ids(talker), ['sessions']); assert.deepEqual(ids(me({ may: ['read'] })), ['sessions', 'fleet']); assert.deepEqual(ids(me({ may: [] })), []);
  assert.deepEqual(routeOf('', me()), { place: 'fleet' }); assert.deepEqual(routeOf('', me({ links: 0 })), { place: 'instance', instance: 'desk' }); assert.deepEqual(routeOf('#/admin', talker), { place: 'sessions' }); assert.deepEqual(routeOf('#/fleet/tower', talker), { place: 'sessions' });
  assert.deepEqual(routeOf(hashOf('sessions', 'my desk', 'a/b', 'r1'), me()), { place: 'sessions', instance: 'my desk', project: 'a/b', id: 'r1' }); assert.deepEqual(routeOf('#/sessions/new', me()), { place: 'sessions', compose: true });
  assert.deepEqual(routeOf('#/%E0%A4%A', me()), { place: 'fleet' }); assert.deepEqual(routeOf('#/x', me({ may: [] })), { place: 'none' });
});
test('a code is asked for what starts or ends work; the machine’s key through a tunnel asks for each change', () => {
  const person = me({ as: { person: 'ana' }, code: true }); const owner = me({ code: true });
  assert.deepEqual(['open', 'answer', 'accept', 'cancel', 'pause', 'retry', 'admin'].filter((a) => needsCode(person, a)), ['accept', 'cancel', 'pause', 'retry', 'admin']);
  assert.ok(needsCode(owner, 'answer')); assert.ok(!needsCode(me(), 'accept'));
});
test('sessions are grouped by whose turn it is, the last opened first, and found by words or by person', () => {
  const all = [session('r1', { turn: 'over' }), session('r2', { at: 5 }), session('r3', { at: '2026-01-01T00:00:00Z' }), session('r4', { turn: 'peer', by: null, repo: 'acme/api' })];
  assert.deepEqual(groups(all).map((g) => [g.turn, g.sessions.map((s) => s.id)]), [['yours', ['r3', 'r2']], ['peer', ['r4']], ['over', ['r1']]]);
  assert.deepEqual(sieve(all, { text: 'API title', as: { owner: true } }).map((s) => s.id), ['r4']); assert.deepEqual(sieve(all, { whose: 'mine', as: { owner: true } }).map((s) => s.id), ['r4'], 'what was opened in a terminal is the owner’s'); assert.ok(isMine(all[0], { person: 'ana' }));
  assert.ok(mayGoOn(all[0], me({ as: { person: 'ana' } }))); assert.ok(!mayGoOn(session('r9', { by: { person: 'ana', hub: 'atlas' } }), me({ as: { person: 'ana' } })), 'another hub’s ana is somebody else'); assert.ok(mayGoOn(all[3], me())); assert.ok(!mayGoOn(all[3], me({ write: false })));
});
test('a session says where it stands, with an icon and a word', () => {
  const at = (more) => standing(session('r1', { status: 'accepted', ...more })).text;
  assert.deepEqual([standing(session('r1')).text, at({ ahead: 2 }), at({}), at({ task: { stage: 'code', stages: [], url: null, stopped: null } }), at({ task: { stage: 'code', stages: [], url: null, stopped: 'no' } }), at({ task: { stage: 'open', stages: [], url: 'https://x', stopped: null } }), at({ production: { step: 'finished', stopped: null } })],
    ['Asks you', 'After 2 others', 'Starts next', 'At the code', 'Stopped', 'Pull request open', 'Ready to approve']);
  assert.deepEqual(track({ stage: 'b', stages: ['a', 'b', 'c'] }).map((s) => s.state), ['done', 'now', 'next']); assert.ok(track({ stage: 'open', stages: ['a', 'b'] }).every((s) => s.state === 'done')); assert.ok(track({ stage: 'elsewhere', stages: ['a'] }).every((s) => s.state === 'next'));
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
  assert.match(read('/instance.js'), /Its state is not shown here/); assert.match(read('/store.js'), /mayRead\(/);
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
  assert.match(read('/app.js'), /if \(open !== inside\) \{ inside = open; if \(open\) routeChanged\(\); else closeTalk\(\); \}/);
});
