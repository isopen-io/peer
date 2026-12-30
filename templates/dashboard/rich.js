// The surface where words are written: a title, a list, a table under the caret. The browser takes the letters; everything
// that changes the shape of the text is decided by lines.mjs, drawn again, and can be undone.
import { address } from './blocks.mjs';
import { back, edge, enter, erase, forward, fromHtml, fromText, hasWords, indented, inOrder, inserted, lineOf, lookAt, looksOf, newTable, nextCell, quick, runsAt, sizeAt, styled, tabled, textIn, turned, typedAt } from './lines.mjs';

// --- lines → what is on the screen --------------------------------------------------------------------
const el = (tag, ...inside) => { const n = document.createElement(tag); n.append(...inside); return n; };
const TAGS = [['code', 'code'], ['strike', 's'], ['italic', 'em'], ['bold', 'strong']];
const runNodes = (runs, live) => {
  const all = runs.filter((r) => r.text !== '').map((r) => {
    let n = document.createTextNode(r.text); for (const [k, tag] of TAGS) if (r[k]) n = el(tag, n);
    if (r.link) { const a = el('a', n); const to = address(r.link); if (to) { a.href = to; a.rel = 'noopener noreferrer'; if (!live) a.target = '_blank'; a.title = to; } n = a; } return n;
  });
  return all.length > 0 ? all : live ? [el('br')] : [];
};
export const drawn = (lines, live = false) => {
  const out = []; let lists = [];
  for (const l of lines) {
    if (l.kind !== 'item') lists = [];
    if (l.kind === 'item') {
      const tag = l.ordered ? 'ol' : 'ul'; const level = Math.min(l.level, lists.length); lists = lists.slice(0, level + 1);
      if (lists[level]?.tagName.toLowerCase() !== tag) { const list = el(tag); if (level === 0) out.push(list); else lists[level - 1].lastElementChild.append(list); lists[level] = list; }
      lists[level].append(el('li', ...runNodes(l.runs, live)));
    } else if (l.kind === 'quote') { const p = el('p', ...runNodes(l.runs, live)); if (out.at(-1)?.tagName === 'BLOCKQUOTE') out.at(-1).append(p); else out.push(el('blockquote', p)); }
    else if (l.kind === 'heading') { const n = el(`h${Math.min(6, l.level + 1)}`, ...runNodes(l.runs, live)); n.dataset.level = l.level; out.push(n); }
    else if (l.kind === 'code') { const words = textIn(l.runs); const n = el('pre', words, ...(live && (words === '' || words.endsWith('\n')) ? [el('br')] : [])); n.dataset.language = l.language ?? ''; out.push(n); }
    else if (l.kind === 'table') { const row = (r, tag) => el('tr', ...r.map((c, i) => { const n = el(tag, ...runNodes(c, live)); n.dataset.align = l.align[i] ?? 'left'; return n; })); out.push(el('table', el('thead', row(l.rows[0], 'th')), el('tbody', ...l.rows.slice(1).map((r) => row(r, 'td'))))); }
    else if (l.kind === 'picture') { const n = el('figure', el('span', 'Picture'), el('strong', l.alt || l.path), el('small', l.path)); n.dataset.path = l.path; n.dataset.alt = l.alt; if (live) n.contentEditable = 'false'; out.push(n); }
    else if (l.kind === 'rule') { const n = el('hr'); if (live) n.contentEditable = 'false'; out.push(n); }
    else out.push(el('p', ...runNodes(l.runs, live)));
  }
  return out;
};

