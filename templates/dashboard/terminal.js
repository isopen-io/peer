// THE TERMINALS OF AN INSTANCE: a shell on its machine, as the user who runs Peer there, or as its administrator. The
// screen is worked out in screen.js; here, it is drawn, typed in, and asked for what it shows next.
import { h } from './dom.js';
import { icon } from './icons.js';
import { Failed } from './key.js';
import { empty, note, presser } from './pieces.js';
import { announce, call, change, GIVEN_UP, redraw, S } from './store.js';
import { keyText, pasteText, piecesOf, screenOf } from './screen.js';
import { sentence, whyClosed } from './words.js';

const enc = encodeURIComponent; const press = presser(() => redraw()); const sleep = (ms) => new Promise((done) => { setTimeout(done, ms); });
const MAC = /Mac|iPhone|iPad/.test(navigator.platform ?? ''); const all = []; const chosen = new Map(); const KEPT = 'peer-terminals';
const on = (name) => all.filter((t) => t.instance === name); const current = (name) => { const mine = on(name); return mine.find((t) => t.id === chosen.get(name)) ?? mine.at(-1) ?? null; };
const addressOf = (t) => `/instances/${enc(t.instance)}/terminal/${enc(t.id)}`; const ID = /^[0-9a-f]{32}$/; const seen = (t) => Boolean(t.node?.isConnected) && !document.hidden;
// Read again after a reload: the shell goes on for a quarter of an hour without a page.
const keep = () => { const live = all.filter((t) => !t.over).map(({ id, user, shell, folder, admin, instance }) => ({ id, user, shell, folder, admin, instance })); if (live.length > 0) sessionStorage.setItem(KEPT, JSON.stringify(live)); else sessionStorage.removeItem(KEPT); };

// --- the screen, drawn by itself: what a shell writes does not wait for the page -----------------------------
const COLOUR = (s, inside) => { let { f, b } = s; if (s.turned) [f, b] = [b ?? 'page', f ?? 'ink']; for (const [k, v, of] of [['f', f, '--f'], ['b', b, '--b']]) { if (typeof v === 'number') inside.classList.add(`${k}${v}`); else if (v === 'page' || v === 'ink') inside.classList.add(`${k}-${v}`); else if (v) { inside.classList.add(`${k}-own`); inside.style.setProperty(of, v); } } };
const rowOf = (r, cursor) => {
  const node = document.createElement('div'); node.className = 'row-of';
  for (const p of piecesOf(r, cursor)) { const s = document.createElement('span'); s.textContent = p.text; COLOUR(p.look, s); for (const k of ['bold', 'dim', 'italic', 'under', 'struck', 'hidden']) if (p.look[k]) s.classList.add(`is-${k}`); if (p.alone) s.classList.add(p.wide === 2 ? 'wide' : 'one'); if (p.cursor) s.classList.add('cursor'); node.append(s); }
  return node;
};
const paint = (t) => {
  t.due = false; const { node, screen } = t; if (!node?.isConnected) return; const box = node.firstChild; const low = node.scrollHeight - node.scrollTop - node.clientHeight < 24;
  const rows = [...screen.history, ...screen.lines]; const at = screen.shown && !t.over ? screen.history.length + screen.y : -1; const live = new Set(rows); for (const [r, d] of t.drawn) if (!live.has(r)) { d.node.remove(); t.drawn.delete(r); }
  rows.forEach((r, i) => { const mark = `${r.n} ${i === at ? screen.x : -1}`; let d = t.drawn.get(r); if (!d || d.mark !== mark) { const made = rowOf(r, i === at ? screen.x : -1); d?.node.replaceWith(made); d = { mark, node: made }; t.drawn.set(r, d); } if (box.childNodes[i] !== d.node) box.insertBefore(d.node, box.childNodes[i] ?? null); });
  if (low) node.scrollTop = node.scrollHeight; const cursor = box.querySelector('.cursor'); if (cursor) { t.input.style.setProperty('--x', `${cursor.offsetLeft}px`); t.input.style.setProperty('--y', `${cursor.offsetTop}px`); }
};
const soon = (t) => { if (t.due) return; t.due = true; requestAnimationFrame(() => paint(t)); };

