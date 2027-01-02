// A workbook: the cells, what they count, and the sheets below. The figures come from cells.mjs and the changes from grid.mjs;
// here is only what a key, a press or a paste asks of them.
import { counting, isFormula, letterOf, shownAs } from './cells.mjs';
import { cellsOf, columnsAdded, columnSet, columnsGone, emptied, filled, meant, pasted, rowsAdded, rowsGone, sheetAdded, sheetGone, sheetMoved, sheetNamed, sorted, spread, taken, totalled, wholeBook, wordsOf, written } from './grid.mjs';
import { roving } from './bar.js';
import { open as openBox, toast } from './boxes.js';
import { h, patch } from './dom.js';
import { icon } from './icons.js';

const TYPES = { text: 'Text', number: 'Number', integer: 'Whole number', money: 'Money', percent: 'Percent', date: 'Date' };
const AROUND = 20; const PAST = 200; const pixels = (letters) => letters * 8.25 + 18;

export const writeSheet = (node, { open, still, changed, title }) => {
  let book = wholeBook(open.book); let i = 0; let a = { v: 1, c: 0 }; let b = a; let edit = null; let clip = null; let first = 0; let view = 40; let high = 29; let count = counting(book); const past = []; const next = []; const off = new AbortController();
  node.classList.add('write-sheet'); const part = (name) => { const n = document.createElement('div'); n.className = name; node.append(n); return n; }; const tools = part('bar'); const line = part('cell-line'); const box = part('cells'); const foot = part('sheet-foot'); const main = document.createElement('div'); box.append(main);
  // Where a line stands on the screen: 0 is the headers, then the lines, one more to write in, and the total.
  const sheet = () => book.sheets[i]; const last = () => sheet().rows.length + (still ? 0 : 1) + (sheet().total ? 1 : 0); const isTotal = (v) => Boolean(sheet().total) && v === last();
  const rowOf = (v) => (v === 0 ? -1 : isTotal(v) ? 'total' : v - 1); const isNew = (v) => !still && v === sheet().rows.length + 1; const numberOf = (v) => (isTotal(v) ? sheet().rows.length + 2 : v + 1);
  const held = (v, c) => { const r = rowOf(v); return (r === -1 ? sheet().columns[c]?.header : r === 'total' ? sheet().total[c] : sheet().rows[r]?.[c] ?? (r < sheet().rows.length ? sheet().columns[c]?.formula?.replaceAll('{row}', v + 1) : null)) ?? null; };
  const value = (v, c) => (isNew(v) ? null : count.at(i, isTotal(v) ? sheet().rows.length + 1 : v, c)); const words = (v, c) => (v === 0 ? sheet().columns[c].header : shownAs(value(v, c), sheet().columns[c], typeof book.language === 'string' ? book.language : 'en'));
  const raw = (v, c) => String(held(v, c) ?? ''); const area = () => { const [v1, v2] = [a.v, b.v].sort((x, y) => x - y); const [c1, c2] = [a.c, b.c].sort((x, y) => x - y); return { v: v1, r: rowOf(v1), c: c1, rows: v2 - v1 + 1, columns: c2 - c1 + 1 }; };
  // What a change touches: the lines that are there, and never the one that is only offered.
  const real = () => { const s = area(); if (s.r === 'total' || s.r === -1 && s.rows === 1) return s; const from = Math.max(s.r, 0); const to = Math.min(s.v + s.rows - 2, sheet().rows.length - 1); return { ...s, r: from, rows: Math.max(0, to - from + 1) }; };
  const wide = (c, k) => c.width ?? Math.min(40, Math.max(9, c.header.length + 3, ...Array.from({ length: Math.min(60, last()) }, (_, v) => words(v + 1, k).length + 2)));

  // --- what is done ---
  const set = (to, { keep = true, say = true } = {}) => { if (to === book) return false; if (keep) { past.push({ book, i, a, b }); if (past.length > PAST) past.shift(); next.length = 0; } book = to; i = Math.min(i, book.sheets.length - 1); count = counting(book); inside(); if (say) changed(); return true; };
  const inside = () => { const fit = (p) => ({ v: Math.min(Math.max(p.v, 0), last()), c: Math.min(Math.max(p.c, 0), sheet().columns.length - 1) }); a = fit(a); b = fit(b); };
  const travel = (from, to) => { const was = from.pop(); if (!was) return; to.push({ book, i, a, b }); set(was.book, { keep: false }); ({ i, a, b } = was); inside(); draw(true); };
  const go = (v, c, more = false) => { const to = { v: Math.min(Math.max(v, 0), last()), c: Math.min(Math.max(c, 0), sheet().columns.length - 1) }; b = to; if (!more) a = to; draw(true); };
  const commit = (v = 0, c = 0) => {
    if (!edit) return; const { at, text, was } = edit; edit = null; if (text !== was) { const r = rowOf(at.v); const column = sheet().columns[at.c]; const to = r === -1 ? text : meant(text, r === 'total' && !/^=/.test(text.trim()) ? { type: Number.isFinite(Number(text)) && text.trim() ? 'number' : 'text' } : column); set(written(book, i, [{ r, c: at.c, v: to }])); }
    if (v || c) go(at.v + v, at.c + c); else draw(false);
  };
  const begin = (text, { whole = true, from = 'cell' } = {}) => { if (still) return; const was = raw(b.v, b.c); a = b; edit = { at: b, text: text ?? was, was, moves: !whole, from, caret: null }; draw(true); };
  const act = (work) => () => { commit(); const to = work(); if (to && set(to)) draw(true); };
  const rows = () => { const s = real(); return s.r === -1 || s.r === 'total' || s.rows === 0 ? null : s; };
  const DOES = {
    above: () => { const s = rows(); return rowsAdded(book, i, s ? s.r : a.v === 0 ? 0 : sheet().rows.length); }, below: () => { const s = rows(); return rowsAdded(book, i, s ? s.r + s.rows : a.v === 0 ? 0 : sheet().rows.length); }, 'no-row': () => { const s = rows(); return s && rowsGone(book, i, s.r, s.rows); },
    before: () => columnsAdded(book, i, area().c), after: () => columnsAdded(book, i, area().c + area().columns), 'no-column': () => { const to = columnsGone(book, i, area().c, area().columns); if (to === book) toast('A sheet keeps one column'); return to; }, total: () => totalled(book, i, !sheet().total),
    up: () => sort(false), down: () => sort(true), spread: () => { const r = rowOf(b.v); return typeof r === 'number' && r >= 0 ? spread(book, i, r, b.c) : null; },
  };
  const sort = (down) => { const to = sorted(book, i, (r) => value(r + 1, b.c), down); if (!to) toast('A formula names a line of this sheet: sorting would change what it counts'); return to; };
  const typeOf = (type) => { let to = book; for (let c = area().c; c < area().c + area().columns; c += 1) to = columnSet(to, i, c, { type, currency: type === 'money' ? sheet().columns[c].currency ?? 'EUR' : undefined }); return to; };

  // --- the clipboard ---
  const plain = (v, c) => { const x = value(v, c); return x === null ? '' : typeof x === 'object' ? x.error : sheet().columns[c].type === 'date' && v > 0 ? words(v, c) : String(x); };
  const copy = (e, cut) => { if (edit) return; e.preventDefault(); const s = area(); const text = wordsOf(Array.from({ length: s.rows }, (_, y) => Array.from({ length: s.columns }, (_x, x) => (s.v + y === 0 ? words(0, s.c + x) : plain(s.v + y, s.c + x))))); e.clipboardData.setData('text/plain', text); clip = { text, ...taken(book, i, { ...s, r: s.r }) }; if (cut && !still) { const from = real(); if (from.rows > 0 && set(emptied(book, i, from))) draw(false); } };
  const paste = (e) => {
    if (edit || still) return; e.preventDefault(); const text = e.clipboardData.getData('text/plain'); if (text === '') return; const s = area(); const to = { ...s, r: rowOf(s.v) }; const own = clip && text.replace(/\r\n?/g, '\n') === clip.text.replace(/\r\n?/g, '\n'); const from = own ? clip : { cells: cellsOf(text) };
    if (!set(pasted(book, i, to, from, { words: !own }))) return; b = { v: Math.min(last(), s.v + Math.max(s.rows, from.cells.length) - 1), c: Math.min(sheet().columns.length - 1, s.c + Math.max(s.columns, ...from.cells.map((r) => r.length)) - 1) }; a = { v: s.v, c: s.c }; draw(true);
  };

  // --- the keys ---
  const onkey = (e) => {
    if (edit) return; const mod = e.ctrlKey || e.metaKey; const page = Math.max(5, Math.floor(box.clientHeight / high) - 3); const k = e.key; const more = e.shiftKey; const done = () => { e.preventDefault(); e.stopPropagation(); };
    if (mod && !e.altKey) {
      const f = { z: () => (more ? travel(next, past) : travel(past, next)), y: () => travel(next, past), a: () => { a = { v: 0, c: 0 }; b = { v: last(), c: sheet().columns.length - 1 }; draw(false); }, d: act(() => { const s = real(); return s.rows > 1 ? filled(book, i, s) : s.r > 0 ? filled(book, i, { ...s, r: s.r - 1, rows: 2 }) : null; }), r: act(() => { const s = real(); return s.columns > 1 ? filled(book, i, s, 'right') : null; }), Home: () => go(0, 0, more), End: () => go(last(), sheet().columns.length - 1, more), ArrowDown: () => go(b.v < sheet().rows.length ? sheet().rows.length : last(), b.c, more), ArrowUp: () => go(b.v > 1 ? 1 : 0, b.c, more), ArrowRight: () => go(b.v, 999, more), ArrowLeft: () => go(b.v, 0, more) }[k.length === 1 ? k.toLowerCase() : k];
      if (f && !(still && 'zydr'.includes(k.toLowerCase()))) { done(); f(); } return;
    }
    if (e.altKey) return; const step = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1], PageDown: [page, 0], PageUp: [-page, 0], Home: [0, -999], End: [0, 999] }[k]; if (step) { done(); go(b.v + step[0], b.c + step[1], more); return; }
    // Tab leaves the table from its last cell, and from its first one.
    if (k === 'Tab') { const n = b.v * sheet().columns.length + b.c + (more ? -1 : 1); if (n < 0 || n >= (last() + 1) * sheet().columns.length) return; done(); go(Math.floor(n / sheet().columns.length), n % sheet().columns.length); return; }
    if (still) return; if (k === 'Enter' || k === 'F2') { done(); begin(); return; } if (k === 'Delete' || k === 'Backspace') { done(); act(() => (area().r === 'total' ? emptied(book, i, area()) : real().rows > 0 ? emptied(book, i, real()) : null))(); return; }
    if (k.length === 1) { done(); begin(k, { whole: false }); } else if (['Dead', 'Process', 'Unidentified'].includes(k)) begin('', { whole: false });
  };
  // While a cell is written: Enter and Tab keep it and go on, Escape gives up, and the arrows leave a cell that was only typed in.
  const writing = (e) => {
    e.stopPropagation(); if (e.isComposing) return; const to = { Enter: [e.shiftKey ? -1 : 1, 0], Tab: [0, e.shiftKey ? -1 : 1], ...(edit?.moves && !isFormula(edit.text) ? { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] } : {}) }[e.key];
    if (to) { e.preventDefault(); commit(...to); } else if (e.key === 'Escape') { e.preventDefault(); edit = null; draw(true); }
  };
  // In a formula, a press on a cell writes its name where the caret is.
  const points = (v, c) => {
    if (!edit || !/^=/.test(edit.text) || rowOf(v) === -1 || isNew(v)) return false; const input = document.activeElement; const at = input?.selectionStart ?? edit.text.length; const before = edit.text.slice(0, at); const [had] = before.match(/\$?[A-Z]{1,3}\$?\d+(:\$?[A-Z]{1,3}\$?\d+)?$/) ?? ['']; const start = (edit.point || edit.pointed) && had ? before.slice(0, -had.length) : before; if (!/[=(+\-*/^&<>,;:]\s*$/.test(start)) return false;
    const from = edit.point ?? { v, c }; const name = (p) => `${letterOf(p.c)}${numberOf(p.v)}`; const ends = [{ v: Math.min(from.v, v), c: Math.min(from.c, c) }, { v: Math.max(from.v, v), c: Math.max(from.c, c) }]; const said = from.v === v && from.c === c ? name(from) : `${name(ends[0])}:${name(ends[1])}`; edit.text = `${start}${said}${edit.text.slice(at)}`; edit.caret = start.length + said.length; Object.assign(edit, { point: from, pointed: true }); draw(true); return true;
  };
  const place = (e) => { const cell = e.target.closest?.('[data-c]'); return cell && box.contains(cell) ? { v: Number(cell.dataset.v), c: Number(cell.dataset.c) } : null; };
  let drag = false;
  main.onpointerdown = (e) => {
    const head = e.target.closest('[data-size]'); if (head) { resize(e, Number(head.dataset.size)); return; } if (e.target.tagName === 'INPUT') return; const p = place(e); if (!p || e.button !== 0) return; if (edit) { if (!e.shiftKey) delete edit.point; if (points(p.v, p.c)) { e.preventDefault(); drag = true; return; } commit(); }
    const again = p.v === b.v && p.c === b.c && a.v === b.v && a.c === b.c; if (e.pointerType !== 'mouse') { if (again) begin(); else { b = p; a = p; draw(true); } return; } e.preventDefault(); drag = true; go(p.v, p.c, e.shiftKey);
  };
  main.onpointermove = (e) => { if (!drag || e.pointerType !== 'mouse') return; if (!(e.buttons & 1)) { drag = false; return; } const p = place(e); if (!p) return; if (edit) { points(p.v, p.c); return; } if (p.v !== b.v || p.c !== b.c) go(p.v, p.c, true); };
  addEventListener('pointerup', () => { drag = false; }, { signal: off.signal }); main.ondblclick = (e) => { if (place(e) && !edit) begin(); };
  const resize = (e, c) => { e.preventDefault(); const from = e.clientX; const col = main.querySelectorAll('col')[c + 1]; const was = col.getBoundingClientRect().width || pixels(wide(sheet().columns[c], c)); let to = null; const move = (m) => { to = Math.round(Math.min(100, Math.max(4, (was + m.clientX - from - 16) / 7.5))); col.style.width = `${pixels(to)}px`; }; const end = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', end); if (to !== null && set(columnSet(book, i, c, { width: to }))) draw(false); }; addEventListener('pointermove', move); addEventListener('pointerup', end); };
  main.onkeydown = onkey; main.oncopy = (e) => copy(e, false); main.oncut = (e) => copy(e, true); main.onpaste = paste;
  box.onscroll = () => { const at = Math.max(0, Math.floor(box.scrollTop / high) - AROUND); const seen = Math.ceil(box.clientHeight / high) + 2 * AROUND; if (Math.abs(at - first) > AROUND / 2 || seen > view) { first = at; view = Math.max(view, seen); cells(); } };

  // --- on the screen ---
  const cell = (v, c, s) => {
    const column = sheet().columns[c]; const own = edit && edit.at.v === v && edit.at.c === c; const x = v === 0 ? null : value(v, c); const wrong = x !== null && typeof x === 'object'; const inS = v >= s.v && v < s.v + s.rows && c >= s.c && c < s.c + s.columns; const here = b.v === v && b.c === c;
    return h(v === 0 ? 'th' : 'td', { key: c, role: v === 0 ? 'columnheader' : 'gridcell', 'data-v': v, 'data-c': c, 'aria-colindex': c + 2, tabindex: here && !own ? 0 : -1, 'aria-selected': inS ? 'true' : undefined, 'data-here': here ? '' : undefined, 'data-kind': wrong ? 'wrong' : v > 0 && (typeof x === 'number' || (x === null && column.type && !['text', 'date'].includes(column.type))) ? 'figure' : undefined, title: wrong ? (x.error === '?' ? 'Not counted on this page: the program that opens the file counts it' : `${raw(v, c)} gives ${x.error}`) : undefined },
      own && edit.from === 'cell' ? h('input', { key: 'edit', type: 'text', class: 'cell-edit', 'aria-label': `${letterOf(c)}${numberOf(v)}`, autocomplete: 'off', spellcheck: 'false', value: edit.text, oninput: (e) => { edit.text = e.target.value; edit.point = null; edit.pointed = false; bar(); }, onkeydown: writing, onblur: () => setTimeout(() => { if (edit && !node.contains(document.activeElement)) commit(); }) }) : own ? edit.text : words(v, c));
  };
  const cells = () => {
    const s = area(); const { columns, rows: all } = sheet(); const total = last(); const middle = all.length + (still ? 0 : 1); const from = Math.min(first, Math.max(0, middle - view)); const to = Math.min(middle, from + view); const line = (v, kind) => h('tr', { key: v === 0 ? 'head' : kind ?? v, role: 'row', class: kind, 'aria-rowindex': v + 2 }, h('th', { key: 'n', role: 'rowheader', class: 'line-number', 'data-in': v >= s.v && v < s.v + s.rows ? '' : undefined, onpointerdown: (e) => { if (e.button !== 0) return; e.preventDefault(); e.stopPropagation(); commit(); a = { v, c: 0 }; b = { v, c: columns.length - 1 }; draw(true); } }, isNew(v) ? '+' : numberOf(v)), columns.map((_, c) => cell(v, c, s)));
    patch(main, h('table', { role: 'grid', 'aria-label': `${sheet().name}, ${title}`, 'aria-rowcount': total + 2, 'aria-colcount': columns.length + 1, 'aria-multiselectable': 'true', 'aria-readonly': still ? 'true' : undefined },
      h('colgroup', {}, h('col', { key: 'n' }), columns.map((c, k) => h('col', { key: k }))),
      h('thead', {}, h('tr', { role: 'row', class: 'letters', 'aria-rowindex': 1 }, h('th', { key: 'n', class: 'line-number' }), columns.map((_, c) => h('th', { key: c, role: 'columnheader', 'data-in': c >= s.c && c < s.c + s.columns ? '' : undefined, onpointerdown: (e) => { if (e.button !== 0 || e.target.closest('[data-size]')) return; e.preventDefault(); e.stopPropagation(); commit(); const more = e.shiftKey ? a.c : c; a = { v: 0, c: more }; b = { v: total, c }; draw(true); } }, letterOf(c), !still && h('span', { 'data-size': c, class: 'sizer', 'aria-hidden': 'true' })))), line(0)),
      h('tbody', {}, h('tr', { class: 'gap', key: 'top', 'aria-hidden': 'true' }), Array.from({ length: Math.max(0, to - from) }, (_, k) => { const v = from + k + 1; return line(v, isNew(v) ? 'new-line' : undefined); }), h('tr', { class: 'gap', key: 'bottom', 'aria-hidden': 'true' })), sheet().total && h('tfoot', {}, line(total, 'total-line'))));
    const [top, bottom] = main.querySelectorAll('.gap'); top.style.height = `${from * high}px`; bottom.style.height = `${(middle - to) * high}px`; main.querySelectorAll('col').forEach((n, k) => { n.style.width = k === 0 ? '3rem' : `${pixels(wide(columns[k - 1], k - 1))}px`; }); const one = main.querySelector('tbody tr:not(.gap)'); if (one && Math.abs(one.offsetHeight - high) > 0.5) { high = one.offsetHeight; }
  };
  const press = (name, label, does, { off, on, text } = {}) => h('button', { type: 'button', key: label, class: text ? 'quiet worded' : 'quiet', title: label, 'aria-label': label, disabled: Boolean(off), 'aria-pressed': on === undefined ? undefined : String(Boolean(on)), onclick: act(DOES[does] ?? does) }, icon(name), text);
  const bar = () => {
    const column = sheet().columns[b.c]; const type = column.type ?? 'text'; const s = area(); const own = typeof rowOf(b.v) === 'number' && rowOf(b.v) >= 0 && isFormula(held(b.v, b.c)) && !isNew(b.v);
    if (!still) patch(tools, h('div', { class: 'tools', role: 'toolbar', 'aria-label': 'Sheet', onkeydown: roving, onpointerdown: (e) => { if (e.target.closest('button')) e.preventDefault(); } }, h('select', { 'aria-label': `Type of column ${letterOf(b.c)}`, title: 'Type of the column', onchange: (e) => { const to = e.target.value; act(() => typeOf(to))(); } }, Object.entries(TYPES).map(([k, w]) => h('option', { key: k, value: k, selected: k === type }, w))),
      type === 'money' && h('input', { key: `currency ${i} ${b.c} ${column.currency}`, class: 'currency', type: 'text', maxlength: 3, 'aria-label': 'Currency, as a code', title: 'Currency, as a code', value: column.currency ?? 'EUR', onchange: (e) => { const to = e.target.value.trim().toUpperCase(); if (/^[A-Z]{3}$/.test(to)) act(() => columnSet(book, i, b.c, { currency: to }))(); else e.target.value = column.currency ?? 'EUR'; } }),
      h('span', { class: 'tool-set', key: 'rows' }, press('plus', 'Add a line below', 'below', { text: 'Line' }), press('close', s.rows > 1 ? 'Remove these lines' : 'Remove this line', 'no-row', { text: 'Line', off: !rows() })), h('span', { class: 'tool-set', key: 'columns' }, press('plus', 'Add a column after', 'after', { text: 'Column' }), press('close', s.columns > 1 ? 'Remove these columns' : 'Remove this column', 'no-column', { text: 'Column' })),
      h('span', { class: 'tool-set', key: 'more' }, press('sum', 'Line of the total', 'total', { on: Boolean(sheet().total) }), press('down', 'Sort by this column, the smallest first', 'up', { text: 'A–Z' }), press('down', 'Sort by this column, the largest first', 'down', { text: 'Z–A' }), press('columns', 'This formula in the whole column', 'spread', { off: !own, text: 'Fill' })), h('span', { class: 'tool-set', key: 'back' }, press('undo', 'Undo', () => { travel(past, next); }, { off: past.length === 0 }), press('redo', 'Do again', () => { travel(next, past); }, { off: next.length === 0 }))));
    const at = edit?.at ?? b; const text = edit ? edit.text : raw(b.v, b.c); patch(line, [h('span', { class: 'cell-name', key: 'name' }, s.rows * s.columns > 1 ? `${letterOf(s.c)}${numberOf(s.v)}:${letterOf(s.c + s.columns - 1)}${numberOf(s.v + s.rows - 1)}` : `${letterOf(at.c)}${numberOf(at.v)}`), h('input', { key: 'line', type: 'text', 'aria-label': 'What the cell holds', autocomplete: 'off', spellcheck: 'false', readonly: still, onfocus: () => { if (!edit && !still) { a = b; edit = { at: b, text: raw(b.v, b.c), was: raw(b.v, b.c), moves: false, from: 'line', caret: null }; } }, oninput: (e) => { if (!edit) return; edit.text = e.target.value; edit.point = null; edit.pointed = false; cells(); }, onkeydown: writing, onblur: () => setTimeout(() => { if (edit?.from === 'line' && !node.contains(document.activeElement)) commit(); }) })]);
    const input = line.querySelector('input'); if (input.value !== text) input.value = text;
  };
  const figures = () => { const s = area(); if (s.rows * s.columns < 2 || s.rows * s.columns > 100_000) return ''; const all = []; for (let v = Math.max(1, s.v); v < s.v + s.rows; v += 1) for (let c = s.c; c < s.c + s.columns; c += 1) { const x = value(v, c); if (typeof x === 'number') all.push(x); } if (all.length < 2) return ''; const sum = all.reduce((x, y) => x + y, 0); const said = (n) => shownAs(n, { type: 'number' }, book.language ?? 'en'); return `Sum ${said(sum)} · Average ${said(sum / all.length)} · ${all.length} figures`; };
  const rename = async () => { commit(); const name = await openBox((boxed) => h('form', { onsubmit: (e) => { e.preventDefault(); boxed.close(e.target.elements.name.value); } }, h('label', { for: 'sheet-name' }, 'Name'), h('input', { id: 'sheet-name', name: 'name', type: 'text', maxlength: 31, required: true, autofocus: true, value: sheet().name }), h('div', { class: 'row end' }, h('button', { type: 'button', onclick: () => boxed.close() }, 'Cancel'), h('button', { class: 'main' }, 'Name it'))), { title: 'Name of the sheet' }); if (name && set(sheetNamed(book, i, name))) draw(false); };
  const turn = (to) => { commit(); if (to === i) return; i = to; a = { v: 1, c: 0 }; b = a; first = 0; box.scrollTop = 0; box.scrollLeft = 0; inside(); draw(false); };
  const below = () => patch(foot, [h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Sheets', key: 'tabs', onkeydown: roving }, book.sheets.map((s, k) => h('button', { type: 'button', role: 'tab', key: k, class: 'quiet', 'aria-selected': k === i ? 'true' : 'false', tabindex: k === i ? 0 : -1, onclick: () => turn(k), ondblclick: () => { if (!still) rename(); } }, s.name))),
    !still && h('div', { class: 'tools', role: 'toolbar', 'aria-label': 'This sheet', key: 'does', onkeydown: roving }, press('plus', 'Add a sheet', () => { const to = sheetAdded(book); set(to); turn(to.sheets.length - 1); }), h('button', { type: 'button', key: 'name', class: 'quiet worded', onclick: rename }, 'Rename'), press('back', 'Move the sheet left', () => { const to = sheetMoved(book, i, i - 1); set(to); i -= 1; draw(false); }, { off: i === 0 }), press('next', 'Move the sheet right', () => { const to = sheetMoved(book, i, i + 1); set(to); i += 1; draw(false); }, { off: i === book.sheets.length - 1 }), press('trash', 'Remove the sheet', () => sheetGone(book, i), { off: book.sheets.length < 2 })),
    h('p', { class: 'soft small sums', role: 'status', key: 'sums' }, figures())]);
  // `focus`: the place that is chosen comes into view, and takes the keyboard.
  const draw = (focus) => {
    const at = b.v; if (focus && !isTotal(at) && at > 0 && (at < first + 3 || at > first + view - 3)) first = Math.max(0, at - AROUND); cells(); bar(); below(); if (!focus) return;
    const n = main.querySelector(edit?.from === 'cell' ? '.cell-edit' : '[data-here]'); if (edit?.from === 'line') { const input = line.querySelector('input'); if (edit.caret !== null) { input.focus(); input.setSelectionRange(edit.caret, edit.caret); } return; } if (!n) return; if (edit && n.value !== edit.text) n.value = edit.text; n.focus({ preventScroll: true }); if (edit) { const to = edit.caret ?? n.value.length; n.setSelectionRange(to, to); edit.caret = null; } seen(n.closest('td, th'));
  };
  // Not under the lines and columns that stay in view.
  const seen = (n) => { const r = n.getBoundingClientRect(); const o = box.getBoundingClientRect(); const top = o.top + (n.closest('thead') || n.closest('tfoot') ? 0 : main.querySelector('thead').offsetHeight); const bottom = o.top + box.clientHeight - (n.closest('tfoot') || n.closest('thead') ? 0 : main.querySelector('tfoot')?.offsetHeight ?? 0); const left = o.left + main.querySelector('.line-number').offsetWidth; if (r.top < top) box.scrollTop -= top - r.top; else if (r.bottom > bottom) box.scrollTop += r.bottom - bottom; if (r.left < left) box.scrollLeft -= left - r.left; else if (r.right > o.left + box.clientWidth) box.scrollLeft += r.right - o.left - box.clientWidth; };
  draw(false);
  return {
     // What is still being typed in a cell is kept when somebody leaves, and nothing takes its place meanwhile (`busy`). Undo stops
    // at what somebody else wrote: going back over it would take it out.
    pieces: () => ({ book }), sheet: () => i + 1, commit: () => commit(), busy: () => edit !== null, focus: () => draw(true), put: (to, { mine = false } = {}) => { edit = null; set(wholeBook(to.book), { keep: mine, say: false }); if (!mine) { past.length = 0; next.length = 0; } draw(false); }, end: () => off.abort() };
};
