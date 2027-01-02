// Work given by hand or by the mind of one work, how far it goes, and a leader or a neighbour that dies at each moment.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, ASKS, CODE, dying, last, leads, led, merged, three, two, until } from './team-hands.mjs';
import { git } from './team-peers.mjs';

const give = (l) => act('give', { to: 'tower', part: `Write src/${l}/index.mjs: ${l}() gives "${l}", as its test asks.`, zones: [`src/${l}/**`] }); const atCode = (text) => text.includes('The flow foresees: "code"');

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

test('the mind of one work has a neighbour write its code; what nobody takes comes back with its reason, and is made here', async () => {
  const { laptop, tower, origin } = await three({ leader: { decide: 'model' } }); const one = laptop.request('a'); leads(laptop, (text) => (atCode(text) && !/comes back/.test(text) ? give(/Make ([a-z])/.exec(text)[1]) : null));
  await laptop.turn(); assert.deepEqual([laptop.task(one).given.to, laptop.task(one).given.step], ['tower', 'code']); assert.equal((await laptop.turn()).code, 13, 'it has nothing else to do, and waits for news'); await until(() => laptop.task(one).stage === 'closed', [tower, laptop], { most: 8 });
  const t = await last(tower); assert.match(t.offer.goal, /^Write src\/a\/index\.mjs/); assert.deepEqual(t.offer.tests, ['test/a/a.test.mjs']); assert.deepEqual([laptop.seen('code').length, tower.seen('test').length, tower.seen('code').length], [0, 0, 1]); assert.match(laptop.scenes.find((s) => s.includes('The flow foresees: "hidden"')), /give \("code"\): .* → "code" was done/);
  assert.match(laptop.pulls()[0].body, /Made by `?tower`?, another Peer, under contract/); assert.equal(merged(origin).length, 1); assert.deepEqual(laptop.journal(one, 'decided').map((f) => f.act), ['give', 'next', 'next', 'next', 'next']);
  // It closes its door while the mind decides: the step comes back, and the mind reads why before it decides again.
  const second = laptop.request('b'); leads(laptop, async (text) => { if (!atCode(text) || /comes back/.test(text)) return act('next'); await tower.ok('config', 'set', 'team.take', 'never'); return give('b'); }); await until(() => laptop.task(second).stage === 'closed', [laptop], { most: 8 });
  assert.equal(laptop.seen('code').length, 1); assert.match(laptop.journal(second, 'taken-back')[0].why, /it does not take it: tower: /); assert.match(laptop.scenes.find((s) => s.includes('comes back')), /tower[\s\S]*The step "code" comes back: it does not take it: /);
});

test('the mind of one work asks a neighbour that is at its own loop, and reads its answer before it decides', async () => {
  const { laptop, tower } = await three({ leader: { decide: 'model' } }); const one = laptop.request('a'); const heard = [];
  leads(laptop, (text, messages) => { const last = messages.at(-1); if (last.role === 'tool') heard.push(last.content); return atCode(text) && last.role !== 'tool' ? { calls: [{ name: 'consult', args: { who: 'tower', question: 'Which file holds the price?' } }] } : null; });
  let over = false; const turn = laptop.turn().finally(() => { over = true; }); while (!over) { const r = await tower.turn(); assert.ok([0, 10, 11, 13].includes(r.code), r.text); } assert.equal((await turn).code, 0);
  assert.match(tower.seen('consult')[0], /Which file holds the price\?/); assert.match(heard[0], /src\/price\.mjs holds it/); assert.deepEqual(laptop.journal(one, 'decided')[0].seen.map((x) => x.split(' ')[0]), ['consult']); assert.equal(laptop.seen('code').length, 1);
});

test('peer hold takes a piece back from its neighbour, peer retry has it made here', async () => {
  const { laptop, tower, goal, origin } = await two(); await laptop.ok('hold', 'r3', 'It', 'changes', '-p', 'shop'); assert.match(await laptop.ok('status'), /r3/); await laptop.turn(); assert.ok(laptop.task('r3').stopped, laptop.log); assert.equal(laptop.task('r3').given, undefined); assert.match(laptop.journal('r3', 'taken-back')[0].why, /its owner stopped it/);
  const t = await last(tower); assert.ok(!['working', 'given'].includes(t.state), t.state); await tower.turn(); assert.equal(tower.seen('code').length, 0, 'the neighbour has nothing left to do'); await laptop.ok('retry', 'r3', '-p', 'shop'); await until(() => laptop.task(goal).stage === 'closed', [laptop, tower], { most: 10 }); assert.equal(merged(origin).length, 2);
});

