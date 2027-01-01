// A large request with the effort "sama": cut into pieces, accepted once, done in order, then compared with what was asked for.
import { ACCEPT, agents, examiner, file, home, host, origin, put, RIGHT, seen, VISIBLE } from './scene.mjs';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { clarify } = await import('../src/clarify.mjs');
const { goalToRead, lookAtGoal, tendGoals } = await import('../src/goal.mjs');
const { retry, turn } = await import('../src/loop.mjs');
const { reopened, runTask } = await import('../src/pipeline.mjs');
const { holdTask } = await import('../src/steer.mjs');
const { accept, cancel, isDue, note, openRequest, piecesOf, requestIssue, requestOf, requests, unanswered } = await import('../src/requests.mjs');
const { noteLeft, taskAt, underWay } = await import('../src/change.mjs');
const { told } = await import('../src/interfaces/api.mjs');
const { showGoal } = await import('../src/interfaces/cli/talk.mjs');
const { statusText } = await import('../src/interfaces/cli/status.mjs');
const { picture } = await import('../src/loop.mjs');
const { readTask, writeTask } = host;

const github = () => {
  put(home, 'fake/bin/gh', `#!/bin/sh\necho "$@" >> ${home}/fake/gh.log\ncase "$1 $2" in "pr list"|"api "*) echo '[]';; "pr create") echo https://x/pull/1;; *) exit 1;; esac\n`); chmodSync(join(home, 'fake/bin/gh'), 0o755);
  if (!process.env.PATH.startsWith(`${home}/fake/bin:`)) process.env.PATH = `${home}/fake/bin:${process.env.PATH}`;
};
const at = (n) => `.peer-task/piece-0${n}.md`; const box = (title) => `## Context\nsrc/double.mjs:1\n\n## Done when\n- [ ] ${title}`;
const piece = (n, title, fields) => file(at(n), `# ${title}\n${fields}\n\n${box(title)}`);
const GOAL = file('.peer-task/request.md', '# Doubling, and its words\n\n## Context\nsrc/double.mjs returns 0\n\n## Done when\n- [ ] double(x) is twice x\n- [ ] the README says it');
const once = (name, first, then) => `if [ -e ${home}/fake/${name} ]; then ${then}else touch ${home}/fake/${name}; ${first}fi\n`;
const asked = (words) => seen('.prompt').filter((p) => p.includes(words));
const closed = (id, more = {}) => writeTask(id, { ...readTask(id), stage: 'closed', ...more });

