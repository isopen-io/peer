// Peers that work for each other on this machine, for real: who gives, who makes, what is proven again, and everything that goes wrong on the way.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hands, until, world } from './team-hands.mjs';
import { git } from './team-peers.mjs';

// A leader and its neighbours, linked both ways, in a repository of their own.
const three = async ({ leader = {}, tower = {}, barn } = {}) => {
  const origin = world(); const names = ['tower', ...(barn ? ['barn'] : [])];
  const [laptop, ...others] = await Promise.all([hands('laptop', { origin, team: `{ give: [${names.join(', ')}], lease_hours: 1 }`, ...leader }), hands('tower', { origin, team: '{ take: linked }', ...tower }), ...(barn ? [hands('barn', { origin, team: '{ take: linked }', ...barn })] : [])]);
  for (const o of others) await laptop.ok('link', 'here', o.home); return { origin, laptop, tower: others[0], barn: others[1] };
};
const merged = (origin) => git(origin, 'log', '--first-parent', '--format=%s', 'main').split('\n').filter((l) => l.startsWith('Merge')); const filesOf = (origin) => git(origin, 'ls-tree', '-r', '--name-only', 'main').split('\n');

test('a goal of three pieces: one is made here while two neighbours make the others, and all three are merged here', async () => {
  const { laptop, tower, barn, origin } = await three({ barn: { plan: true } }); const goal = laptop.goal([{ letter: 'a' }, { letter: 'b' }, { letter: 'c' }]);
  await until(() => laptop.task(goal).stage === 'closed', [laptop, tower, barn], { most: 12 });
  // Each one made one piece, and none was made twice.
  for (const it of [laptop, tower, barn]) assert.equal(it.seen('code').length, 1, it.name); assert.deepEqual((await laptop.do('desk.allGiven')).map((g) => [g.state, g.number]), [['accepted', 1], ['accepted', 1]]);
  for (const f of ['a', 'b', 'c'].flatMap((l) => [`src/${l}/index.mjs`, `test/${l}/${l}.test.mjs`])) assert.ok(filesOf(origin).includes(f), f); assert.equal(merged(origin).length, 3);
  // What a neighbour made came in as commits of this Peer, its tests first, and every judge of this machine has read it.
  const log = git(origin, 'log', '--format=%an %s', 'main'); assert.doesNotMatch(log, /^(tower|barn) /m); const given = ['r3', 'r4'].map((n) => [n, laptop.journal(n)]); assert.match(log, /laptop test\(code\): failing tests for r3/);
  for (const [n] of given) assert.deepEqual(laptop.journal(n, 'step-done').map((f) => [f.step, f.by]), [['ready', 'given'], ['code', 'next'], ['hidden', 'next'], ['review', 'next'], ['merge', 'next'], ['pr', 'next']], n);
  const pull = laptop.pulls().find((p) => p.title === 'Make b'); assert.match(pull.body, /Made by `?barn`?, another Peer, under contract `o-[0-9a-f]{16}`, award 1/); assert.match(pull.body, /- failing test before the code: proven/); assert.doesNotMatch(pull.body, /NOT PROVEN HERE/); assert.equal(laptop.seen('plan').length, 0);
  // The other side opened nothing on the remote, and has one commit to show.
  assert.deepEqual(git(origin, 'for-each-ref', '--format=%(refname:short)', 'refs/heads').split('\n').filter((b) => !/^(main|peer\/r[234]-)/.test(b)), []); assert.equal(tower.task('r1').stage, 'closed'); assert.equal(tower.pulls().length, 0);
});