// --- what is typed: one request at a time, so that the letters arrive in their order ---------------------------
const send = async (t) => {
  if (t.sending || t.over) return; t.sending = true;
  while ((t.typed || t.size) && !t.over) {
    const body = { ...(t.typed && { text: t.typed.slice(0, 16_000) }), ...t.size }; t.typed = t.typed.slice(16_000); t.size = null;
    // Sent twice, a command could run twice: what failed is said, and never sent again.
    try { await call(addressOf(t), { body }); if (t.wrong) { t.wrong = ''; redraw(); } } catch (e) { t.typed = ''; if (e.code === 404 || e.code === 409) end(t, 'This terminal is over.'); else if (body.text) { t.wrong = `What was just typed may not have arrived: ${e instanceof Failed ? e.message : 'no answer'}.`; redraw(); } }
  }
  t.sending = false;
};
const type = (t, text) => { if (!text || t.over) return; t.typed += text; if (t.node) t.node.scrollTop = t.node.scrollHeight; send(t); };
const end = (t, why) => { t.over = why; keep(); soon(t); redraw(); };
const fresh = (t) => { t.screen = screenOf(t.screen?.columns ?? 80, t.screen?.rows ?? 24, { answer: (text) => { if (t.live) type(t, text); } }); t.count = 0; };
const follow = async (t) => {
  while (!t.over) {
    const look = seen(t); if (!look) await sleep(1500); if (t.over) return; if (!S.me || S.locked) { await sleep(1000); continue; }
    try {
      const a = await call(`${addressOf(t)}?after=${t.count}&wait=${seen(t) ? 12 : 0}`); if (a.lost) { fresh(t); t.drawn.clear(); t.node?.firstChild.replaceChildren(); }
      // What was written before this page came was already answered.
      t.count = a.count; t.screen.write(Uint8Array.from(atob(a.data), (c) => c.charCodeAt(0))); t.live = true; if (t.away) { t.away = false; redraw(); } soon(t); if (a.ended !== null) end(t, a.ended === 0 ? 'The shell ended.' : `The shell ended with code ${a.ended}.`);
    } catch (e) { if (e.code === 404) end(t, 'This terminal is over.'); else if (e.code === 403) end(t, sentence(e.message)); else { if (!t.away) { t.away = true; redraw(); } await sleep(2000); } }
  }
};
const made = (given, live) => { const t = { ...given, typed: '', size: null, sending: false, over: '', wrong: '', away: false, drawn: new Map(), due: false, node: null, input: null, live, control: false }; fresh(t); all.push(t); follow(t); return t; };
export const restoreTerminals = () => { if (all.length > 0) return; let kept = []; try { kept = JSON.parse(sessionStorage.getItem(KEPT) ?? '[]'); } catch { /* nothing to read again */ } for (const g of kept) if (ID.test(g?.id)) made(g, false); };
// Signed out: nothing of them stays, here or there. A session that is over has only the first.
export const forgetTerminals = async ({ there = false } = {}) => { const mine = all.splice(0); sessionStorage.removeItem(KEPT); chosen.clear(); await Promise.allSettled(mine.filter((t) => !t.over).map((t) => { t.over = 'Closed.'; return there ? call(`${addressOf(t)}/end`, { body: {} }) : null; })); };

