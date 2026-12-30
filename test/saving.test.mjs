// When what is written on the page goes to Peer.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { saver } from '../templates/dashboard/saving.js';

const world = (answers = [], more = {}) => {
  const sent = []; let due = null; const said = []; const timers = { setTimeout: (f, ms) => { due = { f, ms }; return due; }, clearTimeout: (t) => { if (t === due) due = null; } };
  const s = saver({ revision: 1, timers, told: () => said.push(s?.state), send: async (r, apart) => { sent.push(apart ? `${r} apart` : r); const a = answers.shift() ?? r + 1; if (typeof a === 'function') return a(); if (a instanceof Error) throw a; return a; }, ...more });
  return { s, sent, said, due: () => due?.ms ?? null, ring: async () => { const d = due; due = null; d.f(); await new Promise((r) => { setImmediate(r); }); } };
};
const no = (code, message = 'no') => Object.assign(new Error(message), { code });

test('it is sent once, after the pause, from the revision that was read', async () => {
  const w = world(); assert.ok(!w.s.dirty()); w.s.touched(); w.s.touched(); assert.deepEqual([w.s.state, w.due(), w.sent], ['waits', 2000, []]); await w.ring(); assert.deepEqual([w.sent, w.s.state, w.s.revision, w.s.dirty()], [[1], 'saved', 2, false]);
  assert.equal(await w.s.flush(), 'saved'); assert.equal(w.sent.length, 1, 'nothing new, nothing sent');
});
test('what is written while it is on its way goes next, never at the same time', async () => {
  let free; const w = world([() => new Promise((r) => { free = r; })]); w.s.touched(); const a = w.s.flush(); w.s.touched(); assert.equal(w.s.state, 'saving'); const b = w.s.flush(); assert.equal(w.sent.length, 1); free(2); await Promise.all([a, b]); assert.deepEqual([w.sent, w.s.state, w.s.revision], [[1, 2], 'saved', 3]);
});
test('no answer: it is tried again by itself; a refusal is said, and the next words try again', async () => {
  const w = world([no('away'), no(503), no(409, 'it was removed')]); w.s.touched(); await w.ring(); assert.deepEqual([w.s.state, w.due(), w.s.dirty()], ['away', 5000, true]); await w.ring(); assert.equal(w.s.state, 'away'); await w.ring(); assert.deepEqual([w.s.state, w.s.why, w.due()], ['refused', 'it was removed', null]); w.s.touched(); await w.ring(); assert.equal(w.s.state, 'saved');
});
test('somebody else saved first: nothing goes until a person chooses', async () => {
  const w = world([no(412)]); w.s.touched(); await w.ring(); assert.equal(w.s.state, 'conflict'); w.s.touched(); assert.equal(w.due(), null); assert.equal(await w.s.flush(), 'conflict'); assert.deepEqual(w.sent, [1]); assert.equal(await w.s.over(7), 'saved'); assert.deepEqual([w.sent, w.s.revision], [[1, '7 apart'], 8]); w.s.touched(); await w.ring(); assert.equal(w.sent.at(-1), 8, 'only the one that was chosen');
  const a = world([no(412), no('away')]); a.s.touched(); await a.ring(); await a.s.over(7); await a.ring(); assert.deepEqual(a.sent, [1, '7 apart', '7 apart'], 'tried again, it is still the one that was chosen');
  const t = world([no(412)]); t.s.touched(); await t.ring(); t.s.now(7); assert.deepEqual([t.s.state, t.s.revision, t.s.dirty()], ['saved', 7, false]);
});
test('where each change needs a code nothing is sent by itself, and a box that was closed changes nothing', async () => {
  const w = world([() => null], { auto: false }); w.s.touched(); assert.deepEqual([w.due(), w.s.state], [null, 'waits']); assert.equal(await w.s.flush(), 'waits'); assert.ok(w.s.dirty()); assert.equal(await w.s.flush(), 'saved');
});
