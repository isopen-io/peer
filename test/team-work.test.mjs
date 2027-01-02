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
