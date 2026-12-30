// What a person's codes, rights and hours are worth, with a clock that is a number.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hostOf, judged, oneMore, PER_HOUR, REST, rightsOf, twoOf, WRONG, WRONG_A_DAY } from '../src/interfaces/console/people-rules.mjs';
import { codeAt, stepAt } from '../src/interfaces/totp.mjs';

const SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; const T0 = 1_800_000_000_000; const MINUTE = 60_000;
const NEW = { key: 'k', since: 0, last: -1, wrong: [], closed: 0 };
const code = (at) => codeAt(SECRET, stepAt(at));
const bad = (at) => { const good = [-1, 0, 1].map((d) => codeAt(SECRET, stepAt(at) + d)); return ['000000', '111111', '222222', '333333'].find((c) => !good.includes(c)); };
const judge = (record, at, given = code(at), more = {}) => judged(record, { name: 'ana', secret: SECRET, at, code: given, ...more });

test('a good code serves once, wherever it served, and one that is absent or used is not a guess', () => {
  const { record, step } = judge(NEW, T0); assert.equal(step, stepAt(T0)); assert.equal(record.last, step);
  const again = judge(record, T0 + 1000); assert.match(again.refusal[1], /already used/); assert.equal(again.record, record);
  assert.match(judge(NEW, T0, code(T0), { lastStep: stepAt(T0) }).refusal[1], /already used/, 'by the phone, for example');
  const none = judged(NEW, { name: 'ana', secret: SECRET, at: T0 }); assert.equal(none.refusal[0], 401); assert.equal(none.record, NEW);
});
test('five wrong codes close it for a quarter of an hour, a good code included, and it opens again', () => {
  let r = NEW; const at = T0; let last;
  for (let i = 0; i < WRONG; i += 1) { last = judge(r, at + i, bad(at)); r = last.record; assert.equal(last.refusal[0], i < WRONG - 1 ? 401 : 429); }
  assert.match(last.alarm, /ana/); assert.equal(judge(r, at + MINUTE).refusal[0], 429); assert.equal(judge(r, at + REST - 1).step, undefined);
  const after = at + REST + 10; assert.equal(judge(r, after).step, stepAt(after));
  assert.equal(judge(r, after, bad(after)).refusal[0], 401, 'those that closed it do not close it again');
  let slow = NEW; for (let i = 0; i < 10; i += 1) { const x = judge(slow, T0 + i * 4 * MINUTE, bad(T0 + i * 4 * MINUTE)); slow = x.record; assert.equal(x.refusal[0], 401, 'four in a quarter of an hour'); }
});
test('twenty in a day remove the address; twenty in two days do not', () => {
  const run = (every) => { let r = NEW; let n = 0; for (let at = T0; r && n < 30; at += every) { const x = judge(r, at, bad(at)); if (x.refusal[0] === 429 && !x.alarm) continue; r = x.record; n += 1; } return [r, n]; };
  assert.deepEqual(run(MINUTE), [null, WRONG_A_DAY]); assert.notEqual(run(2 * 60 * MINUTE)[0], null);
});
test('the rights are those peer.yaml names, read by default, and never those of the phone alone', () => {
  assert.deepEqual(rightsOf({}), ['read']); assert.deepEqual(rightsOf({ may: ['approve', 'admin', 'talk'] }), ['talk', 'admin']); assert.deepEqual(rightsOf({ may: [] }), []);
});
test('twenty in an hour, then none until the first is an hour old', () => {
  let times = []; for (let i = 0; i < PER_HOUR; i += 1) times = oneMore(times, T0 + i);
  assert.equal(times.length, 20); assert.equal(oneMore(times, T0 + 1000), null); assert.equal(oneMore(times, T0 + 60 * MINUTE).length, 20);
});
test('an address and a host are read strictly', () => {
  const key = 'a'.repeat(64); assert.deepEqual(twoOf(`ana.${key}`), ['ana', key]);
  for (const no of [undefined, '', key, `ana.${key}b`, `ana.x.${key}`, `Ana.${key}`, `ana.${key}\n`, `.${key}`]) assert.equal(twoOf(no), null, String(no));
  assert.equal(hostOf({ host: 'Mac.Example.net:443' }), 'mac.example.net'); assert.equal(hostOf({}), '');
});
