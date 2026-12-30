// A WORKBOOK AS IT IS CHANGED: a cell is written, a line comes in, a column goes, a block is pasted. A formula that names a
// place follows it when it moves, and says so when it is gone. No screen, no input and no output: the page draws the result.
//
//   { sheets: [{ name, columns: [{ header, type, currency, formula, width }], rows: [[…]], total }] }
// In here a line is counted from 0 at the first one under the headers; the line of the total comes after the last.

import { indexOf, isFormula, letterOf, typed } from './cells.mjs';

export const MOST_COLUMNS = 100; export const MOST_ROWS = 50_000; const LOST = '#REF!';
const END = String.raw`(\$?)([A-Z]{1,3})(\$?)(\d{1,7}|\{row\}|\{last\})`;
const NAME = String.raw`(?:'(?:[^']|'')+'|[\p{L}_][\p{L}\p{N}_.]*)!`;
const PARTS = new RegExp(String.raw`"(?:[^"]|"")*"|(?<![\p{L}\p{N}_.$])(${NAME})?${END}(?::${END})?(?![\p{L}\p{N}_(.!])`, 'gu');
const plain = (name) => name.slice(0, -1).replace(/^'|'$/g, '').replaceAll("''", "'").toLowerCase();
const quoted = (name) => (/^[\p{L}_][\p{L}\p{N}_.]*$/u.test(name) && !/^[A-Z]{1,3}\d+$/i.test(name) ? name : `'${name.replaceAll("'", "''")}'`);
// Every place that a formula names goes through `move({ sheet, a, b })` → { sheet?, a, b }, or null when it is gone.
// An end is { c, r, pinC, pinR }; `r` is null where the text says "{row}" or "{last}", which follow by themselves.
const end = (pinC, letters, pinR, row) => ({ c: indexOf(letters), pinC, pinR, r: /^\d/.test(row) ? Number(row) - 2 : null, words: row });
const said = (e) => `${e.pinC}${letterOf(e.c)}${e.pinR}${e.r === null ? e.words : e.r + 2}`;
const rewritten = (formula, move) => formula.replace(PARTS, (all, name, p1, c1, q1, r1, p2, c2, q2, r2) => {
  if (c1 === undefined) return all; const to = move({ sheet: name ? plain(name) : null, a: end(p1, c1, q1, r1), b: c2 === undefined ? null : end(p2, c2, q2, r2) }); if (!to) return LOST;
  if ([to.a, to.b].some((e) => e && (e.c < 0 || (e.r !== null && e.r < -1)))) return LOST; return `${to.sheet ? `${quoted(to.sheet)}!` : name ?? ''}${said(to.a)}${to.b ? `:${said(to.b)}` : ''}`;
});
// The formulas of the whole workbook, wherever they are written. `move(place, { sheet, total })` says also where it is read.
const everywhere = (book, move) => ({ ...book, sheets: book.sheets.map((s, sheet) => {
  const one = (v, total = false) => (isFormula(v) ? rewritten(v, (p) => move(p, { sheet, total })) : v);
  return { ...s, columns: s.columns.map((c) => (c.formula ? { ...c, formula: one(c.formula) } : c)), rows: s.rows.map((r) => (r.some(isFormula) ? r.map((v) => one(v)) : r)), ...(s.total ? { total: s.total.map((v) => one(v, true)) } : {}) };
}) });

