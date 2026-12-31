// A large request with the effort "sama": cut into pieces, accepted once, done in order, then compared with what was asked for.
import { ACCEPT, agents, examiner, file, home, host, origin, put, RIGHT, seen, VISIBLE } from './scene.mjs';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { clarify } = await import('../src/clarify.mjs');
const { goalToRead, lookAtGoal, tendGoals } = await import('../src/goal.mjs');
const { retry, turn } = await import('../src/loop.mjs');
const { runTask } = await import('../src/pipeline.mjs');
const { accept, cancel, note, openRequest, piecesOf, requestIssue, requestOf, requests } = await import('../src/requests.mjs');
const { taskAt, underWay } = await import('../src/change.mjs');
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
  const clear = once('cut', `${GOAL}${words}${piece(2, 'Any number is doubled', 'Kind: feature\nServes: 9')}`, `test -e ${at(1)} && ${piece(2, 'Any number is doubled', 'Kind: feature\nServes: 1')}`);
  // It first shows a file that does not exist; then says what is missing, with a piece for it; the next look finds it all.
  const reached = (where) => `{"criterion":1,"reached":true,"where":["${where}"]}`; const says = (...all) => file('.peer-task/goal.json', `{"criteria":[${all.join(',')}]}`); const lacks = '{"criterion":2,"reached":false,"missing":"no example for a negative number"}';
  const look = once('look', says(reached('src/none.mjs:1'), lacks), once('way', `${says(reached('src/double.mjs:1'), lacks)}${piece(1, 'The README gives an example', 'Kind: document\nServes: 2')}`, says(reached('src/double.mjs:1'), '{"criterion":2,"reached":true,"where":["test/user.test.mjs"]}')));
  agents({ clarify: clear, goal: look, test: file('test/double.test.mjs', VISIBLE), code: file('src/double.mjs', RIGHT), examiner, fair: ACCEPT, review: ACCEPT });
  const { number } = openRequest('demo', 'doubling and its README, do not merge', undefined, { effort: 'sama' });
  let r = await clarify(number); assert.equal(r.status, 'proposed', r.why); const [first, second] = asked('CLARIFY THE REQUEST'); assert.match(first, /in pieces[\s\S]*piece-12\.md[\s\S]*Required sections of each piece/); assert.match(second, /still in `\.peer-task\/`[\s\S]*the goal has no criterion 9/);
  assert.match(r.proposal.body, /### 1\. Any number is doubled\n\nfeature, waits for nobody, for criterion 1[\s\S]*### 2\. The README says what double does\n\ndocument, after 1, for criterion 2[\s\S]*Effort: sama\nMerge: no$/);
  accept('demo', number, 1); assert.throws(() => requestIssue('demo', number), /is cut into pieces/); await assert.rejects(runTask(number), /is cut into pieces/);

  // The loop opens the pieces, and takes the one that waits for nobody. A small request that comes later goes first.
  assert.equal(await turn(), 0); const states = () => piecesOf('demo', number).map((p) => `${p.id} ${p.state}`); assert.deepEqual(states(), ['r2 open', 'r3 waits']); assert.equal(readTask(number).stage, 'goal');
  const [, two, three] = requests('demo'); assert.match(two.proposal.body, /^> This is one piece of r1, "Doubling, and its words"[\s\S]*> Made apart, not here: piece 2, "The README[\s\S]*Effort: sama\nMerge: no$/); assert.match(three.proposal.body, /> Merged before it: r2, "Any number is doubled"/);
  assert.deepEqual([readTask('r2').shape.ways, readTask('r2').shape.limits], [{ code: 2, plan: 2 }, {}]); assert.deepEqual(underWay(host.P.state).map((t) => t.number).sort(), ['r2', 'r3'], 'the goal itself is no task'); assert.equal(taskAt(host.P.state, number), null);
  // Every interface says the same: where each piece stands, and what it waits for. No body of a piece is sent twice.
  const seenAs = told(requestOf('demo', number)); assert.deepEqual(seenAs.goal.pieces.map((p) => [p.id, p.state, p.waits]), [['r2', 'open', []], ['r3', 'waits', ['r2']]]); assert.equal(seenAs.proposal.goal, undefined); assert.ok(seenAs.events.every((e) => e.goal === undefined)); assert.deepEqual(told(three).piece, { of: 'r1', state: 'waits', waits: ['r2'] });
  assert.equal(showGoal(requestOf('demo', number)), '0 of 2 pieces merged · open: r2\n  r2   open: Any number is doubled\n  r3   after r2: The README says what double does'); assert.equal(showGoal(three), null);
  assert.match(statusText(picture()), /r1 {2}0 of 2 pieces merged · open: r2: Doubling, and its words\n {2}demo r3 {2}starts after r2: The README/);
  assert.equal(await turn(), 10, 'what it needs is not merged: it waits'); assert.equal(goalToRead(), undefined);
  closed('r2'); closed('r3'); assert.equal(goalToRead(), number);

  assert.equal(await turn(), 0); const looks = asked('IS THE GOAL REACHED'); assert.equal(looks.length, 2); assert.match(looks[0], /1\. double\(x\) is twice x\n {3}- r2, "Any number is doubled": delivered\n2\. the README says it\n {3}- r3/); assert.match(looks[0], /r2 "Any number is doubled", already merged/); assert.match(looks[1], /there is no src\/none\.mjs:1 in the product/);
  assert.deepEqual(states(), ['r2 delivered', 'r3 delivered', 'r4 waits']); assert.equal(readTask(number).looks, 1); assert.match(requestOf('demo', 'r4').proposal.body, /Effort: sama\nMerge: no$/);
  tendGoals(); assert.equal(requests('demo').length, 4, 'nothing is opened twice'); assert.match(showGoal(requestOf('demo', number)), /Compared with your goal 1 time\(s\):\n- \[x\] double\(x\) is twice x\n- \[ \] the README says it\n {2}missing: no example/);
  { const { type, reached, criteria, pieces } = told(requestOf('demo', number)).events.at(-1); assert.deepEqual([type, reached, criteria, pieces], ['looked', 1, 2, 1]); }
  closed('r4'); assert.equal(await turn(), 0); assert.deepEqual([readTask(number).stage, readTask(number).looks, readTask(number).left], ['closed', 2, undefined]); r = requestOf('demo', number); assert.deepEqual(r.looks.map((l) => l.pieces.length), [1, 0]); assert.equal(goalToRead(), undefined); assert.equal(await turn(), 10);
  assert.match(statusText(picture()), /DONE\n {2}demo r1 {2}Doubling, and its words {2}3 of 3 pieces merged/); assert.throws(() => requestIssue('demo', number), /cut into pieces/);
});

