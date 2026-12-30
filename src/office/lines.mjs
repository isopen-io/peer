// A TEXT AS IT IS CHANGED: one line after the other, each with its look, and a table, a picture or a new page between two of
// them. What a key does is decided here, without a screen: the page draws the result and puts the caret where it is said.
//
//   { kind: 'text'|'heading'|'item'|'quote', runs, level, ordered }    { kind: 'code', runs, language }
//   { kind: 'table', align, rows: [[runs]] }, the first row being its head    { kind: 'picture', alt, path }    { kind: 'rule' }
// A place is { line, at }, and { line, cell: [row, column], at } in a table; `at` counts characters.

import { address, blocksOf, inline, inlineText, joined } from './blocks.mjs';

const WORDS = ['text', 'heading', 'item', 'quote', 'code'];
export const hasWords = (l) => WORDS.includes(l?.kind);
export const lineOf = (kind = 'text', runs = [], more = {}) => ({ kind, runs, ...(kind === 'heading' ? { level: 1 } : kind === 'item' ? { level: 0, ordered: false } : kind === 'code' ? { language: '' } : {}), ...more });
export const linesFrom = (blocks) => {
  const lines = blocks.flatMap((b) => ({
    heading: () => [lineOf('heading', inline(b.text), { level: b.level })], text: () => [lineOf('text', inline(b.text))], quote: () => b.text.split('\n').map((t) => lineOf('quote', inline(t))),
    list: () => b.items.map((it) => lineOf('item', inline(it.text), { level: it.level, ordered: Boolean(it.ordered) })), code: () => [lineOf('code', b.text ? [{ text: b.text }] : [], { language: b.language ?? '' })],
    table: () => [{ kind: 'table', align: b.head.map((_, i) => b.align?.[i] ?? 'left'), rows: [b.head, ...b.rows].map((r) => b.head.map((_, i) => inline(r[i] ?? ''))) }], picture: () => [{ kind: 'picture', alt: b.alt, path: b.path }], rule: () => [{ kind: 'rule' }],
  }[b.type]()));
  return lines.length > 0 ? lines : [lineOf()];
};
const said = (runs) => inlineText(runs).trim();
export const blocksFrom = (lines) => lines.reduce((all, l) => {
  const last = all.at(-1);
  if (l.kind === 'item') { const level = Math.min(l.level, last?.type === 'list' ? last.items.at(-1).level + 1 : 0); const item = { level, ordered: l.ordered, text: said(l.runs) }; if (last?.type === 'list') last.items.push(item); else all.push({ type: 'list', items: [item] }); }
  else if (l.kind === 'quote') { if (last?.type === 'quote') last.text += `\n${said(l.runs)}`; else all.push({ type: 'quote', text: said(l.runs) }); }
  else if (l.kind === 'table') all.push({ type: 'table', head: l.rows[0].map(said), align: l.align, rows: l.rows.slice(1).map((r) => r.map(said)) });
  else if (l.kind === 'code') all.push({ type: 'code', language: l.language, text: textIn(l.runs) }); else if (l.kind === 'heading') { if (said(l.runs)) all.push({ type: 'heading', level: l.level, text: said(l.runs) }); } else if (l.kind === 'text') { if (said(l.runs)) all.push({ type: 'text', text: said(l.runs) }); }
  else all.push(l.kind === 'picture' ? { type: 'picture', alt: l.alt, path: l.path } : { type: 'rule' });
  return all;
}, []);

