// The ways already tried: a session is told all of them, and the same failure is known when it comes back.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ceilingOf, graphOf, graphProblems } from '../src/graph.mjs';
import { reshaped, SAMA, shapedFlow, shapeOf, shapeText } from '../src/shape.mjs';
import { lessonOf, sameFailure, withWay } from '../src/ways.mjs';

test('one way is told as before; from two on, every one of them is, with what it was', () => {
  const one = withWay(undefined, { what: 'code', why: 'the total is wrong' });
  assert.equal(lessonOf(one), 'A first version of this code was abandoned. Do not write it again: take another way. What it could not solve:\nthe total is wrong');
  const two = lessonOf(withWay(one, { what: 'code', why: 'too slow', did: 'src/cart.mjs | 12 ++' }));
  assert.match(two, /too slow[\s\S]*What it was:\nsrc\/cart\.mjs[\s\S]*1\. a version of the code\. What it could not solve:\nthe total is wrong[\s\S]*in common/); assert.equal(lessonOf([]), '');
  // A plan that is abandoned takes the versions of its code with it, and the plans stay.
  const plans = withWay(withWay(withWay(one, { what: 'plan', why: 'P1' }), { what: 'code', why: 'C2' }), { what: 'plan', why: 'P2' });
  assert.deepEqual(plans.map((w) => w.why), ['P1', 'P2']); assert.match(lessonOf(plans), /^A first plan was followed to its end/);
  assert.ok(lessonOf(Array.from({ length: 4 }, () => ({ what: 'plan', did: 'd'.repeat(9e3), why: 'w'.repeat(9e3) })).reduce((a, w) => withWay(a, w), [])).length < 20_000, 'it leaves room for the work');
});
test('a failure that comes back is known, whatever its duration and its folder', () => {
  assert.ok(sameFailure('not ok 1 - doubles (12.5 ms) at /tmp/a1/test/x.test.mjs:4', 'not ok 1 - doubles (9 ms) at /tmp/b2/test/x.test.mjs:7'));
  assert.ok(!sameFailure('expected a list', 'expected a number')); assert.ok(!sameFailure('', ''), 'nothing said is not a failure');
});
const FLOW = [{ step: 'plan', agent: 'a' }, { step: 'test', agent: 'a' }, { step: 'code', agent: 'a', restarts: 1 }, { step: 'review', agent: 'b' }];
test('sama gives one task other ways and a reader for its plan, and its graph is still proved to end', () => {
  const shape = reshaped(undefined, { loops: {}, body: 'x', effort: 'sama' }); const flow = shapedFlow(FLOW, shape); const at = (n) => flow.find((s) => s.step === n);
  assert.deepEqual([at('spec').tries, at('code').restarts, at('plan').restarts], [3, 2, 2]); assert.deepEqual(graphProblems(graphOf(flow, { shape })), []);
  assert.equal(ceilingOf(flow, { shape }).starts, 9); assert.match(shapeText(shape), /spec 3 \(sama\), another way 2 time\(s\) from the tests and 2 from the plan \(sama\)/);
  assert.equal(shapedFlow([{ step: 'code', restarts: 5 }], shape)[0].restarts, 5, 'a setting that allows more keeps it');
  assert.equal(shapeOf({ body: 'x', effort: 'max' }).ways, undefined); assert.equal(shapeOf({ body: 'Loops: spec 5', effort: 'sama' }).limits.spec, 5, 'the words of a person speak over it');
  // Said since: one more revision. Not said any more: nothing is taken away under a task.
  const plain = reshaped(undefined, { loops: {}, body: 'x' }); const more = reshaped(plain, { loops: {}, body: 'x', effort: 'sama' });
  assert.deepEqual([more.revision, more.ways], [2, SAMA.ways]); assert.equal(reshaped(more, { loops: {}, body: 'x' }), more); assert.equal(plain.ways, undefined);
});