// --- what is on the screen → lines ----------------------------------------------------------------------
const heavy = (n) => { const w = n.style?.fontWeight; return w ? w === 'bold' || Number(w) >= 600 : undefined; };
const runsOf = (node, on = {}, all = [], top = true) => {
  for (const c of node.childNodes) {
    if (c.nodeType === 3) { if (c.data !== '') all.push({ ...on, text: c.data }); continue; } if (c.nodeType !== 1) continue; const t = c.tagName;
    if (t === 'UL' || t === 'OL') continue; if (t === 'BR') { if (c !== node.lastChild || !top) all.push({ ...on, text: '\n' }); continue; }
    const bold = ['B', 'STRONG'].includes(t) || heavy(c); const to = t === 'A' ? address(c.getAttribute('href')) : null;
    runsOf(c, { ...on, ...(bold ? { bold: true } : {}), ...(['I', 'EM'].includes(t) ? { italic: true } : {}), ...(['S', 'STRIKE', 'DEL'].includes(t) ? { strike: true } : {}), ...(t === 'CODE' ? { code: true } : {}), ...(to ? { link: to } : {}) }, all, false);
  }
  return all;
};
const words = (n) => runsOf(n).map((r) => ({ ...r, text: r.text.replace(/\n/g, ' ') }));
// → { lines, units: [{ node, line, cell }], odd }: `odd` when the browser left something that this page did not draw.
const readFrom = (root) => {
  const lines = []; const units = []; let odd = false; const add = (node, line) => { units.push({ node, line: lines.length }); lines.push(line); };
  const list = (node, level) => { for (const li of node.children) { if (li.tagName !== 'LI') { odd = true; if (/^[UO]L$/.test(li.tagName)) list(li, level + 1); else add(li, lineOf('item', words(li), { level, ordered: node.tagName === 'OL' })); continue; } add(li, lineOf('item', words(li), { level: Math.min(3, level), ordered: node.tagName === 'OL' })); for (const more of li.children) if (/^[UO]L$/.test(more.tagName)) list(more, level + 1); } };
  const go = (node, kind) => {
    for (const c of node.childNodes) {
      if (c.nodeType === 3) { if (c.data.trim() !== '') { odd = true; add(c, lineOf(kind, [{ text: c.data }])); } continue; } if (c.nodeType !== 1) continue; const t = c.tagName;
      if (t === 'P') add(c, lineOf(kind, words(c))); else if (/^H[1-6]$/.test(t)) add(c, lineOf('heading', words(c), { level: Number(c.dataset.level) || Math.max(1, Number(t[1]) - 1) })); else if (/^[UO]L$/.test(t)) list(c, 0);
      else if (t === 'BLOCKQUOTE') { const n = lines.length; go(c, 'quote'); if (lines.length === n) { odd = true; } } else if (t === 'PRE') { const text = runsOf(c).map((r) => r.text).join(''); add(c, lineOf('code', text ? [{ text }] : [], { language: c.dataset.language ?? '' })); }
      else if (t === 'TABLE') {
        const rows = [...c.rows]; const wide = Math.max(0, ...rows.map((r) => r.cells.length)); if (rows.length < 2 || wide === 0) { odd = true; if (wide === 0) continue; }
        rows.forEach((r, y) => [...r.cells].forEach((n, x) => units.push({ node: n, line: lines.length, cell: [y, x] }))); lines.push({ kind: 'table', align: Array.from({ length: wide }, (_, i) => rows[0].cells[i]?.dataset.align ?? 'left'), rows: rows.map((r) => Array.from({ length: wide }, (_, i) => (r.cells[i] ? words(r.cells[i]) : []))) });
      } else if (t === 'FIGURE') add(c, { kind: 'picture', alt: c.dataset.alt ?? '', path: c.dataset.path ?? '' }); else if (t === 'HR') add(c, { kind: 'rule' }); else { odd = true; if (t === 'BR') continue; if (c.querySelector('p,ul,ol,table,h1,h2,h3,h4,h5,h6,pre,blockquote,div')) go(c, kind); else add(c, lineOf(kind, words(c))); }
    }
  };
  go(root, 'text'); if (lines.length === 0) { odd = true; lines.push(lineOf()); } return { lines, units, odd };
};

