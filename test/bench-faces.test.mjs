import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

process.env.PEER_HOME = mkdtempSync(join(tmpdir(), 'peer-faces-'));
const { benchFaces, faceReport } = await import('../src/bench-faces.mjs');

const pairs = (n, person, answer, by = 'eyes') => Array.from({ length: n }, () => ({ by, person, answer }));
test('a model that sees is reliable only when it agrees often, and has seen faces that changed', () => {
  const [good] = faceReport([...pairs(38, 'yes', 'yes'), ...pairs(9, 'no', 'no'), ...pairs(2, 'no', 'yes'), ...pairs(1, 'yes', 'no'), ...pairs(4, 'yes', 'unsure'), ...pairs(2, 'unsure', 'no'), ...pairs(1, 'no', null)]);
  assert.deepEqual([good.pairs, good.agree, good.silent, good.different, good.caught, good.wronged, good.reliable], [50, 47, 5, 12, 9, 1, true]);
  assert.equal(faceReport([...pairs(60, 'yes', 'yes'), ...pairs(6, 'no', 'yes')])[0].reliable, false, 'it always says yes');
  assert.equal(faceReport([...pairs(100, 'yes', 'yes'), ...pairs(10, 'no', 'yes')])[0].reliable, false, 'nine times out of ten, and blind to every change');
  assert.equal(faceReport([...pairs(30, 'yes', 'yes'), ...pairs(15, 'no', 'no')])[0].reliable, false, 'too few');
  assert.deepEqual(faceReport([...pairs(1, 'yes', 'yes', 'a'), ...pairs(1, 'yes', 'no', 'b')]).map((r) => r.by), ['a', 'b']);
  assert.equal(faceReport(pairs(3, 'yes', 'unsure'))[0].reliable, false);
});
test('without a pair it says how to get one, and refuses what it does not know', async () => {
  await assert.rejects(benchFaces([]), /peer bench faces add/);
  for (const wrong of [['add'], ['judge', 'x'], ['toString'], ['report', 'a', 'b']]) await assert.rejects(benchFaces(wrong), /usage: peer bench faces/);
  assert.deepEqual(readdirSync(process.env.PEER_HOME), []);
});
