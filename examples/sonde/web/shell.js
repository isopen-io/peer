// AROUND THE PLACES: the rail, the bar of a phone, what is said about the connection, the notices and "Keep it?".
import { arrows, h } from './dom.js';
import { icon } from './icons.js';
import { button, code, empty, note, tile } from './parts.js';
import { openSearch } from './palette.js';
import { answer, ask, at, chooseTheme, drop, hrefOf } from './store.js';
import { heldNow, wants } from './watch.js';
import { actionOf } from './words.js';

const link = (state, d, close) => { const n = wants(state, d.id); return h('li', { key: d.id }, h('a', { href: hrefOf(d.id), class: 'place', title: d.name, 'aria-current': at.place === d.id ? 'page' : undefined, onclick: close }, tile(d.id), h('span', { class: 'place-name' }, d.name), n > 0 && h('span', { class: 'badge' }, n, h('span', { class: 'unseen' }, ', worth a look')))); };
const themes = () => h('div', { class: 'segments', role: 'group', 'aria-label': 'Colours' }, [['system', 'As the system'], ['light', 'Light'], ['dark', 'Dark']].map(([id, words]) => h('button', { type: 'button', key: id, 'aria-pressed': String(at.theme === id), 'aria-label': words, title: words, onclick: () => chooseTheme(id) }, icon(id))));
const pulse = () => h('p', { class: 'pulse', 'data-lost': at.lost }, h('i', {}), at.lost ? 'No answer' : at.state?.saved ? 'Saved state' : 'Live');
const mac = /Mac|iP(hone|ad)/.test(globalThis.navigator?.platform ?? '');

export const rail = (state) => [
  h('a', { class: 'brand', href: '#/overview' }, h('img', { src: '/icon.svg', alt: '', width: 32, height: 32 }), h('span', {}, 'Sonde')),
  h('button', { type: 'button', class: 'to-find', 'aria-keyshortcuts': 'Control+K Meta+K', 'aria-label': 'Search', onclick: openSearch }, icon('search'), h('span', {}, 'Search'), h('kbd', {}, mac ? '⌘ K' : 'Ctrl K')),
  h('ul', { role: 'list', onkeydown: (e) => arrows(e, 'a') }, state.domains.map((d) => link(state, d))), h('div', { class: 'rail-foot' }, pulse(), themes()),
];
const browse = () => document.getElementById('browse');
export const bar = (state) => {
  const n = wants(state, 'overview'); const here = at.place === 'overview' || at.place === 'history'; const item = (id, drawing, text, more) => h(more.href ? 'a' : 'button', { key: id, class: 'tab', ...(more.href ? {} : { type: 'button' }), ...more }, h('span', { class: 'tab-icon' }, icon(drawing), id === 'overview' && n > 0 && h('span', { class: 'badge' }, n, h('span', { class: 'unseen' }, ', worth a look'))), text);
  return [item('overview', 'overview', 'Overview', { href: '#/overview', 'aria-current': at.place === 'overview' ? 'page' : undefined }), item('browse', 'list', 'All parts', { onclick: () => browse().showModal(), 'data-on': !here, 'aria-haspopup': 'dialog' }), item('find', 'search', 'Search', { onclick: openSearch }), item('history', 'history', 'History', { href: '#/history', 'aria-current': at.place === 'history' ? 'page' : undefined })];
};
export const browseBody = (state) => { const close = () => browse().close(); return [h('header', { class: 'sheet-head' }, h('h2', { id: 'browse-title' }, 'All parts'), h('button', { type: 'button', class: 'quiet round', 'aria-label': 'Close', onclick: close }, icon('close'))), h('ul', { class: 'browse-list', role: 'list' }, state.domains.map((d) => link(state, d, close))), h('footer', { class: 'browse-foot' }, pulse(), themes())]; };

export const lostNote = () => at.lost && at.state && note('bad', 'bad', h('p', {}, h('strong', {}, 'Sonde does not answer'), ` since ${at.heard.toLocaleTimeString('en', { hour12: false })}. What you see is what it last said. It tries again by itself.`));
export const door = () => h('div', { class: 'door' }, empty('lock', 'This page needs its key', 'Open the whole address that “sonde serve” printed in the terminal: what follows the # is the key, and nobody reads this machine without it.', h('p', {}, code('http://127.0.0.1:7333/#…'))));
export const absent = () => h('div', { class: 'door' }, empty('bad', 'Sonde does not answer', 'Is it still running in its terminal? This page tries again by itself.', h('p', {}, code('sonde serve'))));

// The question stays on the screen, whatever the place, and after the page is loaded again.
const TURN = 100;
// Who asked, and what brings it back when this page can no longer do it.
const heldBy = (held, state) => `${held.by === 'terminal' ? 'Asked from a terminal' : 'Asked from the page'}. ${state.demo ? 'The demo itself puts it back.' : 'Sonde puts it back even if this page, its server or your connection is gone.'}`;
export const heldCard = (state) => {
  const held = state && heldNow(state, at.ahead); if (!held) return null; const a = actionOf(held.entry ?? { verb: 'set', setting: held.setting }, state); const late = held.left === 0;
  return h('section', { class: 'held', 'aria-labelledby': 'held-title' },
    h('div', { class: 'count-down', role: 'timer', 'aria-label': `${held.left} seconds left` }, h('svg', { viewBox: '0 0 48 48', 'aria-hidden': 'true' }, h('circle', { cx: 24, cy: 24, r: 21, pathLength: TURN, class: 'ground' }), h('circle', { cx: 24, cy: 24, r: 21, pathLength: TURN, class: 'now', 'stroke-dasharray': `${(held.part * TURN).toFixed(1)} ${TURN}` })), h('strong', {}, held.left)),
    h('div', { class: 'held-text' }, h('h2', { id: 'held-title' }, 'Keep it?'), h('p', {}, h('strong', {}, a.name), a.to ? ` is ${a.to} now. ` : a.does ? `: ${a.does.toLowerCase()}. ` : '. ', late ? 'Putting back what was there…' : a.from ? `Without an answer, ${a.from} comes back.` : 'Without an answer, what was there comes back.'), h('p', { class: 'soft small' }, heldBy(held, state))),
    h('div', { class: 'held-acts' }, button('Put back', () => answer(false), { disabled: at.answering || late }), button('Keep', () => answer(true), { kind: 'main', id: 'keep', disabled: at.answering || late })));
};
export const notices = () => at.notices.map((n) => h('div', { key: n.id, class: 'notice', 'data-notice': n.id, 'data-tone': n.tone }, icon(n.tone === 'bad' ? 'bad' : 'good'), h('p', {}, n.text), n.undo && button('Undo', () => { const { undo } = n; drop(n.id); ask({ verb: 'undo', action: undo }); }), h('button', { type: 'button', class: 'quiet round', 'aria-label': 'Dismiss', onclick: () => drop(n.id) }, icon('close'))));
