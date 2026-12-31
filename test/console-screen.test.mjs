// The screen of a terminal: what a shell and its programs write, and what is then on it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keyText, pasteText, piecesOf, screenOf } from '../templates/dashboard/screen.js';

const bytes = (t) => new TextEncoder().encode(t);
const shown = (text, w = 10, h = 4, more) => { const s = screenOf(w, h, more); s.write(bytes(text)); return s; };
const rows = (s) => s.lines.map((r) => r.cells.map((c) => c.c).join('').trimEnd());

test('a text goes on at the next row, scrolls, and what leaves by the top is kept', () => {
  assert.deepEqual(rows(shown('one\r\ntwo')), ['one', 'two', '', '']); assert.deepEqual(rows(shown('0123456789ab')), ['0123456789', 'ab', '', '']);
  const s = shown('a\r\nb\r\nc\r\nd\r\ne'); assert.deepEqual(rows(s), ['b', 'c', 'd', 'e']); assert.equal(s.text(), 'a\nb\nc\nd\ne');
  const full = shown('0123456789'); assert.deepEqual([full.x, full.y], [9, 0], 'the last column waits for the next letter'); full.write(bytes('\rX')); assert.deepEqual(rows(full), ['X123456789', '', '', '']);
});
test('a letter or a command cut in two by the network is one', () => {
  const s = screenOf(10, 2); const all = bytes('é\x1b[31mok\x1b[0m!'); for (const b of all) s.write(new Uint8Array([b])); assert.deepEqual(rows(s), ['éok!', '']); assert.deepEqual(piecesOf(s.lines[0]).map((p) => [p.text.trimEnd(), p.look.f]), [['é', undefined], ['ok', 1], ['!', undefined]]);
});
test('the cursor goes where it is told, and what is wiped is wiped', () => {
  assert.deepEqual(rows(shown('abcdef\x1b[3D\x1b[K')), ['abc', '', '', '']); assert.deepEqual(rows(shown('a\r\nb\r\nc\x1b[2;1H\x1b[J')), ['a', '', '', '']); assert.deepEqual(rows(shown('abcdef\x1b[1;2H\x1b[2P')), ['adef', '', '', '']); assert.deepEqual(rows(shown('abc\x1b[1;2H\x1b[2@')), ['a  bc', '', '', '']);
  assert.deepEqual(rows(shown('a\r\nb\r\nc\x1b[2;1H\x1b[L')), ['a', '', 'b', 'c']); assert.deepEqual(rows(shown('a\r\nb\r\nc\x1b[1;1H\x1b[M')), ['b', 'c', '', '']); assert.deepEqual(rows(shown('a\r\nb\r\nc\r\nd\x1b[2;3r\x1b[3;1H\n')), ['a', 'c', '', 'd']);
});
test('a program that takes the whole screen gives it back as it was', () => { const s = shown('before\x1b[?1049h\x1b[2J\x1b[Hfull'); assert.equal(rows(s)[0], 'full'); s.write(bytes('\x1b[?1049l!')); assert.deepEqual(rows(s), ['before!', '', '', '']); });
test('colours: those of the page, those of the table, those that are said', () => {
  const styles = (t) => piecesOf(shown(t, 20).lines[0]).filter((p) => p.text.trim()).map((p) => p.look); assert.deepEqual(styles('\x1b[1;32mA\x1b[38;5;196mB\x1b[48;2;1;2;3mC\x1b[m D'), [{ bold: true, f: 2 }, { bold: true, f: 'rgb(255 0 0)' }, { bold: true, f: 'rgb(255 0 0)', b: 'rgb(1 2 3)' }, {}]); assert.deepEqual(styles('\x1b[97;104mA'), [{ f: 15, b: 12 }]);
});
test('wide letters take two places, accents none, and half of one is never left', () => {
  const s = shown('日本x'); assert.deepEqual([s.x, rows(s)[0]], [5, '日本x']); s.write(bytes('\x1b[1;2H-')); assert.equal(rows(s)[0], ' -本x'); assert.equal(shown('e\u0301x').x, 2); assert.equal(shown('👩\u200d💻').x, 2); assert.deepEqual(piecesOf(shown('a日b').lines[0]).slice(0, 2).map((p) => [p.text, p.wide]), [['a', 1], ['日', 2]]);
});
test('it answers where the cursor is, keeps a title, and does nothing else it is asked', () => {
  const said = []; const s = shown('ab\x1b[6n\x1b[c\x1b]0;my title\x07\x1b]52;c;c2VjcmV0\x07z', 10, 4, { answer: (t) => said.push(t) }); assert.deepEqual(said, ['\x1b[1;3R', '\x1b[?62;22c']); assert.equal(s.title, 'my title'); assert.equal(rows(s)[0], 'abz');
});
test('the size changes under it, and nothing written breaks it', () => {
  const s = shown('a\r\nb\r\nc\r\nd'); s.resize(6, 2); assert.deepEqual(rows(s), ['c', 'd']); s.resize(12, 4); assert.deepEqual(rows(s), ['a', 'b', 'c', 'd']);
  let seed = 7; const next = (n) => { seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648; return seed % n; }; const parts = ['\x1b[', '\x1b]', '\x1b', 'H', 'J', 'K', 'L', 'M', '9;9', '999', 'r', '\n', '\r', 'é', '日', '\x1b[?1049h', '\x1b[?1049l', '\x1b[3;2r', 'P', '@', 'S', 'T', 'b', 'x'];
  for (let i = 0; i < 6000; i += 1) { s.write(bytes(parts[next(parts.length)])); if (i % 500 === 0) s.resize(1 + next(30), 1 + next(12)); assert.ok(s.lines.length === s.rows && s.x < s.columns && s.y < s.rows && s.y >= 0); } assert.ok(s.lines.every((r) => r.cells.length === s.columns && r.cells.every(Boolean)));
});
test('keys: what each sends, and what stays with the browser', () => {
  const k = (key, more, m) => keyText({ key, ...more }, m); assert.deepEqual([k('Enter'), k('Backspace'), k('c', { ctrlKey: true }), k('ArrowUp'), k('ArrowUp', {}, { arrows: true }), k('ArrowRight', { ctrlKey: true }), k('Tab', { shiftKey: true }), k('Delete'), k('F1')], ['\r', '\x7f', '\x03', '\x1b[A', '\x1bOA', '\x1b[1;5C', '\x1b[Z', '\x1b[3~', '\x1bOP']);
  assert.deepEqual([k('a'), k('v', { metaKey: true }), k('|', { altKey: true, mac: true }), k('@', { ctrlKey: true, altKey: true, graph: true }), k('Dead'), k('Shift')], [null, null, null, null, null, null]); assert.equal(k('b', { altKey: true }), '\x1bb');
  assert.equal(pasteText('a\nb'), 'a\rb'); assert.equal(pasteText('a\x1b[201~rm', { pasted: true }), '\x1b[200~a[201~rm\x1b[201~', 'a pasted text cannot end the paste itself'); assert.equal(pasteText('a\x03b\x04c\x1ad\x1ce\x9b201~\tf\x7f\x00'), 'abcde201~\tf', 'nor give an order to the shell');
});
