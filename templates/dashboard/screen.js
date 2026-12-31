// THE SCREEN OF A TERMINAL: the bytes a shell shows, turned into rows of characters with their colours. No page here: the
// tests read it without a browser. It knows what the programs of a Unix terminal write to an "xterm-256color".

const PLAIN = Object.freeze({}); const BLANK = Object.freeze({ c: ' ', s: PLAIN, w: 1 });
const KEPT = 2000; const NOTHING = /[\p{Mn}\p{Me}\p{Cf}]/u;
const WIDE = /[\u1100-\u115f\u2e80-\u303e\u3041-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{20000}-\u{3fffd}]|\p{Emoji_Presentation}/u;
export const widthOf = (c) => (c < '\u0300' ? 1 : NOTHING.test(c) ? 0 : WIDE.test(c) ? 2 : 1);
// Lines and corners, as the programs of before Unicode ask for them.
const LINES = Object.fromEntries([...'`afgjklmnopqrstuvwxyz{|}~'].map((c, i) => [c, [...'◆▒°±┘┐┌└┼⎺⎻─⎼⎽├┤┴┬│≤≥π≠£·'][i]]));
const LEVELS = [0, 95, 135, 175, 215, 255];
// 0 to 15 are the colours of the page; the others are what they say.
const colour = (n) => { if (n < 16) return n; if (n >= 232) { const g = 8 + (n - 232) * 10; return `rgb(${g} ${g} ${g})`; } const i = n - 16; return `rgb(${LEVELS[Math.floor(i / 36)]} ${LEVELS[Math.floor(i / 6) % 6]} ${LEVELS[i % 6]})`; };

