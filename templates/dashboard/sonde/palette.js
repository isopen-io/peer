// THE SEARCH, in what this machine says of itself. That of Peer, with Ctrl or Cmd and K, goes from place to place. The arrows move, Enter goes there, and the row shows itself.
import { h } from './dom.js';
import { icon } from './icons.js';
import { tile } from './parts.js';
import { at, go, redraw } from './store.js';
import { entriesOf, KINDS, search } from './find.js';
import { $ } from './root.js';

const box = () => $('find');
let mine = { text: '', on: 0 };
export const openSearch = () => { mine = { text: '', on: 0, entries: entriesOf(at.state) }; redraw(); if (!box().open) box().showModal(); $('find-text').focus(); };
const pick = (e) => { box().close(); go(e.domain, e.row); };
export const searchBody = () => {
  if (!at.state || !mine.entries) return null;
  const list = search(mine.entries, mine.text, { each: 7 }); const on = Math.min(mine.on, Math.max(0, list.length - 1)); const move = (n) => { mine.on = (n + list.length) % Math.max(1, list.length); redraw(); $(`found-${mine.on}`)?.scrollIntoView({ block: 'nearest' }); };
  const keys = (e) => { const to = { ArrowDown: on + 1, ArrowUp: on - 1 }[e.key]; if (to !== undefined) { e.preventDefault(); move(to); } else if (e.key === 'Enter' && list[on]) { e.preventDefault(); pick(list[on]); } };
  const kinds = [...new Set(list.map((e) => e.kind))];
  return [
    h('div', { class: 'find-in' }, icon('search'), h('input', { id: 'find-text', type: 'text', role: 'combobox', 'aria-label': 'Search devices, settings, services and parameters', 'aria-expanded': 'true', 'aria-controls': 'found', 'aria-autocomplete': 'list', 'aria-activedescendant': list[on] ? `found-${on}` : undefined, autocomplete: 'off', spellcheck: 'false', placeholder: 'Search devices, settings, services, parameters', value: mine.text, oninput: (e) => { mine.text = e.target.value; mine.on = 0; redraw(); }, onkeydown: keys }), h('button', { type: 'button', class: 'quiet round', 'aria-label': 'Close', onclick: () => box().close() }, icon('close'))),
    h('div', { id: 'found', role: 'listbox', 'aria-label': 'What was found' }, kinds.map((k) => h('div', { key: k, role: 'group', 'aria-label': KINDS.find(([x]) => x === k)[1] }, h('p', { class: 'found-kind', 'aria-hidden': 'true' }, KINDS.find(([x]) => x === k)[1]), list.map((e, i) => e.kind === k && h('div', { key: `${e.row ?? e.domain}`, id: `found-${i}`, role: 'option', class: 'found', 'aria-selected': String(i === on), onclick: () => pick(e) }, tile(e.domain), h('span', { class: `found-name${k === 'parameter' ? ' mono' : ''}` }, e.label), h('span', { class: 'found-sub' }, e.sub))))),
      list.length === 0 && h('p', { class: 'none' }, `Nothing here is called “${mine.text}”. Try a driver, a unit, or a name such as vm.swappiness.`)),
    h('p', { class: 'find-foot' }, h('kbd', {}, '↑'), h('kbd', {}, '↓'), ' to choose, ', h('kbd', {}, 'Enter'), ' to go there, ', h('kbd', {}, 'Esc'), ' to close'),
    h('p', { class: 'unseen', role: 'status' }, mine.text ? `${list.length} found` : ''),
  ];
};
