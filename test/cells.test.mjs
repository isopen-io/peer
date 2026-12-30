// What the page counts is what the program that opens the file counts: the same workbook goes to LibreOffice, cell by cell.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { after, test } from 'node:test';

const home = mkdtempSync(join(tmpdir(), 'peer-cells-')); process.env.PEER_HOME = home; after(() => rmSync(home, { recursive: true, force: true }));
const { counting, dateOf, dayOf, KNOWN, letterOf, shownAs, typed } = await import('../src/office/cells.mjs');
const { makeDocument } = await import('../src/documents.mjs'); const { officeProgram } = await import('../src/scripts.mjs'); const { run } = await import('../src/host.mjs');

const TODAY = dayOf('2026-12-30');
const col = (header, type, more = {}) => ({ header, type, ...more });
const data = { name: 'Data', columns: [col('Item', 'text'), col('Qty', 'integer'), col('Price', 'number'), col('Day', 'date'), col('Zone', 'text'), col('Rate', 'percent')], rows: [['Apple', 3, 1.005, '2027-01-31', 'North', 0.2], ['pear', 10, 2.5, '2024-02-29', 'South', 0.055], ['Plum', null, -4.25, '2026-12-01', 'north', 0], ['apple pie', 7, 1e6, null, '', 0.1], ['12', 0, 0.1, '2025-07-14', 'West', 1]] };
const FORMULAS = `1+2*3|-2^2|2^3^2|(1+2)*3|10%|50%*200|-B2|--3|1/3|0.1+0.2=0.3|0.1+0.2-0.3|1/0|"a"&"b"&3|"x"=("X")|3<"a"|TRUE=1|1<>2|"5"+1|"a"+1|B4+1|B4=0|B4=""|B4&"!"|5>=5|1e3+.5|2--1|3*-2|-B3%
SUM(B2:B6)|SUM(B2:C6)|SUM(A2:A6)|SUM(B2,B3,4)|SUM(C2:C6)-C5|AVERAGE(B2:B6)|AVERAGE(A2:A6)|MIN(B2:C6)|MAX(C2:C6)|MAX(A2:A6)|MEDIAN(B2:B6)|MEDIAN(1,2,3)|PRODUCT(B2:B3)|COUNT(A2:F6)|COUNTA(A2:F6)|COUNTBLANK(B2:B6)|COUNT(1,"a",2)|LARGE(B2:B6,2)|SMALL(B2:B6,1)|STDEV(B2:B6)|STDEVP(B2:B6)|VAR(B2:B6)
SUMIF(B2:B6,">3")|SUMIF(A2:A6,"apple*",B2:B6)|SUMIF(E2:E6,"North",B2:B6)|COUNTIF(E2:E6,"north")|COUNTIF(B2:B6,3)|COUNTIF(B2:B6,"<>3")|COUNTIF(D2:D6,">2026-01-01")|AVERAGEIF(B2:B6,">=3",C2:C6)|SUMIFS(B2:B6,E2:E6,"north",C2:C6,">0")|COUNTIFS(E2:E6,"north",B2:B6,">0")|AVERAGEIFS(C2:C6,B2:B6,">2")|SUMPRODUCT(B2:B6,C2:C6)|SUMIF(A2:A6,"zzz",B2:B6)|AVERAGEIF(B2:B6,">99")
IF(B2>2,"many","few")|IF(B4,"yes","no")|IF(1=1,5)|IF(1=2,5,6)|IFERROR(1/0,"none")|IFERROR(B2/2,0)|IF(FALSE,1/0,2)|AND(B2>1,B3>1)|OR(B2>5,B3>50)|NOT(B2=3)|IFS(B2=1,"a",B2=3,"c")|AND(TRUE,1)|IFNA(MATCH("zzz",A2:A6,0),-1)
ROUND(C2,2)|ROUND(2.5,0)|ROUND(-2.5,0)|ROUND(1234.567,-2)|ROUND(0.285,2)|ROUND(1.45,1)|ROUND(8.325,2)|ROUNDUP(1.001,2)|ROUNDUP(-1.1,0)|ROUNDDOWN(1.999,2)|ROUNDDOWN(-1.9,0)|TRUNC(-3.7)|INT(-3.5)|INT(3.9)|ABS(C4)|SIGN(C4)|SQRT(16)|SQRT(-1)|POWER(2,10)|MOD(10,3)|MOD(-10,3)|MOD(10,-3)|MOD(1,0)|MOD(5.3,1.1)|EXP(1)|LN(10)|LOG10(1000)|PI()
LEN("été")|UPPER(A3)|LOWER(A2)|TRIM("  a   b ")|LEFT(A2,3)|RIGHT(A2,2)|MID(A2,2,3)|CONCATENATE(A2,"-",B2)|CONCAT(A2:A4)|LEFT(A2)|VALUE("12.5")|ISBLANK(B4)|ISNUMBER(B2)|ISTEXT(A2)|A6&""|A6+1|LEN(B2)
DATE(2027,2,30)|DATE(2027,14,1)|YEAR(D2)|MONTH(D2)|DAY(D2)|D2-D4|D2+1|EDATE(D2,1)|EDATE(D3,12)|EOMONTH(D4,0)|EOMONTH(D4,-10)|WEEKDAY(D2)|WEEKDAY(D2,2)|WEEKDAY(D4,3)|DAYS(D2,D4)|YEAR(D5)
VLOOKUP("pear",A2:C6,2,FALSE)|VLOOKUP("PEAR",A2:C6,3,0)|VLOOKUP("none",A2:C6,2,FALSE)|MATCH("plum",A2:A6,0)|MATCH(10,B2:B6,0)|INDEX(B2:B6,2)|INDEX(A2:C6,3,1)|INDEX(A2:C6,2,3)|INDEX(B2:B6,MATCH("Plum",A2:A6,0))|HLOOKUP("Price",A1:F6,3,FALSE)|INDEX(A2:F2,3)|VLOOKUP("pear",A2:C6,9,FALSE)|MATCH(4,B2:B2,1)
PMT(0.05/12,240,200000)|PMT(0,10,100)|PMT(0.01,12,1000,0,1)|NPV(0.1,B2:B3)|Data!B2*2|SUM('Data'!B2:B3)|SUM(data!C2:C3)|XLOOKUP("pear",A2:A6,B2:B6)|XLOOKUP("no",A2:A6,B2:B6,"none")|C2/B6|B6/C2|SUM(B2:B6)/COUNT(B2:B6)|C2*F2|(C3-C2)/C2`.split(/[|\n]/);