// --- pieces of a line -------------------------------------------------------------------------------
export const textIn = (runs) => runs.map((r) => r.text).join('');
export const cut = (runs, at) => { const a = []; const b = []; let left = at; for (const r of runs) { if (left >= r.text.length) a.push(r); else if (left <= 0) b.push(r); else { a.push({ ...r, text: r.text.slice(0, left) }); b.push({ ...r, text: r.text.slice(left) }); } left -= r.text.length; } return [a, b]; };
export const runsAt = (lines, { line, cell }) => (cell ? lines[line].rows[cell[0]][cell[1]] : lines[line].runs ?? []);
export const sizeAt = (lines, p) => textIn(runsAt(lines, p)).length;
const put = (lines, p, runs) => lines.map((l, i) => (i !== p.line ? l : p.cell ? { ...l, rows: l.rows.map((r, y) => (y !== p.cell[0] ? r : r.map((c, x) => (x === p.cell[1] ? joined(runs) : c)))) } : { ...l, runs: joined(runs) }));
const swap = (lines, i, ...more) => [...lines.slice(0, i), ...more, ...lines.slice(i + 1)];
const place = (p) => [p.line, p.cell?.[0] ?? 0, p.cell?.[1] ?? 0, p.at]; const before = (a, b) => { const [x, y] = [place(a), place(b)]; const i = x.findIndex((v, k) => v !== y[k]); return i >= 0 && x[i] < y[i]; };
export const inOrder = (a, b) => (before(b, a) ? [b, a] : [a, b]);
const same = (a, b) => a.line === b.line && a.cell?.[0] === b.cell?.[0] && a.cell?.[1] === b.cell?.[1];
// The first place of a line, or the last one: where the caret goes when it comes from elsewhere.
export const edge = (lines, i, end = false) => { const l = lines[i]; if (l.kind === 'table') { const cell = end ? [l.rows.length - 1, l.rows[0].length - 1] : [0, 0]; return { line: i, cell, at: end ? sizeAt(lines, { line: i, cell }) : 0 }; } return { line: i, at: end && hasWords(l) ? textIn(l.runs).length : 0 }; };

