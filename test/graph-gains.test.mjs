import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { finishes, judged, tables } from '../docs/engine/graph-gains.mjs';

const page = readFileSync(new URL('../docs/engine/graph.md', import.meta.url), 'utf8');

test('the numbers of docs/engine/graph.md are those the script calculates', () => {
  const all = tables(); all.slice(0, 3).forEach((t) => assert.ok(page.includes(t), `docs/engine/graph.md no longer says:\n${t}`));
  const [attempts, visits, starts] = all[3].match(/\d+/g); assert.match(page, new RegExp(`\\*\\*${attempts} times at most\\*\\*: ${starts} starts.*makes ${visits} visits`));
});
test('the calculation agrees with what the engine did in test/steer.test.mjs, and with what can be done by hand', () => {
  const sure = { wrong: [1, 1], missed: 0, breaks: 0 };
  const row = judged({ ...sure, together: false }); const both = judged({ ...sure, together: true });
  assert.deepEqual([row.calls, row.corrections, both.calls, both.corrections], [8, 2, 6, 1]);
  // A fault that no correction removes: three refusals, two corrections, then the task stops.
  const never = judged({ wrong: [1], missed: 1, breaks: 0, together: false }); assert.deepEqual(never, { calls: 6, corrections: 2, stopped: 1 });
  assert.equal(finishes({ deadEnd: 1, works: 1, tries: 8, starts: 1 }), 0); assert.equal(finishes({ deadEnd: 0.5, works: 1, tries: 1, starts: 2 }), 0.75);
});