// A goal that was accepted, whose pieces are the ones given.
const goalOf = (name, pieces, criteria = ['one thing', 'another thing']) => {
  origin(name); github(); agents({ goal: "true" }); const { number } = openRequest('demo', name); const body = `## Done when\n${criteria.map((c) => `- [ ] ${c}`).join('\n')}`;
  note('demo', number, { type: 'proposed', revision: 1, read: 2, title: name, body: `${body}\n\nLoops: code 2`, goal: { body, pieces: pieces.map((p, i) => ({ n: i + 1, kind: 'feature', needs: [], serves: [1], body: box(p.title), ...p })) } });
  accept('demo', number, 1); tendGoals(); return number;
};
const LACKS = (n, more = '') => `{"criterion":${n},"reached":false,"missing":"it is not in the product"${more}}`; const HAS = (n) => `{"criterion":${n},"reached":true,"where":["src/double.mjs"]}`;
const goalSays = (...all) => file('.peer-task/goal.json', `{"criteria":[${all.join(',')}]}`);

test('it never goes on for ever: after three looks a person decides, and their word gives three more', async () => {
  const number = goalOf('bounded', [{ title: 'First way' }]);
  agents({ goal: `${goalSays(HAS(1), LACKS(2))}case "$1" in *"This is the last look"*) ;; *) printf '# Way %s\\nServes: 2\\n\\n${box('it is there').replaceAll('\n', '\\n')}\\n' "$(cat ${home}/fake/tries 2>/dev/null)x" > ${at(1)}; printf x >> ${home}/fake/tries;; esac` }); rmSync(join(home, 'fake/tries'), { force: true });
  for (let look = 1; look <= 2; look += 1) { piecesOf('demo', number).forEach((p) => closed(p.id)); assert.equal(await lookAtGoal(number), undefined); assert.equal(piecesOf('demo', number).length, 1 + look); }
  piecesOf('demo', number).forEach((p) => closed(p.id)); await lookAtGoal(number); const { stopped, looks } = readTask(number);
  assert.match(stopped.reason, /^1 of 2 criteria reached after 3 looks\n- \[x\] one thing\n- \[ \] another thing\n {2}missing: it is not in the product\n"peer retry r1" goes on/); assert.equal(looks, 0); assert.equal(piecesOf('demo', number).length, 3); assert.equal(goalToRead(), undefined);
  retry(number); assert.equal(goalToRead(), number);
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
test('a request that one piece carries is proposed as usual, and one that is too large to be is sent back', async () => {
  origin('small'); github(); agents({ clarify: GOAL }); const small = await clarify(openRequest('demo', 'double, effort sama').number); assert.equal(small.proposal.goal, undefined); assert.match(small.proposal.body, /the README says it\n\nEffort: sama$/);
  const many = file('.peer-task/request.md', `# A lot\n\n## Context\nx\n\n## Done when\n${Array.from({ length: 9 }, (_, i) => `- [ ] thing ${i}`).join('\n')}`); agents({ clarify: many });
  assert.equal((await clarify(openRequest('demo', 'a lot, effort sama').number)).status, 'failed'); assert.equal(asked('CLARIFY').length, 5, 'more tries, since it corrects in place'); assert.match(asked('CLARIFY')[1], /The goal has 9 criteria: cut it into pieces of 7 at most/);
  const plain = await clarify(openRequest('demo', 'a lot', undefined, { effort: 'max' }).number); assert.equal(plain.proposal.goal, undefined); assert.doesNotMatch(asked('CLARIFY').at(-1), /piece-12/, 'the other efforts cut nothing');
});
