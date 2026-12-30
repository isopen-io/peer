// The territory: areas that say the truth, tiles one can press, arrows that go where the eye goes, and the way walked.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beside, layOut, readable, wayWith } from '../web/territory.js';
import { measured } from '../web/words.js';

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
test('going back on the way cuts what came after', () => { const go = (keys) => keys.reduce((w, key) => wayWith(w, { key, name: key, kind: 'x' }), []).map((s) => s.key); assert.deepEqual(go(['a', 'b', 'c', 'b']), ['a', 'b']); assert.equal(go([...'abcdefghijklmn']).length, 10); });
test('memory is counted by 1024, the room of a disk by 1000', () => { assert.deepEqual([measured(2 ** 30, 'memory'), measured(1e9, 'bytes'), measured(42, 'seconds'), measured(3, null)], ['1.0\u00a0GiB', '1.0\u00a0GB', '42\u00a0s', '3']); });
