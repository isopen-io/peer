// The mind of a goal at work with real neighbours: what it gives, takes back and answers, and what goes up to the person.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, ASKS, filesOf, led, merged, three, two, until } from './team-hands.mjs';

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

test('a neighbour falls silent, and the mind gives its piece to another one, which makes it', async () => {
  const { laptop, tower, barn, origin } = await three({ leader: { decide: 'model' }, barn: {} }); const goal = laptop.goal([{ letter: 'a' }, { letter: 'b' }]);
  led(laptop, (text) => (/r3, "Make b": waits/.test(text) ? act('give', { piece: 'r3', to: /tower has r3 no more: .*no news/.test(text) ? 'barn' : 'tower' }) : null)); await laptop.turn(); assert.equal(laptop.task('r3').given.to, 'tower'); await tower.stop();
  await laptop.skew(61 * 60_000); await barn.skew(61 * 60_000); await until(() => laptop.task(goal).stage === 'closed', [laptop, barn], { most: 10 });
  assert.deepEqual(laptop.journal('r3', 'given').map((f) => [f.to, f.number]), [['tower', 1], ['barn', 1]]); assert.match(laptop.journal('r3', 'taken-back')[0].why, /no news/); assert.equal(laptop.task('r3').adopted.by, 'barn'); assert.equal(laptop.journal('r2', 'given').length, 0, 'the one that this machine begins is not offered'); assert.equal(barn.seen('code').length, 1); assert.equal(merged(origin).length, 2); assert.match(await laptop.ok('team'), /tower had it: no news/);
});
