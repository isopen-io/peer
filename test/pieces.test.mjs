// The pieces of a large request: read, joined, ordered, refused, and the goal they serve.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allSettled, answersText, BOUNDS, criteriaOf, goalText, isLost, KINDS, mayStart, planText, pieceText, readGoal, readPieces, standWords, statesOf, stillDue, twins } from '../src/pieces.mjs';
import { linesIn } from '../src/orders.mjs';
import { conversationOf } from '../src/rules.mjs';

const rules = { require_milestone: false, required_sections: [['Context'], ['Done when']], waiting_labels: [] };
const piece = (title, { kind = 'feature', needs, serves = '1', boxes = 1, context = 'src/a.mjs:1' } = {}) => `# ${title}\n${kind ? `Kind: ${kind}\n` : ''}${needs ? `Depends on: ${needs}\n` : ''}${serves ? `Serves: ${serves}\n` : ''}\n## Context\n${context}\n\n## Done when\n${Array.from({ length: boxes }, (_, i) => `- [ ] ${title} ${i}`).join('\n')}`;
const read = (texts, more = {}) => readPieces(texts.map((text, i) => ({ n: i + 1, text })), { rules, count: 1, ...more });

test('pieces are ordered by what they need, then by their kind, then by the row they hold up', () => {
  const { pieces, problem } = read([
    piece('Export a page of the cart', { needs: '03', serves: '1' }), piece('Rename the old helpers', { kind: 'tidy', serves: '1' }), piece('One reader for every file', { kind: 'base', serves: '2' }),
    piece('Import the cart from a file', { needs: '03, 01', serves: '2, 3' }), piece('The total is wrong', { kind: 'fix', serves: '3' }),
  ], { count: 3 });
  assert.equal(problem, undefined); assert.deepEqual(pieces.map((p) => [p.n, p.title, p.needs]), [[1, 'One reader for every file', []], [2, 'The total is wrong', []], [3, 'Export a page of the cart', [1]], [4, 'Import the cart from a file', [1, 3]], [5, 'Rename the old helpers', []]]);
  assert.doesNotMatch(pieces[0].body, /Kind:|Serves:|Depends on:/); assert.match(pieces[0].body, /^## Context/);
  assert.equal(read([piece('A', { kind: '' })]).pieces[0].kind, 'feature', 'without a kind, it is something new');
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
  no([piece('A', { needs: '4' })], {}, /it depends on 4, and there is no piece-04\.md/); no([piece('A', { needs: '1' })], {}, /it depends on itself/); no([piece('A', { kind: 'epic' })], {}, /"Kind:" is one of base, fix/);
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
  assert.match(text, /^## Done when[\s\S]*## The 2 pieces, in the order Peer takes them[\s\S]*the 3 criteria above[\s\S]*### 1\. First thing\n\nfeature, waits for nobody, for criteria 1, 2\n\n#### Context[\s\S]*### 2\. Second thing\n\nfeature, after 1, for criterion 3/);
  assert.match(pieceText(pieces[1], { goal: 'r1', title: 'All of it', others: [{ name: 'r2', title: 'First thing', before: true }, { name: 'piece 3', title: 'Last' }] }), /^> This is one piece of r1, "All of it"\.[^\n]*\n> Merged before it: r2, "First thing"\.\n> Made apart, not here: piece 3, "Last"\.\n\n## Context/);
  assert.equal(Object.keys(KINDS)[0], 'base');
});
const at = (id, needs, task, status = 'accepted') => ({ id, title: id, needs, serves: [1], status, task });
test('a piece starts once those it needs are merged; what needs a refused one never will, and the goal is looked at', () => {
  const s = statesOf([at('r2', [], { stage: 'closed' }), at('r3', ['r2'], null), at('r4', ['r3'], null), at('r5', [], { stage: 'closed', refused: true }), at('r6', ['r5'], null), at('r7', ['r6'], null), at('r8', [], null, 'cancelled'), at('r9', [], { stage: 'code', branch: 'b' }), at('r10', ['gone'], null)]);
  assert.deepEqual(s.map((p) => p.state), ['delivered', 'waits', 'waits', 'refused', 'blocked', 'blocked', 'given up', 'at work', 'blocked']); assert.deepEqual(s.filter(mayStart).map((p) => p.id), ['r3']); assert.deepEqual(s[2].waits, ['r3']);
  assert.equal(allSettled(s), false); assert.equal(allSettled(s.filter((p) => p.state === 'delivered' || isLost(p))), true); assert.equal(allSettled([]), false);
  assert.match(standWords(s), /^1 of 9 pieces merged · at work: r9 · refused: r5 · given up: r8 · blocked: r6, r7, r10$/);
  assert.deepEqual(statesOf([at('r2', [], { stage: 'open' }), at('r3', [], { stage: 'code', branch: 'b', stopped: { reason: 'x' } })]).map((p) => p.state), ['open', 'stopped']);
});
test('its word on the goal: one answer for each criterion, "reached" shows where, and a file that is not there is seen', () => {
  const criteria = ['one', 'two']; const say = (list, more) => readGoal(JSON.stringify({ criteria: list }), { criteria, ...more }); const yes = { criterion: 1, reached: true, where: ['src/a.mjs:12'] }; const no = { criterion: 2, reached: false, missing: 'nothing shows the total' };
  const { answers } = say([no, yes]); assert.deepEqual(answers, [yes, no]); assert.deepEqual(stillDue(answers), [2]); assert.match(answersText(criteria, answers), /- \[x\] one\n- \[ \] two\n {2}missing: nothing shows/);
  const bad = (list, like, more) => assert.match(say(list, more).problem ?? 'accepted', like);
  bad([yes], /criterion 2: no answer/); bad([yes, yes, no], /criterion 1: more than one answer/); bad([{ ...yes, where: [] }, no], /"where" names the files/); bad([yes, { criterion: 2, reached: false, missing: 'no' }], /in 10 to 600/); bad([yes, { criterion: 2, reached: 'almost', missing: 'nearly all of it' }], /"reached" is true/);
  bad([yes, no], /there is no src\/a\.mjs:12 in the product/, { exists: () => false }); bad([yes, { ...no, left: 'r5' }], /"left" names a piece that the person refused or gave up: there is none/);
  const left = say([yes, { ...no, left: 'r5' }], { lost: ['r5'] }).answers; assert.deepEqual(stillDue(left), []); assert.match(answersText(criteria, left), /you left r5 out/);
  assert.match(readGoal('{', { criteria }).problem, /not JSON/); assert.match(readGoal(null, { criteria }).problem, /Write `\.peer-task\/goal\.json`/);
  assert.match(goalText(criteria, [{ id: 'r2', title: 'T', state: 'delivered', serves: [1] }]), /1\. one\n {3}- r2, "T": delivered\n2\. two\n {3}- no piece served it/);
});
test('a goal keeps its pieces and its looks in the conversation, and nothing else changes it', () => {
  const goal = { body: 'b', pieces: [] }; const base = [{ type: 'opened', key: 'k' }, { type: 'said', text: 'x' }, { type: 'proposed', revision: 1, read: 2, title: 't', body: 'b', goal }];
  assert.equal(conversationOf([...base, { type: 'looked', answers: [], pieces: [] }]).looks, undefined, 'not before it is accepted');
  const c = conversationOf([...base, { type: 'accepted', revision: 1 }, { type: 'looked', answers: [1], pieces: [2] }]); assert.deepEqual([c.proposal.goal, c.looks], [goal, [{ answers: [1], pieces: [2] }]]);
});
