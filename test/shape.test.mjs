// How often each loop may be played: read from a person's words, carried by one line, fixed with the task.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ceilingOf, flowText, graphOf, graphProblems, moveOf, returnsFor } from '../src/graph.mjs';
import { limitsIn, loopsLine, loopsOf, reshaped, shapedFlow, shapeOf, shapeText, sizeOf, STEPS, withLoops } from '../src/shape.mjs';
import { flowProblems } from '../src/rules.mjs';

const FLOW = [{ step: 'plan' }, { step: 'test', tries: 4 }, { step: 'code', tries: 4, restarts: 1 }, { step: 'hidden', tries: 3 }, { step: 'review', agent: 'reviewer', tries: 3 }, { step: 'acceptance', tries: 3 }];
const criteria = (n) => Array.from({ length: n }, (_, i) => `- [ ] criterion ${i}`).join('\n');

test('a limit is read from the words of a person, in French and in English, and never guessed', () => {
  const says = (text, limits, unclear = 0) => { const r = limitsIn(text); assert.deepEqual(r.limits, limits, text); assert.equal(r.unclear.length, unclear, text); };
  says('au trop 8 review de l’intégration ou de la spécification', { spec: 8, merge: 8 });
  says('Ajoute un export. Au plus 3 relectures du code et pas plus de deux tentatives pour les tests.', { review: 3, test: 2 });
  says("Relis l'intégration au maximum cinq fois", { merge: 5 }); says("jusqu'à 12 revues", { review: 12 });
  says('8 reviews max of the security, at most 2 tries for the code', { security: 8, code: 2 });
  says('un maximum de 4 relectures de la spec, mais 2 essais au plus sur le plan', { spec: 4, plan: 2 });
  says('at most 3 reviews of the spec. No more than 5 reviews of the spec', { spec: 5 });
  says('5 essais maximum', {}, 1); says('Users get at most 5 attempts to sign in', {}, 1); says('at most 0 reviews of the code', {}, 1);
  for (const plain of ['Export 8 reviews of a product', 'the code has 3 tests', 'maximum 8 characters in the code', 'review the integration', '']) says(plain, {});
  assert.deepEqual(limitsIn('au plus 6 essais par plan, 2 prises', 'film').limits, { shots: 6 }); assert.equal(limitsIn('5 essais maximum', 'music').every, 5);
});
test('one line carries the limits, and only the person writes it', () => {
  assert.equal(loopsLine({ spec: 8, merge: 8 }), 'Loops: spec 8, merge 8');
  assert.deepEqual(loopsOf('text\n**Loops:** spec 8, merge: 6 (you said)\nBoucles : au plus 3 relectures de la sécurité, foo 3'), { limits: { spec: 8, merge: 6, security: 3 }, unclear: ['foo 3'] });
  assert.deepEqual(loopsOf('Users get at most 5 reviews of the code a day').limits, {}, 'the rest of an issue is about the product');
  const body = withLoops('## Done when\n- [ ] x\n\nLoops: code 20', 'at most 8 reviews of the integration'); assert.equal(body, '## Done when\n- [ ] x\n\nLoops: merge 8');
  assert.equal(withLoops('body\nLoops: code 20', 'an export please'), 'body', 'what the model wrote sets nothing');
  const doubt = withLoops('body', 'Users get at most 5 attempts'); assert.match(doubt, /Not read as a limit of Peer's own loops: "Users get at most 5 attempts"/); assert.equal(withLoops(doubt, 'x'), 'body'); assert.deepEqual(loopsOf(doubt).limits, {});
});
test('the settings, then the size, then the words: the last one wins, and the ceiling of the machine holds', () => {
  const loops = { most: 10, limits: { review: 5, merge: 2 }, large: { from: 8, limits: { spec: 3, review: 6 } } };
  assert.equal(sizeOf(criteria(9)), 9);
  assert.deepEqual(shapeOf({ loops, body: criteria(2) }), { limits: { review: 5, merge: 2 }, why: { review: 'settings', merge: 'settings' }, size: 2, cut: {} });
  const all = shapeOf({ loops, body: `${criteria(8)}\nLoops: merge 8, code 50` });
  assert.deepEqual(all.limits, { review: 6, merge: 8, spec: 3, code: 10 }); assert.deepEqual(all.why, { review: 'size', merge: 'words', spec: 'size', code: 'words' }); assert.deepEqual(all.cut, { code: 50 });
  assert.equal(shapeText(all), 'review 6 (long list of criteria), merge 8 (asked), spec 3 (long list of criteria), code 10 (asked), not 50: loops.most in peer.yaml');
  assert.deepEqual(shapeOf({ loops: { large: { from: 0 } }, body: criteria(30) }).limits, {}, '0 turns the size off');
});
test('a task keeps its shape: only a person changes it, one revision at a time, and no step is taken away', () => {
  const loops = { limits: { review: 5 } }; const at = (before, more) => reshaped(before, { loops, body: 'Loops: spec 4', known: STEPS, ...more });
  const one = at(undefined); assert.deepEqual([one.revision, one.limits], [1, { review: 5, spec: 4 }]);
  assert.equal(at(one), one, 'read again, nothing moves'); assert.equal(at(one, { loops: { limits: { review: 9 } } }), one, 'nor when the settings change under it');
  const two = at(one, { words: { merge: 8 } }); assert.deepEqual([two.revision, two.limits.merge, two.why.merge], [2, 8, 'words']); assert.equal(at(two), two, 'what was said stays said');
  const three = at(two, { body: '' }); assert.equal(three.limits.spec, 4, 'the line left the issue, the step stays'); assert.equal(at(JSON.parse(JSON.stringify(two))).revision, 2);
});
test('whatever the words ask, the graph is proved and shows them', () => {
  let tried = 0;
  for (const flow of [FLOW, FLOW.slice(1), FLOW.filter((s) => s.step !== 'test'), [{ step: 'plan' }, { step: 'code' }, { step: 'review' }]]) for (const n of [1, 2, 8, 20]) for (const name of STEPS) {
    const shape = shapeOf({ body: `Loops: ${name} ${n}, spec ${n}` }); const own = shapedFlow(flow, shape); tried += 1;
    assert.deepEqual([flowProblems(own, ['reviewer']), graphProblems(graphOf(own, { shape, media: true }))], [[], []], `${name} ${n}`);
  }
  assert.ok(tried > 100);
  const shape = shapeOf({ body: 'Loops: spec 8, merge 8' }); const flow = shapedFlow(FLOW, shape); const g = graphOf(flow, { shape, media: true });
  assert.deepEqual(g.nodes.map((n) => n.name).slice(0, 5), ['ready', 'plan', 'spec', 'assets', 'test'], 'the plan is read before anything is made from it');
  assert.deepEqual(g.nodes.filter((n) => n.asked).map(({ name, does, tries, asked, agent }) => [name, does, tries, asked, agent]), [['spec', 'judge', 8, 'words', 'reviewer'], ['merge', 'assemble', 8, 'words', undefined]]);
  assert.deepEqual([g.edges.find((e) => e.from === 'spec' && e.kind === 'back'), g.edges.find((e) => e.from === 'merge' && e.to === 'code')], [{ from: 'spec', to: 'plan', kind: 'back', most: 7 }, { from: 'merge', to: 'code', kind: 'back', most: 7 }], '8 readings are 7 corrections');
  assert.match(flowText(flow, { shape }), /ready → plan → spec → test[\s\S]*spec → plan: 7 time\(s\)[\s\S]*merge → code: 7 time\(s\)/);
  assert.equal(ceilingOf(flow, { shape }).visits, ceilingOf(FLOW).visits + 4); assert.deepEqual([moveOf(flow, 'spec', 'plan'), moveOf(flow, 'plan', 'spec'), moveOf(flow, 'spec', 'test')], ['back', 'next', 'next']);
  assert.deepEqual(returnsFor(flow, 'spec'), ['plan'], 'a person sends back to what writes');
  assert.match(flowProblems([{ step: 'spec' }, { step: 'code' }], []).join(), /reads the plan/); assert.match(flowProblems([{ step: 'plan' }, { step: 'code' }, { step: 'spec' }], []).join(), /comes after "plan", before "test" and "code"/);
});