export const openTerminal = (name, { admin = false, at, text = '' } = {}) => press.run(admin ? 'admin' : 'open', async () => {
  const answer = await change('terminal', `/instances/${enc(name)}/terminal`, { body: { admin, columns: 80, rows: 24, ...(at && { at }) }, what: admin ? `Open a terminal on ${name}, as administrator` : `Open a terminal on ${name}` }); if (answer === GIVEN_UP) return;
  const t = made({ ...answer, instance: name }, true); chosen.set(name, t.id); t.wants = true; keep(); if (text) type(t, pasteText(text).replaceAll('\r', ' ')); announce(`A terminal is open on ${name}`); redraw();
});
// Sonde asked for a terminal of this machine, in a folder or for a command. The command is typed and never sent: whoever
// reads it presses Enter.
export const terminalAsked = () => { let asked = null; try { asked = JSON.parse(sessionStorage.getItem('peer-typed')); } catch { /* nothing was asked */ } sessionStorage.removeItem('peer-typed'); if (asked && S.route.view === 'terminal' && S.route.instance === asked.instance) openTerminal(asked.instance, { at: typeof asked.at === 'string' ? asked.at : undefined, text: typeof asked.text === 'string' ? asked.text : '' }); };
const close = (t) => { const i = all.indexOf(t); if (i >= 0) all.splice(i, 1); if (!t.over) { t.over = 'Closed.'; call(`${addressOf(t)}/end`, { body: {} }).catch(() => { /* it ends by itself */ }); } keep(); redraw(); };

