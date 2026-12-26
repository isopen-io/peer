import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { plainPicture, readAcceptance } from '../src/rules.mjs';
import { beyond, blank, compare, differenceFinding, forModel, lookFinding, mark, readLooks, readPicture, sayDifference, sideBySide, writePicture } from '../src/visual.mjs';

const WHITE = [255, 255, 255];
const withBlock = (x, y, w, h, colour = [0, 0, 0], [width, height] = [100, 200]) => {
  const p = blank(width, height, WHITE);
  for (let j = y; j < y + h; j += 1) for (let i = x; i < x + w; i += 1) p.data.set(colour, (j * width + i) * 4);
  return p;
};
const at = (p, x, y) => [...p.data.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 3)];

test('two identical screens do not differ', () => {
  const r = compare(withBlock(10, 10, 20, 20), withBlock(10, 10, 20, 20));
  assert.deepEqual(r, { percent: 0, box: null, resized: null });
  assert.equal(beyond(r, 0), false); assert.equal(sayDifference(r), 'identical');
});
test('something that moved is found: how much, and where', () => {
  const r = compare(withBlock(10, 10, 20, 20), withBlock(15, 10, 20, 20));
  assert.deepEqual(r.box, { x: 10, y: 10, width: 25, height: 20 });
  assert.equal(r.percent, 1);
  assert.match(sayDifference(r), /^1\.00 % .* inside 25×20 at \(10,10\)$/);
});
test('a tolerance silences noise, and a shade is none', () => {
  const noise = compare(withBlock(10, 10, 20, 20), withBlock(10, 10, 21, 20));
  assert.equal(beyond(noise, 0.5), false); assert.equal(beyond(noise), true);
  assert.equal(beyond(compare(blank(300, 200), withBlock(10, 10, 5, 5, [0, 0, 0], [300, 200]))), false);
  assert.equal(compare(blank(9, 9, [100, 100, 100]), blank(9, 9, [110, 100, 100])).percent, 0);
});
test('a screen of another size differs, whatever the tolerance', () => {
  const r = compare(blank(100, 200), blank(100, 201));
  assert.equal(beyond(r, 100), true);
  assert.deepEqual(r.box, { x: 0, y: 200, width: 100, height: 1 });
  assert.match(sayDifference(r), /100×200 became 100×201/);
  assert.deepEqual(compare(blank(10, 20), blank(20, 10)).box, { x: 0, y: 0, width: 20, height: 20 });
});
test('a PNG is read back as it was written, and by the other writer of Peer', () => {
  const p = withBlock(3, 4, 5, 6, [1, 2, 3]);
  assert.deepEqual(readPicture(writePicture(p)), p);
  assert.deepEqual(at(readPicture(plainPicture([9, 8, 7])), 60, 60), [9, 8, 7]);
});
test('a picture that is broken, cut or too large is refused, never compared', () => {
  const good = writePicture(blank(4, 4));
  for (const bad of [null, Buffer.from('PNG'), good.subarray(0, 60), Buffer.concat([good.subarray(0, 8), good.subarray(33)])]) assert.throws(() => readPicture(bad), /cannot be read/);
  const huge = Buffer.from(good); huge.writeUInt32BE(100_000_000, 16); assert.throws(() => readPicture(huge), /100000000×4/);
  // What unpacks to more than its header says stops there.
  const flat = deflateSync(Buffer.alloc(50_000_000)); const size = Buffer.alloc(4); size.writeUInt32BE(flat.length);
  assert.throws(() => readPicture(Buffer.concat([good.subarray(0, 33), size, Buffer.from('IDAT'), flat, Buffer.alloc(4), good.subarray(-12)])), /larger than/);
});
test('a model gets a picture of a sensible size, both sides framed, with a number under it', () => {
  assert.deepEqual([forModel(blank(1206, 2622)).width, forModel(blank(1206, 2622)).height], [603, 1311]);
  assert.equal(forModel(blank(402, 874)).width, 402);
  const sheet = sideBySide(withBlock(40, 40, 20, 20), withBlock(45, 40, 20, 20), { x: 40, y: 40, width: 25, height: 20 });
  assert.equal(sheet.width, 224);
  assert.deepEqual(at(sheet, 36, 36), [230, 0, 40]); assert.deepEqual(at(sheet, 124 + 36, 36), [230, 0, 40]);
  const [one, two] = [mark(blank(402, 874), 1234), mark(blank(402, 874), 1284)];
  assert.ok(one.height > 874); assert.ok(compare(one, two).box.y > 874);
});

const VERDICT = (more) => `I looked.\nVERDICT: ${JSON.stringify({ criteria: [{ criterion: 'c', state: 'proven', seen: 's' }], ...more })}`;
const PICTURES = [{ name: 'screen-1.png', mark: 4821 }, { name: 'visual-home.png', mark: 1003 }];
test('having looked is shown by the number in the picture, not by saying so', () => {
  assert.deepEqual(readLooks(VERDICT({ looked: { 'screen-1.png': '4821', 'visual-home.png': 9999 } }), PICTURES).opened, ['screen-1.png']);
  for (const looked of [undefined, true, ['screen-1.png'], { 'screen-1.png': true }, { __proto__: 1 }]) assert.deepEqual(readLooks(VERDICT({ looked }), PICTURES).opened, []);
  assert.deepEqual(readLooks('I looked, all is well', PICTURES).opened, []);
  assert.equal(readAcceptance(VERDICT({ looked: { a: 1 } }))[0].state, 'proven');
});
test('a model that cannot see is recorded as such, and so is one that did not look', () => {
  assert.match(lookFinding('web', false, [], []).seen, /vision unavailable/);
  assert.deepEqual([lookFinding('web', false, [], []), lookFinding('web', true, [], []), lookFinding('web', true, PICTURES, []), lookFinding('web', true, PICTURES, ['screen-1.png'])].map((f) => f.state), ['unverifiable', 'unverifiable', 'unverifiable', 'proven']);
});
test('a difference is judged by whoever opened it; otherwise it is left to a human', () => {
  const shot = { platform: 'web', name: 'home', picture: 'visual-home.png', said: '3.00 % differ', beyond: true, tolerance: 0.5 };
  const say = (answer, more = {}) => differenceFinding(shot, { sees: true, opened: ['visual-home.png'], ...readLooks(VERDICT({ looked: { 'visual-home.png': 1003 }, differences: { home: answer } }), PICTURES), ...more });
  assert.equal(say({ intended: true, why: 'the issue asks for it' }).state, 'proven');
  const refused = say({ intended: false, why: 'the title\nis cut, closes #12 `@me`' });
  assert.equal(refused.state, 'false'); assert.match(refused.seen, /^3\.00 % differ\. Not asked for: the title is cut, closes 12 me$/);
  for (const answer of [undefined, {}, { intended: 'yes', why: 'x' }, { intended: true }]) assert.equal(say(answer).state, 'unverifiable');
  assert.equal(say({ intended: true, why: 'x' }, { opened: [] }).state, 'unverifiable');
  assert.equal(say({ intended: true, why: 'x' }, { sees: false }).state, 'unverifiable');
  assert.equal(differenceFinding({ ...shot, beyond: false }, { sees: false, opened: [], differences: {} }).state, 'proven');
  assert.equal(differenceFinding({ platform: 'web', name: 'home', why: 'the base does not open' }, { sees: true, opened: [], differences: {} }).state, 'unverifiable');
});