// --- what the keys do ---------------------------------------------------------------------------------
// Each gives { lines, at }: the text, and where the caret is.
export const erase = (lines, a, b) => {
  const [from, to] = inOrder(a, b); if (same(from, to)) return { lines: put(lines, from, [...cut(runsAt(lines, from), from.at)[0], ...cut(runsAt(lines, to), to.at)[1]]), at: { ...from } };
  // Inside one table, the cells are emptied and the table stays.
  if (from.line === to.line) { const [r1, r2] = [from.cell[0], to.cell[0]]; const [c1, c2] = [from.cell[1], to.cell[1]].sort((x, y) => x - y); return { lines: swap(lines, from.line, { ...lines[from.line], rows: lines[from.line].rows.map((r, y) => r.map((c, x) => (y >= r1 && y <= r2 && x >= c1 && x <= c2 ? [] : c))) }), at: { ...from, at: 0 } }; }
  const head = hasWords(lines[from.line]) ? { ...lines[from.line], runs: cut(lines[from.line].runs, from.at)[0] } : null; const tail = hasWords(lines[to.line]) ? cut(lines[to.line].runs, to.at)[1] : null;
  // A line that went whole takes its kind with it.
  if (head && from.at === 0 && textIn(head.runs) === '' && textIn(tail ?? []) === '' && head.kind !== 'text') { for (const k of Object.keys(head)) delete head[k]; Object.assign(head, lineOf()); }
  // A table that is cut in part stays whole: nobody meant half of it.
  const kept = [...(head ? [{ ...head, runs: joined([...head.runs, ...(tail && head.kind !== 'code' ? tail : [])]) }] : lines[from.line].kind === 'table' ? [lines[from.line]] : []), ...(tail && (!head || head.kind === 'code') ? [lineOf('text', tail)] : []), ...(!tail && lines[to.line].kind === 'table' ? [lines[to.line]] : [])];
  const all = [...lines.slice(0, from.line), ...(kept.length > 0 ? kept : [lineOf()]), ...lines.slice(to.line + 1)]; return { lines: all, at: head ? { line: from.line, at: from.at } : edge(all, from.line) };
};
const outdented = (l) => (l.kind === 'item' && l.level > 0 ? { ...l, level: l.level - 1 } : lineOf('text', l.runs));
export const enter = (lines, p) => {
  const l = lines[p.line];
  if (p.cell) { const [r, c] = p.cell; if (r + 1 < l.rows.length) return { lines, at: { line: p.line, cell: [r + 1, c], at: 0 } }; return { lines: swap(lines, p.line, { ...l, rows: [...l.rows, l.rows[0].map(() => [])] }), at: { line: p.line, cell: [r + 1, c], at: 0 } }; }
  if (!hasWords(l)) return { lines: [...lines.slice(0, p.line + 1), lineOf(), ...lines.slice(p.line + 1)], at: { line: p.line + 1, at: 0 } };
  const [a, b] = cut(l.runs, p.at); const words = textIn(l.runs);
  if (l.kind === 'code') { if (p.at === words.length && /(^|\n)$/.test(words) && words !== '') return { lines: swap(lines, p.line, { ...l, runs: [{ text: words.replace(/\n$/, '') }] }, lineOf()), at: { line: p.line + 1, at: 0 } }; return { lines: put(lines, p, [{ text: `${textIn(a)}\n${textIn(b)}` }]), at: { line: p.line, at: p.at + 1 } }; }
  if (words === '' && ['item', 'quote'].includes(l.kind)) return { lines: swap(lines, p.line, outdented(l)), at: { ...p } };
  // At the start of a title, the empty line goes above it, and the title stays one.
  if (l.kind === 'heading') return p.at === 0 && words !== '' ? { lines: swap(lines, p.line, lineOf(), l), at: { line: p.line + 1, at: 0 } } : { lines: swap(lines, p.line, { ...l, runs: a }, lineOf('text', b)), at: { line: p.line + 1, at: 0 } };
  return { lines: swap(lines, p.line, { ...l, runs: a }, { ...l, runs: b }), at: { line: p.line + 1, at: 0 } };
};
// At the start of a line. → null when nothing is before it.
export const back = (lines, p) => {
  const l = lines[p.line]; if (p.cell) return null;
  if (['item', 'quote', 'heading', 'code'].includes(l.kind)) return { lines: l.kind === 'code' ? swap(lines, p.line, ...textIn(l.runs).split('\n').map((t) => lineOf('text', t ? [{ text: t }] : []))) : swap(lines, p.line, outdented(l)), at: { line: p.line, at: 0 } };
  if (p.line === 0) return null; const i = p.line - 1; const up = lines[i]; const empty = hasWords(l) && textIn(l.runs) === '';
  if (['picture', 'rule'].includes(up.kind)) return { lines: swap(lines, i), at: { line: i, at: 0 } };
  if (up.kind === 'table') return { lines: empty && lines.length > p.line + 1 ? swap(lines, p.line) : lines, at: edge(lines, i, true) };
  const at = edge(lines, i, true); return { lines: swap(swap(lines, p.line), i, { ...up, runs: joined([...up.runs, ...(up.kind === 'code' ? [{ text: textIn(l.runs) }] : l.runs)]) }), at };
};
// At the end of a line, forwards.
export const forward = (lines, p) => { if (p.cell || p.line + 1 >= lines.length) return null; const next = lines[p.line + 1]; if (['picture', 'rule'].includes(next.kind)) return { lines: swap(lines, p.line + 1), at: { ...p } }; if (next.kind === 'table') return textIn(runsAt(lines, p)) === '' ? { lines: swap(lines, p.line), at: edge(swap(lines, p.line), p.line) } : null; return erase(lines, p, { line: p.line + 1, at: 0 }); };