// --- the caret --------------------------------------------------------------------------------------------
const nested = (n, top) => { for (let p = n.parentNode; p && p !== top.parentNode; p = p.parentNode) if (p !== top && /^[UO]L$/.test(p.tagName) && top.contains(p)) return true; return false; };
const texts = (node) => { if (node.nodeType === 3) return [node]; const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT); const all = []; while (w.nextNode()) if (!nested(w.currentNode, node)) all.push(w.currentNode); return all; };
const placeOf = ({ lines, units }, root, node, offset) => {
  if (node === root) { const child = root.childNodes[Math.min(offset, root.childNodes.length - 1)]; const u = child && units.find((x) => child.contains(x.node)); if (!u) return edge(lines, lines.length - 1, true); return offset >= root.childNodes.length ? edge(lines, lines.length - 1, true) : { line: u.line, ...(u.cell ? { cell: u.cell } : {}), at: 0 }; }
  const u = units.findLast((x) => x.node === node || x.node.contains(node)) ?? units.find((x) => node.contains(x.node)); if (!u) return edge(lines, 0); if (!u.cell && !hasWords(lines[u.line])) return { line: u.line, at: 0 };
  let at = 0; for (const t of texts(u.node)) { if (t === node) { at += offset; break; } if (node.nodeType === 1 && !(node.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_PRECEDING)) { const child = node.childNodes[offset]; if (!node.contains(t) || (child && (child === t || child.contains(t) || child.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING))) break; } at += t.data.length; }
  const p = { line: u.line, ...(u.cell ? { cell: u.cell } : {}) }; return { ...p, at: Math.min(at, sizeAt(lines, p)) };
};
const spotOf = ({ units }, p) => {
  const u = units.find((x) => x.line === p.line && (p.cell ? x.cell?.[0] === p.cell[0] && x.cell?.[1] === p.cell[1] : true)); if (!u) return null; if (u.node.nodeType === 1 && /^(HR|FIGURE)$/.test(u.node.tagName)) return [u.node.parentNode, [...u.node.parentNode.childNodes].indexOf(u.node)];
  let left = p.at; const all = texts(u.node); for (const t of all) { if (left <= t.data.length) return [t, left]; left -= t.data.length; } const last = all.at(-1); return last ? [last, last.data.length] : [u.node, 0];
};

// --- the surface -------------------------------------------------------------------------------------------
const PAUSE = 700; const MOST = 200;
let current = null; const listeners = new Set();
// The surface where the caret is, or was last: the buttons above act on that one.
export const surface = () => (current?.root.isConnected ? current : null);
export const onSurface = (f) => { listeners.add(f); return () => listeners.delete(f); };
const tell = () => listeners.forEach((f) => f());
document.addEventListener('selectionchange', () => { const n = getSelection()?.anchorNode; if (current && n && current.root.contains(n)) { current.moved(); tell(); } });

