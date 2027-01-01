// A difficulty seen again: what "max" and "sama" do when a task has used all its tries, and what the other efforts do instead.
import { ACCEPT, agents, examiner, file, home, host, origin, put, RIGHT, seen, VISIBLE } from './scene.mjs';
import assert from 'node:assert/strict';
import { chmodSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { AGAIN, againText, readAgain, roundsText, turning } = await import('../src/again.mjs');
const { persists } = await import('../src/orders.mjs');
const { markOf } = await import('../src/ways.mjs');
const { walkOf } = await import('../src/graph.mjs');
const { checkText, MACHINE_FILE } = await import('../src/config.mjs');
const { retry, turn } = await import('../src/loop.mjs');
const { appendJournal, heldFast, levelOf } = await import('../src/pipeline.mjs');
const { holdTask, sendBack } = await import('../src/steer.mjs');
const { accept, note, openRequest } = await import('../src/requests.mjs');
const { statusText } = await import('../src/interfaces/cli/status.mjs');
const { picture } = await import('../src/loop.mjs');
const { readTask, writeTask } = host;

const WAYS = ['Write the product as a sum of two equal numbers', 'Shift the bits of the integer by one place to the left', 'Keep a table of the answers that are asked most often', 'Ask the library of decimals for the exact product', 'Read the number as a text and add its digits by hand', 'Fold the line in two and measure where it meets itself'];
const word = (i, more = {}) => ({ course: { state: 'forward', why: 'nobody tried it' }, difficulty: `the function never looks at its argument ${['at all', 'when it is negative', 'once it is a text', 'if the table is empty', 'after the first call', 'in strict mode'][i]}`, learned: ['the test is right'], ways: [{ way: WAYS[i], gain: 'simple', risk: 'none' }, { way: 'Something else that is worse in every respect' }], best: 1, first: 'double(1)', to: 'code', ...more });
const says = (v) => file('.peer-task/again.json', JSON.stringify(v));
const bad = (v, more) => readAgain(typeof v === 'string' ? v : JSON.stringify(v), { to: ['plan', 'code'], ...more }).problem ?? '';

test('what the session writes is read by a program: a way that is another one, and where to take it up', () => {
  const found = readAgain(JSON.stringify(word(0)), { to: ['plan', 'code'] }); assert.equal(found.problem, undefined); assert.deepEqual([found.best, found.to, found.ways.length], [1, 'code', 2]);
  assert.match(bad('no'), /not JSON/); assert.match(bad('[]'), /in the form that you were given/); assert.match(bad(word(0, { course: { state: 'fine' } })), /"course" says/); assert.match(bad(word(0, { difficulty: 'hard' })), /"difficulty"/);
  assert.match(bad(word(0, { ways: [{ way: WAYS[0] }] })), /two at least/); assert.match(bad(word(0, { best: 3 })), /from 1 to 2/); assert.match(bad(word(0, { to: 'merge' })), /"to": "plan" or "code"/); assert.match(bad(word(0), { to: ['plan'] }), /"to": "plan"/);
  assert.match(bad(word(1), { rounds: [{ way: WAYS[0] }, { way: `${WAYS[1]}.` }] }), /round 2 took that very way/); assert.match(bad(word(0, { first: `AKIA${'ABCDEFGH12345678'}` })), /a secret/);
  // It may end it, if it says why; a question is a course too, and needs no way.
  assert.match(bad({ difficulty: 'the price that is meant is not written anywhere', course: { state: 'ask' } }), /as a question that the person can answer/); assert.equal(bad({ difficulty: 'the price that is meant is not written anywhere', course: { state: 'ask', why: 'With or without tax? With tax seems best, as on the other pages.' } }), '');
});
test('a program sees what goes round without asking anybody: the same failure, or the same difficulty, round after round', () => {
  const round = (i, { reason = `test ${'abcdef'[i]} is red`, ...more } = {}) => ({ mark: markOf(reason), difficulty: word(i).difficulty + WAYS[i], way: WAYS[i], ...more }); const many = (n, more = () => ({})) => Array.from({ length: n }, (_, i) => round(i, more(i)));
  assert.equal(turning([]), null); assert.equal(turning(many(6)), null, 'what moves is never stopped');
  assert.equal(turning(many(AGAIN.same - 1, () => ({ reason: 'the same' }))), null); assert.match(turning(many(AGAIN.same, (i) => ({ reason: `still red after ${i * 111} ms` }))).why, /5 rounds in a row ended on the same failure/);
  assert.match(turning(many(AGAIN.same, () => ({ difficulty: 'nothing reads the argument' }))).why, /held by the same difficulty/);
  assert.equal(turning([...many(4, () => ({ reason: 'the same' })), round(4), round(5, { reason: 'the same' })]), null, 'one that ended otherwise is a step');
});
test('each session is told what came before it, and the work goes back with the difficulty, the way and the first proof', () => {
  const rounds = [{ reason: 'red a', difficulty: 'it reads nothing', way: WAYS[0] }, { reason: 'red b', difficulty: 'it reads too much', way: WAYS[1] }];
  assert.equal(roundsText([], 'x'), ''); assert.match(roundsText(rounds, 'red c'), /1\. It was held by: it reads nothing\n {3}The way taken then: Write the product[^\n]*\n {3}How it ended: red b\n2\. [\s\S]*How it ended: red c$/);
  const text = againText(readAgain(JSON.stringify(word(2)), { to: ['code'] }), rounds); assert.match(text, /What really holds it: the function never[\s\S]*What the tries have shown:\n- the test is right[\s\S]*The way to take now: Keep a table[\s\S]*Begin with the smallest thing that shows whether it can work: double\(1\)[\s\S]*Taken before, and not enough\. Yours is none of these:\n- Write the product[\s\S]*never what is asked/);
  assert.deepEqual(['low', 'medium', 'high', 'max', 'sama'].map(persists), [false, false, false, true, true]);
});
test('the time it takes is counted, and its move is drawn like another', () => {
  const walk = walkOf([{ type: 'step-done', facts: { step: 'code', to: 'review', seconds: 60 } }, { type: 'again', facts: { from: 'review', to: 'code', seconds: 30 } }, { type: 'again', facts: { from: 'code', course: 'loop', seconds: 10 } }]);
  assert.deepEqual([walk.seconds, walk.again, walk.moves.at(-1)], [100, 40, { from: 'review', to: 'code', by: 'round', times: 1 }]);
});

// --- a request that the loop works on, from its first step ----------------------------------------------
const TEXT = '## Context\nsrc/double.mjs returns 0\n\n## Done when\n- [ ] double(x) is twice x';
const begin = (name, effort, body = TEXT) => {
  origin(name); put(home, 'fake/bin/gh', `#!/bin/sh\necho "$@" >> ${home}/fake/gh.log\ncase "$1 $2" in "pr list"|"api "*) echo '[]';; "pr create") echo https://x/pull/1;; *) exit 1;; esac\n`); chmodSync(join(home, 'fake/bin/gh'), 0o755);
  if (!process.env.PATH.startsWith(`${home}/fake/bin:`)) process.env.PATH = `${home}/fake/bin:${process.env.PATH}`;
  rmSync(join(home, 'fake/round'), { force: true }); rmSync(join(home, 'sick'), { force: true }); return ask(name, effort, body);
};
const ask = (title, effort, body = TEXT) => { const { number } = openRequest('demo', title); note('demo', number, { type: 'proposed', revision: 1, read: 2, title, body: `${body}\n\nEffort: ${effort}` }); accept('demo', number, 1); return number; };
// Each round has its own word; the code is right once `after` of them were said.
const ROUNDS = `n=$(cat ${home}/fake/round 2>/dev/null || echo 0)\n`;
const again = (word) => `${ROUNDS}echo $((n+1)) > ${home}/fake/round\ncase $n in\n${WAYS.map((_, i) => `${i}) ${says(word(i))};;`).join('\n')}\nesac`;
const write = (after) => `${ROUNDS}if [ $n -ge ${after} ]; then ${file('src/double.mjs', RIGHT)}else echo "export const double = () => 'way $n';" > src/double.mjs; echo "// $$" >> src/double.mjs; fi`;
const scripts = (after, more = {}) => ({ test: file('test/double.test.mjs', VISIBLE), code: write(after), fix: write(after), examiner, fair: ACCEPT, review: ACCEPT, again: again(word), ...more });
const sessions = (words) => seen('.prompt').filter((p) => p.includes(words)); const SEEN = 'THE DIFFICULTY, SEEN AGAIN';
const journal = (n, type) => readFileSync(join(host.P.state, n, 'journal.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((e) => e.type === type).map((e) => e.facts);

test('with the effort max, nobody is called when the tries are used up: what holds it is seen again, and it is solved by another way', { timeout: 120_000 }, async () => {
  const n = begin('max', 'max'); agents(scripts(2));
  assert.equal(await turn(), 0); let t = readTask(n); assert.equal(t.stopped, undefined); assert.match(t.hard.reason, /checks still fail/); assert.match(statusText(picture()), /UNDER WAY[\s\S]*all its tries are used: what holds it is seen again/); assert.doesNotMatch(statusText(picture()), /WAITING FOR YOU/); assert.equal(sessions(SEEN).length, 0);
  assert.equal(await turn(), 0); t = readTask(n); assert.equal(t.again.length, 1); assert.match(t.hard.reason, /checks still fail/); const [first] = sessions(SEEN);
  assert.match(first, /How the last round ended\n\nAt "code":[\s\S]*checks still fail/); assert.match(first, /# Request r1: max[\s\S]*Effort: max/); assert.match(first, /How this step is done well/); assert.match(sessions('THE FIX')[1], /What holds this work, seen again[\s\S]*The way to take now: Write the product as a sum/);
  assert.equal(await turn(), 0); t = readTask(n); assert.equal(t.stage, 'open'); assert.deepEqual([t.again.length, t.hard, t.stopped], [2, undefined, undefined]); assert.match(sessions(SEEN)[1], /The rounds before this one\n\n1\. It was held by: the function never looks at its argument at all/); assert.match(t.again[1].way, /Shift the bits/);
  assert.deepEqual(journal(n, 'again').map((f) => [f.round, f.from, f.to, f.course]), [[1, 'code', 'code', 'forward'], [2, 'code', 'code', 'forward']]);
});
test('it leaves a turn to the others, and a person who stops it is obeyed at once', { timeout: 120_000 }, async () => {
  const n = begin('turns', 'max'); agents(scripts(9)); assert.equal(await turn(), 0); assert.ok(readTask(n).hard); const other = ask('a small one', 'low');
  assert.equal(await turn(), 0); assert.equal(readTask(other).stage !== 'ready', true); assert.equal(readTask(n).again, undefined); assert.equal(readTask(n).hard.waited, true); assert.ok(readTask(other).stopped.itself);
  assert.equal(await turn(), 0); assert.equal(readTask(n).again.length, 1, 'then it is its turn');
  holdTask(n, 'enough'); await turn(); const t = readTask(n); assert.deepEqual([t.stopped.held, t.stopped.reason], [true, 'you stopped it: enough']); assert.equal(await turn(), 10); assert.equal(sessions(SEEN).length, 1);
  // Its words come first, and the rounds before them no longer count against it.
  sendBack(n, 'code', 'it is a multiplication, nothing else'); await turn(); const moved = readTask(n); assert.deepEqual([moved.againFrom, moved.again.length], [1, 1]); assert.ok(sessions('THE FIX').some((p) => p.includes('it is a multiplication, nothing else')));
});
test('the session ends it when it goes round or needs somebody, and says so; the word of the person has it go on', { timeout: 120_000 }, async () => {
  const n = begin('ends', 'sama'); agents(scripts(1, { again: says({ course: { state: 'ask', why: 'Is twice x meant for texts too? For numbers only seems best.' }, difficulty: 'the request does not say what x may be' }) }), { extra: 'loops: { limits: { code: 1 } }' });
  await turn(); assert.ok(readTask(n).hard, 'the effort sama goes on too, by itself'); await turn(); const t = readTask(n); assert.equal(t.hard, undefined); assert.equal(t.stopped.itself, undefined);
  assert.match(t.stopped.reason, /^it needs you: Is twice x meant for texts too\?[\s\S]*what holds it: the request does not say[\s\S]*answer with "peer back r1 code "<your answer>""/); assert.match(statusText(picture()), /WAITING FOR YOU[\s\S]*it needs you: Is twice x/);
  const before = t.since; retry(n); assert.ok(readTask(n).since > before); assert.equal(readTask(n).stopped, undefined);
});
test('a piece of a goal is left to its goal, and what never began has nothing to see again', () => {
  const n = begin('whose', 'max'); assert.equal(heldFast(n, 'x'), false, 'not begun'); writeTask(n, { stage: 'code', branch: 'b', base: 'x', tests: [] }); note('demo', 'r1', { type: 'proposed', revision: 2, read: 2, title: 'x', body: 'x' });
  assert.equal(heldFast('r99', 'x'), false, 'unknown'); assert.equal(heldFast(n, 'x'), true); assert.deepEqual([readTask(n).stage, readTask(n).hard.reason], ['code', 'x']);
});
test('five rounds in a row on the same failure end it, whatever the session says, and no session is asked for the last', { timeout: 120_000 }, async () => {
  const n = begin('round', 'max'); agents(scripts(99), { tries: 1 }); let turns = 0; while (!readTask(n).stopped && turns < 9) { turns += 1; await turn(); }
  const t = readTask(n); assert.match(t.stopped.reason, /^it goes round: 5 rounds in a row ended on the same failure, each by another way\nafter 4 other way\(s\), it ended on: the checks still fail[\s\S]*"peer retry r1" goes on by other ways/); assert.equal(t.again.length, 4); assert.equal(sessions(SEEN).length, 4); assert.match(sessions(SEEN)[2], /A program sees the same failure come back/);
  retry(n); await turn(); await turn(); assert.equal(readTask(n).again.length, 5, 'the word of a person gives it new rounds');
});
test('a session that cannot say it in the form that is asked does not end the work', { timeout: 120_000 }, async () => {
  const n = begin('mute', 'max'); rmSync(join(home, 'fake/third'), { force: true }); const write = `if [ -e ${home}/fake/third ]; then ${file('src/double.mjs', RIGHT)}else echo "export const double = () => $$;" > src/double.mjs; fi`; agents(scripts(0, { again: 'echo nothing > .peer-task/other.txt', code: write, fix: write }));
  await turn(); put(home, 'fake/third', ''); await turn(); const t = readTask(n); assert.equal(sessions(SEEN).length, AGAIN.tries); assert.match(sessions(SEEN)[1], /What you wrote is refused/); assert.match(t.again[0].way, /^A way that shares nothing with those before/); assert.equal(t.stage, 'open');
});

// --- the other efforts -----------------------------------------------------------------------------------
test('below max it stops when its tries are used up, says what held it, and a person may give it a higher effort', { timeout: 120_000 }, async () => {
  const n = begin('medium', 'medium'); agents(scripts(1)); await turn(); let t = readTask(n); assert.equal(t.hard, undefined); assert.deepEqual([t.stopped.itself, t.stopped.further], [true, true]); assert.match(t.stopped.reason, /checks still fail[\s\S]*"peer retry r1 --effort max" does not stop there/); assert.equal(await turn(), 10, 'nothing more is tried');
  assert.throws(() => retry(n, { effort: 'huge' }), /effort: low, medium/); retry(n, { effort: 'max' }); t = readTask(n); assert.deepEqual([t.effort, t.stopped], ['max', undefined]); assert.equal(levelOf({ number: n, body: 'Effort: medium' }), 'max'); assert.throws(() => retry(n, { effort: 'high' }), /is not stopped: "peer hold r1"/);
  writeTask('r9', { stage: 'studio', stopped: { reason: 'x' } }); assert.throws(() => retry('r9', { effort: 'max' }), /its tries are those of its plan/); rmSync(join(host.P.state, 'r9'), { recursive: true });
  await turn(); assert.ok(readTask(n).hard); await turn(); assert.equal(readTask(n).stage, 'open'); assert.match(readFileSync(join(host.P.state, n, 'by-hand.json'), 'utf8'), /Effort: max/, 'its specialist follows it too');
});
test('nor is it worked on for days: its hours are counted since a person last spoke, and max has none', { timeout: 120_000 }, async () => {
  const n = begin('hours', 'medium'); agents(scripts(0)); writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace('limits: {', 'limits: { effort_hours: { medium: 2 },'));
  writeTask(n, { stage: 'ready', since: Date.now() - 5000 }); appendJournal(n, 'step-done', { step: 'plan', to: 'test', seconds: 2 * 3600 }); await turn(); const t = readTask(n); assert.match(t.stopped.reason, /^2 h of work, and the effort "medium" gives it 2: this is harder than that\n"peer retry r1" tries again/); assert.equal(seen('.prompt').length, 0);
  await new Promise((r) => { setTimeout(r, 5); }); retry(n); await turn(); assert.equal(readTask(n).stage, 'open', 'who has it tried again gives it its hours again');
  assert.doesNotThrow(() => checkText('machine', 'limits: { effort_hours: { low: 1, high: 0 } }')); assert.throws(() => checkText('machine', 'limits: { effort_hours: { max: 3 } }'), /limits\.effort_hours\.max: unknown setting/);
});
