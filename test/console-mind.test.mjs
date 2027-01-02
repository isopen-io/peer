// What the page reads of the agent that decides: its choices, its memory, the models behind them and the neighbours. Who sees what of it, here and through a link.
import { agents, host, origin, put } from './scene.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { test } from 'node:test';

const { refuse } = await import('../src/interfaces/api.mjs');
const { consoleWith } = await import('../src/interfaces/console/console.mjs');
const { momentsOf, withoutMachines } = await import('../src/interfaces/console/console-mind.mjs');
const { teamWith } = await import('../src/interfaces/console/console-team.mjs');
const { fits } = await import('../src/interfaces/console/console-shapes.mjs');
const { HOME } = await import('../src/config.mjs');
const { noteGiven } = await import('../src/team/desk.mjs');

const ALL = ['read', 'talk', 'control', 'admin']; const CODE = '123456'; const MODEL = 'vendor/large-model'; const KEY = 'an-invented-key-of-a-provider';
const OWNER = { kind: 'owner', from: 'here', may: ALL }; const person = (name, ...may) => ({ kind: 'person', from: 'tunnel', person: name, may }); const link = (may, more = {}) => ({ kind: 'link', from: 'link', hub: 'desk', may, projects: null, ...more });
const ground = { settings: () => ({ write: true }), look: async () => ({ projects: [] }), gone: () => false, clock: Date.now };
// Each address as its server hears it, without a server: → { code, body }.
const asked = (route) => async (caller, method, path, body, code) => {
  const request = Object.assign(Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []), { method, headers: { 'content-type': 'application/json' } });
  const who = { person: null, hub: null, projects: null, ...caller, code: (right) => (code !== CODE ? refuse(401, 'a code') : caller.may.includes(right) ? caller.person : refuse(403, 'no')) };
  try { const [status, answer] = await route(request, new URL(path, 'http://x'), who, ground) ?? [404, { error: 'no such address' }]; return { code: status, body: answer }; } catch (e) { return { code: e.code ?? 409, body: { error: e.message } }; }
};
const mates = [{ name: 'tower', circle: 'here', may: ['work', 'consult'], give: true, projects: ['me/demo'] }, { name: 'van', circle: 'fleet', may: ['work', 'consult'], give: false, projects: ['all'] }, { name: 'atlas', circle: 'outside', may: ['consult'], give: false, projects: [] }];
const cards = { tower: async () => ({ team: { id: 'ab', take: 'linked', paused: false, ahead: 2, os: 'linux', memory_gb: 64, models: [{ name: MODEL, where: 'elsewhere' }] } }), van: () => new Promise(() => {}), atlas: async () => { throw new Error('it is switched off'); } };
const team = teamWith({ mates: async () => mates, card: (name) => cards[name](), name: async () => 'desk', patience: 20 });
const here = asked(consoleWith({ self: () => 'desk', followed: () => [], team }));
// The same instance behind a hub: a link names the person who asks, and nothing of what they may there.
let given = ['read', 'talk', 'control'];
const hub = asked(consoleWith({ self: () => 'hub', team, patience: 1000, followed: () => [{ name: 'desk', me: 'hub', address: 'http://desk', may: given, projects: null, since: 1, fingerprint: 'f' }], ask: async (name, { method = 'GET', path, body, person: who = null }) => { const a = await here(link(given, { hub: 'hub', person: who }), method, path, body); return { state: 'ok', status: a.code, body: JSON.parse(JSON.stringify(a.body)), ms: 1 }; } }));