// `alone`: one line, and what Enter does in it. `drew()`: the shape of the text was drawn again.
// `changed()`: something was written. `label`: what this surface is, for who does not see it. `askLink(now)` → an address, '' or null.
export const rich = (root, { lines, label, changed = () => {}, askLink = async () => null, only = null, alone = null, drew = () => {}, still = false, placeholder = '' }) => {
  const past = []; const next = []; let last = { lines, a: edge(lines, 0), b: null, at: 0, typed: false }; let pending = null; let composing = false; let saved = null;
  const read = () => readFrom(root);
  const chosen = (now = read()) => { const s = getSelection(); if (!s || s.rangeCount === 0 || !root.contains(s.anchorNode)) return null; const [a, b] = [placeOf(now, root, s.anchorNode, s.anchorOffset), placeOf(now, root, s.focusNode, s.focusOffset)]; return { a, b, on: !s.isCollapsed }; };
  const choose = (a, b = a, now = read()) => { const [x, y] = [spotOf(now, a), spotOf(now, b)]; if (!x || !y) return; getSelection().setBaseAndExtent(...x, ...y); (y[0].nodeType === 1 ? y[0] : y[0].parentElement)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
  const draw = (l) => { root.replaceChildren(...drawn(l, !still)); root.dataset.empty = l.length === 1 && l[0].kind === 'text' && textIn(l[0].runs) === '' ? placeholder : ''; drew(); };
  const keep = (state, typed) => { const quickly = typed && last.typed && Date.now() - last.at < PAUSE; if (!quickly) { past.push(last); if (past.length > MOST) past.shift(); } next.length = 0; last = { ...state, at: Date.now(), typed }; };
  // One change of shape: drawn, kept for "undo", and said.
  const apply = (result, b) => { if (!result) return false; pending = null; draw(result.lines); root.focus({ preventScroll: true }); choose(result.at, b ?? result.at); keep({ lines: result.lines, a: result.at, b: b ?? result.at }, false); changed(); tell(); return true; };
  const travel = (from, to) => { const go = from.pop(); if (!go) return; to.push(last); last = { ...go, at: 0, typed: false }; draw(go.lines); root.focus({ preventScroll: true }); if (go.a) choose(go.a, go.b ?? go.a); changed(); tell(); };
  const written = () => { const now = read(); const c = chosen(now); if (now.odd && !composing) { draw(now.lines); if (c) choose(c.a, c.b); } root.dataset.empty = now.lines.length === 1 && now.lines[0].kind === 'text' && textIn(now.lines[0].runs) === '' ? placeholder : ''; keep({ lines: now.lines, a: c?.a ?? last.a, b: c?.b ?? last.b }, true); changed(); tell(); };
  const paste = (more) => { if (more.length === 0) return; const now = read(); const c = chosen(now); if (!c) return; const kept = only ? more.map((l) => (l.kind === 'heading' && !only.includes('heading') ? lineOf('text', l.runs.map((r) => ({ ...r, bold: true }))) : l)).filter((l) => only.includes(l.kind)) : more; const from = c.on ? erase(now.lines, c.a, c.b) : { lines: now.lines, at: c.a }; if (kept.length > 0) apply(inserted(from.lines, from.at, alone && kept.length > 1 ? [lineOf('text', kept.flatMap((l, i) => (i > 0 ? [{ text: ' ' }, ...l.runs] : l.runs)))] : kept)); };

  // Where up or down leads from a cell, once the caret is on its first or last line. → null inside a cell of several lines.
  const besides = (now, a, by) => {
    const cell = now.units.find((u) => u.line === a.line && u.cell?.[0] === a.cell[0] && u.cell?.[1] === a.cell[1]).node; const size = cell.getBoundingClientRect(); const s = getSelection(); const caret = s.rangeCount > 0 ? [...s.getRangeAt(0).getClientRects()].at(-1) : null;
    if (caret && (by > 0 ? size.bottom - caret.bottom : caret.top - size.top) > caret.height * 0.8) return null; const r = a.cell[0] + by; const { rows } = now.lines[a.line];
    if (r >= 0 && r < rows.length) { const to = { ...a, cell: [r, a.cell[1]] }; return { ...to, at: Math.min(a.at, sizeAt(now.lines, to)) }; } return now.lines[a.line + by] ? edge(now.lines, a.line + by, by < 0) : null;
  };
  const KEYS = { insertParagraph: enter, insertLineBreak: enter };
  root.onbeforeinput = (e) => {
    if (still) { e.preventDefault(); return; } const type = e.inputType; if (e.isComposing || composing) return;
    if (type === 'historyUndo' || type === 'historyRedo') { e.preventDefault(); api.act(type === 'historyUndo' ? 'undo' : 'redo'); return; }
    if (type.startsWith('format')) { e.preventDefault(); const k = { formatBold: 'bold', formatItalic: 'italic', formatStrikeThrough: 'strike' }[type]; if (k) api.act(k); return; }
    if (type === 'insertFromDrop' || type === 'insertFromPaste') { e.preventDefault(); return; }
    const now = read(); const c = chosen(now); if (!c) return; const { a, b, on } = c; const across = on && !(a.line === b.line && a.cell?.[0] === b.cell?.[0] && a.cell?.[1] === b.cell?.[1]);
    if (Object.hasOwn(KEYS, type)) { e.preventDefault(); if (alone) { alone(); return; } const from = on ? erase(now.lines, a, b) : { lines: now.lines, at: a }; apply(KEYS[type](from.lines, from.at)); return; }
    if (type.startsWith('delete')) {
      if (across) { e.preventDefault(); apply(erase(now.lines, a, b)); return; } if (on) return; const backwards = /Backward|SoftLineBackward|HardLineBackward/.test(type);
      if (backwards && a.at === 0) { e.preventDefault(); apply(back(now.lines, a)); } else if (!backwards && /Forward/.test(type) && a.at >= sizeAt(now.lines, a)) { e.preventDefault(); apply(forward(now.lines, a)); } return;
    }
    if (type !== 'insertText' || e.data === null) return;
    // On a picture or a new page, words go to a line of their own.
    if (!a.cell && !hasWords(now.lines[a.line])) { e.preventDefault(); const r = enter(now.lines, a); apply(typedAt(r.lines, r.at, e.data)); return; }
    if (across || (on && pending)) { e.preventDefault(); const r = erase(now.lines, a, b); apply(typedAt(r.lines, r.at, e.data, pending ?? undefined)); return; }
    if (pending && !on) { e.preventDefault(); const r = typedAt(now.lines, a, e.data, pending); draw(r.lines); choose(r.at); pending = null; written(); return; }
    if (e.data === ' ' && !on) { const r = quick(now.lines, a); if (r && (!only || only.includes(r.lines[a.line].kind))) { e.preventDefault(); apply(r); return; } }
    // After a link or a piece of code, what is typed is ordinary again.
    if (!on && a.at === sizeAt(now.lines, a) && a.at > 0 && now.lines[a.line].kind !== 'code') { const end = runsAt(now.lines, a).at(-1); if (end?.link || end?.code) { e.preventDefault(); const r = typedAt(now.lines, a, e.data); draw(r.lines); choose(r.at); written(); } }
  };
  root.oninput = () => { if (!composing) written(); };
  root.oncompositionstart = () => { composing = true; }; root.oncompositionend = () => { composing = false; setTimeout(written); };
  root.onpaste = (e) => { if (still) return; e.preventDefault(); e.stopPropagation(); const html = e.clipboardData.getData('text/html'); const text = e.clipboardData.getData('text/plain'); const c = chosen(); if (c && read().lines[c.a.line]?.kind === 'code') { paste(text ? [lineOf('code', [{ text: text.replace(/\r\n?/g, '\n') }])] : []); return; } const found = html ? fromHtml(html) : []; paste(found.length > 0 ? found : fromText(text)); };
  root.ondragover = (e) => e.preventDefault(); root.ondrop = (e) => e.preventDefault();
  root.onkeydown = (e) => {
    if (still || e.isComposing) return; const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.altKey) { const k = e.key.toLowerCase(); const does = { z: e.shiftKey ? 'redo' : 'undo', y: 'redo', b: 'bold', i: 'italic', k: 'link', e: 'code' }[k] ?? (e.shiftKey && k === 'x' ? 'strike' : null); if (does && !(e.shiftKey && 'yike'.includes(k))) { e.preventDefault(); e.stopPropagation(); api.act(does); } return; }
    if (mod && e.altKey && /^[0-3]$/.test(e.key)) { e.preventDefault(); api.act('kind', e.key === '0' ? 'text' : `heading${e.key}`); return; }
    // Up and down go to the cell above or below: a browser alone looks for the nearest letter.
    if (/^Arrow(Up|Down)$/.test(e.key) && !e.shiftKey && !mod && !e.altKey) { const now = read(); const c = chosen(now); if (!c?.a.cell || c.on) return; const to = besides(now, c.a, e.key === 'ArrowUp' ? -1 : 1); if (to) { e.preventDefault(); choose(to); tell(); } return; }
    if (e.key !== 'Tab' || mod || e.altKey) return; const now = read(); const c = chosen(now); if (!c) return;
    // Tab works inside a list and a table; anywhere else it goes to the next thing of the page, as everywhere.
    if (c.a.cell) { const r = nextCell(now.lines, c.a, e.shiftKey ? -1 : 1); if (!r) return; e.preventDefault(); if (r.lines === now.lines) { choose(r.at); tell(); } else apply(r); } else if (now.lines[c.a.line].kind === 'item') { const moved = indented(now.lines, c.a, c.b, e.shiftKey ? -1 : 1); if (JSON.stringify(moved) === JSON.stringify(now.lines)) return; e.preventDefault(); apply({ lines: moved, at: c.a }, c.b); }
  };
  root.onfocus = () => { current = api; tell(); };

  const api = {
    root, moved: () => { pending = null; const c = chosen(); if (c) saved = c; }, lines: () => read().lines, focus: (end = false) => { root.focus(); const now = read(); choose(edge(now.lines, end ? now.lines.length - 1 : 0, end)); },
    set: (l) => { const c = document.activeElement === root ? chosen() : null; draw(l); past.length = 0; next.length = 0; last = { lines: l, a: edge(l, 0), b: null, at: 0, typed: false }; if (c && l[c.a.line]) { const at = (p) => (p.cell ? { ...edge(l, p.line) } : { ...p, at: Math.min(p.at, sizeAt(l, p)) }); choose(at(c.a)); } },
    // What the buttons show: where the caret is, and what the words there look like.
    state: () => { const now = read(); const c = chosen(now) ?? saved; if (!c || !now.lines[c.a.line]) return { can: false, undo: past.length > 0, redo: next.length > 0 }; const l = now.lines[c.a.line]; return { can: true, kind: l.kind === 'heading' ? `heading${l.level}` : l.kind === 'item' ? (l.ordered ? 'numbers' : 'bullets') : l.kind, table: Boolean(c.a.cell), align: c.a.cell ? l.align[c.a.cell[1]] : null, look: c.on ? looksOf(now.lines, c.a, c.b) : pending ?? lookAt(now.lines, c.a), undo: past.length > 0, redo: next.length > 0 }; },
    act: async (what, value) => {
      if (still) return; if (what === 'undo') { travel(past, next); return; } if (what === 'redo') { travel(next, past); return; }
      const now = read(); const c = chosen(now) ?? saved ?? { a: edge(now.lines, now.lines.length - 1, true), b: edge(now.lines, now.lines.length - 1, true), on: false }; const { a, b, on } = c; if (!now.lines[a.line] || !now.lines[b.line]) return;
      if (['bold', 'italic', 'strike', 'code'].includes(what)) { if (on) apply({ lines: styled(now.lines, a, b, what), at: a }, b); else { const look = pending ?? lookAt(now.lines, a); root.focus({ preventScroll: true }); choose(a); pending = { ...look, [what]: !look[what] }; setTimeout(() => { pending ??= { ...look, [what]: !look[what] }; tell(); }); } return; }
      if (what === 'kind') { const [, kind, level] = value.match(/^([a-z]+)(\d?)$/); const as = { bullets: ['item', { ordered: false }], numbers: ['item', { ordered: true }] }[kind] ?? [kind, level ? { level: Number(level) } : {}]; const is = api.state().kind === value && ['bullets', 'numbers', 'quote', 'code'].includes(kind); apply({ lines: is ? turned(now.lines, a, b, 'text') : turned(now.lines, a, b, ...as), at: a }, b); return; }
      if (what === 'in' || what === 'out') { apply({ lines: indented(now.lines, a, b, what === 'in' ? 1 : -1), at: a }, b); return; }
      if (what === 'table' && value) { apply(tabled(now.lines, a, value)); return; }
      if (what === 'table' || what === 'rule') { const [, end] = inOrder(a, b); const at = end.cell ? null : end; const more = what === 'table' ? newTable() : { kind: 'rule' }; const r = at ? inserted(now.lines, at, [more]) : { lines: [...now.lines.slice(0, end.line + 1), more, ...now.lines.slice(end.line + 1)], at: { line: end.line + 1, at: 0 } }; const i = r.lines.indexOf(more); if (i === r.lines.length - 1 || what === 'rule') { if (i === r.lines.length - 1) r.lines.push(lineOf()); } apply({ lines: r.lines, at: what === 'table' ? edge(r.lines, i) : edge(r.lines, i + 1) }); return; }
      if (what === 'link') { const look = on ? looksOf(now.lines, a, b) : { link: false }; const given = await askLink(look.link || ''); if (given === null) { root.focus({ preventScroll: true }); choose(a, b); return; } if (on) apply({ lines: styled(now.lines, a, b, 'link', given || false), at: a }, b); else if (given) { const r = typedAt(now.lines, a, given.replace(/^(https?:\/\/|mailto:)/, ''), { ...lookAt(now.lines, a), link: given }); apply(r); } }
    },
  };
  root.classList.add('rich'); root.setAttribute('role', 'textbox'); root.setAttribute('aria-multiline', 'true'); root.setAttribute('aria-label', label); root.spellcheck = true; if (still) root.setAttribute('aria-readonly', 'true'); else root.contentEditable = 'true'; root.tabIndex = 0; draw(lines); return api;
};