test('it is cut, corrected in place, read and accepted once; its pieces are done in order, then the goal is looked at', async () => {
  origin('goal'); github(); for (const f of ['cut', 'look', 'way']) rmSync(join(home, 'fake', f), { force: true });
  const words = piece(1, 'The README says what double does', 'Kind: document\nDepends on: 02\nServes: 2');
  // The first cut serves a criterion that is not there. The second try finds its files where it left them.
  const clear = once('cut', `${GOAL}${words}${piece(2, 'Any number is doubled', 'Kind: new\nServes: 9')}`, `test -e ${at(1)} && ${piece(2, 'Any number is doubled', 'Kind: new\nServes: 1')}`);
  // It first shows a file that does not exist; then says what is missing, with a piece for it; the next look finds it all.
  const reached = (where) => `{"criterion":1,"reached":true,"where":["${where}"]}`; const says = (...all) => file('.peer-task/goal.json', `{"criteria":[${all.join(',')}],"course":{"state":"forward"}}`); const lacks = '{"criterion":2,"reached":false,"missing":"no example for a negative number"}';
  const look = once('look', says(reached('src/none.mjs:1'), lacks), once('way', `${says(reached('src/double.mjs:1'), lacks)}${piece(1, 'The README gives an example', 'Kind: document\nServes: 2')}`, says(reached('src/double.mjs:1'), '{"criterion":2,"reached":true,"where":["test/user.test.mjs"]}')));
  agents({ clarify: clear, goal: look, test: file('test/double.test.mjs', VISIBLE), code: file('src/double.mjs', RIGHT), examiner, fair: ACCEPT, review: ACCEPT });
  const { number } = openRequest('demo', 'doubling and its README, do not merge, and let me read it first', undefined, { effort: 'sama' });
  let r = await clarify(number); assert.equal(r.status, 'proposed', r.why); const [first, second] = asked('CLARIFY THE REQUEST'); assert.match(first, /in pieces[\s\S]*piece-12\.md[\s\S]*Required sections of each piece/); assert.match(second, /still in `\.peer-task\/`[\s\S]*the goal has no criterion 9/);
  assert.match(r.proposal.body, /### 1\. Any number is doubled\n\nnew, waits for nobody, for criterion 1[\s\S]*### 2\. The README says what double does\n\ndocument, after 1, for criterion 2[\s\S]*Effort: sama\nMerge: no$/);
  accept('demo', number, 1); assert.throws(() => requestIssue('demo', number), /is cut into pieces/); await assert.rejects(runTask(number), /is cut into pieces/);

  // The loop opens the pieces, and takes the one that waits for nobody. A small request that comes later goes first.
  assert.equal(await turn(), 0); const states = () => piecesOf('demo', number).map((p) => `${p.id} ${p.state}`); assert.deepEqual(states(), ['r2 open', 'r3 waits']); assert.equal(readTask(number).stage, 'goal');
  const [, two, three] = requests('demo'); assert.match(two.proposal.body, /^> This is one piece of r1, "Doubling, and its words"[\s\S]*> Made apart, not here: piece 2, "The README[\s\S]*Effort: sama\nMerge: no$/); assert.match(three.proposal.body, /> Delivered before it: r2, "Any number is doubled"/);
  assert.deepEqual([readTask('r2').shape.ways, readTask('r2').shape.limits], [{ code: 2, make: 2, plan: 2 }, {}]); assert.deepEqual(underWay(host.P.state).map((t) => t.number).sort(), ['r2', 'r3'], 'the goal itself is no task'); assert.equal(taskAt(host.P.state, number), null);
  // Every interface says the same: where each piece stands, and what it waits for. No body of a piece is sent twice.
  const seenAs = told(requestOf('demo', number)); assert.deepEqual(seenAs.goal.pieces.map((p) => [p.id, p.state, p.waits]), [['r2', 'open', []], ['r3', 'waits', ['r2']]]); assert.equal(seenAs.proposal.goal, undefined); assert.ok(seenAs.events.every((e) => e.goal === undefined)); assert.deepEqual(told(three).piece, { of: 'r1', state: 'waits', waits: ['r2'] });
  assert.equal(showGoal(requestOf('demo', number)), '0 of 2 pieces delivered · open: r2\n  r2   open: Any number is doubled\n  r3   after r2: The README says what double does'); assert.equal(showGoal(three), null);
  assert.match(statusText(picture()), /r1 {2}0 of 2 pieces delivered · open: r2: Doubling, and its words\n {2}demo r3 {2}starts after r2: The README/);
  assert.equal(await turn(), 10, 'what it needs is not merged: it waits'); assert.equal(goalToRead(), undefined);
  closed('r2'); closed('r3'); assert.equal(goalToRead(), number);

  assert.equal(await turn(), 0); const looks = asked('IS THE GOAL REACHED'); assert.equal(looks.length, 2); assert.match(looks[0], /1\. double\(x\) is twice x\n {3}- r2, "Any number is doubled": delivered\n2\. the README says it\n {3}- r3/); assert.match(looks[0], /r2 "Any number is doubled", already delivered/); assert.match(looks[1], /there is no src\/none\.mjs:1 there/);
  assert.deepEqual(states(), ['r2 delivered', 'r3 delivered', 'r4 waits']); assert.equal(requestOf('demo', number).looks.length, 1); assert.match(requestOf('demo', 'r4').proposal.body, /Effort: sama\nMerge: no$/);
  tendGoals(); assert.equal(requests('demo').length, 4, 'nothing is opened twice'); assert.match(showGoal(requestOf('demo', number)), /Compared with your goal 1 time\(s\):\n- \[x\] double\(x\) is twice x\n- \[ \] the README says it\n {2}missing: no example/);
  { const { type, reached, criteria, pieces } = told(requestOf('demo', number)).events.at(-1); assert.deepEqual([type, reached, criteria, pieces], ['looked', 1, 2, 1]); }
  closed('r4'); assert.equal(await turn(), 0); assert.deepEqual([readTask(number).stage, requestOf('demo', number).looks.length], ['closed', 2]); r = requestOf('demo', number); assert.deepEqual(r.looks.map((l) => l.pieces.length), [1, 0]); assert.equal(goalToRead(), undefined); assert.equal(await turn(), 10);
  assert.match(statusText(picture()), /DONE\n {2}demo r1 {2}Doubling, and its words {2}3 of 3 pieces delivered/); assert.throws(() => requestIssue('demo', number), /cut into pieces/);
});

// A goal that was accepted, whose pieces are the ones given.
const goalOf = (name, pieces, criteria = ['one thing', 'another thing']) => {
  origin(name); github(); agents({ goal: "true" }); const { number } = openRequest('demo', name); const body = `## Done when\n${criteria.map((c) => `- [ ] ${c}`).join('\n')}`;
  note('demo', number, { type: 'proposed', revision: 1, read: 2, title: name, body: `${body}\n\nLoops: code 2`, goal: { body, pieces: pieces.map((p, i) => ({ n: i + 1, kind: 'new', needs: [], serves: [1], body: box(p.title), ...p })) } });
  accept('demo', number, 1); tendGoals(); return number;
};
const LACKS = (n, more = '') => `{"criterion":${n},"reached":false,"missing":"it is not in the product"${more}}`; const HAS = (n) => `{"criterion":${n},"reached":true,"where":["src/double.mjs"]}`;
const goalSays = (...all) => file('.peer-task/goal.json', `{"criteria":[${all.join(',')}],"course":{"state":"forward"}}`); const course = (state, why, ...all) => file('.peer-task/goal.json', `{"criteria":[${all.join(',')}],"course":{"state":"${state}","why":"${why}"}}`);

// A session that has another way at each look: its pieces never have the same name.
const ANOTHER = (...all) => `${goalSays(...all)}printf '# Way %s\\nServes: 2\\n\\n${box('it is there').replaceAll('\n', '\\n')}\\n' "$(cat ${home}/fake/tries 2>/dev/null)x" > ${at(1)}; printf x >> ${home}/fake/tries`;
const settleAll = (number) => piecesOf('demo', number).filter((p) => p.state !== 'delivered').forEach((p) => closed(p.id));

test('no number ends it while it moves; standing still does, and the word of a person has it go on', async () => {
  const number = goalOf('bounded', [{ title: 'First way' }]); rmSync(join(home, 'fake/tries'), { force: true }); agents({ goal: ANOTHER(HAS(1), LACKS(2)) });
  // The first look reaches something. Three more that do not are one too many.
  for (let look = 1; look <= 3; look += 1) { settleAll(number); assert.equal(await lookAtGoal(number), undefined, `look ${look}`); assert.equal(piecesOf('demo', number).length, 1 + look); }
  settleAll(number); await lookAtGoal(number); const { stopped } = readTask(number); assert.match(seen('.prompt').at(-1), /## The looks before this one\n\nLook 1: 1 of 2 criteria reached[\s\S]*pieces opened then: "Way x"[\s\S]*was missing twice in nearly the same words/);
  assert.match(stopped.reason, /^it goes round: 3 looks in a row have reached nothing new, and miss the same things\n1 of 2 criteria reached\n- \[x\] one thing\n- \[ \] another thing\n {2}missing: it is not in the product\n"peer retry r1" goes on, by other ways/); assert.equal(piecesOf('demo', number).length, 4, 'nothing more is opened'); assert.equal(goalToRead(), undefined);
  assert.equal(requestOf('demo', number).looks.at(-1).course.state, 'loop'); retry(number); assert.equal(goalToRead(), number); assert.equal(await lookAtGoal(number), undefined, 'the looks before the word of the person no longer count'); assert.equal(piecesOf('demo', number).length, 5);
});
test('the session that looks stops it too, when it sees the same thing come back or the work drift away', async () => {
  const number = goalOf('course', [{ title: 'First way' }]); settleAll(number); rmSync(join(home, 'fake/tries'), { force: true }); agents({ goal: ANOTHER(HAS(1), LACKS(2)) }); assert.equal(await lookAtGoal(number), undefined); settleAll(number);
  agents({ goal: course('maybe loop', 'the next piece would be the one of before', HAS(1), LACKS(2)) }); await lookAtGoal(number); assert.match(readTask(number).stopped.reason, /^the next pieces would look like those before: the next piece would be/); assert.equal(piecesOf('demo', number).length, 2);
  retry(number); agents({ goal: course('drift', 'it polishes what nobody asked for', HAS(1), HAS(2)) }); assert.match(await lookAtGoal(number), /reached, 2 criteria in 2 pieces/, 'a goal that is reached is reached');
});
test('a piece that could not be done does not end the goal: another way is taken, and it is put aside', async () => {
  const number = goalOf('failed', [{ title: 'By the library' }, { title: 'Its screen', needs: [1], serves: [2] }]); const [one, two] = piecesOf('demo', number);
  writeTask(one.id, { stage: 'code', branch: 'b', stopped: { reason: 'the library does not do that', itself: true } }); assert.equal(goalToRead(), number);
  rmSync(join(home, 'fake/tries'), { force: true }); agents({ goal: ANOTHER(HAS(1), LACKS(2)) }); assert.equal(await turn(), 0);
  assert.match(seen('.prompt')[0], /r2, "By the library": failed\. the library does not do that[\s\S]*r3, "Its screen": left behind[\s\S]*r2, r3 ended without a result[\s\S]*r2 "By the library", tried, and it failed: take another way/); assert.doesNotMatch(seen('.prompt')[0], /- r3 "Its screen",/, 'what never began may be asked for again');
  assert.deepEqual(piecesOf('demo', number).map((p) => p.state), ['failed', 'failed', 'waits']); assert.deepEqual([readTask(one.id).stage, readTask(two.id).failed, readTask(one.id).stopped], ['closed', 'it waited for r2', undefined]); assert.ok(!statusText(picture()).includes('the library does not do that'), 'nobody is asked about it any more');
});
test('a person holds it with what it has under way, and has it go on', () => {
  const number = goalOf('hold', [{ title: 'Begun' }, { title: 'Not begun' }]); const [begun, not] = piecesOf('demo', number); writeTask(begun.id, { stage: 'code', branch: 'b', base: 'x' });
  holdTask(number, 'I think again'); assert.ok(noteLeft(host.P.state, begun.id, 'hold')); assert.equal(isDue('demo', requestOf('demo', not.id)), false, 'nothing begins meanwhile'); tendGoals(); assert.deepEqual([readTask(number).stopped.reason, readTask(number).stopped.held], ['you stopped it: I think again', true]);
  reopened(begun.id); assert.deepEqual([readTask(begun.id).stopped.held, readTask(begun.id).stopped.with], [true, number]); assert.throws(() => holdTask(number), /already stopped/); const said = statusText(picture()); assert.match(said, /demo r1 {2}stopped at goal: you stopped it: I think again[\s\S]*demo r3 {2}waits for r1, which is stopped: Not begun/); assert.doesNotMatch(said, /demo r2 {2}stopped/, 'one word of a person answers for all of them');
  retry(number); assert.equal(readTask(number).stopped, undefined); assert.equal(readTask(begun.id).stopped, undefined, 'what stopped with it goes on with it'); assert.equal(isDue('demo', requestOf('demo', not.id)), true); tendGoals(); assert.equal(piecesOf('demo', number).length, 2);
});
test('it starts by itself, and asks only what is ambiguous, unless the person reads first, may not decide, or never asked for it', async () => {
  origin('alone'); github(); agents({ clarify: GOAL }); const alone = await clarify(openRequest('demo', 'double', undefined, { effort: 'sama' }).number);
  assert.equal(alone.status, 'accepted'); assert.equal(alone.events.at(-1).alone, true); assert.match(asked('CLARIFY').at(-1), /Ask only if the subject is ambiguous: two readings[\s\S]*with the answers you have found: the best one first/); assert.match(alone.proposal.body, /## How Peer goes about it\n\nOne piece carries all of it[\s\S]*Effort: sama$/);
  tendGoals(); const [only] = piecesOf('demo', alone.number); assert.deepEqual([only.serves, only.title], [[1, 2], 'Doubling, and its words']); assert.match(requestOf('demo', only.id).proposal.body, /^> This is all of r1, "Doubling, and its words"/);
  const waits = async (text, more) => { const r = await clarify(openRequest('demo', text, undefined, { effort: 'sama', ...more }).number); cancel('demo', r.number); return r.status === 'proposed'; };
  assert.ok(await waits('double, et montre-moi le plan avant')); assert.ok(await waits('double', { apart: true })); assert.ok(await waits('double', { lead: true })); assert.ok(await waits('double. Merge it without waiting for the CI.'));
  const other = await clarify(openRequest('demo', 'double', undefined, { effort: 'max' }).number); assert.equal(other.status, 'proposed', 'every other effort keeps to what is agreed'); assert.equal(other.proposal.goal, undefined);
});
test('a film is a piece like another: the studio plans it when its turn comes, and it counts once it is made', async () => {
  origin('film'); github(); agents({ clarify: `${GOAL}` }); const r = openRequest('demo', 'a film of the doubling', undefined, { effort: 'sama', kind: 'film' }); assert.deepEqual([r.kind, r.wants], [undefined, 'film']);
  assert.equal((await clarify(r.number)).status, 'failed'); assert.match(asked('CLARIFY').at(-1), /one piece is it, with "Kind: film"/); assert.match(asked('CLARIFY')[0], /The person asks for a film: one piece is it/);
  const number = goalOf('films', [{ title: 'The words' }, { title: 'The film', kind: 'film', needs: [1], serves: [2] }]); const [words, film] = piecesOf('demo', number); const asks = requestOf('demo', film.id); assert.deepEqual([asks.kind, asks.effort, asks.status], ['film', 'sama', 'thinking']); assert.match(asks.events.at(-1).text, /^The film\n\n> This is one piece of r\d+/);
  assert.equal(unanswered('demo').some((x) => x.number === film.id), false, 'its plan waits for what it needs'); closed(words.id); assert.ok(unanswered('demo').some((x) => x.number === film.id));
  writeTask(film.id, { stage: 'studio', made: join(home, 'film.mp4') }); assert.deepEqual(piecesOf('demo', number).map((p) => p.state), ['delivered', 'delivered']); assert.equal(goalToRead(), number);
  agents({ goal: goalSays(HAS(1), `{"criterion":2,"reached":true,"where":["${film.id}"]}`) }); assert.match(await lookAtGoal(number), /reached, 2 criteria/); assert.match(seen('.prompt')[0], new RegExp(`${film.id} is a file outside the repository[\\s\\S]*\\.peer-task/${film.id}\\.md`));
});
test('what the person refused does not come back, and what needed it does not start', async () => {
  const number = goalOf('left', [{ title: 'The page' }, { title: 'Its export', needs: [1], serves: [2] }]); const [page, more] = piecesOf('demo', number); closed(page.id, { refused: true });
  assert.deepEqual(piecesOf('demo', number).map((p) => p.state), ['refused', 'blocked']); assert.equal(goalToRead(), number); assert.equal(await turn(), 0, 'the look comes before anything new'); assert.match(readTask(number).stopped.reason, /could not say what is reached/, 'a silent model stops the goal, and is said');
  retry(number); agents({ goal: goalSays(HAS(1), LACKS(2, `,"left":"${more.id}"`)) }); assert.match(await lookAtGoal(number), /1 of 2 criteria reached, the rest is what you left out \(r3\)/); assert.match(seen('.prompt')[0], /The person refused or gave up r2, r3/); assert.equal(readTask(number).stage, 'closed');
});
test('given up, it takes with it the pieces that nobody began; a piece that is already in the product closes by itself', () => {
  const number = goalOf('over', [{ title: 'Begun' }, { title: 'Not begun' }, { title: 'Already there' }]); const [begun, not, there] = piecesOf('demo', number);
  assert.match(requestOf('demo', begun.id).proposal.body, /\n\nLoops: code 2$/, 'the limits of the person hold for each piece');
  writeTask(begun.id, { stage: 'code', branch: 'b' }); writeTask(there.id, { stage: 'plan', branch: 'c', stopped: { reason: 'x', delivered: { reason: 'r2 did it' } } }); tendGoals(); assert.deepEqual(piecesOf('demo', number).map((p) => p.state), ['at work', 'waits', 'delivered']);
  cancel('demo', number); tendGoals(); assert.deepEqual(piecesOf('demo', number).map((p) => p.state), ['at work', 'given up', 'delivered']); assert.deepEqual([readTask(number).stage, readTask(number).refused], ['closed', true]); assert.equal(requestOf('demo', not.id).status, 'cancelled');
  assert.ok(existsSync(join(host.P.state, begun.id, 'talk.jsonl'))); assert.equal(readFileSync(join(host.P.state, begun.id, 'talk.jsonl'), 'utf8').split('\n').filter(Boolean).length, 4);
});
test('a goal that is too large to be one piece is sent back, and the other efforts cut nothing', async () => {
  origin('small'); github(); const many = file('.peer-task/request.md', `# A lot\n\n## Context\nx\n\n## Done when\n${Array.from({ length: 9 }, (_, i) => `- [ ] thing ${i}`).join('\n')}`); agents({ clarify: many });
  assert.equal((await clarify(openRequest('demo', 'a lot, effort sama').number)).status, 'failed'); assert.equal(asked('CLARIFY').length, 5, 'more tries, since it corrects in place'); assert.match(asked('CLARIFY')[1], /The goal has 9 criteria: cut it into pieces of 7 at most/);
  const plain = await clarify(openRequest('demo', 'a lot', undefined, { effort: 'max' }).number); assert.equal(plain.proposal.goal, undefined); assert.doesNotMatch(asked('CLARIFY').at(-1), /piece-12/, 'the other efforts cut nothing');
});