// Every piece of words between two places. → [{ place, from, to }]
const spans = (lines, a, b) => {
  const [from, to] = inOrder(a, b); const all = [];
  for (let i = from.line; i <= to.line; i += 1) {
    const cells = lines[i].kind === 'table' ? lines[i].rows.flatMap((r, y) => r.map((_, x) => ({ line: i, cell: [y, x], at: 0 }))) : hasWords(lines[i]) ? [{ line: i, at: 0 }] : [];
    for (const p of cells) { const size = sizeAt(lines, p); const end = { ...p, at: size }; if (before(end, from) && !same(p, from)) continue; if (before(to, p) && !same(p, to)) continue; all.push({ place: p, from: same(p, from) ? from.at : 0, to: same(p, to) ? to.at : size }); }
  }
  return all;
};
export const looksOf = (lines, a, b) => { const runs = spans(lines, a, b).flatMap(({ place: p, from, to }) => cut(cut(runsAt(lines, p), to)[0], from)[1]).filter((r) => r.text !== ''); return Object.fromEntries(['bold', 'italic', 'strike', 'code', 'link'].map((k) => [k, runs.length > 0 && runs.every((r) => r[k]) ? runs[0][k] : false])); };
// The look of what is typed at a place: that of the letter before it. A link and a piece of code end where they end.
export const lookAt = (lines, p) => { const [a] = cut(runsAt(lines, p), p.at); const { bold, italic, strike } = a.at(-1) ?? runsAt(lines, p)[0] ?? {}; return { bold: Boolean(bold), italic: Boolean(italic), strike: Boolean(strike), code: false, link: false }; };
// `key`: bold, italic, strike, code or link; off when all of it has it already, unless `value` says.
export const styled = (lines, a, b, key, value = !looksOf(lines, a, b)[key]) => spans(lines, a, b).reduce((all, { place: p, from, to }) => { if (all[p.line].kind === 'code') return all; const runs = runsAt(all, p); const [head, rest] = cut(runs, from); const [mid, tail] = cut(rest, to - from); return put(all, p, [...head, ...mid.map((r) => { const { [key]: gone, ...left } = r; return value ? { ...left, [key]: value } : left; }), ...tail]); }, lines);
const between = (a, b) => { const [f, t] = inOrder(a, b); return (i) => i >= f.line && i <= t.line; };
// A line becomes another kind and keeps its words.
export const turned = (lines, a, b, kind, more = {}) => { const inside = between(a, b); return lines.map((l, i) => (!inside(i) || !hasWords(l) ? l : lineOf(kind, kind === 'code' ? [{ text: textIn(l.runs) }].filter((r) => r.text) : l.runs, { ...(kind === 'item' && l.kind === 'item' ? { level: l.level } : {}), ...more }))); };
export const indented = (lines, a, b, by) => { const inside = between(a, b); return lines.map((l, i) => (!inside(i) || l.kind !== 'item' ? l : { ...l, level: Math.max(0, Math.min(by > 0 ? Math.min(3, lines[i - 1]?.kind === 'item' ? lines[i - 1].level + 1 : 0) : 3, l.level + by)) })); };
// "# " makes a title, "- " a list: what people type without looking.
export const quick = (lines, p) => {
  const l = lines[p.line]; if (p.cell || !['text', 'heading'].includes(l.kind)) return null; const words = textIn(cut(l.runs, p.at)[0]);
  const [kind, more] = { '-': ['item', {}], '*': ['item', {}], '1.': ['item', { ordered: true }], '1)': ['item', { ordered: true }], '#': ['heading', { level: 1 }], '##': ['heading', { level: 2 }], '###': ['heading', { level: 3 }], '>': ['quote', {}], '```': ['code', {}] }[words] ?? []; if (!kind || (l.kind === 'heading' && kind !== 'heading')) return null;
  return { lines: swap(lines, p.line, lineOf(kind, cut(l.runs, p.at)[1], more)), at: { line: p.line, at: 0 } };
};
export const typedAt = (lines, p, text, look = lookAt(lines, p)) => { const [a, b] = cut(runsAt(lines, p), p.at); const on = lines[p.line].kind === 'code' ? {} : Object.fromEntries(Object.entries(look).filter(([, v]) => v)); return { lines: put(lines, p, [...a, { ...on, text }, ...b]), at: { ...p, at: p.at + text.length } }; };
// Lines from elsewhere: words go on in the line where the caret is, whole lines go between its two halves.
export const inserted = (lines, p, more) => {
  if (more.length === 0) return { lines, at: p }; const l = lines[p.line]; const flat = () => more.flatMap((m, i) => { const runs = hasWords(m) ? m.runs : m.kind === 'table' ? m.rows.flat().flatMap((c) => [...c, { text: ' ' }]) : []; return i > 0 && runs.length > 0 ? [{ text: ' ' }, ...runs] : runs; });
  if (l.kind === 'code') { const text = more.map((m) => (hasWords(m) ? textIn(m.runs) : m.kind === 'table' ? m.rows.map((r) => r.map(textIn).join('\t')).join('\n') : '')).join('\n'); return typedAt(lines, p, text, {}); }
  if (p.cell || (more.length === 1 && more[0].kind === 'text')) { const runs = flat().map((r) => ({ ...r, text: r.text.replace(/\n/g, ' ') })); const [a, b] = cut(runsAt(lines, p), p.at); return { lines: put(lines, p, [...a, ...runs, ...b]), at: { ...p, at: p.at + textIn(runs).length } }; }
  if (!hasWords(l)) { const all = [...lines.slice(0, p.line + 1), ...more, ...lines.slice(p.line + 1)]; return { lines: all, at: edge(all, p.line + more.length, true) }; }
  const [a, b] = cut(l.runs, p.at); const head = textIn(a) !== '' ? [{ ...l, runs: a }] : []; const tail = textIn(b) !== '' || !hasWords(more.at(-1)) ? [{ ...l, ...(textIn(b) === '' ? lineOf() : {}), runs: b }] : [];
  const all = [...lines.slice(0, p.line), ...head, ...more, ...tail, ...lines.slice(p.line + 1)]; return { lines: all, at: edge(all, p.line + head.length + more.length - 1, true) };
};