// `n` lines or columns come in at `at`, or go from there when `n` is negative.
const moved = (book, i, axis, at, n) => {
  const here = book.sheets[i].name.toLowerCase(); const size = -n; const gone = (x) => n < 0 && x >= at && x < at + size; const next = (x) => (x < at ? x : n > 0 ? x + n : gone(x) ? null : x - size);
  // Lines added at the very end belong to a total that went to the last one, and to whatever took all of them.
  const last = axis === 'r' && n > 0 && at === book.sheets[i].rows.length;
  return everywhere(book, ({ sheet, a, b }, { sheet: read, total }) => {
    if (sheet === null ? read !== i : sheet !== here) return { a, b }; if (a[axis] === null && !b) return { a, b };
    if (!b) { const x = next(a[axis]); return x === null ? null : { a: { ...a, [axis]: x }, b }; }
    if (a[axis] === null || b[axis] === null) { const only = (e, low) => (e[axis] === null ? e : { ...e, [axis]: next(e[axis]) ?? (low ? at : at - 1) }); return { a: only(a, true), b: only(b, false) }; }
    const [low, high] = a[axis] <= b[axis] ? ['a', 'b'] : ['b', 'a']; const ends = { a, b }; if (gone(ends[low][axis]) && gone(ends[high][axis])) return null;
    const grown = last && ends[high].r === at - 1 && ((total && read === i) || ends[low].r <= 0) ? n : 0;
    return { a, b, [low]: { ...ends[low], [axis]: next(ends[low][axis]) ?? at }, [high]: { ...ends[high], [axis]: (next(ends[high][axis]) ?? at - 1) + grown } };
  });
};
const at = (book, i, change) => ({ ...book, sheets: book.sheets.map((s, k) => (k === i ? change(s) : s)) });
const cutOut = (list, from, n) => [...list.slice(0, from), ...list.slice(from + n)];
const putIn = (list, from, more) => [...list.slice(0, from), ...more, ...list.slice(from)];
// A line is as long as it has to be: what is missing at its end is empty.
const reach = (row, c) => (row.length > c ? [...row] : [...row, ...Array(c + 1 - row.length).fill(null)]);
const short = (row) => { let n = row.length; while (n > 0 && (row[n - 1] === null || row[n - 1] === undefined)) n -= 1; return n === row.length ? row : row.slice(0, n); };

export const rowsAdded = (book, i, from, n = 1) => { const more = Math.min(n, MOST_ROWS - book.sheets[i].rows.length); return more <= 0 ? book : at(moved(book, i, 'r', from, more), i, (s) => ({ ...s, rows: putIn(s.rows, from, Array.from({ length: more }, () => [])) })); };
export const rowsGone = (book, i, from, n = 1) => { const size = Math.min(n, book.sheets[i].rows.length - from); if (size <= 0) return book; const left = at(moved(book, i, 'r', from, -size), i, (s) => ({ ...s, rows: cutOut(s.rows, from, size) })); return left.sheets[i].rows.length > 0 ? left : rowsAdded(left, i, 0, 1); };
const free = (columns, name) => { const has = (n) => columns.some((c) => String(c.header).toLowerCase() === n.toLowerCase()); if (!has(name)) return name; let n = 2; while (has(`${name} ${n}`)) n += 1; return `${name} ${n}`; };
export const columnsAdded = (book, i, from, n = 1, more = {}) => {
  const size = Math.min(n, MOST_COLUMNS - book.sheets[i].columns.length); if (size <= 0) return book; const left = moved(book, i, 'c', from, size);
  return at(left, i, (s) => { const made = []; for (let k = 0; k < size; k += 1) made.push({ header: free([...s.columns, ...made], 'Column'), type: 'text', ...more }); const line = (r) => (r.length <= from ? r : putIn(r, from, Array(size).fill(null))); return { ...s, columns: putIn(s.columns, from, made), rows: s.rows.map(line), ...(s.total ? { total: line(s.total) } : {}) }; });
};
// → the same workbook when no column would be left.
export const columnsGone = (book, i, from, n = 1) => { const size = Math.min(n, book.sheets[i].columns.length - from); if (size <= 0 || size === book.sheets[i].columns.length) return book; return at(moved(book, i, 'c', from, -size), i, (s) => ({ ...s, columns: cutOut(s.columns, from, size), rows: s.rows.map((r) => cutOut(r, from, size)), ...(s.total ? { total: cutOut(s.total, from, size) } : {}) })); };
export const columnSet = (book, i, c, more) => at(book, i, (s) => ({ ...s, columns: s.columns.map((x, k) => (k === c ? Object.fromEntries(Object.entries({ ...x, ...more }).filter(([, v]) => v !== undefined && v !== '')) : x)) }));

