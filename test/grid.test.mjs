// A workbook that is changed: the formulas follow what they name, and nothing that somebody wrote is lost but what they removed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { counting, dayOf, isFormula } from '../src/office/cells.mjs';
import { cellsOf, columnsAdded, columnSet, columnsGone, emptied, filled, meant, pasted, relative, spread, rowsAdded, rowsGone, sheetAdded, sheetGone, sheetMoved, sheetNamed, sorted, taken, totalled, wholeBook, wordsOf, written } from '../src/office/grid.mjs';
import { sheetProblems } from '../src/office/xlsx.mjs';

const book = () => ({ title: 'T', sheets: [
  { name: 'Costs', columns: [{ header: 'What', type: 'text' }, { header: 'N', type: 'integer' }, { header: 'Price', type: 'money' }, { header: 'Total', type: 'money', formula: '=B{row}*C{row}' }], rows: [['a', 1, 10], ['b', 2, 20], ['c', 3, 30]], total: ['Total', '=SUM(B2:B4)', null, '=SUM(D2:D{last})'] },
  { name: 'My sums', columns: [{ header: 'What', type: 'text' }, { header: 'V', type: 'number' }], rows: [['third', "=Costs!C4"], ['all', '=SUM(Costs!$C$2:$C$4)+LEN("Costs!C4")'], ['grand', '=Costs!D5']] },
] });
const f = (b, i = 1) => b.sheets[i].rows.map((r) => r[1]); const v = (b, i, r, c) => counting(b).at(i, r, c); const fine = (b) => assert.deepEqual(sheetProblems(b), []);

