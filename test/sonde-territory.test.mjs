// The territory: areas that say the truth, tiles one can press, arrows that go where the eye goes, and the way walked.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beside, layOut, readable } from '../templates/dashboard/sonde/territory.js';
import { foldedTo, walkedTo } from '../templates/dashboard/sonde/trail.js';
import { measured } from '../templates/dashboard/sonde/words.js';

const BOX = { w: 600, h: 400 };
test('each area is its weight, all of the box is used, and nothing covers anything', () => {
  const weights = [6, 6, 4, 3, 2, 2, 1]; const r = layOut(weights, BOX); r.forEach((b, i) => assert.ok(Math.abs(b.w * b.h - (weights[i] / 24) * 240_000) < 1e-6)); assert.ok(r.every((b) => Math.max(b.w / b.h, b.h / b.w) < 3));
  assert.ok(r.every((b) => b.x >= 0 && b.y >= 0 && b.x + b.w <= 600 + 1e-9 && b.y + b.h <= 400 + 1e-9)); for (const [i, a] of r.entries()) for (const b of r.slice(i + 1)) assert.ok(a.x + a.w <= b.x + 1e-9 || b.x + b.w <= a.x + 1e-9 || a.y + a.h <= b.y + 1e-9 || b.y + b.h <= a.y + 1e-9);
  assert.deepEqual([layOut([], BOX), layOut([0, 0], BOX), layOut([1], { w: 0, h: 5 })], [[], [], []]);
});
test('what is too small to be pressed is put together, and never one thing alone', () => {
  const parts = [100, 50, 0.01, 0.01, 0].map((n) => ({ n })); assert.deepEqual([readable(parts, (p) => p.n, BOX).shown.length, readable(parts, (p) => p.n, BOX).small.length], [2, 2]); assert.equal(readable(parts.slice(0, 3), (p) => p.n, BOX).shown.length, 3);
});
test('an arrow goes to the neighbour on that side, and stays at the edge', () => {
  const r = [{ x: 0, y: 0, w: 5, h: 10 }, { x: 5, y: 0, w: 5, h: 5 }, { x: 5, y: 5, w: 5, h: 5 }]; assert.deepEqual([beside(r, 1, 'ArrowDown'), beside(r, 2, 'ArrowUp'), beside(r, 2, 'ArrowLeft'), beside(r, 0, 'ArrowLeft'), beside(r, 1, 'ArrowUp')], [2, 1, 0, 0, 1]);
});
const walk = (keys) => keys.reduce((w, key) => walkedTo(w, { key, name: key, kind: 'x' }), { steps: [], at: -1 }); const seen = (w) => [w.steps.map((s) => s.key).join(''), w.at];
test('going back keeps what came after, and something new from there replaces it', () => { assert.deepEqual(seen(walk([...'abcb'])), ['abc', 1]); assert.deepEqual(seen(walk([...'abcbc'])), ['abc', 2]); assert.deepEqual(seen(walk([...'abcbd'])), ['abd', 2]); assert.equal(walk(Array.from({ length: 50 }, (_, i) => `k${i}`)).steps.length, 40); });
test('a trail shows what has room: the last steps first, and the others are behind "…"', () => {
  const w = [100, 100, 100, 100, 100]; const cut = (room, more) => foldedTo(w, room, { dots: 30, ...more });
  assert.deepEqual(cut(500), [0, 5]); assert.deepEqual(cut(499), [1, 5]); assert.deepEqual(cut(240), [3, 5]); assert.deepEqual(cut(10), [4, 5], 'one step is always there, cut short by the page'); assert.deepEqual(foldedTo([], 100), [0, 0]);
  assert.deepEqual(cut(500, { tail: true }), [1, 5], 'a "…" that stays at the end takes its room too'); assert.deepEqual(cut(530, { tail: true }), [0, 5]);
});
test('pressing "…" unfolds that side and folds the other one, and every step can be reached', () => {
  const w = Array(12).fill(100); const at = (hold) => foldedTo(w, 400, { dots: 30, hold }); let [from, to] = at({ at: 11, side: 'before' }); assert.deepEqual([from, to], [9, 12]); const met = new Set();
  for (let i = 0; i < 9 && from > 0; i += 1) { for (let k = from; k < to; k += 1) met.add(k); const was = from; [from, to] = at({ at: from - 1, side: 'before' }); assert.ok(from < was && to < 12, 'the right is folded'); } for (let k = from; k < to; k += 1) met.add(k); assert.equal(met.size, 12); assert.equal(from, 0);
  const [a, b] = at({ at: to, side: 'after' }); assert.ok(a > 0 && a <= to && b > to);
});
test('memory is counted by 1024, the room of a disk by 1000', () => { assert.deepEqual([measured(2 ** 30, 'memory'), measured(1e9, 'bytes'), measured(42, 'seconds'), measured(3, null)], ['1.0\u00a0GiB', '1.0\u00a0GB', '42\u00a0s', '3']); });