// --- the view ----------------------------------------------------------------------------------------
const fit = (t) => {
  const { node } = t; if (!node?.isConnected) return; const rule = document.createElement('span'); rule.className = 'rule'; rule.textContent = 'M'.repeat(50); node.append(rule); const { width, height } = rule.getBoundingClientRect(); rule.remove(); if (!width || !height) return;
  const style = getComputedStyle(node); const room = (a, b) => parseFloat(style.getPropertyValue(a)) + parseFloat(style.getPropertyValue(b)); const columns = Math.max(20, Math.min(400, Math.floor((node.clientWidth - room('padding-left', 'padding-right')) / (width / 50)))); const rows = Math.max(4, Math.min(200, Math.floor((node.clientHeight - room('padding-top', 'padding-bottom')) / height)));
  if (columns !== t.screen.columns || rows !== t.screen.rows || t.first !== false) { t.first = false; t.screen.resize(columns, rows); t.size = { columns, rows }; send(t); soon(t); }
};
const press1 = (t, e) => {
  if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Escape' && e.shiftKey) { e.preventDefault(); document.getElementById('terminal-close')?.focus(); return; }
  if (e.shiftKey && (e.key === 'PageUp' || e.key === 'PageDown')) { e.preventDefault(); t.node.scrollBy(0, (e.key === 'PageUp' ? -0.9 : 0.9) * t.node.clientHeight); return; }
  if (!MAC && e.ctrlKey && !e.altKey && (e.key.toLowerCase() === 'v' || (e.key.toLowerCase() === 'c' && String(getSelection())))) return;
  const text = keyText({ key: e.key, ctrlKey: e.ctrlKey || (t.control && e.key.length === 1), altKey: e.altKey, shiftKey: e.shiftKey, metaKey: e.metaKey, mac: MAC, graph: e.getModifierState('AltGraph') }, t.screen); if (text === null) return;
  e.preventDefault(); e.stopPropagation(); if (t.control) { t.control = false; redraw(); } type(t, text);
};
const letters = (t, field) => { let text = field.value; field.value = ''; if (t.control && text) { text = keyText({ key: text[0], ctrlKey: true }) ?? text; t.control = false; redraw(); } type(t, text); };
const attach = (t) => (node) => {
  const box = document.createElement('div'); box.className = 'rows-of'; const input = document.createElement('textarea'); input.className = 'typed';
  for (const [k, v] of Object.entries({ 'aria-label': `Type in the terminal of ${t.instance}. Shift and Escape leaves it.`, autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', rows: 1 })) input.setAttribute(k, v);
  node.append(box, input); Object.assign(t, { node, input, first: true }); t.drawn.clear();
  input.onkeydown = (e) => press1(t, e); input.oninput = (e) => { if (!e.isComposing) letters(t, input); }; input.addEventListener('compositionend', () => letters(t, input)); input.onpaste = (e) => { e.preventDefault(); type(t, pasteText(e.clipboardData.getData('text'), t.screen)); };
  node.onclick = () => { if (!String(getSelection())) input.focus({ preventScroll: true }); };
  const watch = new ResizeObserver(() => { if (node.isConnected) fit(t); else watch.disconnect(); }); watch.observe(node); requestAnimationFrame(() => { fit(t); paint(t); node.scrollTop = node.scrollHeight; if (t.wants) { t.wants = false; input.focus({ preventScroll: true }); } });
};
const KEYS = [['Esc', 'Escape'], ['Tab', 'Tab'], ['←', 'ArrowLeft', 'Left'], ['↑', 'ArrowUp', 'Up'], ['↓', 'ArrowDown', 'Down'], ['→', 'ArrowRight', 'Right']];
const touch = (t) => h('div', { class: 'term-keys', role: 'group', 'aria-label': 'Keys that this keyboard may not have' }, h('button', { type: 'button', key: 'ctrl', 'aria-pressed': String(t.control), onpointerdown: (e) => e.preventDefault(), onclick: () => { t.control = !t.control; redraw(); } }, 'Ctrl'), KEYS.map(([word, key, said]) => h('button', { type: 'button', key, 'aria-label': said, onpointerdown: (e) => e.preventDefault(), onclick: () => type(t, keyText({ key }, t.screen)) }, word)));
const buttons = (name, main) => [
  h('button', { type: 'button', key: 'open', class: main ? 'main' : '', disabled: press.busy !== null, onclick: () => openTerminal(name) }, icon(main ? 'terminal' : 'plus'), press.busy === 'open' ? 'One moment' : main ? 'Open a terminal' : 'Another'),
  h('button', { type: 'button', key: 'admin', disabled: press.busy !== null, onclick: () => openTerminal(name, { admin: true }) }, icon('lock'), press.busy === 'admin' ? 'One moment' : 'As administrator'),
];
const trouble = () => press.error && h('p', { class: 'wrong', role: 'alert', key: 'wrong' }, icon('alert'), h('span', {}, press.error));

export const drawTerminal = (name, about) => {
  const t = current(name); const why = whyClosed('terminal', about, S.me);
  if (!t) return [trouble(), why ? empty('terminal', 'No terminal is open to this page', why) : empty('terminal', `A terminal on ${name}`, 'It is a shell of the user who runs Peer there. As administrator, that machine asks for the password in the terminal, as it always does.', h('div', { class: 'row' }, buttons(name, true)))];
  return h('section', { class: 'term', key: 'term', 'aria-label': `Terminal of ${name}` },
    h('div', { class: 'term-bar' }, h('div', { class: 'chips', role: 'group', 'aria-label': 'Terminals' }, on(name).map((x, i) => h('button', { type: 'button', class: 'chip', key: x.id, 'aria-pressed': String(x === t), 'data-over': x.over ? '' : undefined, title: x.screen.title || x.folder, onclick: () => { chosen.set(name, x.id); x.wants = true; redraw(); } }, icon(x.admin ? 'lock' : 'terminal'), `${i + 1}`, h('span', {}, x.user)))), !why && buttons(name, false),
      h('button', { type: 'button', key: 'close', id: 'terminal-close', class: 'quiet', onclick: () => close(t) }, icon('close'), t.over ? 'Close' : 'End it')), trouble(),
    t.over ? note('calm', 'stopped', h('p', {}, t.over)) : t.wrong ? note('bad', 'alert', h('p', { role: 'alert' }, t.wrong)) : t.away && note('bad', 'silent', h('p', {}, `${name} does not answer. The shell goes on there; this page tries again.`)),
    h('div', { class: 'screen', key: `screen ${t.id}`, 'data-admin': t.admin ? '' : undefined, 'data-over': t.over ? '' : undefined, tabindex: -1, born: attach(t) }), !t.over && touch(t));
};