// A piece made here and one at the neighbour's, which the test delivers itself: whatever somebody hostile would send.
const TEST = (l, says = `assert.equal(m.${l}?.(), '${l}')`) => `import assert from 'node:assert/strict';\nimport { test } from 'node:test';\nconst m = await import('../../src/${l}/index.mjs').catch(() => ({}));\ntest('says ${l}', () => { ${says}; });\n`;
const CODE = (l, more = '') => `export const ${l} = () => '${l}';${more}\n`; const PROVEN = { words: 'All of it is there.', proven: [{ what: 'failing test before the code', result: 'proven' }] };
const two = async (options) => { const all = await three(options); const goal = all.laptop.goal([{ letter: 'a' }, { letter: 'b' }]); const r = await all.laptop.turn(); assert.equal(all.laptop.task('r3').given?.to, 'tower', r.text); return { ...all, goal }; };
const last = async (it) => (await it.do('desk.allTaken')).at(-1);

test('a neighbour that lies about its tests is refused, hears why once, and then the piece is made here', async () => {
  const { laptop, tower, goal, origin } = await two(); const t = await last(tower);
  const lie = async (w) => tower.do('answer.deliver', w.id, { commit: tower.craft(t.offer.commit, { 'src/b/index.mjs': CODE('b'), 'test/b/b.test.mjs': TEST('b', 'assert.ok(true)') }), ...PROVEN });
  await lie(t); const r = await laptop.turn(); assert.match(r.text, /r3: what tower delivered is refused: Its tests pass without its code/); assert.equal(laptop.task('r3').given.came, undefined);
  await laptop.turn(); const again = await last(tower); assert.equal(again.number, 2); assert.equal(again.request, t.request, 'it goes on in the request that made it'); assert.equal(again.refused.tests, true); assert.match(again.refused.words, /they prove nothing, whatever was said of them/);
  await lie(again); await until(() => laptop.task(goal).stage === 'closed', [laptop], { most: 12 });
  assert.equal(laptop.journal('r3', 'refused').length, 2); assert.equal(laptop.journal('r3', 'adopted').length, 0); assert.match(laptop.journal('r3', 'taken-back')[0].why, /pass without its code/);
  assert.equal(laptop.seen('code').length, 2); assert.match(laptop.seen('test').at(-1), /tower had this work, and it is made here: Its tests pass without its code/); assert.match(git(origin, 'show', 'main:test/b/b.test.mjs'), /assert\.equal\(m\.b/);
});

test('a file outside its zones has the whole delivery refused; what it then delivers right is taken, and what nobody proved waits for a person', async () => {
  const { laptop, tower, origin } = await two(); const t = await last(tower); const before = git(origin, 'show', 'main:src/price.mjs');
  // Its own Peer would refuse to deliver that: this one writes on its desk by hand.
  const wide = tower.craft(t.offer.commit, { 'src/b/index.mjs': CODE('b'), 'test/b/b.test.mjs': TEST('b'), 'src/price.mjs': 'export const price = 0;\n' }); await tower.do('raw', t.id, wide);
  const r = await laptop.turn(); assert.match(r.text, /r3: what tower delivered is refused, and goes back to it once: .*src\/price\.mjs/); const again = await last(tower); assert.equal(again.number, 2); assert.match(again.refused.words, /src\/price\.mjs/);
  await tower.do('answer.deliver', again.id, { commit: tower.craft(t.offer.commit, { 'src/b/index.mjs': CODE('b'), 'test/b/b.test.mjs': TEST('b') }), ...PROVEN, not_proven: ['the words in German: nobody has read them'] });
  await until(() => laptop.task('r3').stage === 'open', [laptop], { most: 4 }); await laptop.turn(); await laptop.turn(); const pull = laptop.pulls().find((p) => p.title === 'Make b');
  assert.equal(pull.state, 'open'); assert.match(pull.body, /NOT PROVEN HERE, said by `?tower`?: .*the words in German: nobody has read them/); assert.match(pull.body, /Peer does not merge it by itself: .*nothing has shown it again here/); assert.equal(git(origin, 'show', 'main:src/price.mjs'), before); assert.equal(laptop.seen('code').length, 1);
});

test('a judge of this machine refuses it: the reason goes back once, and the version that comes is judged again', async () => {
  const { laptop, tower, goal, origin } = await two(); const REVIEW = "const { readFileSync, existsSync } = await import('node:fs'); const f = 'src/' + letter + '/index.mjs'; out('VERDICT: ' + JSON.stringify(letter === 'b' && existsSync(f) && !readFileSync(f, 'utf8').includes('corrected') ? { accepted: false, findings: [{ severity: 'major', where: f, text: 'it does not say that it was corrected' }] } : { accepted: true, findings: [] }));";
  laptop.plays({ review: REVIEW }); await until(() => laptop.task(goal).stage === 'closed', [tower, laptop], { most: 12 });
  assert.equal(laptop.journal('r3', 'refused').length, 1); assert.equal(laptop.journal('r3', 'adopted').length, 2); assert.equal(laptop.seen('fix').length, 0, 'nobody corrected it here'); assert.match(tower.seen('fix')[0], /laptop gave this work, and refuses what was delivered[\s\S]*it does not say that it was corrected/);
  assert.match(git(origin, 'show', 'main:src/b/index.mjs'), /corrected/); assert.equal(merged(origin).length, 2); assert.equal((await laptop.do('desk.allGiven'))[0].state, 'accepted'); assert.equal(tower.task('r1').stage, 'closed');
});

test('a neighbour stopped in the middle: its piece is taken back after the lease, and what it delivers late changes nothing', async () => {
  const { laptop, tower, goal, origin } = await two(); const cut = await tower.turn(() => tower.journal('r1', 'step-done').some((f) => f.step === 'test')); assert.ok(cut.dead); await tower.stop();
  await laptop.turn(); assert.equal(laptop.task('r3').given.to, 'tower', 'silence is not news'); const late = 61 * 60_000; await laptop.skew(late); tower.skewed = late;
  await laptop.turn(); assert.match(laptop.journal('r3', 'taken-back')[0].why, /no news for 1 h/);
  // It comes back to life, ends its work, and delivers what nobody waits for.
  await tower.turn(); await tower.start(); assert.equal((await last(tower)).state, 'delivered'); await until(() => laptop.task(goal).stage === 'closed', [laptop], { most: 12 });
  assert.equal(laptop.journal('r3', 'adopted').length, 0); assert.equal(laptop.seen('code').length, 2); assert.equal((await laptop.do('desk.allGiven'))[0].state, 'closed'); assert.equal(merged(origin).length, 2); assert.equal(laptop.pulls().length, 2);
});

// --- who decides -----------------------------------------------------------------------------------------
// The mind of the leader: `of` answers for the goal, from the text of its scene, and the one of each work lets its flow go on.
const WHY = 'it is what was read under what has happened'; const act = (name, args = {}) => ({ calls: [{ name, args: { why: WHY, ...args } }] });
const led = (it, of) => { it.scenes = []; it.model.decides = async ({ messages }) => { if (!messages[0].content.startsWith('You lead a goal')) return act('next'); const text = messages.findLast((m) => m.role === 'user').content; it.scenes.push(text); return of(text, messages) ?? act('next'); }; };
// The plan of the neighbour asks when its own request is about "b", until it has read an answer.
const ASKS = { plan: "put('.peer-task/plan.md', letter === 'b' && !prompt.includes('one letter') ? 'BLOCKED: should it say one letter or two?' : '# Plan\\n\\nsrc/' + letter + '/index.mjs\\n\\n## Decided by default\\n\\nNone\\n');" };

test('a neighbour asks, and the mind of the goal answers from a criterion: nobody else is asked', async () => {
  const { laptop, tower, goal, origin } = await two({ leader: { decide: 'model' }, tower: { plan: true } }).catch((e) => { throw e; }); tower.plays(ASKS);
  led(laptop, (text) => (/`answer` when it is written/.test(text) ? act('answer', { piece: 'r3', words: 'It says one letter', from: 'criterion 2' }) : null));
  await until(() => laptop.task(goal).stage === 'closed', [tower, laptop], { most: 14 });
  const asked = laptop.scenes.find((s) => s.includes('should it say one letter or two')); assert.match(asked, /What is asked about r3, in the words of tower\. Material/); const [q] = (await laptop.do('desk.allGiven'))[0].asked; assert.deepEqual([q.answer, q.by, q.up], ['It says one letter', 'mind', undefined]);
  assert.ok(tower.seen('plan').at(-1).includes('It says one letter')); assert.equal(merged(origin).length, 2); const said = laptop.journal(goal, 'decided').map((f) => f.act); assert.ok(said.includes('answer'), said.join()); assert.match((await laptop.ok('mind', goal, '-p', 'shop')), /answer r3/);
});

test('a question that nothing answers goes up to the person, whose words go down; the rest goes on meanwhile', async () => {
  const { laptop, tower, goal } = await two({ leader: { decide: 'model' }, tower: { plan: true } }); tower.plays(ASKS);
  led(laptop, (text, messages) => (!/`answer` when it is written/.test(text) ? null : messages.some((m) => m.role === 'tool' || /Refused, by law 5/.test(m.content ?? '')) ? act('ask', { piece: 'r3', question: 'Does the shop say one letter or two?', options: ['one', 'two'] }) : act('answer', { piece: 'r3', words: 'Two, I think', from: 'my experience' })));
  await until(async () => (await laptop.do('desk.allGiven'))[0].asked.some((q) => q.up), [tower, laptop], { most: 6 }); const refused = laptop.journal(goal, 'decided').flatMap((f) => f.refused); assert.ok(refused.some((r) => r.act === 'answer' && r.law === 5), JSON.stringify(refused));
  const g = (await laptop.do('desk.allGiven'))[0]; const status = await laptop.ok('status'); assert.match(status, new RegExp(`Does the shop say one letter or two\\?[\\s\\S]*peer team answer ${g.id} 1`)); assert.match(await laptop.ok('team'), /should it say one letter or two/);
  // Asked once: the other piece is made and merged meanwhile, and nobody decides about that question any more.
  await until(() => laptop.task('r2').stage === 'closed', [laptop], { most: 6 }); assert.equal(laptop.journal(goal, 'decided').filter((f) => f.act === 'ask').length, 1); assert.equal(laptop.task('r3').given.to, 'tower');
  await laptop.ok('team', 'answer', g.id, 'one letter'); await until(() => laptop.task(goal).stage === 'closed', [tower, laptop], { most: 10 }); assert.ok(tower.seen('plan').at(-1).includes('one letter'));
});

test('the mind gives both pieces, and sets aside one that is badly cut: the next look cuts it again, with its reason', async () => {
  const { laptop, tower, barn, origin } = await three({ leader: { decide: 'model' }, barn: {} }); const goal = laptop.goal([{ letter: 'a' }, { letter: 'b' }, { letter: 'c', needs: [1] }]);
  // Of three pieces, one waits for another: the mind gives the two that are due, and finds the third badly cut.
  const LOOK = "const { existsSync } = await import('node:fs'); const c = existsSync('src/d/index.mjs'); put('.peer-task/goal.json', JSON.stringify({ criteria: [1, 2, 3].map((criterion) => (criterion < 3 || c ? { criterion, reached: true, where: ['src/price.mjs'] } : { criterion, reached: false, missing: 'nothing says it' })), course: { state: 'forward', why: 'one is missing' } })); if (!c) put('.peer-task/piece-01.md', '# Make d, the letter that the counter prints for its customers\\n\\nKind: new\\nServes: 3\\nZones: src/d/**, test/d/**\\n\\n## Context\\n\\nsrc/price.mjs has a price.\\n\\n## Done when\\n\\n- [ ] d() gives \"d\"\\n');";
  laptop.plays({ goal: LOOK });
  led(laptop, (text) => (/r4, "Make c": waits/.test(text) ? act('cut_again', { piece: 'r4', why: 'It should not wait for the first one: cut it so that it stands alone' }) : /r2, "Make a": waits/.test(text) ? act('give', { piece: 'r2', to: 'tower' }) : /r3, "Make b": waits/.test(text) ? act('give', { piece: 'r3', to: 'barn' }) : null));
  await until(() => laptop.task(goal).stage === 'closed', [laptop, tower, barn], { most: 16 });
  const decided = laptop.journal(goal, 'decided'); assert.deepEqual(decided.slice(0, 3).map((f) => [f.act, f.piece, f.who]), [['cut_again', 'r4', null], ['give', 'r2', 'tower'], ['give', 'r3', 'barn']]); assert.equal(laptop.seen('code').length + tower.seen('code').length + barn.seen('code').length, 3, 'nothing is made twice');
  assert.match(laptop.task('r4').failed, /badly cut, says the mind of its goal: It should not wait/); assert.ok(laptop.seen('goal')[0].includes('It should not wait for the first one')); assert.equal(laptop.task('r5').stage, 'closed'); assert.ok(filesOf(origin).includes('src/d/index.mjs')); assert.equal(merged(origin).length, 3);
});

test('the mind of a goal asks the person, hears the answer, stops, and goes on with their words', async () => {
  const { laptop, goal, tower } = await two({ leader: { decide: 'model' } }); await tower.stop(); let round = 0;
  led(laptop, (text) => {
    if (/What was said, by the person[\s\S]*Yes, go on/.test(text)) return act('next'); if (/"Which price\?|You asked: Which price/.test(text)) { round += 1; return round === 1 ? act('take_back', { piece: 'r3' }) : act('stop', { why: 'the price of the shop is nowhere, and nobody has it' }); } return act('ask', { question: 'Which price does the shop say?', options: ['3', '5'] });
  });
  laptop.skew(61 * 60_000); await until(() => laptop.task(goal).question, [laptop], { most: 6 }); assert.match(await laptop.ok('status'), /Which price does the shop say\?\s+1\. 3\s+2\. 5\s+peer tell r1/); assert.equal(laptop.task(goal).stopped, undefined, 'the rest goes on');
  await laptop.ok('tell', goal, 'Five', '-p', 'shop'); await until(() => laptop.task(goal).stopped, [laptop], { most: 4 }); assert.match(laptop.task(goal).stopped.reason, /cannot be reached, says the mind/); assert.equal(laptop.task(goal).question, undefined);
  await laptop.ok('tell', goal, 'Yes, go on', '-p', 'shop'); await until(() => laptop.task(goal).stage === 'closed', [laptop], { most: 12 }); assert.match(await laptop.ok('mind', goal, '-p', 'shop'), /IT ASKED YOU: Which price[\s\S]*you said: Five[\s\S]*stop/);
});

// --- by hand, and how far -----------------------------------------------------------------------------------
test('peer give: a piece, then one step of a work under way, and everything that it refuses to give', async () => {
  const { laptop, tower } = await three({ leader: { team: '{ give: [tower], lease_hours: 1 }' } }); const goal = laptop.goal([{ letter: 'a', zones: null }, { letter: 'b', needs: [1] }]); await laptop.turn(() => laptop.journal('r2', 'step-done').some((f) => f.step === 'test')); const say = async (...args) => { const r = await laptop.peer(['give', ...args, '-p', 'shop']); return `${r.code} ${r.text}`; };
  assert.match(await say(goal, 'tower'), /is a goal: give one of its pieces/); assert.match(await say('r3', 'tower'), /r3 waits for r2/); assert.match(await say('r2', 'tower'), /say which files it may change: peer give r2 tower --zones/); assert.match(await say('r2', 'moon', '--zones', 'src/a/**'), /no neighbour is called "moon"/); assert.match(await say('r2', 'tower', '--zones', '../other'), /is not a path of the project/); assert.match(await say('r2'), /usage: peer give/);
  assert.match(await say('r2', 'tower', 'Keep to one letter', '--zones', 'src/a/**'), /0 .*r2, "code", is offered to tower within a minute/); const before = laptop.task('r2'); assert.equal(before.given, undefined, 'the loop alone writes it');
  await laptop.turn(); const { given } = laptop.task('r2'); assert.deepEqual([given.to, given.step, given.zones], ['tower', 'code', ['src/a/**']]); const t = await last(tower); assert.match(t.offer.goal, /^Keep to one letter/); assert.match(t.offer.goal, /## Its plan|The work that it is a part of/); assert.ok(t.offer.criteria.some((c) => /test\/a\/a\.test\.mjs pass, as they are: they fail today/.test(c)), t.offer.criteria.join());
  // Its tests are there already, and fail: the neighbour has nothing but the code to write.
  await tower.do('answer.deliver', t.id, { commit: tower.craft(t.offer.commit, { 'src/a/index.mjs': CODE('a', ' // from tower') }), words: 'The code.', proven: [] }); await until(() => laptop.task('r2').stage === 'closed', [laptop], { most: 8 });
  assert.ok(!laptop.seen('code').some((p) => /Make ([a-z])/.exec(p)[1] === 'a')); assert.deepEqual(laptop.journal('r2', 'adopted').map((f) => [f.by, f.red]), [['tower', 'proven']]); assert.match(git(laptop.clone, 'show', 'origin/main:src/a/index.mjs'), /from tower/); const [pull] = laptop.pulls(); assert.match(pull.body, /Made by `?tower`?/); assert.match(await say('r2', 'tower'), /nothing of it is left to be made/);
});

test('what was given may be given once more where the depth allows it, and never goes back to who gave it', async () => {
  const both = { take: 'linked', depth: 2 }; const team = (give) => JSON.stringify({ ...both, give }); const { laptop, tower, barn, origin } = await three({ leader: { team: team(['tower']) }, tower: { team: team(['laptop', 'barn']) }, barn: { team: team(['tower', 'laptop']) } });
  for (const [a, b] of [[tower, laptop], [tower, barn], [barn, tower], [barn, laptop]]) await a.ok('link', 'here', b.home); const goal = laptop.goal([{ letter: 'a' }, { letter: 'b' }]); await laptop.turn(); const t = await last(tower); assert.equal(t.offer.depth, 1); const give = async (it, n, to) => it.ok('give', n, to, '--zones', 'src/b/**,test/b/**', '-p', 'shop');
  // Nobody who stands above it is even asked, and the work stays where it is.
  await give(tower, t.request, 'laptop'); const cut = () => tower.task(t.request).branch; await tower.turn(cut); assert.match(tower.log, /comes back from laptop: it does not take it: laptop: it gave this work, or the one above it/);
  await tower.turn(() => tower.journal(t.request, 'step-done').some((f) => f.step === 'test')); await give(tower, t.request, 'barn'); await tower.turn(); const u = await last(barn); assert.deepEqual(u.offer.tests, ['test/b/b.test.mjs']); assert.equal(u.offer.depth, 0); assert.equal(u.offer.above.length, 2, 'it says who is above');
  // Its tests came with it, and fail there too: it has none to write.
  await give(barn, u.request, 'tower'); await barn.turn(() => barn.journal(u.request, 'taken-back').length > 0); assert.match(barn.journal(u.request, 'taken-back')[0].why, /tower gave this work, and it goes no further/);
  await until(() => laptop.task(goal).stage === 'closed', [barn, tower, laptop], { most: 16 }); assert.equal(merged(origin).length, 2); assert.deepEqual([barn, tower, laptop].map((it) => it.seen('test').length), [0, 1, 1]); assert.equal(barn.seen('code').length, 1); assert.equal(tower.seen('code').length, 0); assert.match(git(origin, 'log', '--format=%an', 'main'), /^laptop/m); assert.doesNotMatch(git(origin, 'log', '--format=%an', 'main'), /tower|barn/);
});

// The mind of one work: what it answers at each of its decisions, from what it reads.
const leads = (it, of) => { it.scenes = []; it.model.decides = async ({ messages }) => { const text = messages.findLast((m) => m.role === 'user').content; it.scenes.push(text); return of(text, messages) ?? act('next'); }; };
const PART = 'Write src/a/index.mjs: a() gives "a", as its test asks.';

const give = (l) => act('give', { to: 'tower', part: `Write src/${l}/index.mjs: ${l}() gives "${l}", as its test asks.`, zones: [`src/${l}/**`] }); const atCode = (text) => text.includes('The flow foresees: "code"');

test('the mind of one work has a neighbour write its code; what nobody takes comes back with its reason, and is made here', async () => {
  const { laptop, tower, origin } = await three({ leader: { decide: 'model' } }); const one = laptop.request('a'); leads(laptop, (text) => (atCode(text) && !/comes back/.test(text) ? give(/Make ([a-z])/.exec(text)[1]) : null));
  await laptop.turn(); assert.deepEqual([laptop.task(one).given.to, laptop.task(one).given.step], ['tower', 'code']); assert.equal((await laptop.turn()).code, 13, 'it has nothing else to do, and waits for news'); await until(() => laptop.task(one).stage === 'closed', [tower, laptop], { most: 8 });
  const t = await last(tower); assert.match(t.offer.goal, /^Write src\/a\/index\.mjs/); assert.deepEqual(t.offer.tests, ['test/a/a.test.mjs']); assert.deepEqual([laptop.seen('code').length, tower.seen('test').length, tower.seen('code').length], [0, 0, 1]); assert.match(laptop.scenes.find((s) => s.includes('The flow foresees: "hidden"')), /give \("code"\): .* → "code" was done/);
  assert.match(laptop.pulls()[0].body, /Made by `?tower`?, another Peer, under contract/); assert.equal(merged(origin).length, 1); assert.deepEqual(laptop.journal(one, 'decided').map((f) => f.act), ['give', 'next', 'next', 'next', 'next']);
  // It closes its door while the mind decides: the step comes back, and the mind reads why before it decides again.
  const second = laptop.request('b'); leads(laptop, async (text) => { if (!atCode(text) || /comes back/.test(text)) return act('next'); await tower.ok('config', 'set', 'team.take', 'never'); return give('b'); }); await until(() => laptop.task(second).stage === 'closed', [laptop], { most: 8 });
  assert.equal(laptop.seen('code').length, 1); assert.match(laptop.journal(second, 'taken-back')[0].why, /it does not take it: tower: /); assert.match(laptop.scenes.find((s) => s.includes('comes back')), /tower[\s\S]*The step "code" comes back: it does not take it: /);
});

test('peer hold takes a piece back from its neighbour, peer retry has it made here', async () => {
  const { laptop, tower, goal, origin } = await two(); await laptop.ok('hold', 'r3', 'It', 'changes', '-p', 'shop'); assert.match(await laptop.ok('status'), /r3/); await laptop.turn(); assert.ok(laptop.task('r3').stopped, laptop.log); assert.equal(laptop.task('r3').given, undefined); assert.match(laptop.journal('r3', 'taken-back')[0].why, /its owner stopped it/);
  const t = await last(tower); assert.ok(!['working', 'given'].includes(t.state), t.state); await tower.turn(); assert.equal(tower.seen('code').length, 0, 'the neighbour has nothing left to do'); await laptop.ok('retry', 'r3', '-p', 'shop'); await until(() => laptop.task(goal).stage === 'closed', [laptop, tower], { most: 10 }); assert.equal(merged(origin).length, 2);
});
