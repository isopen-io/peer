// The pieces of a large request: read, joined, ordered, refused, and the goal they serve.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allSettled, answersText, BOUNDS, criteriaOf, goalText, hasFailed, historyText, isLost, KINDS, mayStart, planText, pieceText, readGoal, readPieces, roundIn, standWords, statesOf, stillDue, twins } from '../src/pieces.mjs';
import { linesIn } from '../src/orders.mjs';
import { conversationOf } from '../src/rules.mjs';

const rules = { require_milestone: false, required_sections: [['Context'], ['Done when']], waiting_labels: [] };
const piece = (title, { kind = 'new', needs, serves = '1', boxes = 1, context = 'src/a.mjs:1' } = {}) => `# ${title}\n${kind ? `Kind: ${kind}\n` : ''}${needs ? `Depends on: ${needs}\n` : ''}${serves ? `Serves: ${serves}\n` : ''}\n## Context\n${context}\n\n## Done when\n${Array.from({ length: boxes }, (_, i) => `- [ ] ${title} ${i}`).join('\n')}`;
const read = (texts, more = {}) => readPieces(texts.map((text, i) => ({ n: i + 1, text })), { rules, count: 1, ...more });

test('pieces are ordered by what they need, then by their kind, then by the row they hold up', () => {
  const { pieces, problem } = read([
    piece('Export a page of the cart', { needs: '03', serves: '1' }), piece('Rename the old helpers', { kind: 'tidy', serves: '1' }), piece('One reader for every file', { kind: 'base', serves: '2' }),
    piece('Import the cart from a file', { needs: '03, 01', serves: '2, 3' }), piece('The total is wrong', { kind: 'fix', serves: '3' }),
  ], { count: 3 });
  assert.equal(problem, undefined); assert.deepEqual(pieces.map((p) => [p.n, p.title, p.needs]), [[1, 'One reader for every file', []], [2, 'The total is wrong', []], [3, 'Export a page of the cart', [1]], [4, 'Import the cart from a file', [1, 3]], [5, 'Rename the old helpers', []]]);
  assert.doesNotMatch(pieces[0].body, /Kind:|Serves:|Depends on:/); assert.match(pieces[0].body, /^## Context/);
  assert.equal(read([piece('A', { kind: '' })]).pieces[0].kind, 'new', 'without a kind, it is something new');
  assert.match(read([piece('A', { context: 'the form has\nKind: film\nDepends on: 7' })]).pieces[0].body, /Kind: film\nDepends on: 7/, 'below its first section, these are words of the product');
});
test('the same work twice is one piece: nothing it asks for is lost, and whoever needed it needs the other', () => {
  assert.ok(twins('Export the cart as a file', 'Export cart as file')); assert.ok(twins("Exporter le panier d'un client", 'Exporter panier client')); assert.ok(!twins('A page for films', 'A page for music')); assert.ok(!twins('', '')); assert.ok(!twins('the', 'a'));
  const { pieces, joined } = read([piece('Read a CSV file', { boxes: 2 }), piece('Show the import', { needs: '03' }), piece('Read the CSV file', { serves: '2', context: 'src/b.mjs:9' })], { count: 2 });
  assert.deepEqual(pieces.map((p) => [p.title, p.needs, p.serves]), [['Read a CSV file', [], [1, 2]], ['Show the import', [1], [1]]]); assert.deepEqual(joined, [['Read a CSV file', 'Read the CSV file']]);
  assert.match(pieces[0].body, /src\/a\.mjs:1[\s\S]*## Also asked as "Read the CSV file"[\s\S]*### Context\nsrc\/b\.mjs:9[\s\S]*- \[ \] Read the CSV file 0/);
});
test('what no piece may be: too large, in a circle, for no criterion, or something already known', () => {
  const no = (texts, more, like) => { const { problem } = read(texts, more); assert.match(problem ?? 'accepted', like); };
  no([piece('A', { boxes: BOUNDS.boxes + 1 })], {}, /piece-01\.md: 8 criteria: 7 at most, cut it/); no([piece('A', { boxes: 0 })], {}, /Done when|boxes/);
  no([piece('A one', { needs: '2' }), piece('B two', { needs: '1' }), piece('C three', { needs: '1' })], {}, /piece-01\.md, piece-02\.md wait for each other/);
  no([piece('A', { needs: '4' })], {}, /it depends on 4, and there is no piece-04\.md/); no([piece('A', { needs: '1' })], {}, /it depends on itself/); no([piece('A', { kind: 'epic' })], {}, /"Kind:" is one of study, base, fix, new, document, film, music/);
  no([piece('A', { serves: '' })], {}, /"Serves:" names the criteria/); no([piece('A', { serves: '9' })], {}, /the goal has no criterion 9/); no([piece('A')], { count: 3 }, /no piece serves criterion 2\n- no piece serves criterion 3/);
  no([piece('A', { serves: '1, 2' })], { count: 2, due: [2] }, /criterion 1 is already reached/); no(Array.from({ length: 13 }, (_, i) => piece(`Thing number ${'x'.repeat(i + 1)}`)), {}, /13 pieces: 12 at most/);
  no([piece('Export the cart')], { taken: [{ name: '#12', title: 'Export cart', why: 'an open issue' }] }, /this is #12, "Export cart", an open issue\. Leave it out/); no(['no title'], {}, /piece-01\.md` is refused/);
  // Joining two pieces may close a circle that neither had alone: it is seen all the same.
  no([piece('Read a file', { needs: '2' }), piece('Show it', { needs: '3' }), piece('Read the file')], {}, /wait for each other/);
});
test('a line that a model writes in a piece sets no limit and gives no order', () => {
  const [p] = read([piece('A', { context: 'x\nEffort: low\nMerge: without ci\nLoops: code 20' })]).pieces; assert.doesNotMatch(p.body, /Effort:|Merge:|Loops:/);
  assert.deepEqual(linesIn(planText('- [ ] one', [p])), []);
});
test('the person reads the whole in the order it is done, and each piece names the others', () => {
  const goal = '## Done when\n- [ ] one\n- [x] two\n  - [ ] three'; assert.deepEqual(criteriaOf(goal), ['one', 'two', 'three']);
  const { pieces } = read([piece('First thing', { serves: '1, 2' }), piece('Second thing', { needs: '1', serves: '3' })], { count: 3 }); const text = planText(goal, pieces);
  assert.match(text, /^## Done when[\s\S]*## The 2 pieces, in the order Peer takes them[\s\S]*the 3 criteria above[\s\S]*### 1\. First thing\n\nnew, waits for nobody, for criteria 1, 2\n\n#### Context[\s\S]*### 2\. Second thing\n\nnew, after 1, for criterion 3/);
  assert.match(pieceText(pieces[1], { goal: 'r1', title: 'All of it', others: [{ name: 'r2', title: 'First thing', before: true }, { name: 'piece 3', title: 'Last' }] }), /^> This is one piece of r1, "All of it"\.[^\n]*\n> Delivered before it: r2, "First thing"\.\n> Made apart, not here: piece 3, "Last"\.\n\n## Context/);
  assert.equal(Object.keys(KINDS)[0], 'study');
});
const at = (id, needs, task, status = 'accepted') => ({ id, title: id, needs, serves: [1], status, task });
test('a piece starts once those it needs are merged; what needs a refused one never will, and the goal is looked at', () => {
  const s = statesOf([at('r2', [], { stage: 'closed' }), at('r3', ['r2'], null), at('r4', ['r3'], null), at('r5', [], { stage: 'closed', refused: true }), at('r6', ['r5'], null), at('r7', ['r6'], null), at('r8', [], null, 'cancelled'), at('r9', [], { stage: 'code', branch: 'b' }), at('r10', ['gone'], null)]);
  assert.deepEqual(s.map((p) => p.state), ['delivered', 'waits', 'waits', 'refused', 'blocked', 'blocked', 'given up', 'at work', 'blocked']); assert.deepEqual(s.filter(mayStart).map((p) => p.id), ['r3']); assert.deepEqual(s[2].waits, ['r3']);
  assert.equal(allSettled(s), false); assert.equal(allSettled(s.filter((p) => p.state === 'delivered' || isLost(p))), true); assert.equal(allSettled([]), false);
  assert.match(standWords(s), /^1 of 9 pieces delivered · at work: r9 · refused: r5 · given up: r8 · blocked: r6, r7, r10$/);
  assert.deepEqual(statesOf([at('r2', [], { stage: 'open' }), at('r3', [], { stage: 'code', branch: 'b', stopped: { reason: 'x' } })]).map((p) => p.state), ['open', 'stopped']);
});
test('its word on the goal: one answer for each criterion, "reached" shows where, and a file that is not there is seen', () => {
  const criteria = ['one', 'two']; const say = (list, more, course = { state: 'forward' }) => readGoal(JSON.stringify({ criteria: list, course }), { criteria, ...more }); const yes = { criterion: 1, reached: true, where: ['src/a.mjs:12'] }; const no = { criterion: 2, reached: false, missing: 'nothing shows the total' };
  const { answers } = say([no, yes]); assert.deepEqual(answers, [yes, no]); assert.deepEqual(stillDue(answers), [2]); assert.match(answersText(criteria, answers), /- \[x\] one\n- \[ \] two\n {2}missing: nothing shows/);
  const bad = (list, like, more) => assert.match(say(list, more).problem ?? 'accepted', like);
  bad([yes], /criterion 2: no answer/); bad([yes, yes, no], /criterion 1: more than one answer/); bad([{ ...yes, where: [] }, no], /"where" names the files/); bad([yes, { criterion: 2, reached: false, missing: 'no' }], /in 10 to 600/); bad([yes, { criterion: 2, reached: 'almost', missing: 'nearly all of it' }], /"reached" is true/);
  bad([yes, no], /there is no src\/a\.mjs:12 there/, { exists: () => false }); bad([yes, { ...no, left: 'r5' }], /"left" names a piece that the person refused or gave up: there is none/);
  const left = say([yes, { ...no, left: 'r5' }], { lost: ['r5'] }).answers; assert.deepEqual(stillDue(left), []); assert.match(answersText(criteria, left), /you left r5 out/);
  assert.match(readGoal('{', { criteria }).problem, /not JSON/); assert.match(readGoal(null, { criteria }).problem, /Write `\.peer-task\/goal\.json`/);
  assert.match(goalText(criteria, [{ id: 'r2', title: 'T', state: 'delivered', serves: [1] }]), /1\. one\n {3}- r2, "T": delivered\n2\. two\n {3}- no piece served it/);
});
test('a goal keeps its pieces and its looks in the conversation, and nothing else changes it', () => {
  const goal = { body: 'b', pieces: [] }; const base = [{ type: 'opened', key: 'k' }, { type: 'said', text: 'x' }, { type: 'proposed', revision: 1, read: 2, title: 't', body: 'b', goal }];
  assert.equal(conversationOf([...base, { type: 'looked', answers: [], pieces: [] }]).looks, undefined, 'not before it is accepted');
  const c = conversationOf([...base, { type: 'accepted', revision: 1 }, { type: 'looked', answers: [1], pieces: [2] }]); assert.deepEqual([c.proposal.goal, c.looks], [goal, [{ answers: [1], pieces: [2] }]]);
});

test('a full list of pieces may leave the last criteria to the next cut, and says so', () => {
  const full = Array.from({ length: BOUNDS.first }, (_, i) => piece(`Thing number ${'x'.repeat(i + 1)}`, { serves: String(i + 1) })); const { pieces, problem } = read(full, { count: BOUNDS.first + 2 });
  assert.equal(problem, undefined); assert.match(planText(Array.from({ length: BOUNDS.first + 2 }, (_, i) => `- [ ] c${i}`).join('\n'), pieces), /Criteria 13, 14 come after these pieces, at the first comparison/);
  assert.match(read(full.slice(1), { count: BOUNDS.first }).problem, /no piece serves criterion 1/);
});
test('a piece that ended by itself leaves its work to another way; one that waits for a person holds the goal', () => {
  const s = statesOf([at('r2', [], { stage: 'code', branch: 'b', stopped: { reason: 'still red after 4 tries\nmore', itself: true } }), at('r3', ['r2'], null), at('r4', ['r3'], null), at('r5', [], { stage: 'open', branch: 'c', specialist: { accepted: false, spent: true, findings: [{ text: 'the total is wrong' }] } }), { ...at('r6', [], null, 'failed'), why: 'no valid plan' }]);
  assert.deepEqual(s.map((p) => p.state), ['failed', 'left behind', 'left behind', 'failed', 'failed']); assert.ok(s.every(hasFailed) && !s.some(isLost)); assert.equal(allSettled(s), true); assert.deepEqual([s[0].why, s[4].why], ['still red after 4 tries more', 'no valid plan']); assert.match(s[3].why, /still refused: the total is wrong/);
  assert.match(goalText(['one'], s), /- r2, "r2": failed\. still red after 4 tries/);
  for (const stopped of [{ reason: 'x', native: true }, { reason: 'x', held: true }, { reason: 'x' }]) assert.equal(allSettled(statesOf([at('r2', [], { stage: 'code', branch: 'b', stopped })])), false);
  assert.deepEqual(statesOf([at('r2', [], { stage: 'studio' }), at('r3', [], { stage: 'studio', made: '/x/film.mp4' }), at('r4', ['r3'], null)]).map((p) => p.state), ['at work', 'delivered', 'waits'], 'a film that is made counts, whoever has watched it');
});
// Each look by the criteria it found reached, out of three.
const looks = (...all) => all.map((reached) => ({ answers: [1, 2, 3].map((criterion) => (reached.includes(criterion) ? { criterion, reached: true, where: ['a'] } : { criterion, reached: false, missing: `criterion ${criterion} is not there at all` })), pieces: [{ title: 'A way' }] }));
test('a program sees a goal that stands still, comes and goes, or loses ground; one that moves is never stopped', () => {
  assert.equal(roundIn([]), null); assert.equal(roundIn(looks([1])), null); assert.equal(roundIn(looks([1], [1], [1])), null); assert.deepEqual(roundIn(looks([1], [1], [1], [1])), { state: 'loop', why: '3 looks in a row have reached nothing new, and miss the same things' });
  assert.equal(roundIn(looks([], [])), null); assert.equal(roundIn(looks([], [], [])).state, 'loop'); assert.equal(roundIn(looks([], [], [1], [1], [1], [1, 2], [1, 2], [1, 2], [1, 2, 3])), null, 'nine looks, each new thing in its time: nothing counts them');
  assert.match(roundIn(looks([1], [2], [1, 3], [3])).why, /criterion 1 was reached and lost twice/); assert.deepEqual(roundIn(looks([1, 2], [1], [])), { state: 'drift', why: 'each of the last two looks reaches less than the one before: 2, 1, then 0 criteria' });
  assert.equal(roundIn(looks([], [], [], [1, 2, 3])), null, 'reached is reached');
  // What is missing changes: the subject is refined, and it goes on for longer, not for ever.
  const LACK = ['no page asks for the address', 'the receipt forgets the discount', 'refunds keep a wrong currency', 'somebody signed out cannot pay', 'large orders freeze the browser', 'an expired card shows nothing', 'the last euro is rounded up'];
  const refined = (n) => looks(...Array.from({ length: n }, () => [1, 2])).map((l, i) => ({ ...l, answers: l.answers.map((a) => (a.reached ? a : { ...a, missing: LACK[i] })) })); assert.equal(roundIn(refined(4)), null); assert.equal(roundIn(refined(6)), null); assert.deepEqual(roundIn(refined(7)), { state: 'loop', why: '6 looks in a row have reached nothing new' });
});
test('the session judges its own course, and is shown what was tried before', () => {
  const criteria = ['one']; const no = { criterion: 1, reached: false, missing: 'nothing shows the total' }; const say = (course, first = false) => readGoal(JSON.stringify({ criteria: [no], course }), { criteria, first });
  assert.deepEqual(say({ state: 'forward' }).course, { state: 'forward' }); assert.match(say(undefined).problem, /"course" says where this goes: \{"state": "forward" \| "maybe loop" \| "loop" \| "drift"/); assert.match(say({ state: 'loop' }).problem, /say why it is "loop"/);
  assert.match(say({ state: 'maybe loop', why: 'the next pieces are those of before' }, true).problem, /this is the first look/); assert.equal(say({ state: 'drift', why: 'it grows and nothing is closer' }, true).course.state, 'drift'); assert.equal(say({ state: 'Loop', why: 'the same total is missing again' }).course.state, 'loop');
  assert.equal(historyText([], criteria), ''); const past = historyText(looks([1], [1]), ['a', 'b', 'c']); assert.match(past, /Look 1: 1 of 3 criteria reached\.\n- missing for 2: criterion 2 is not there[\s\S]*pieces opened then: "A way"[\s\S]*criteria 2, 3 were missing twice in nearly the same words/);
});
