// AROUND THE PLACES: the rail, what is said about the connection, the notices and "Keep it?".
import { arrows, h } from './dom.js';
import { icon } from './icons.js';
import { button, empty, note, tile } from './parts.js';
import { openSearch } from './palette.js';
import { answer, ask, at, drop, hrefOf } from './store.js';
import { heldNow, wants } from './watch.js';
import { TELLS } from './wire.js';
import { actionOf } from './words.js';

const link = (state, d) => { const n = wants(state, d.id); return h('li', { key: d.id }, h('a', { href: hrefOf(d.id), class: 'place', title: d.name, 'aria-current': at.place === d.id ? 'page' : undefined }, tile(d.id), h('span', { class: 'place-name' }, d.name), n > 0 && h('span', { class: 'badge' }, n, h('span', { class: 'unseen' }, ', worth a look')))); };

export const rail = (state) => [
  h('button', { type: 'button', class: 'to-find', 'aria-label': 'Search', onclick: openSearch }, icon('search'), h('span', {}, 'Search')),
  h('ul', { role: 'list', onkeydown: (e) => arrows(e, 'a') }, state.domains.map((d) => link(state, d))),
];
export const lostNote = () => at.lost && at.state && note('bad', 'bad', h('p', {}, h('strong', {}, 'Sonde does not answer'), ` since ${at.heard.toLocaleTimeString('en', { hour12: false })}. What you see is what it last said. It tries again by itself.`));
export const absent = () => { const [title, words, how] = TELLS.absent; return h('div', { class: 'door' }, empty('bad', title, words, h('p', {}, how()))); };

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