// `answer`: what the terminal says back to the program that asks it something.
export const screenOf = (columns, rows, { answer = () => {} } = {}) => {
  let count = 0; const row = (s = PLAIN) => ({ cells: Array.from({ length: t.columns }, () => (s === PLAIN ? BLANK : { c: ' ', s, w: 1 })), n: (count += 1) });
  const t = { columns, rows, x: 0, y: 0, shown: true, arrows: false, pasted: false, title: '', history: [], lines: [] };
  const fresh = () => ({ look: PLAIN, top: 0, bottom: t.rows - 1, wrap: true, origin: false, late: false, sets: ['B', 'B'], set: 0, tabs: null });
  let m = fresh(); let saved = null; let other = null; let state = 'text'; let held = ''; let last = ' '; const read = new TextDecoder();
  t.lines = Array.from({ length: rows }, () => row());

  const touch = (r) => { r.n = (count += 1); return r; }; const line = () => touch(t.lines[t.y]); const paint = () => (m.look.b === undefined ? PLAIN : { b: m.look.b }); const blank = () => { const s = paint(); return s === PLAIN ? BLANK : { c: ' ', s, w: 1 }; };
  const up = (n = 1, from = m.top) => { for (let i = 0; i < Math.min(n, m.bottom - from + 1); i += 1) { const [gone] = t.lines.splice(from, 1); if (from === 0 && !other) { t.history.push(gone); if (t.history.length > KEPT) t.history.shift(); } t.lines.splice(m.bottom, 0, row(paint())); } };
  const down = (n = 1, from = m.top) => { for (let i = 0; i < Math.min(n, m.bottom - from + 1); i += 1) { t.lines.splice(m.bottom, 1); t.lines.splice(from, 0, row(paint())); } };
  const cut = (from, n) => { for (let i = 0; i < Math.min(n, m.bottom - from + 1); i += 1) { t.lines.splice(from, 1); t.lines.splice(m.bottom, 0, row(paint())); } };
  const feed = () => { m.late = false; if (t.y === m.bottom) up(); else if (t.y < t.rows - 1) t.y += 1; };
  const at = (x, y) => { m.late = false; t.x = Math.max(0, Math.min(t.columns - 1, x)); const [a, b] = m.origin ? [m.top, m.bottom] : [0, t.rows - 1]; t.y = Math.max(a, Math.min(b, y)); };
  const wipe = (r, from, to) => { const b = blank(); touch(r); for (let i = from; i < to; i += 1) r.cells[i] = b; };
  // Half of a wide character is nothing: what is written over one half takes the other away.
  const mend = (r, x) => { if (r.cells[x]?.w === 0 && x > 0) r.cells[x - 1] = BLANK; if (r.cells[x]?.w === 2 && x + 1 < t.columns) r.cells[x + 1] = BLANK; };
  const put = (given) => {
    const c = m.sets[m.set] === '0' ? LINES[given] ?? given : given; const w = widthOf(c); const before = t.lines[t.y].cells; const i = m.late ? t.x : t.x - 1; const near = before[i]?.w === 0 ? i - 1 : i;
    if (w === 0 || before[near]?.c.endsWith('\u200d')) { if (near >= 0 && before[near].c.length < 32) { line().cells[near] = { ...before[near], c: before[near].c + c }; } return; }
    if (m.late && m.wrap) { t.x = 0; feed(); } if (w === 2 && t.x === t.columns - 1) { if (!m.wrap || t.columns < 2) return; t.x = 0; feed(); }
    const r = line(); mend(r, t.x); if (w === 2) mend(r, t.x + 1); r.cells[t.x] = { c, s: m.look, w }; if (w === 2) r.cells[t.x + 1] = { c: '', s: m.look, w: 0 };
    last = c; m.late = t.x + w >= t.columns; t.x = Math.min(t.columns - 1, t.x + w);
  };

  const styled = (ps) => {
    const s = { ...m.look }; const off = (...ks) => ks.forEach((k) => delete s[k]);
    const more = (i) => { const [kind, a, b, c] = ps.slice(i + 1); if (kind === 5) return [colour(Math.max(0, Math.min(255, a || 0))), 2]; if (kind === 2) return [`rgb(${[a, b, c].map((v) => Math.max(0, Math.min(255, v || 0))).join(' ')})`, 4]; return [undefined, 0]; };
    for (let i = 0; i < ps.length; i += 1) {
      const p = ps[i];
      if (p === 0) off(...Object.keys(s)); else if (p === 1) s.bold = true; else if (p === 2) s.dim = true; else if (p === 3) s.italic = true; else if (p === 4 || p === 21) s.under = true; else if (p === 7) s.turned = true; else if (p === 8) s.hidden = true; else if (p === 9) s.struck = true;
      else if (p === 22) off('bold', 'dim'); else if (p === 23) off('italic'); else if (p === 24) off('under'); else if (p === 27) off('turned'); else if (p === 28) off('hidden'); else if (p === 29) off('struck'); else if (p === 39) off('f'); else if (p === 49) off('b');
      else if (p >= 30 && p <= 37) s.f = p - 30; else if (p >= 40 && p <= 47) s.b = p - 40; else if (p >= 90 && p <= 97) s.f = p - 82; else if (p >= 100 && p <= 107) s.b = p - 92;
      else if (p === 38 || p === 48) { const [c, n] = more(i); if (c !== undefined) s[p === 38 ? 'f' : 'b'] = c; i += n; }
    }
    m.look = Object.keys(s).length > 0 ? Object.freeze(s) : PLAIN;
  };
  const keep = () => { saved = { x: t.x, y: t.y, look: m.look, sets: [...m.sets], set: m.set, origin: m.origin }; };
  const back = () => { if (!saved) return at(0, 0); Object.assign(m, { look: saved.look, sets: [...saved.sets], set: saved.set, origin: saved.origin }); return at(saved.x, saved.y); };
  // A program that takes the whole screen, such as an editor, gives it back as it was.
  const whole = (on) => {
    if (on === Boolean(other)) return; if (on) { other = t.lines; m.top = 0; m.bottom = t.rows - 1; t.lines = Array.from({ length: t.rows }, () => row()); return; }
    t.lines = other; other = null; m.top = 0; m.bottom = t.rows - 1; fit();
  };
  const mode = (ps, on) => ps.forEach((p) => {
    if (p === 1) t.arrows = on; else if (p === 6) { m.origin = on; at(0, on ? m.top : 0); } else if (p === 7) m.wrap = on; else if (p === 25) t.shown = on; else if (p === 2004) t.pasted = on;
    else if (p === 47 || p === 1047) whole(on); else if (p === 1048) { if (on) keep(); else back(); } else if (p === 1049) { if (on) { keep(); whole(true); } else { whole(false); back(); } }
  });
  const control = (text, end) => {
    const own = /^[<=>?]/.exec(text)?.[0] ?? ''; const ps = text.slice(own.length).replace(/[^\d;:]/g, '').split(/[;:]/).map((p) => (p === '' ? 0 : Math.min(99_999, Number(p)))); const n = Math.max(1, ps[0]); const { x, y } = t; const base = m.origin ? m.top : 0; const r = t.lines[y];
    if (own === '?') { if (end === 'h' || end === 'l') mode(ps, end === 'h'); return; } if (own === '>' && end === 'c') { answer('\x1b[>0;0;0c'); return; } if (own || /[ !"$'*]/.test(text)) return;
    if (end === 'm') styled(ps); else if (end === 'A') at(x, Math.max(y >= m.top ? m.top : 0, y - n)); else if (end === 'B' || end === 'e') at(x, Math.min(y <= m.bottom ? m.bottom : t.rows - 1, y + n)); else if (end === 'C' || end === 'a') at(x + n, y); else if (end === 'D') at(x - n, y);
    else if (end === 'E') at(0, y + n); else if (end === 'F') at(0, y - n); else if (end === 'G' || end === '`') at(n - 1, y); else if (end === 'd') at(x, base + n - 1); else if (end === 'H' || end === 'f') at(Math.max(1, ps[1] ?? 1) - 1, base + n - 1);
    else if (end === 'J') { const [w] = ps; if (w === 3) t.history = []; else { if (w === 0) wipe(r, x, t.columns); if (w === 1) wipe(r, 0, x + 1); t.lines.forEach((l, i) => { if (w === 2 || (w === 0 && i > y) || (w === 1 && i < y)) wipe(l, 0, t.columns); }); } m.late = false; }
    else if (end === 'K') { const [w] = ps; mend(r, x); wipe(r, w === 0 ? x : 0, w === 1 ? x + 1 : t.columns); m.late = false; } else if (end === 'X') { mend(r, x); wipe(r, x, Math.min(t.columns, x + n)); }
    else if (end === 'P') { mend(r, x); touch(r).cells.splice(x, Math.min(n, t.columns - x)); while (r.cells.length < t.columns) r.cells.push(blank()); } else if (end === '@') { mend(r, x); touch(r).cells.splice(x, 0, ...Array.from({ length: Math.min(n, t.columns - x) }, blank)); r.cells.length = t.columns; }
    else if (end === 'L') { if (y >= m.top && y <= m.bottom) down(n, y); } else if (end === 'M') { if (y >= m.top && y <= m.bottom) cut(y, n); } else if (end === 'S') up(n); else if (end === 'T') down(n);
    else if (end === 'r') { const [a, b] = [n - 1, (ps[1] || t.rows) - 1]; if (a < b && b < t.rows) { m.top = a; m.bottom = b; at(0, m.origin ? a : 0); } } else if (end === 's') keep(); else if (end === 'u') back(); else if (end === 'b') { for (let i = 0; i < Math.min(n, t.columns * t.rows); i += 1) put(last); }
    else if (end === 'n') { if (ps[0] === 6) answer(`\x1b[${y - base + 1};${x + 1}R`); else if (ps[0] === 5) answer('\x1b[0n'); } else if (end === 'c') answer('\x1b[?62;22c'); else if (end === 'I') at((Math.floor(x / 8) + n) * 8, y); else if (end === 'Z') at((Math.ceil(x / 8) - n) * 8, y);
  };
  const plain = (c) => {
    if (c === '\x1b') { state = 'escape'; held = ''; } else if (c === '\r') { t.x = 0; m.late = false; } else if (c === '\n' || c === '\v' || c === '\f') feed(); else if (c === '\b') { m.late = false; t.x = Math.max(0, t.x - 1); } else if (c === '\t') { m.late = false; t.x = Math.min(t.columns - 1, (Math.floor(t.x / 8) + 1) * 8); }
    else if (c === '\x0e') m.set = 1; else if (c === '\x0f') m.set = 0; else if (c >= ' ' && c !== '\x7f' && !(c >= '\x80' && c < '\xa0')) put(c);
  };
  const escape = (c) => {
    state = 'text';
    if (c === '[') { state = 'control'; held = ''; } else if (c === ']' || c === 'P' || c === '_' || c === '^' || c === 'X') { state = 'words'; held = c; } else if ('()*+'.includes(c)) { state = 'set'; held = c; } else if (c === '#' || c === '%' || c === ' ') state = 'skip';
    else if (c === '7') keep(); else if (c === '8') back(); else if (c === 'D') feed(); else if (c === 'E') { t.x = 0; feed(); } else if (c === 'M') { m.late = false; if (t.y === m.top) down(); else if (t.y > 0) t.y -= 1; } else if (c === 'c') { other = null; m = fresh(); saved = null; Object.assign(t, { x: 0, y: 0, shown: true, arrows: false, pasted: false }); t.lines = Array.from({ length: t.rows }, () => row()); }
  };
  const one = (c) => {
    if (state === 'text') return plain(c); if (state === 'escape') return escape(c); if (state === 'set') { if (held === '(') m.sets[0] = c; if (held === ')') m.sets[1] = c; state = 'text'; return undefined; } if (state === 'skip') { state = 'text'; return undefined; }
    if (state === 'control') { if (c >= '@' && c <= '~') { state = 'text'; control(held, c); } else if (c === '\x1b') { state = 'escape'; held = ''; } else if (c === '\x18' || c === '\x1a') state = 'text'; else if (c < ' ') plain(c); else if (held.length < 200) held += c; return undefined; }
    // Words for the terminal itself: only a title is kept. Nothing they ask, such as the clipboard, is done.
    if (c === '\x07' || (c === '\\' && held.endsWith('\x1b')) || c === '\x9c') { const title = /^\][02];([^\x1b]*)/.exec(held); if (title) t.title = title[1].slice(0, 200); state = 'text'; } else if (held.length < 4096) held += c; else if (c === '\x1b') held = `${held.slice(0, 4000)}\x1b`; return undefined;
  };
  const fit = () => {
    const wide = (r) => { if (r.cells.length === t.columns) return; touch(r); if (r.cells.length > t.columns) { r.cells.length = t.columns; if (r.cells.at(-1)?.w === 2) r.cells[t.columns - 1] = BLANK; } while (r.cells.length < t.columns) r.cells.push(BLANK); };
    // Rows leave by the top, unless there is nothing below the cursor; more room shows again what had left.
    while (t.lines.length > t.rows) { if (t.y < t.lines.length - 1) t.lines.pop(); else { const gone = t.lines.shift(); if (!other) t.history.push(gone); t.y = Math.max(0, t.y - 1); } }
    while (t.lines.length < t.rows) { if (!other && t.history.length > 0) { t.lines.unshift(t.history.pop()); t.y += 1; } else t.lines.push(row()); }
    t.lines.forEach(wide); t.x = Math.min(t.x, t.columns - 1); t.y = Math.min(t.y, t.rows - 1); m.late = false;
  };
  t.write = (bytes) => { for (const c of read.decode(bytes, { stream: true })) one(c); };
  t.resize = (w, h) => { if (w === t.columns && h === t.rows) return; Object.assign(t, { columns: w, rows: h }); m.top = 0; m.bottom = h - 1; fit(); };
  t.text = () => [...t.history, ...t.lines].map((r) => r.cells.map((c) => c.c).join('').trimEnd()).join('\n').trimEnd();
  return t;
};

// A row, in pieces of one look: [{ text, style, wide, cursor }]. What is not plain ASCII has a piece of its own, so that a
// letter taken from another font moves nothing after it.
export const piecesOf = (r, cursor = -1) => {
  const all = []; const to = cursor >= 0 && r.cells[cursor]?.w === 0 ? cursor - 1 : cursor;
  r.cells.forEach((cell, i) => { if (cell.w === 0) return; const alone = cell.w === 2 || cell.c > '~'; const now = i === to; const before = all.at(-1); if (before && !before.alone && !alone && !before.cursor && !now && before.look === cell.s) before.text += cell.c; else all.push({ text: cell.c, look: cell.s, wide: cell.w, alone, cursor: now }); });
  return all;
};

const NAMED = { Enter: '\r', Tab: '\t', Escape: '\x1b', Backspace: '\x7f' }; const WAYS = { ArrowUp: 'A', ArrowDown: 'B', ArrowRight: 'C', ArrowLeft: 'D', Home: 'H', End: 'F' };
const TILDE = { Insert: 2, Delete: 3, PageUp: 5, PageDown: 6, F5: 15, F6: 17, F7: 18, F8: 19, F9: 20, F10: 21, F11: 23, F12: 24 }; const FIRST = { F1: 'P', F2: 'Q', F3: 'R', F4: 'S' };
// What a key sends, null when it is the browser's, or a letter: letters come as text, with their accents.
export const keyText = ({ key, ctrlKey = false, altKey = false, shiftKey = false, metaKey = false, mac = false, graph = false }, { arrows = false } = {}) => {
  if (metaKey) return null; const more = 1 + (shiftKey ? 1 : 0) + (altKey ? 2 : 0) + (ctrlKey ? 4 : 0);
  if (mac && altKey && (key === 'ArrowLeft' || key === 'ArrowRight')) return key === 'ArrowLeft' ? '\x1bb' : '\x1bf';
  if (WAYS[key]) return more > 1 ? `\x1b[1;${more}${WAYS[key]}` : `\x1b${arrows ? 'O' : '['}${WAYS[key]}`; if (TILDE[key]) return `\x1b[${TILDE[key]}${more > 1 ? `;${more}` : ''}~`; if (FIRST[key]) return more > 1 ? `\x1b[1;${more}${FIRST[key]}` : `\x1bO${FIRST[key]}`;
  if (key === 'Tab' && shiftKey) return '\x1b[Z'; if (NAMED[key]) return `${altKey ? '\x1b' : ''}${NAMED[key]}`;
  // On a Mac, and with AltGr, the letter that comes is the one drawn on the key.
  if ([...key].length !== 1 || graph) return null;
  if (ctrlKey) { const c = key.toUpperCase(); if (c === ' ' || c === '@') return '\0'; if (c >= 'A' && c <= '_') return `${altKey ? '\x1b' : ''}${String.fromCharCode(c.charCodeAt(0) & 31)}`; if (c === '?') return '\x7f'; return null; }
  return altKey && !mac ? `\x1b${key}` : null;
};
// What is pasted is only text: a tab and a new line are all that it keeps of the control characters, which are commands here.
export const pasteText = (text, { pasted = false } = {}) => { const t = text.replace(/\r?\n/g, '\r').replace(/[\x00-\x08\x0a-\x0c\x0e-\x1f\x7f-\x9f]/g, ''); return pasted ? `\x1b[200~${t}\x1b[201~` : t; };
