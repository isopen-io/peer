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