// --- the cells ----------------------------------------------------------------------------------------
// "=sum(b2:b4)" is what people type. The words between quotes stay as they are.
const raised = (formula) => formula.replace(/"(?:[^"]|"")*"|'(?:[^']|'')+'|\{[a-z]+\}|[^"'{]+|./g, (t) => (/^["'{]/.test(t) ? t : t.toUpperCase()));
export const meant = (words, column) => { const v = typed(words, column); return isFormula(v) ? raised(v) : v; };
// `changes`: [{ r, c, v }]; -1 is the line of the headers, 'total' that of the total, and a line after the last one is made.
export const written = (book, i, changes) => {
  const wide = Math.max(...changes.map((x) => x.c), 0) + 1; let next = book; const have = next.sheets[i].columns.length; if (wide > have) next = columnsAdded(next, i, have, wide - have);
  const long = Math.max(...changes.map((x) => (typeof x.r === 'number' ? x.r + 1 : 0)), 0); const { length } = next.sheets[i].rows; if (long > length) next = rowsAdded(next, i, length, long - length);
  return at(next, i, (s) => {
    const rows = [...s.rows]; const own = new Set(); let { columns } = s; let total = s.total && [...s.total];
    for (const { r, c, v } of changes) {
      if (c >= columns.length) continue; if (r === -1) { const header = String(v ?? '').replace(/\s+/g, ' ').trim(); if (header) columns = columns.map((x, k) => (k === c ? { ...x, header } : x)); continue; }
      if (r === 'total') { if (total) { total = reach(total, c); total[c] = v; } continue; } if (r >= rows.length) continue; if (!own.has(r)) { rows[r] = reach(rows[r], c); own.add(r); } else if (rows[r].length <= c) rows[r] = reach(rows[r], c); rows[r][c] = v;
    }
    for (const r of own) rows[r] = short(rows[r]); return { ...s, columns, rows, ...(total ? { total: short(total) } : {}) };
  });
};
// A formula that goes elsewhere names what stands at the same distance, but where a "$" holds it.
export const relative = (formula, down, right) => { const go = (e) => e && ({ ...e, c: e.pinC ? e.c : e.c + right, r: e.r === null || e.pinR ? e.r : e.r + down }); return rewritten(formula, ({ a, b }) => ({ a: go(a), b: go(b) })); };
const held = (s, r, c) => (r === -1 ? s.columns[c]?.header : r === 'total' ? s.total?.[c] : s.rows[r]?.[c]) ?? null;
// `range`: { r, c, rows, columns }. → { cells, from }, to be pasted here with its formulas.
export const taken = (book, i, range) => ({ from: { r: range.r, c: range.c }, cells: Array.from({ length: range.rows }, (_, y) => Array.from({ length: range.columns }, (_x, x) => held(book.sheets[i], typeof range.r === 'number' ? range.r + y : range.r, range.c + x))) });
// What was copied goes at `to`, again and again when the place that was chosen is a whole number of times larger.
export const pasted = (book, i, to, { cells, from }, { words = false } = {}) => {
  const [high, wide] = [cells.length, Math.max(...cells.map((r) => r.length))]; if (!high || !wide) return book; const times = (has, one) => (has > one && has % one === 0 ? has / one : 1); const [down, right] = [times(to.rows ?? 1, high), times(to.columns ?? 1, wide)];
  const { columns } = book.sheets[i]; const changes = [];
  for (let y = 0; y < high * down; y += 1) for (let x = 0; x < wide * right; x += 1) {
    const v = cells[y % high][x % wide] ?? null; const c = to.c + x; if (c >= MOST_COLUMNS || (to.r === 'total' && y > 0)) continue; const r = to.r === 'total' ? 'total' : to.r + y;
    changes.push({ r, c, v: words ? (r === -1 ? v : meant(v ?? '', columns[c] ?? guess(cells, x % wide))) : isFormula(v) && from ? relative(v, typeof r === 'number' && typeof from.r === 'number' ? r - from.r - (y % high) : 0, c - from.c - (x % wide)) : v });
  }
  const wider = to.c + wide * right - columns.length; let next = book; if (words) for (let k = 0; k < wider; k += 1) next = columnsAdded(next, i, columns.length + k, 1, guess(cells, (columns.length + k - to.c) % wide)); return written(next, i, changes);
};
// A column that nobody described holds figures when all that comes in it is one.
const guess = (cells, x) => { const all = cells.map((r) => r[x] ?? '').filter((v) => String(v).trim() !== ''); return { type: all.length > 0 && all.every((v) => typeof typed(String(v), { type: 'number' }) === 'number') ? 'number' : 'text' }; };
// What another program puts on the clipboard: tabs, lines, and quotes around a cell that holds either.
export const cellsOf = (text) => {
  const rows = [[]]; let i = 0; const t = text.replace(/\r\n?/g, '\n').replace(/\n$/, '');
  for (;;) {
    let cell = ''; if (t[i] === '"') { let k = i + 1; let closed = false; for (; k < t.length; k += 1) { if (t[k] !== '"') cell += t[k]; else if (t[k + 1] === '"') { cell += '"'; k += 1; } else { closed = true; break; } } if (closed && (k + 1 >= t.length || '\t\n'.includes(t[k + 1]))) i = k + 1; else cell = null; }
    if (t[i] !== undefined && !'\t\n'.includes(t[i]) || cell === null) { const n = t.slice(i).search(/[\t\n]/); cell = n < 0 ? t.slice(i) : t.slice(i, i + n); i += cell.length; }
    rows.at(-1).push(cell); if (i >= t.length) return rows; if (t[i] === '\n') rows.push([]); i += 1;
  }
};
export const wordsOf = (cells) => cells.map((r) => r.map((v) => { const t = String(v ?? ''); return /["\t\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t; }).join('\t')).join('\n');
// The first line of a block goes down to the others, or its first column to the right.
export const filled = (book, i, range, way = 'down') => (typeof range.r !== 'number' ? book : pasted(book, i, range, taken(book, i, way === 'down' ? { ...range, rows: 1 } : { ...range, columns: 1 })));
// The formula of one cell for its whole column. One that only looks along its own line is said once, as "{row}", and the lines to
// come have it too; any other goes down line by line. → the same workbook when the cell holds no formula.
export const spread = (book, i, r, c) => {
  const s = book.sheets[i]; const f = s.rows[r]?.[c] ?? s.columns[c].formula; if (!isFormula(f) || typeof r !== 'number') return book; let along = true; const one = (e) => { if (!e || e.r === null) return e; if (e.pinR) return e; if (e.r !== r) along = false; return { ...e, r: null, words: '{row}' }; };
  const said = rewritten(f, ({ a, b }) => ({ a: one(a), b: one(b) })); if (!along) return written(book, i, s.rows.map((_, k) => ({ r: k, c, v: relative(f, k - r, 0) }))); return written(columnSet(book, i, c, { formula: said }), i, s.rows.map((_, k) => ({ r: k, c, v: null })));
};
export const emptied = (book, i, range) => written(book, i, Array.from({ length: range.rows }, (_, y) => Array.from({ length: range.columns }, (_x, x) => ({ r: typeof range.r === 'number' ? range.r + y : range.r, c: range.c + x, v: null }))).flat().filter((x) => x.r !== -1));
// By what a column holds, as `value(r)` counts it; what is empty goes last. → null when a line is named by a formula: moving
// the lines would change what it says.
export const sorted = (book, i, value, down = false) => {
  const here = book.sheets[i].name.toLowerCase(); let named = false; everywhere(book, (p, { sheet, total }) => { const one = (e) => e && e.r !== null && e.r >= 0; if ((p.sheet === null ? sheet === i : p.sheet === here) && (one(p.a) || one(p.b)) && !(total && p.b)) named = named || !coversAll(book.sheets[i], p); return p; }); if (named) return null;
  const kind = (v) => (v === null || v === '' || typeof v === 'object' ? 3 : typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2); const order = new Intl.Collator(undefined, { numeric: true });
  const all = book.sheets[i].rows.map((row, r) => ({ row, v: value(r), r })).sort((a, b) => { const [x, y] = [kind(a.v), kind(b.v)]; if (x !== y) return x === 3 || y === 3 ? x - y : down ? y - x : x - y; const o = x === 0 ? a.v - b.v : x === 1 ? order.compare(a.v, b.v) : 0; return o === 0 ? a.r - b.r : down ? -o : o; });
  return at(book, i, (s) => ({ ...s, rows: all.map((x) => x.row) }));
};
// A place that takes every line says the same whatever their order.
const coversAll = (s, { a, b }) => Boolean(b) && Math.min(a.r ?? 0, b.r ?? 0) <= 0 && Math.max(a.r ?? s.rows.length, b.r ?? s.rows.length) >= s.rows.length - 1;

// --- the line of the total, and the sheets ---------------------------------------------------------------
export const totalled = (book, i, on) => at(on || !book.sheets[i].total ? book : moved(book, i, 'r', book.sheets[i].rows.length, -1), i, ({ total, ...s }) => (!on ? s : { ...s, total: total ?? s.columns.map((c, k) => (k === 0 ? 'Total' : ['number', 'integer', 'money'].includes(c.type) ? `=SUM(${letterOf(k)}2:${letterOf(k)}{last})` : null)) }));
const named = (book, name, but = -1) => { const has = (n) => book.sheets.some((s, k) => k !== but && String(s.name).toLowerCase() === n.toLowerCase()); const base = name.replace(/[[\]:*?/\\]|^'+|'+$/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31) || 'Sheet'; if (!has(base)) return base; let n = 2; while (has(`${base.slice(0, 27)} ${n}`)) n += 1; return `${base.slice(0, 27)} ${n}`; };
export const sheetAdded = (book) => ({ ...book, sheets: [...book.sheets, { name: named(book, `Sheet ${book.sheets.length + 1}`), columns: ['A', 'B', 'C'].map((header) => ({ header, type: 'text' })), rows: [[], [], []] }] });
export const sheetNamed = (book, i, name) => { const to = named(book, name, i); const was = book.sheets[i].name.toLowerCase(); return at(everywhere(book, (p) => (p.sheet === was ? { ...p, sheet: to } : { a: p.a, b: p.b })), i, (s) => ({ ...s, name: to })); };
export const sheetGone = (book, i) => { if (book.sheets.length < 2) return book; const was = book.sheets[i].name.toLowerCase(); const left = everywhere(book, (p) => (p.sheet === was ? null : { a: p.a, b: p.b })); return { ...left, sheets: cutOut(left.sheets, i, 1) }; };
export const sheetMoved = (book, i, to) => { const sheets = cutOut(book.sheets, i, 1); return { ...book, sheets: putIn(sheets, Math.max(0, Math.min(sheets.length, to)), [book.sheets[i]]) }; };

// What stands in a workbook that somebody wrote by hand may miss a list or a header: the page draws a whole one.
export const wholeBook = (book) => ({ ...book, sheets: (Array.isArray(book.sheets) && book.sheets.length > 0 ? book.sheets : [{}]).map((s, i) => { const o = s !== null && typeof s === 'object' && !Array.isArray(s) ? s : {}; const rows = (Array.isArray(o.rows) ? o.rows : []).map((r) => (Array.isArray(r) ? r : [])); const columns = (Array.isArray(o.columns) && o.columns.length > 0 ? o.columns : [{}]).map((c, k) => (c !== null && typeof c === 'object' && !Array.isArray(c) ? { ...c, header: String(c.header ?? letterOf(k)) } : { header: String(c ?? letterOf(k)) })); const { total, ...left } = o; return { ...left, name: String(o.name ?? `Sheet ${i + 1}`), columns, rows: rows.length > 0 ? rows : [[]], ...(Array.isArray(total) ? { total } : {}) }; }) });