// --- a table ------------------------------------------------------------------------------------------
const without = (list, i) => list.filter((_, k) => k !== i); const with_ = (list, i, v) => [...list.slice(0, i), v, ...list.slice(i)];
export const newTable = (rows = 3, columns = 3) => ({ kind: 'table', align: Array(columns).fill('left'), rows: Array.from({ length: rows }, () => Array.from({ length: columns }, () => [])) });
// `what`: row, column (one more, after), no-row, no-column, left, center, right, or no-table. → null for anything that cannot be.
export const tabled = (lines, p, what) => {
  const t = lines[p.line]; if (t?.kind !== 'table' || !p.cell) return null; const [r, c] = p.cell; const to = (table, cell) => ({ lines: swap(lines, p.line, table), at: { line: p.line, cell, at: 0 } });
  if (what === 'row') return to({ ...t, rows: with_(t.rows, r + 1, t.rows[0].map(() => [])) }, [r + 1, c]);
  if (what === 'column') return t.rows[0].length >= 12 ? null : to({ ...t, align: with_(t.align, c + 1, 'left'), rows: t.rows.map((x) => with_(x, c + 1, [])) }, [r, c + 1]);
  if (what === 'no-row') return t.rows.length < 3 ? null : to({ ...t, rows: without(t.rows, r) }, [Math.min(r, t.rows.length - 2), c]);
  if (what === 'no-column') return t.rows[0].length < 2 ? null : to({ ...t, align: without(t.align, c), rows: t.rows.map((x) => without(x, c)) }, [r, Math.min(c, t.align.length - 2)]);
  if (what === 'no-table') { const all = swap(lines, p.line); return all.length > 0 ? { lines: all, at: edge(all, Math.min(p.line, all.length - 1)) } : { lines: [lineOf()], at: { line: 0, at: 0 } }; }
  return ['left', 'center', 'right'].includes(what) ? { lines: swap(lines, p.line, { ...t, align: t.align.map((a, i) => (i === c ? what : a)) }), at: p } : null;
};
// Tab goes from cell to cell, and makes a row after the last one. → null when it goes out by the front.
export const nextCell = (lines, p, by = 1) => { const t = lines[p.line]; const wide = t.align.length; const n = p.cell[0] * wide + p.cell[1] + by; if (n < 0) return null; if (n >= t.rows.length * wide) return { ...tabled(lines, { ...p, cell: [t.rows.length - 1, 0] }, 'row') }; const cell = [Math.floor(n / wide), n % wide]; return { lines, at: { line: p.line, cell, at: sizeAt(lines, { line: p.line, cell }) } }; };