test('lines that come in or go: every formula follows, in its sheet and in the others', () => {
  const b = book(); fine(b); assert.equal(v(b, 0, 4, 3), 140); assert.equal(v(b, 1, 3, 1), 140);
  const more = rowsAdded(b, 0, 1, 2); fine(more); assert.deepEqual(f(more), ['=Costs!C6', '=SUM(Costs!$C$2:$C$6)+LEN("Costs!C4")', '=Costs!D7']); assert.equal(more.sheets[0].total[1], '=SUM(B2:B6)'); assert.equal(v(more, 0, 6, 3), 140);
  const less = rowsGone(b, 0, 0, 1); fine(less); assert.deepEqual(f(less), ['=Costs!C3', '=SUM(Costs!$C$2:$C$3)+LEN("Costs!C4")', '=Costs!D4']); assert.equal(v(less, 0, 3, 3), 130);
  const lost = rowsGone(b, 0, 2, 1); assert.equal(f(lost)[0], '=#REF!'); assert.deepEqual(v(lost, 1, 1, 1), { error: '#REF!' }); assert.match(sheetProblems(lost)[0], /counts a place that was removed/);
  // A line at the end is in the total, whether it is written "{last}" or not.
  const end = written(b, 0, [{ r: 3, c: 0, v: 'd' }, { r: 3, c: 1, v: 1 }, { r: 3, c: 2, v: 5 }]); assert.equal(end.sheets[0].total[1], '=SUM(B2:B5)'); assert.equal(v(end, 0, 5, 3), 145); assert.equal(v(end, 0, 5, 1), 7); assert.deepEqual(f(end).slice(1), ['=SUM(Costs!$C$2:$C$5)+LEN("Costs!C4")', '=Costs!D6']);
  const none = rowsGone(b, 0, 0, 3); assert.deepEqual(none.sheets[0].rows, [[]]); assert.equal(rowsGone(b, 0, 9, 1), b); assert.deepEqual(b, book(), 'what was there is not touched');
});
test('columns that come in or go, and one is always left', () => {
  const b = book(); const more = columnsAdded(b, 0, 1, 2); fine(more); assert.deepEqual(more.sheets[0].columns.map((c) => c.header), ['What', 'Column', 'Column 2', 'N', 'Price', 'Total']); assert.equal(more.sheets[0].columns[5].formula, '=D{row}*E{row}'); assert.deepEqual(more.sheets[0].total, ['Total', null, null, '=SUM(D2:D4)', null, '=SUM(F2:F{last})']); assert.equal(v(more, 1, 3, 1), 140);
  const less = columnsGone(b, 0, 0, 1); fine(less); assert.equal(less.sheets[0].columns[2].formula, '=A{row}*B{row}'); assert.equal(v(less, 1, 3, 1), 140); assert.equal(columnsGone(b, 0, 1, 1).sheets[0].columns[2].formula, '=#REF!*B{row}'); assert.equal(columnsGone(b, 0, 0, 4), b);
  assert.deepEqual(columnSet(b, 0, 3, { formula: undefined, currency: 'USD' }).sheets[0].columns[3], { header: 'Total', type: 'money', currency: 'USD' });
});
test('a cell takes what was meant: a formula in small letters, a figure with a comma, a day', () => {
  assert.equal(meant('=sum(b2:b4)&"Ab"&\'My sums\'!b2&{row}', {}), '=SUM(B2:B4)&"Ab"&\'My sums\'!B2&{row}'); assert.equal(meant('1 234,5', { type: 'money' }), 1234.5); assert.equal(meant('31/01/2027', { type: 'date' }), '2027-01-31'); assert.equal(meant(' ', {}), null);
  const b = written(book(), 0, [{ r: -1, c: 0, v: ' New  name ' }, { r: -1, c: 1, v: '' }, { r: 'total', c: 2, v: '=C2' }, { r: 0, c: 3, v: 7 }]); assert.deepEqual(b.sheets[0].columns.slice(0, 2).map((c) => c.header), ['New name', 'N']); assert.equal(b.sheets[0].total[2], '=C2'); assert.equal(v(b, 0, 1, 3), 7);
  const back = emptied(b, 0, { r: 0, c: 3, rows: 1, columns: 1 }); assert.equal(v(back, 0, 1, 3), 10, 'the formula of the column comes back'); assert.equal(back.sheets[0].rows[0].length, 3); assert.equal(written(book(), 0, [{ r: 0, c: 5, v: 1 }]).sheets[0].columns.length, 6);
});
test('what is copied here keeps its formulas, moved by as much; "$" holds a place', () => {
  assert.equal(relative('=B2*$C$2+B$2+$B2+SUM(A1:B2)&"B2"', 2, 1), '=C4*$C$2+C$2+$B4+SUM(B3:C4)&"B2"'); assert.equal(relative('=A1', -1, 0), '=#REF!'); assert.equal(relative('=B{row}+LOG10(B2)', 1, 0), '=B{row}+LOG10(B3)');
  const b = written(book(), 1, [{ r: 3, c: 0, v: 'x' }, { r: 3, c: 1, v: '=B2+1' }]); const more = pasted(b, 1, { r: 4, c: 1, rows: 2, columns: 1 }, taken(b, 1, { r: 3, c: 1, rows: 1, columns: 1 })); assert.deepEqual(f(more).slice(3), ['=B2+1', '=B3+1', '=B4+1']);
  assert.deepEqual(f(filled(written(b, 1, [{ r: 5, c: 1, v: null }]), 1, { r: 3, c: 1, rows: 3, columns: 1 })).slice(3), ['=B2+1', '=B3+1', '=B4+1']); assert.deepEqual(filled(b, 1, { r: 3, c: 0, rows: 1, columns: 2 }, 'right').sheets[1].rows[3], ['x', 'x']);
});
test('a formula goes to its whole column: said once when it looks along its line, line by line when it does not', () => {
  const along = spread(written(book(), 0, [{ r: 1, c: 3, v: '=B3*C3*$B$2' }]), 0, 1, 3); assert.equal(along.sheets[0].columns[3].formula, '=B{row}*C{row}*$B$2'); assert.ok(along.sheets[0].rows.every((r) => r.length < 4)); assert.equal(v(along, 0, 3, 3), 90); assert.equal(v(rowsAdded(along, 0, 0), 0, 4, 3), 90);
  const down = spread(written(book(), 1, [{ r: 0, c: 1, v: 1 }, { r: 1, c: 1, v: '=B2+1' }]), 1, 1, 1); assert.deepEqual(f(down), ['=#REF!+1'.replace('#REF!', 'B1'), '=B2+1', '=B3+1']); assert.equal(spread(book(), 0, 0, 0).sheets[0].columns[0].formula, undefined);
});
test('what comes from another program is read by the type of its column, and makes the lines and columns it needs', () => {
  assert.deepEqual(cellsOf('a\t"b\n""c"""\r\n1\t\r\n'), [['a', 'b\n"c"'], ['1', '']]); assert.deepEqual(cellsOf('"open\tb'), [['"open', 'b']]); assert.deepEqual(cellsOf('"a"b\tc'), [['"a"b', 'c']]); assert.deepEqual(cellsOf(''), [['']]);
  const cells = [['a', 'b\tc'], [null, 'say "x"'], [1.5, 'l\nm']]; assert.deepEqual(cellsOf(wordsOf(cells)), [['a', 'b\tc'], ['', 'say "x"'], ['1.5', 'l\nm']]);
  const b = pasted(book(), 0, { r: 2, c: 1 }, { cells: cellsOf('4\t"1 000,50"\t\t12\tx\n5\t7\t\t13\ty') }, { words: true }); assert.deepEqual(b.sheets[0].rows.slice(2), [['c', 4, 1000.5, null, 12, 'x'], [null, 5, 7, null, 13, 'y']]); assert.deepEqual(b.sheets[0].columns.slice(4).map((c) => c.type), ['number', 'text']); fine(b); assert.equal(v(b, 0, 4, 3), 35);
});
test('lines are sorted by what a column holds, unless a formula names one of them', () => {
  const b = { sheets: [{ ...book().sheets[0], rows: [['b', 2, 20], ['a10', 1, 10], [null, null], ['a9', 3, 30]] }] }; b.sheets[0].total = ['Total', '=SUM(B2:B5)', null, null]; const go = (c, down) => sorted(b, 0, (r) => counting(b).at(0, r + 1, c), down).sheets[0].rows.map((r) => r[0] ?? '');
  assert.deepEqual(go(0), ['a9', 'a10', 'b', '']); assert.deepEqual(go(0, true), ['b', 'a10', 'a9', '']); assert.deepEqual(go(1), ['a10', 'b', 'a9', '']); assert.equal(sorted(book(), 0, () => 1), null);
});
test('a total comes and goes, and a sheet is added, named, moved and removed', () => {
  const { total, ...bare } = book().sheets[0]; const b = { sheets: [bare] }; const on = totalled(b, 0, true); assert.deepEqual(on.sheets[0].total, ['Total', '=SUM(B2:B{last})', '=SUM(C2:C{last})', '=SUM(D2:D{last})']); fine(on); assert.deepEqual(totalled(on, 0, false), b); assert.equal(f(totalled(book(), 0, false))[2], '=#REF!'); assert.ok(total);
  const n = sheetNamed(book(), 0, 'What it costs: 2027'); assert.equal(n.sheets[0].name, 'What it costs 2027'); assert.equal(f(n)[0], "='What it costs 2027'!C4"); fine(n); assert.equal(v(n, 1, 3, 1), 140); assert.equal(sheetNamed(book(), 0, 'my SUMS').sheets[0].name, 'my SUMS 2'); fine(sheetAdded(book()));
  assert.equal(f(sheetGone(book(), 0), 0)[0], '=#REF!'); assert.equal(sheetGone({ sheets: [bare] }, 0).sheets.length, 1); assert.deepEqual(sheetMoved(book(), 0, 1).sheets.map((s) => s.name), ['My sums', 'Costs']);
});
test('a workbook written by hand that misses something is drawn all the same', () => {
  for (const odd of [{}, { sheets: [] }, { sheets: [null, 3, { name: 5, columns: ['a', null, {}], rows: 'x' }, { rows: [null, [1]] }] }]) { const w = wholeBook(odd); for (const s of w.sheets) { assert.equal(typeof s.name, 'string'); assert.ok(s.columns.every((c) => typeof c.header === 'string') && s.columns.length > 0 && s.rows.length > 0); } counting(w).at(0, 1, 0); }
  assert.deepEqual(wholeBook(book()), book());
});
test('three thousand changes at random: what a formula gives does not change when lines and columns only move', () => {
  let s = 11; const next = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; const some = (n) => Math.floor(next() * n);
  for (let turn = 0; turn < 60; turn += 1) {
    let b = book(); const want = [140, 6, 30, 60 + 8]; for (let k = 0; k < 50; k += 1) { const i = some(2); const sh = b.sheets[i]; if (next() < 0.55) b = rowsAdded(b, i, some(sh.rows.length), 1 + some(3)); else if (sh.columns.length < 30) b = columnsAdded(b, i, some(sh.columns.length + 1), 1 + some(2)); if (next() < 0.1) b = sheetNamed(b, some(2), `n${some(99)} x`); }
    const c = counting(b); const all = b.sheets.flatMap((sh, i) => [...sh.rows, sh.total ?? []].flatMap((r, y) => r.flatMap((x, k) => (isFormula(x) ? [c.at(i, y + 1, k)] : [])))); for (const w of want) assert.ok(all.includes(w), `${turn}: ${w} in ${JSON.stringify(all.slice(-8))}`); assert.ok(!all.some((x) => x?.error), JSON.stringify(all.filter((x) => x?.error)));
  }
  const t0 = Date.now(); const large = { sheets: [{ name: 'L', columns: Array.from({ length: 10 }, (_, k) => ({ header: `h${k}`, type: 'number' })), rows: Array.from({ length: 20_000 }, (_, r) => Array.from({ length: 10 }, (_x, k) => (k === 9 ? `=A${r + 2}+1` : r))) }] }; const l = rowsAdded(large, 0, 5, 1); assert.equal(l.sheets[0].rows[20_000][9], '=A20002+1'); assert.ok(Date.now() - t0 < 4000, `${Date.now() - t0} ms`); assert.ok(dayOf('2027-01-01'));
});