test('the leader dies at each moment of what it gives and of what comes back: nothing is made twice, lost, or merged twice', async () => {
  const { laptop, tower, origin } = await three(); const goal = laptop.goal([{ letter: 'a' }, { letter: 'b' }]);
  await dying(laptop, [
    ['it writes its offer', 'team/given/.*"type":"offered"'], ['it writes the answer of its neighbour', 'team/given/.*"type":"bid"'], ['its task says to whom it goes', 'r3/task\\.json.*"to": "tower"'], ['the award is written', 'team/given/.*"type":"awarded"'],
    ['its journal says who has it', 'r3/journal.*"type":"given"'], ['its task says it too', 'r3/task\\.json.*"id": "o-'],
  ]);
  await laptop.turn(); assert.equal((await tower.do('desk.allTaken')).filter((t) => !['canceled', 'rejected', 'offered'].includes(t.state)).length, 1, 'one work, and no more, is there'); await tower.turn();
  await dying(laptop, [
    ['it writes what came', 'team/given/.*"type":"delivered"'], ['its journal says that it came', 'r3/journal.*"type":"delivered"'], ['its task says so', 'r3/task\\.json.*"came": true'], ['its journal says that it is adopted', 'r3/journal.*"type":"adopted"'], ['its task says so', 'r3/task\\.json.*"adopted"'], ['its pull request is open', 'r3/task\\.json.*"stage": "open"'],
  ]);
  await laptop.turn(); await dying(laptop, [['its desk says that it is accepted', 'team/given/.*"type":"judged"']]);
  await until(() => laptop.task(goal).stage === 'closed', [laptop, tower], { most: 8 });
  assert.deepEqual([laptop.seen('code').length, tower.seen('code').length, laptop.pulls().length, merged(origin).length], [1, 1, 2, 2]); assert.deepEqual((await laptop.do('desk.allGiven')).filter((g) => g.state === 'accepted').map((g) => [g.serves, g.number]), [['r3', 1]]); for (const type of ['given', 'delivered', 'adopted']) assert.equal(laptop.journal('r3', type).length, 1, type); assert.equal(laptop.journal('r3', 'taken-back').length, 0);
});

test('the leader dies while the mind of its goal decides, gives and answers: each decision is played once', async () => {
  const { laptop, tower, origin } = await three({ leader: { decide: 'model' }, tower: { plan: true } }); tower.plays(ASKS); const goal = laptop.goal([{ letter: 'a' }, { letter: 'b' }]);
  led(laptop, (text) => (/`answer` when it is written/.test(text) ? act('answer', { piece: 'r3', words: 'It says one letter', from: 'criterion 2' }) : /r3, "Make b": waits/.test(text) ? act('give', { piece: 'r3', to: 'tower' }) : null));
  const decided = (what) => [[`its decision to ${what} is written`, 'r1/task\\.json.*"undecided"'], ['its journal says it', `r1/journal.*"type":"decided".*"act":"${what}"`]]; const played = ['the decision is over', 'r1/task\\.json(?!.*"undecided").*"met"'];
  await dying(laptop, [...decided('give'), ['the award is written', 'team/given/.*"type":"awarded"'], played]); const asks = laptop.model.asked; await laptop.turn(); await until(async () => (await last(tower)).state === 'asks', [tower], { most: 3 }); assert.ok(asks >= 2, 'what was not written is asked again');
  await dying(laptop, [...decided('answer'), ['the other was told, and this is not written', 'team/given/.*"type":"answered"'], played]); await until(() => laptop.task(goal).stage === 'closed', [laptop, tower], { most: 10 });
  const all = laptop.journal(goal, 'decided').filter((f) => f.act !== 'next' && !f.reflex); assert.deepEqual(all.map((f) => [f.act, f.piece]), [['give', 'r3'], ['answer', 'r3']]); const t = await last(tower); assert.deepEqual([t.number, t.asked.map((q) => q.answer)], [1, ['It says one letter']]); assert.equal(merged(origin).length, 2); assert.equal(tower.seen('code').length, 1);
});

test('the neighbour dies at each moment of what it takes, makes and delivers: one work, one delivery, and its tests are written once', async () => {
  const { laptop, tower, origin } = await two();
  await dying(tower, [
    ['its work has a branch', 'r1/task\\.json.*"branch"'], ['its tests are committed and its task does not say so', 'r1/task\\.json.*"provenAt"'], ['its code is judged', 'r1/task\\.json.*"stage": "hidden"'],
    ['it is ready to deliver', 'r1/task\\.json.*"stage": "pr"'], ['its desk says what it delivers', 'team/taken/.*"type":"delivered"'], ['its task is closed', 'r1/task\\.json.*"stage": "closed"'],
  ]);
  await until(() => laptop.task('r1').stage === 'closed', [tower, laptop], { most: 8 }); assert.equal(tower.seen('test').length, 1); assert.equal(tower.seen('code').length, 1); assert.equal(laptop.seen('code').length, 1);
  assert.equal((await tower.do('desk.allTaken')).length, 1); for (const type of ['given', 'delivered', 'adopted']) assert.equal(laptop.journal('r3', type).length, 1, type); assert.equal(merged(origin).length, 2);
});