// --- what is pasted -------------------------------------------------------------------------------------
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', euro: '€', bull: '•', copy: '©', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç' };
const decoded = (t) => t.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]\w{1,30}));?/gi, (all, d, x, n) => { if (n) return Object.hasOwn(NAMED, n) ? NAMED[n] : all; const c = d ? Number(d) : parseInt(x, 16); return c > 0 && c < 0x110000 && !(c >= 0xd800 && c < 0xe000) ? String.fromCodePoint(c) : ''; });
const BREAKS = new Set(['p', 'div', 'section', 'article', 'header', 'footer', 'main', 'figure', 'figcaption', 'address', 'dl', 'dt', 'dd', 'hr', 'body', 'html', 'form', 'fieldset', 'center', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'ul', 'ol', 'blockquote', 'pre', 'table', 'tr', 'td', 'th', 'thead', 'tbody', 'tfoot', 'caption', 'br']);
// The HTML of a clipboard, read as words and never made into a page: no script, no address, no picture can come from it.
export const fromHtml = (html) => {
  const lines = []; const open = []; let runs = []; let table = null; const inside = (tag) => open.some((o) => o.tag === tag); const near = (tag) => open.findLast((o) => o.tag === tag); const heading = () => open.findLast((o) => /^h[1-6]$/.test(o.tag));
  const flush = (kept = false) => {
    let now = joined(runs.map((r) => ({ ...r, text: inside('pre') ? r.text : r.text.replace(/[\s\u00a0]+/g, ' ') }))); runs = []; if (!inside('pre')) { if (now[0]) now[0].text = now[0].text.trimStart(); if (now.length) now.at(-1).text = now.at(-1).text.trimEnd(); now = now.filter((r) => r.text !== ''); }
    if (table?.cell) { table.cell.push(...(table.cell.length > 0 && now.length > 0 ? [{ text: ' ' }] : []), ...now); return; } if (now.length === 0 && !kept) return; const h = heading(); const lists = open.filter((o) => o.tag === 'ul' || o.tag === 'ol');
    if (inside('pre')) { const t = textIn(now).replace(/^\n|\n$/g, ''); if (lines.at(-1)?.kind === 'code' && lines.at(-1).open) lines.at(-1).runs = [{ text: `${textIn(lines.at(-1).runs)}\n${t}` }]; else lines.push({ ...lineOf('code', [{ text: t }]), open: true }); return; }
    lines.push(h ? lineOf('heading', now.map(({ bold, ...r }) => r), { level: Math.min(4, Number(h.tag[1])) }) : inside('li') || lists.length > 0 ? lineOf('item', now, { level: Math.min(3, Math.max(0, lists.length - 1)), ordered: lists.at(-1)?.tag === 'ol' }) : lineOf(inside('blockquote') ? 'quote' : 'text', now));
  };
  const close = (tag) => { const i = open.findLastIndex((o) => o.tag === tag); if (i >= 0) open.splice(i); };
  // Only what the page copied, when it says so.
  const body = html.replace(/<!--[\s\S]*?(-->|$)/g, '').replace(/<(script|style|head|title|template|svg|math|noscript|textarea|select|iframe|object)\b[\s\S]*?(<\/\1\s*>|$)/gi, '');
  for (const [, tag, attributes = '', words] of body.matchAll(/<(\/?[a-z][a-z0-9:]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|([^<]+|<)/gi)) {
    if (words !== undefined) { if (inside('table') && !table?.cell) continue; const on = open.reduce((a, o) => ({ ...a, ...o.on }), {}); const { off, ...look } = on; runs.push({ ...look, text: decoded(words) }); continue; }
    const name = tag.replace('/', '').toLowerCase(); if (BREAKS.has(name) && !(name === 'br' && inside('pre'))) flush(); if (name === 'br' && inside('pre')) { runs.push({ text: '\n' }); continue; }
    if (tag.startsWith('/')) { if (['td', 'th'].includes(name) && table) { table.rows.at(-1)?.push(joined(table.cell ?? [])); table.cell = null; } if (name === 'table' && table) { const wide = Math.max(0, ...table.rows.map((r) => r.length)); const rows = table.rows.filter((r) => r.length > 0).map((r) => [...r, ...Array(wide - r.length).fill([])]); table = null; if (wide > 1 && rows.length > 1) lines.push({ kind: 'table', align: Array(wide).fill('left'), rows }); else rows.flat().filter((c) => c.length > 0).forEach((c) => lines.push(lineOf('text', c))); } if (name === 'pre') lines.forEach((l) => { delete l.open; }); close(name); continue; }
    if (name === 'table') { if (!table) table = { rows: [], cell: null }; } else if (name === 'tr' && table) table.rows.push([]); else if (['td', 'th'].includes(name) && table) { if (table.rows.length === 0) table.rows.push([]); table.cell = []; } else if (name === 'hr') lines.push({ kind: 'rule' });
    if (['br', 'hr', 'img', 'meta', 'link', 'input', 'col', 'wbr', 'base', 'embed', 'source'].includes(name) || /\/$/.test(attributes)) continue;
    const of = (k) => decoded(attributes.match(new RegExp(`\\b${k}\\s*=\\s*("[^"]*"|'[^']*'|[^\\s>]+)`, 'i'))?.[1]?.replace(/^["']|["']$/g, '') ?? ''); const style = of('style'); const weight = style.match(/font-weight\s*:\s*(\w+)/i)?.[1]; const href = name === 'a' ? of('href') : '';
    const bold = weight ? weight === 'bold' || Number(weight) >= 600 : ['b', 'strong'].includes(name) || undefined; const italic = /font-style\s*:\s*italic/i.test(style) || ['i', 'em'].includes(name) || undefined; const strike = /line-through/i.test(style) || ['s', 'strike', 'del'].includes(name) || undefined;
    open.push({ tag: name, on: { ...(bold === undefined ? {} : { bold }), ...(italic ? { italic } : {}), ...(strike ? { strike } : {}), ...(['code', 'kbd', 'samp', 'tt'].includes(name) && !inside('pre') ? { code: true } : {}), ...(href && address(href) ? { link: href } : {}) } });
  }
  flush(); return lines.map(({ open: _, ...l }) => (l.runs ? { ...l, runs: l.runs.map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== false))) } : l)).map((l) => (l.kind === 'table' ? { ...l, rows: l.rows.map((r) => r.map((c) => joined(c))) } : l));
};
// Words alone: cells when they have tabs, Markdown when they look like it, and one line for each line otherwise.
export const fromText = (text) => {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n'); const cells = lines.map((l) => l.split('\t'));
  if (lines.length > 1 && cells[0].length > 1 && cells.every((c) => c.length === cells[0].length) && cells[0].length <= 12) return [{ kind: 'table', align: cells[0].map((_, i) => (cells.slice(1).every((r) => /^[\s\d.,%€$£-]+$/.test(r[i]) ) ? 'right' : 'left')), rows: cells.map((r) => r.map((c) => (c.trim() ? [{ text: c.trim() }] : []))) }];
  if (/^(#{1,6}\s|```|\s*[-*+]\s|\s*\d{1,3}[.)]\s|>\s|\|.*\|\s*$)/m.test(text) || /\*\*\S|\]\(https?:/.test(text)) return linesFrom(blocksOf(text));
  return lines.filter((l) => l.trim() !== '').map((l) => lineOf('text', [{ text: l.trim() }]));
};