const at = (s) => `2027-01-02T10:00:${String(s).padStart(2, '0')}.000Z`; const line = (s, type, facts) => ({ at: at(s), type, facts });
const ENTRIES = [
  line(1, 'step-done', { step: 'test', to: 'code', by: 'next', seconds: 60 }),
  line(2, 'decided', { after: 'test', act: 'steps', why: 'The rate is read in two places.', to: 'rates', steps: ['rates', 'code'], refused: [{ act: 'next', why: 'a file was not read', law: 4 }], seen: ['read src/rates.mjs', 'try node --test (gave nothing)'], reflex: null, model: 'cloud', tokens: { in: 900, out: 40 }, seconds: 3 }),
  line(3, 'said', { by: 'mind', words: 'Which rate is the good one?', asks: true, options: ['The local one', 'The one of the shop'] }),
  line(4, 'said', { by: 'person', words: `The local one.\nghp_${'a'.repeat(36)}` }),
  line(5, 'decided', { after: 'rates', act: 'next', why: null, to: 'code', steps: null, refused: [], seen: [], reflex: 'the model does not answer', model: null, tokens: { in: 0, out: 0 }, seconds: 0 }),
  line(6, 'used', { step: 'code', agent: 'builder', model: 'cloud', role: 'hand', answers: 3, in: 10, out: 5, cached: 0, money: 0.01, currency: 'USD' }),
];
const CLOUD = `models: { cloud: { kind: text, provider: openrouter, model: ${MODEL}, price: { in: 3, out: 15 } } }\nuse: { mind: cloud }\ncurrency: USD`;
const scene = (decide = 'model') => {
  agents({}, { decide, extra: CLOUD }); host.useProject('demo');
  put(host.P.state, 'r1/task.json', JSON.stringify({ stage: 'code', branch: 'x', last: { step: 'rates' }, route: { why: 'x', steps: [{ step: 'test' }, { step: 'rates', does: 'make', what: 'Put the rate in one place, and read it there.' }, { step: 'code' }, { step: 'hidden' }, { step: 'review' }] } })); put(host.P.state, 'r1/journal.jsonl', ENTRIES.map((e) => JSON.stringify(e)).join('\n'));
  put(host.P.root, 'memory.jsonl', `${JSON.stringify({ n: 1, fact: 'The rate lives in src/rates.mjs.', from: 'src/rates.mjs', at: at(1) })}\n${JSON.stringify({ n: 2, fact: 'The world writes rates with a dot.', from: 'https://example.com', at: at(2), used: at(3), outside: true })}\n`);
  put(HOME, 'spend.json', JSON.stringify({ days: {}, works: { 'demo r1': { calls: 4, in: 1000, out: 50, money: 0.25, last: 5 }, 'other 7': { calls: 1, in: 1, out: 1, money: 1, last: 9 } } }));
};