const counted = (formulas, day = TODAY) => { const book = { sheets: [data, { name: 'Tries', columns: [col('Formula', 'text'), col('Value', 'number')], rows: formulas.map((f) => ['x', `=${f.replace(/(?<![\p{L}\p{N}_'!:"])([A-F][1-6])(:[A-F][1-6])?(?![\p{L}\p{N}_(!])/gu, 'Data!$&')}`]) }] }; const c = counting(book, { today: day }); return { book, values: formulas.map((_, i) => c.at(1, i + 1, 1)) }; };
test('each formula gives what LibreOffice gives', { skip: officeProgram() ? false : 'LibreOffice is not here' }, () => {
  const { book, values } = counted(FORMULAS); writeFileSync(join(home, 'tries.xlsx'), makeDocument('sheet', 'xlsx', JSON.stringify(book)));
  // The second sheet, figures as they are held and not as they are shown.
  const r = run(officeProgram(), [`-env:UserInstallation=${pathToFileURL(join(home, 'office'))}`, '--headless', '--convert-to', 'csv:Text - txt - csv (StarCalc):44,34,76,1,,0,false,false,false,false,false,2', '--outdir', home, join(home, 'tries.xlsx')], { timeout: 120_000 });
  const theirs = readFileSync(join(home, 'tries-Tries.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.replace(/^x,/, '').replace(/^"(.*)"$/, '$1').replaceAll('""', '"')); assert.equal(theirs.length, FORMULAS.length, r.output);
  const off = FORMULAS.flatMap((f, i) => { const v = values[i]; const t = theirs[i]; const said = v?.error ?? (typeof v === 'boolean' ? String(Number(v)) : String(v ?? '')); const same = typeof v === 'number' && t.trim() !== '' && Number.isFinite(Number(t)) ? Math.abs(v - Number(t)) <= Math.max(1e-9, Math.abs(v) * 1e-9) : said === t || (v?.error && /^(#|Err:)/.test(t)) || v?.error === '?' || (f.startsWith('XLOOKUP') && t === '#NAME?'); return same ? [] : [`=${f}: ${said} here, ${t} there`]; });
  assert.deepEqual(off, []);
});
test('nothing is given for a figure on which programs do not agree, nor for a function that is not known here', () => {
  const { values } = counted(['TRUE=1', 'YEAR(D5)', 'TEXT(B2,"0")', 'B2:B6', 'NOSUCH(1)', 'toString(1)', '1+', 'SUM(1', 'B2 B3', 'NAME', 'INDEX(A2:C6,0,2)', `${'('.repeat(20000)}1${')'.repeat(20000)}`]);
  assert.deepEqual(values, values.map(() => ({ error: '?' }))); assert.ok(KNOWN.includes('SUMIFS'));
  // At most a few formulas of the list above go uncounted.
  assert.deepEqual(FORMULAS.filter((_, i) => counted(FORMULAS).values[i]?.error === '?'), ['TRUE=1', 'YEAR(D5)']);
});
test('a circle is said, a wrong cell reaches the ones that read it, and a total counts its column', () => {
  const book = { sheets: [{ name: 'A', columns: [col('X', 'number'), col('Y', 'number', { formula: '=A{row}*2' })], rows: [[2], [3], ['=B4'], ['=1/0']], total: ['=SUM(A2:A3)', '=SUM(B2:B{last})'] }] }; const c = counting(book);
  assert.deepEqual([c.at(0, 1, 1), c.at(0, 2, 1), c.at(0, 5, 0), c.at(0, 0, 0)], [4, 6, 5, 'X']); assert.deepEqual([c.at(0, 3, 0), c.at(0, 4, 1), c.at(0, 5, 1)], [{ error: '#CIRC!' }, { error: '#DIV/0!' }, { error: '#CIRC!' }]);
  assert.equal(c.at(0, 99, 0), null); assert.equal(c.at(0, 1, 9), null); assert.equal(letterOf(27), 'AB'); assert.equal(dateOf(dayOf('2024-02-29')), '2024-02-29');
});
test('twenty thousand formulas are counted while nobody waits', () => {
  const book = { sheets: [{ name: 'A', columns: [col('X', 'number'), col('Y', 'number', { formula: '=A{row}*2+B{row}' }), col('Z', 'number', { formula: '=ROUND(A{row}*1.2,2)' })].map((c, i) => (i === 1 ? { ...c, formula: '=A{row}*2' } : c)), rows: Array.from({ length: 10_000 }, (_, i) => [i]), total: ['=SUM(A2:A{last})', '=SUM(B2:B{last})', null] }] }; const from = Date.now(); const c = counting(book);
  for (let r = 1; r <= 10_001; r += 1) for (let k = 0; k < 3; k += 1) c.at(0, r, k); assert.equal(c.at(0, 10_001, 1), 99_990_000); assert.ok(Date.now() - from < 4000, `${Date.now() - from} ms`);
});
test('what is typed is what the column holds, however a person writes a figure', () => {
  for (const [words, type, value] of [['1 234,50 €', 'money', 1234.5], ['1,234.50', 'money', 1234.5], ['1.234,50', 'number', 1234.5], ['1,5', 'number', 1.5], ['1,234,567', 'integer', 1234567], ['12%', 'percent', 0.12], ['0.12', 'percent', 0.12], ['5,5 %', 'percent', 0.055], ['(12)', 'number', -12], ['-3', 'integer', -3], ['USD 10', 'money', 10],
    ['31/01/2027', 'date', '2027-01-31'], ['1.2.2027', 'date', '2027-02-01'], ['2027-02-30', 'date', '2027-02-30'], ['soon', 'number', 'soon'], ['007', 'text', '007'], ['', 'number', null], ['=A2*2', 'text', '=A2*2'], ['  a', 'text', '  a']]) assert.equal(typed(words, { type }), value, words);
  assert.deepEqual([shownAs(1234.5, { type: 'money', currency: 'USD' }), shownAs(0.055, { type: 'percent' }), shownAs(46418, { type: 'date' }), shownAs(0.1 + 0.2, {}), shownAs(null), shownAs({ error: '#N/A' }), shownAs(1234.5, { type: 'number' }, 'fr').replace(/\s/g, ' ')], ['1,234.50 USD', '5.5%', '2027-01-31', '0.3', '', '#N/A', '1 234,50']);
});
