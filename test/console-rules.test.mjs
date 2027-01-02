// The console's rules, alone: who may do what, what a link shows, whose turn it is, and where a session goes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asked, asksCode, both, byOf, effortProblem, hasHole, isTheirs, leaving, notNow, nowhere, openedBy, placeFor, received, refusal, reposOf, sessionOf, silent, summaryOf, turnOf, unlinked, unsteered, viewFor, withAhead } from '../src/interfaces/console/console-rules.mjs';
import { fits } from '../src/interfaces/console/console-shapes.mjs';

const owner = { kind: 'owner', from: 'here', person: null, hub: null, may: ['read', 'talk', 'control', 'admin'], projects: null };
const person = (...may) => ({ kind: 'person', from: 'tunnel', person: 'ana', hub: null, may, projects: null });
const link = (may, projects = ['acme/shop'], who = null) => ({ kind: 'link', from: 'link', person: who, hub: 'desk', may, projects });
const code = (...a) => refusal(...a)?.code ?? null;

test('an address is known by its words and its method, and nothing is approved by one', () => {
  assert.deepEqual(asked('GET', ['state.json']), { what: 'state' });
  assert.deepEqual(asked('POST', ['requests', 'shop']), { what: 'open', project: 'shop' }); assert.deepEqual(asked('GET', ['requests', 'shop']), { what: 'list', project: 'shop' });
  assert.deepEqual(asked('POST', ['requests', 'shop', 'r1', 'messages']), { what: 'answer', project: 'shop', id: 'r1' }); assert.deepEqual(asked('POST', ['retry', 'shop', '7']), { what: 'retry', project: 'shop', number: '7' });
  assert.deepEqual([asked('GET', ['pause']), asked('POST', ['state.json']), asked('GET', ['requests', 'shop', 'r1', 'accept'])], [{ method: 'POST' }, { method: 'GET' }, { method: 'POST' }]);
  for (const parts of [[], ['requests', 'shop', 'r1', 'approve'], ['requests', 'shop', 'r1', 'accept', 'x'], ['links.json'], ['constructor'], ['retry', 'shop'], ['pause', 'x'], ['requests', '']]) assert.equal(asked('POST', parts), null, parts.join('/'));
});
test('each right gives what the plan says, and no more', () => {
  const all = ['state', 'doctor', 'summary', 'sessions', 'repos', 'conversation', 'open', 'answer', 'accept', 'cancel', 'pause', 'resume', 'retry', 'back', 'hold', 'tell', 'forget', 'mind', 'memory', 'models', 'team', 'journal'];
  const may = (caller, more) => all.filter((w) => refusal(caller, w, more) === null);
  assert.deepEqual(may(owner), all);
  assert.deepEqual(may(person('talk')), ['sessions', 'repos', 'conversation', 'open', 'answer', 'accept', 'cancel', 'mind']); assert.equal(code(person('talk'), 'mind', { theirs: false }), 403);
  assert.deepEqual(may(person('read')), ['state', 'doctor', 'summary', 'sessions', 'repos', 'conversation', 'mind', 'memory', 'models', 'team']);
  assert.deepEqual(may(person('control')), ['pause', 'resume', 'retry', 'back', 'hold', 'tell', 'forget']); assert.deepEqual(may(person('admin')), ['journal']); assert.deepEqual(may(person('approve')), []);
  assert.deepEqual(may(link(['read'])), ['state', 'doctor', 'summary', 'repos', 'mind', 'memory', 'models', 'team']); assert.deepEqual(may(link(['talk'])), ['summary', 'sessions', 'repos', 'conversation', 'open', 'answer', 'accept', 'cancel', 'mind']);
  assert.ok(!may(link(['read', 'talk', 'control', 'admin'])).includes('journal'));
  assert.deepEqual(may(owner, { write: false }), ['state', 'doctor', 'summary', 'sessions', 'repos', 'conversation', 'mind', 'memory', 'models', 'team', 'journal'], 'dashboard.write off: nothing changes');
  assert.match(refusal(person('read'), 'open').words, /remote\.people\.ana\.may/);
});
test('a merge without a safeguard is accepted only by who may change work under way; an effort is one of five words, whatever is made', () => {
  const free = { body: 'x\n\nMerge: without ci, tests' }; const no = { body: 'x\n\nMerge: no\nEffort: max' };
  assert.deepEqual([owner, person('read', 'control'), person('talk'), link(['talk'])].map((c) => unsteered('accept', c, free)?.code ?? null), [null, null, 403, 403]); assert.match(unsteered('accept', person('talk'), free).words, /without one of its safeguards.*\(control\)/);
  assert.equal(unsteered('accept', person('talk'), no), null, 'to hold back takes nothing'); assert.equal(unsteered('cancel', person('talk'), free), null); assert.equal(unsteered('accept', person('talk'), null), null);
  const whole = { body: 'x\n\nEffort: sama' }; assert.match(unsteered('accept', person('talk'), whole).words, /has Peer merge by itself \(effort "sama"\).*\(control\)/); assert.equal(unsteered('accept', person('talk'), { body: 'x\n\nEffort: sama\nMerge: no' }), null, 'it merges nothing then');
  assert.deepEqual([effortProblem(undefined), effortProblem('max'), effortProblem('sama'), effortProblem('huge')?.code, effortProblem(['max'])?.code], [null, null, null, 400, 400]);
});
test('somebody else\'s session is read with "read", and goes on with nobody but who opened it or the owner', () => {
  const others = { theirs: false };
  assert.deepEqual([code(person('talk'), 'conversation', others), code(person('read'), 'conversation', others), code(person('read', 'talk'), 'answer', others), code(person('read', 'talk'), 'accept', others), code(owner, 'accept')], [403, null, 403, 403, null]);
  assert.deepEqual([byOf(owner), byOf(person()), byOf(link([], null, 'ana')), byOf(link([]))], [{ owner: true, hub: null }, { person: 'ana', hub: null }, { person: 'ana', hub: 'desk' }, { owner: true, hub: 'desk' }]);
  assert.ok(isTheirs(person(), { person: 'ana', hub: null })); assert.ok(isTheirs(link([], null, 'ana'), { person: 'ana', hub: 'desk' })); assert.ok(!isTheirs(link([], null, 'ana'), { person: 'ana', hub: null })); assert.ok(isTheirs(owner, null));
  for (const by of [null, { owner: true, hub: null }, { person: 'bob', hub: null }, { person: 'ana', hub: 'desk' }]) assert.ok(!isTheirs(person(), by), JSON.stringify(by));
  // Written before `null` said "here": the instance's own name of now is read as it; a link's never is.
  assert.deepEqual([openedBy({ by: { person: 'ana', hub: 'desk' } }, 'desk'), openedBy({ by: { person: 'ana', hub: 'desk' }, link: true }, 'desk'), openedBy({ by: { person: 'ana', hub: 'desk' } }, 'tower'), openedBy({}, 'desk')], [{ person: 'ana', hub: null }, { person: 'ana', hub: 'desk' }, { person: 'ana', hub: 'desk' }, null]);
});
test('a link reaches only the repositories it names', () => {
  assert.equal(code(link(['talk']), 'open', { repo: 'ACME/shop' }), null); assert.equal(code(link(['talk']), 'open', { repo: 'acme/other' }), 403); assert.equal(code(link(['talk'], []), 'conversation', { repo: 'acme/shop' }), 403);
  assert.equal(code(link(['talk'], null), 'open', { repo: 'acme/other' }), null, 'null: all of them'); assert.deepEqual([code(link(['control'], null), 'pause'), code(link(['control']), 'pause'), code(link(['control']), 'resume'), code(link(['control']), 'retry', { repo: 'acme/shop' })], [null, 403, 403, null], 'a pause is about the whole machine'); assert.deepEqual(both(['read', 'talk', 'admin'], ['control', 'talk']), ['talk']);
});
test('a code is asked to start or stop work, not to ask or answer; of the owner, only through a tunnel', () => {
  const all = ['open', 'answer', 'accept', 'cancel', 'pause', 'resume', 'retry'];
  assert.deepEqual(all.filter((w) => asksCode(person('talk'), w)), all.slice(2)); assert.deepEqual(all.filter((w) => asksCode(owner, w)), []);
  assert.deepEqual(all.filter((w) => asksCode({ ...owner, from: 'tunnel' }, w)), all); assert.deepEqual(all.filter((w) => asksCode(link(['talk']), w)), [], 'the hub has asked for it'); assert.equal(asksCode({ ...owner, from: 'tunnel' }, 'state'), false);
});
test('a change that a conversation cannot take is known before it is made', () => {
  const at = (status, more = {}) => ({ status, kind: 'software', proposal: { revision: 2 }, task: null, ...more }); const why = (...a) => notNow(...a)?.words ?? null;
  assert.deepEqual([why('accept', 'r1', at('proposed'), { revision: 2 }), why('accept', 'r1', at('accepted'), { revision: 2 }), why('cancel', 'r1', at('accepted')), why('cancel', 'r1', at('accepted', { kind: 'film' })), why('answer', 'r1', at('failed'))], [null, null, null, null, null]);
  const under = { task: { stage: 'goal' }, goal: { over: false } }; assert.equal(why('cancel', 'r1', at('accepted', under)), null, 'what is left of a goal can be given up'); assert.match(why('cancel', 'r1', at('accepted', { ...under, goal: { over: true } })), /has started/);
  assert.match(why('accept', 'r1', at('proposed'), { revision: 1 }), /read proposal 2 first/); assert.match(why('accept', 'r1', at('asks', { proposal: null }), { revision: 1 }), /it is asks/); assert.match(why('accept', 'r1', at('proposed'), { revision: 2, issue: 7 }), /peer go r1/); assert.equal(notNow('accept', 'r1', at('proposed'), {}).code, 400);
  assert.match(why('cancel', 'r1', at('accepted', { task: { stage: 'code' } })), /has started/); assert.match(why('answer', 'r1', at('cancelled')), /is cancelled/);
});
test('whose turn a session is', () => {
  const turn = (status, more = {}, w) => turnOf({ status, kind: 'software', task: null, production: null, ...more }, w); const film = (production) => turn('accepted', { kind: 'film', production });
  assert.deepEqual(['thinking', 'asks', 'proposed', 'failed', 'cancelled', 'accepted'].map((s) => turn(s)), ['peer', 'yours', 'yours', 'yours', 'over', 'work']);
  const at = (stage, more, w) => turn('accepted', { task: { stage, ...more } }, w);
  assert.deepEqual([at('code'), at('code', { stopped: 'no' }), at('open'), at('open', {}, { later: true }), at('closed')], ['work', 'yours', 'yours', 'work', 'over']);
  assert.deepEqual([film({ step: 'studio' }), film({ step: 'studio', stopped: 'x' }), film({ step: 'finished' }), film({ step: 'approved' })], ['work', 'yours', 'yours', 'over']);
  const sent = (task, w) => turn('accepted', { kind: 'film', production: { step: 'approved' }, deliver: { to: 'media/a.mp4' }, task }, w); assert.deepEqual([sent(null), sent({ stage: 'merge' }), sent({ stage: 'open' }), sent({ stage: 'closed' })], ['work', 'work', 'yours', 'over'], 'on its way to the repository');
});
const told = (id, status, more = {}) => ({ id, project: 'shop', kind: 'software', status, proposal: null, by: null, task: null, production: null, events: [{ type: 'opened', at: `2026-01-0${id.slice(1)}T00:00:00Z` }, { type: 'said', text: `do ${id}` }], ...more });
const session = (id, status, more) => sessionOf(told(id, status, more), { instance: 'desk', repo: 'acme/shop', stages: ['ready', 'code', 'pr'] });
test('a session fits its shape, hides a secret and an address that is not of the web, and counts who goes before it', () => {
  const s = session('r1', 'accepted', { proposal: { title: `key ghp_${'a1'.repeat(20)}` }, by: { person: 'ana', hub: 'desk' }, task: { stage: 'code', url: 'javascript:alert(1)', stopped: 'no\nmore' } });
  assert.deepEqual(fits('session', s), []); assert.deepEqual([s.title, s.task.url, s.task.stopped, s.at], ['(hidden: it looks like a secret)', null, 'no', Date.parse('2026-01-01')]);
  assert.deepEqual(fits('session', session('r2', 'accepted', { kind: 'film', production: { step: 'studio', folder: '/x' } })), []);
  const stopped = (more) => session('r6', 'accepted', { task: { stage: 'test', stopped: 'it asks you: which one?', ...more } }); assert.deepEqual([stopped({ asks: true }).task.asks, stopped({}).task.asks], [true, false]); assert.deepEqual(fits('session', stopped({})), []);
  const all = withAhead([s, session('r2', 'accepted'), session('r3', 'accepted'), session('r4', 'asks'), session('r5', 'cancelled')]);
  assert.deepEqual(all.map((x) => x.ahead), [0, 0, 1, 2, 0], 'r1 has started: it holds nobody');
  // The pieces of a goal wait for each other, and behind what was asked for in one piece, however late.
  const pieces = [session('r2', 'accepted'), session('r3', 'accepted', { piece: { of: 'r1', state: 'waits', waits: ['r8', 'r9'] } })]; const late = session('r4', 'accepted');
  assert.deepEqual(withAhead([...pieces, late], (x) => pieces.includes(x)).map((x) => x.ahead), [1, 2, 0]);
});
const view = (more = {}) => ({
  at: 5, engine: 'running', loop: 'running', paused: false, machine: { tier: 48, memory: 64, sandbox: 'bwrap' }, held: [], now: [], waiting: [], journal: [], projects: [{ name: 'shop', repo: 'acme/shop', tasks: [] }, { name: 'bank', repo: 'acme/bank', tasks: [{ stopped: 'x' }] }], ...more,
});
const NOW = { project: 'bank', number: 7, name: '#7', title: 'Vault', stage: 'code', stages: ['code'], stageSince: 1, doing: 'x', last: 'y' };
const summary = (name, more = {}, seen = {}) => ({
  ...summaryOf({ name, view: view(seen), sessions: [], projects: [{ name: 'shop', repo: 'acme/shop', enabled: true, parts: ['web'] }], os: 'linux', version: '0.1.0', write: true, may: ['talk'], self: false, link: { state: 'ok', seen: 1, ms: 2, error: null, may: ['talk'] } }), ...more,
});
test('the summary of an instance fits its shape, whatever its loop does and when it does not answer', () => {
  const states = [[{}, 'idle'], [{ now: [NOW] }, 'working'], [{ paused: 'lunch', now: [NOW] }, 'paused'], [{ loop: 'off', paused: true }, 'off'], [{ machine: undefined }, 'idle']];
  for (const [seen, loop] of states) { const s = summary('tower', {}, seen); assert.deepEqual(fits('summary', s), []); assert.equal(s.loop, loop); }
  const s = summaryOf({ name: 'desk', view: view({ waiting: [{ quiet: true }, { quiet: false }] }), sessions: [session('r1', 'asks'), session('r2', 'thinking'), session('r3', 'accepted'), session('r4', 'cancelled')], projects: [], os: 'linux', version: '1', write: false, may: [] });
  assert.deepEqual([s.sessions, s.waiting, s.stopped, s.self, s.link], [{ yours: 1, thinking: 1, accepted: 1 }, 1, 1, true, null]);
  assert.deepEqual(fits('summary', silent({ name: 'tower', link: { state: 'late', seen: null, ms: null, error: 'x', may: [] } })), []);
  const fleet = { name: 'desk', machines: { desk: { role: 'writer' }, tower: { role: 'writer', os: 'linux' }, big: { role: 'model' } } }; const away = unlinked({ fleet }, ['tower']);
  assert.deepEqual(away.map((x) => [x.name, x.link.state, x.role, x.os]), [['big', 'none', 'model', null]]); assert.deepEqual(fits('[summary]', away), []); assert.deepEqual(unlinked({}, []), []);
});
test('a link sees its projects, and that the machine is busy, not with what', () => {
  const whole = view({ now: [NOW], waiting: [{ project: 'bank', text: 'a' }, { project: 'shop', text: 'b' }, { text: 'network down' }, { text: 'the server of bank is down' }], held: [{ text: 'bank server down', remedy: 'x', since: 1 }], journal: [{ project: 'bank' }, { project: 'shop' }] });
  const seen = viewFor(whole, ['ACME/shop']); assert.doesNotMatch(JSON.stringify(seen), /bank|Vault/); assert.deepEqual([seen.now.length, seen.waiting.length, seen.held.length, seen.journal.length, seen.projects.length], [1, 2, 1, 1, 1]);
  assert.deepEqual(fits('now', summaryOf({ name: 'x', view: seen, sessions: [], projects: [], os: 'x', version: 'x', write: true, may: [] }).now[0]), []); assert.equal(viewFor(whole, null), whole);
});
test('what leaves holds no folder and no secret, and what comes in shows its hidden characters', () => {
  const out = leaving({ production: { step: 'finished', folder: '/srv/peer/x', file: '/srv/peer/x/film.mp4' }, text: 'see /srv/peer/projects/a and /home/me/b.txt', key: `ghp_${'a1'.repeat(20)}`, url: 'https://github.com/a/b/pull/1', repo: `acme/${'a1'.repeat(20)}`, count: 3, none: null }, { places: ['/srv/peer'] });
  assert.doesNotMatch(JSON.stringify(out), /srv|home|ghp_/); assert.deepEqual([out.production, out.url, out.count, out.none, out.repo], [{ step: 'finished' }, 'https://github.com/a/b/pull/1', 3, null, `acme/${'a1'.repeat(20)}`]);
  assert.ok(hasHole({ title: 'x', body: 'read /home/me/x' })); assert.ok(!hasHole({ title: 'Export', body: '## Context\nsrc/a.mjs' }));
  assert.deepEqual(received({ text: 'a\u202eb', url: 'javascript:x', in: [{ url: 'https://x' }] }), { text: 'a\\u202eb', url: null, in: [{ url: 'https://x' }] });
});
const place = (name = 'tower', more = {}) => ({ repo: 'acme/shop', instances: [{ name, project: 'shop', parts: ['web'], kinds: ['software', 'music'], ...more }] });
test('the repositories of the fleet, under the name each instance gives them', () => {
  const all = reposOf([{ name: 'desk', repos: [place('x', { project: 'boutique' })] }, { name: 'tower', repos: [{ ...place(), repo: 'Acme/Shop' }, { ...place(), repo: 'acme/bank' }] }]);
  assert.deepEqual(fits('repos', { repos: all }), []); assert.deepEqual(all.map((r) => [r.repo, r.instances.map((i) => [i.name, i.project])]), [['acme/bank', [['tower', 'shop']]], ['acme/shop', [['desk', 'boutique'], ['tower', 'shop']]]]);
});
const at = (name, more, seen, where) => ({ summary: summary(name, more, seen), repos: [place(name, where)] });
const WANT = { repo: 'acme/shop' };
test('a session goes where the loop runs, then where nothing holds it, then where least waits, then here, then by name', () => {
  const busy = { sessions: { yours: 0, thinking: 1, accepted: 2 } }; const held = { held: [{ text: 'network down', remedy: 'wait', since: 1 }] };
  const chosen = (...all) => { const p = placeFor(all, WANT); assert.equal(placeFor(all.toReversed(), WANT).name, p.name, 'whatever the order'); return [p.name, p.why]; };
  assert.deepEqual(chosen(at('a', { loop: 'paused' }), at('b', { ...busy, ...held })), ['b', 'its loop runs, and that of a is paused; it waits for now: network down']);
  assert.deepEqual(chosen(at('a', held), at('b', busy)), ['b', 'nothing holds it back, and a waits: network down']);
  assert.deepEqual(chosen(at('a', busy), at('b', { waiting: 1 })), ['b', 'it has less waiting than a (1 against 3)']);
  assert.deepEqual(chosen(at('a'), at('b', { self: true, link: null })), ['b', 'it is the one you are on, and a is no freer']);
  assert.deepEqual(chosen(at('b'), at('a')), ['a', 'it is as free as b, and comes first by name']);
  assert.match(chosen(at('a', { loop: 'off' }), at('b', { loop: 'off' }))[1], /its loop is off: the work starts after "peer start"/);
  assert.deepEqual(placeFor([at('a')], WANT), { name: 'a', project: 'shop', why: 'it is the only instance' });
  assert.deepEqual(placeFor([at('a'), at('b', busy)], { ...WANT, only: 'b' }), { name: 'b', project: 'shop', why: 'you chose it' });
  assert.equal(placeFor([at('a', {}, {}, { parts: [] }), at('b', busy)], { ...WANT, part: 'web' }).name, 'b'); assert.equal(placeFor([at('a')], { ...WANT, kind: 'music' }).name, 'a');
});
test('when no instance can take it, what each one lacks is said', () => {
  const why = (i, want = {}) => placeFor([i], { ...WANT, ...want }).missing[0].why;
  assert.match(why(at('a', { may: ['read'] })), /"talk" is missing/); assert.match(why(at('a'), { repo: 'acme/none' }), /does not work on it/);
  assert.match(why({ summary: summary('a', { projects: [{ name: 'shop', repo: 'acme/shop', enabled: false, parts: [] }] }), repos: [] }), /has it disabled/);
  assert.match(why(at('a', { role: 'bench' })), /its role is bench/); assert.match(why(at('a', { write: false })), /dashboard\.write true/); assert.match(why(at('a'), { kind: 'film' }), /cannot make a film/); assert.match(why(at('a'), { part: 'api' }), /no part "api"/);
  for (const [state, words] of [['none', /not linked/], ['late', /in time/], ['unreachable', /reached/], ['refused', /refused/], ['unknown', /not Peer/], ['clock', /clock/]]) assert.match(why({ summary: silent({ name: 'a', link: { state } }), repos: [] }), words);
  const both2 = placeFor([at('a', { write: false, role: 'model' }), { summary: silent({ name: 'b', link: { state: 'late' } }), repos: [] }], WANT);
  assert.match(nowhere('acme/shop', both2.missing), /^no instance can take work for acme\/shop: a takes no task: its role is model and allows no change .*; b has not answered in time$/);
});