test('what its mind decided, in the order in which it happened: what it saw, chose, was refused, and was told', () => {
  const [chose, asks, told, nobody, ...more] = momentsOf(ENTRIES); assert.deepEqual(more, []);
  assert.deepEqual([chose.after, chose.to, chose.act, chose.nobody, chose.seen, chose.refused, chose.used], ['test', 'rates', 'steps', false, ['read src/rates.mjs', 'try node --test (gave nothing)'], [{ act: 'next', why: 'a file was not read', law: 4 }], { model: 'cloud', in: 900, out: 40 }]);
  const question = [line(1, 'said', { by: 'mind', words: 'Which one?', asks: true, options: [] }), line(1, 'decided', { after: 'test', act: 'ask', why: 'Two are there.' })]; assert.deepEqual(momentsOf(question).map((m) => m.act ?? m.by), ['ask', 'mind'], 'a question is read after the decision that asks it');
  assert.deepEqual([asks.by, asks.asks, asks.options.length], ['mind', true, 2]); assert.equal(told.words, '(hidden: it looks like a secret)'); assert.deepEqual([nobody.nobody, nobody.why, nobody.used], [true, 'the model does not answer', null]);
});
test('the decisions of a work: all of it for who sees the machine, their own without its cost for who only talks, and nothing for the others', async () => {
  agents({}); origin('console-mind'); const { openRequest, note } = await import('../src/requests.mjs'); const { number } = openRequest('demo', 'one rate', undefined, { by: { person: 'leo', hub: null } }); assert.equal(number, 'r1'); scene(); note('demo', 'r1', { type: 'proposed', revision: 1, title: 'One rate', body: 'x', read: 1 }); const path = '/instances/desk/mind/demo/r1';
  const whole = (await here(OWNER, 'GET', path)).body; assert.deepEqual(fits('mind', whole), []); assert.deepEqual([whole.led, whole.sum, whole.cost.money, whole.deaf, whole.by], [true, { decisions: 2, nobody: 1, refused: 1, seconds: 3 }, 0.25, null, { person: 'leo', hub: null }]);
  const leo = await here(person('leo', 'talk'), 'GET', path); assert.deepEqual(fits('mind', leo.body), []); assert.deepEqual([leo.body.cost, leo.body.moments.map((m) => m.used ?? null)], [null, [null, null, null, null]]); assert.doesNotMatch(JSON.stringify(leo.body), /cloud|vendor/);
  assert.equal((await here(person('zoe', 'talk'), 'GET', path)).code, 403); assert.equal((await here(person('eve', 'control'), 'GET', path)).code, 403); assert.equal((await here(OWNER, 'GET', '/instances/desk/mind/demo/r9')).code, 404); assert.equal((await here(OWNER, 'POST', path, {})).code, 405);
  // Its way says who chose each leg, where the flow was going, and what the flow of the project foresaw.
  const way = (await here(OWNER, 'GET', '/instances/desk/graphs/demo/r1')).body; assert.deepEqual(fits('way', way), []); assert.deepEqual(way.trail.map((l) => [l.from, l.to, l.who, l.foreseen]), [['test', 'rates', 'mind', 'code'], ['rates', 'code', 'flow', null]]); assert.ok(way.graph.nodes.some((n) => n.name === 'rates')); assert.ok(!way.foreseen.includes('rates'));
  // A flow alone has nothing to tell it, and says so in one word.
  scene('flow'); const alone = (await here(OWNER, 'GET', path)).body; assert.deepEqual([alone.led, alone.deaf], [false, 'flow']);
});
test('who only asks is told that a step was given away, and not to which machine', () => {
  const given = { at: 1, after: 'plan', nobody: false, act: 'give', to: 'test', why: 'tower is free', steps: [], seen: ['read src/rates.mjs', 'consult tower about the rate'], refused: [{ act: 'give', why: 'van takes no work', law: null }, { act: 'next', why: 'a file was not read', law: 4 }], seconds: 2, used: { model: 'cloud', in: 9, out: 1 } };
  const seen = withoutMachines({ cost: {}, moments: [given, { ...given, act: 'next', why: 'it is small' }] }); assert.doesNotMatch(JSON.stringify(seen), /tower|van|cloud/); assert.deepEqual(seen.moments.map((m) => [m.act, m.to, m.why, m.seen]), [['give', 'test', '', ['read src/rates.mjs']], ['next', 'test', 'it is small', ['read src/rates.mjs']]]); assert.equal(seen.moments[0].refused[1].why, 'a file was not read');
});
test('a linked Peer that does not say yet whether a mind asks keeps its sessions in the list', async () => {
  const task = { stage: 'code', stages: ['code'], url: null, stopped: null, further: false }; const old = { instance: 'desk', project: 'demo', repo: 'me/demo', id: 'r1', kind: 'software', status: 'accepted', title: 'One rate', by: null, at: 1, turn: 'work', task, issue: null, production: null, ahead: 0, count: 2 };
  const beside = asked(consoleWith({ self: () => 'hub', team, patience: 1000, followed: () => [{ name: 'desk', me: 'hub', address: 'http://desk', may: ['read', 'talk'], projects: null, since: 1, fingerprint: 'f' }], ask: async () => ({ state: 'ok', status: 200, body: { at: 1, sessions: [old], missing: [] }, ms: 1 }) }));
  const { sessions } = (await beside(OWNER, 'GET', '/sessions.json')).body; assert.deepEqual(sessions.filter((s) => s.instance === 'desk').map((s) => [s.id, s.task.asks]), [['r1', false]]);
});
test('through a link the same: the hub gives who only talks their own, without its cost, whatever the other side sent', async () => {
  scene(); const path = '/instances/desk/mind/demo/r1'; const { openRequest, requests } = await import('../src/requests.mjs'); openRequest('demo', 'two rates', undefined, { by: { person: 'leo', hub: 'hub' } }); const { number } = requests('demo').at(-1); put(host.P.state, `${number}/task.json`, JSON.stringify({ stage: 'code', branch: 'x' })); put(host.P.state, `${number}/journal.jsonl`, ENTRIES.map((e) => JSON.stringify(e)).join('\n'));
  const mine = path.replace('r1', number); const seen = (await hub(OWNER, 'GET', path)).body; assert.deepEqual(fits('mind', seen), []); assert.equal(seen.cost.money, 0.25); const leo = (await hub(person('leo', 'talk'), 'GET', mine)).body; assert.deepEqual([fits('mind', leo), leo.cost], [[], null]);
  assert.equal((await hub(person('leo', 'talk'), 'GET', path)).code, 403, 'the one of the same name over there is somebody else'); given = ['talk']; assert.equal((await hub(OWNER, 'GET', path)).code, 403); assert.equal((await hub(person('leo', 'talk'), 'GET', mine)).code, 200); given = ['read', 'talk', 'control'];
  for (const [address, shape] of [['memory/demo', 'memory'], ['models.json', 'models'], ['team.json', 'team']]) { const a = await hub(OWNER, 'GET', `/instances/desk/${address}`); assert.deepEqual(fits(shape, a.body), [], address); assert.equal((await hub(person('leo', 'talk'), 'GET', `/instances/desk/${address}`)).code, 403); }
});
test('its memory is read, and a fact is forgotten by who steers the work, with a code, here and through a link', async () => {
  scene(); const at = '/instances/desk/memory/demo'; const { facts, led } = (await here(OWNER, 'GET', at)).body; assert.deepEqual([led, facts.map((f) => [f.n, f.outside, f.used === null])], [true, [[1, false, true], [2, true, false]]]);
  const forget = (who, n, code) => here(who, 'POST', `/instances/desk/forget/demo/${n}`, {}, code); const eve = person('eve', 'read', 'control'); assert.equal((await here(person('leo', 'talk'), 'GET', at)).code, 403); assert.equal((await forget(person('zoe', 'read'), 1, CODE)).code, 403); assert.equal((await forget(eve, 1)).code, 401); assert.equal((await forget(eve, 9, CODE)).code, 409, 'known before a code is asked');
  assert.equal((await forget(eve, 1, CODE)).code, 200); assert.deepEqual((await here(OWNER, 'GET', at)).body.facts.map((f) => f.n), [2]); assert.equal((await hub(OWNER, 'POST', '/instances/desk/forget/demo/2', {})).code, 200); assert.deepEqual((await here(OWNER, 'GET', at)).body.facts, []); assert.equal((await hub(OWNER, 'POST', '/instances/desk/forget/demo/2', {})).code, 409);
  const { lines } = (await here(OWNER, 'GET', '/journal.json')).body; assert.ok(lines.some((l) => l.who === 'eve' && l.what === 'forgot fact 1 in me/demo')); assert.doesNotMatch(JSON.stringify(lines), /lives in/, 'never the words');
});
test('which model plays each role, what leaves, whether its key is there and never the key, and what was spent', async () => {
  scene(); const look = async (who = OWNER) => (await here(who, 'GET', who === OWNER ? '/instances/desk/models.json' : '/own/models.json')).body; const m = await look(); assert.deepEqual(fits('models', m), []); const role = (r) => m.uses[0].roles.filter((x) => x.role === r).flatMap((x) => x.models);
  assert.deepEqual([role('mind'), role('ask')], [['cloud'], ['default']]); assert.ok(m.uses[0].roles.find((x) => x.role === 'judge').steps.includes('review')); const cloud = m.models.find((x) => x.name === 'cloud'); assert.deepEqual(cloud, { name: 'cloud', kind: 'text', model: MODEL, place: 'provider', at: 'openrouter', away: true, price: { in: 3, out: 15 } }); assert.equal(m.models.find((x) => x.name === 'default').away, false);
  assert.deepEqual(m.keys, [{ provider: 'openrouter', here: false, needed: true, used: true, where: 'missing', run: 'peer keys add openrouter' }]); assert.deepEqual(m.spent.works.map((w) => [w.project, w.number, w.money]), [['other', '7', 1], ['demo', 'r1', 0.25]]);
  const { keepKey } = await import('../src/models/keys.mjs'); keepKey('openrouter', KEY); const kept = await look(); assert.deepEqual([kept.keys[0].here, kept.keys[0].run], [true, null]); assert.ok(readFileSync(join(HOME, 'keys.json'), 'utf8').includes(KEY)); assert.ok(!JSON.stringify(kept).includes(KEY)); assert.ok(!JSON.stringify(kept).includes(HOME), 'nor where its file is');
  // A link that names its repositories learns who plays their roles, and nothing of the whole machine.
  const part = await look(link(['read'], { projects: ['me/demo'] })); assert.deepEqual([fits('models', part), part.whole, part.keys, part.spent, part.uses.length], [[], false, [], null, 1]); assert.deepEqual((await look(link(['read'], { projects: ['me/none'] }))).uses, []);
});
test('the neighbours: free or not, without waiting for the one that says nothing; what was given, and the question that waits', async () => {
  scene(); const id = `o-${'1'.repeat(16)}`; const offer = { id, title: 'The rates of the shop' }; noteGiven(id, { type: 'offered', offer, project: 'demo', serves: 'r1' }, { at: 1 }); noteGiven(id, { type: 'bid', from: 'tower', bid: { able: true } }, { at: 2 }); noteGiven(id, { type: 'awarded', to: 'tower', number: 1, task: 't' }, { at: 3 }); noteGiven(id, { type: 'asked', number: 1, question: 1, words: 'With or without tax?' }, { at: 4 });
  const began = Date.now(); const t = (await here(OWNER, 'GET', '/instances/desk/team.json')).body; assert.ok(Date.now() - began < 2000); assert.deepEqual(fits('team', t), []); assert.deepEqual(t.mates.map((m) => [m.name, m.state, m.ahead, m.trouble]), [['tower', 'busy', 2, null], ['van', 'asking', 0, null], ['atlas', 'away', 0, 'it is switched off']]); assert.deepEqual(t.mates[0].models, [{ name: MODEL, away: true }]);
  assert.deepEqual(t.given.map((g) => [g.id, g.name, g.to, g.state]), [[id, 'r1', 'tower', 'asks']]); assert.equal(t.given[0].asks[0].run, `peer team answer ${id} 1 "<your answer>"`); assert.deepEqual([t.take, t.taken, t.asked], [false, [], []]);
  const part = (await here(link(['read'], { projects: ['me/none'] }), 'GET', '/own/team.json')).body; assert.deepEqual([fits('team', part), part.mates, part.given], [[], [], []], 'a link learns nothing of the other machines'); assert.equal((await here(person('leo', 'talk'), 'GET', '/instances/desk/team.json')).code, 403); assert.ok(existsSync(join(HOME, 'team/given', `${id}.jsonl`)));
});
