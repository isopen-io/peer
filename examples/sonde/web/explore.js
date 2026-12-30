// EXPLORE: the atlas of this machine, in the page of Sonde.
import { h } from './dom.js';
import { atlasView } from './atlas-view.js';
import { walker } from './atlas-walk.js';
import { button, empty, loading } from './parts.js';
import { at, go, hrefOf, redraw, say } from './store.js';
import { readObject, TELLS, toTerminal } from './wire.js';
import { measured } from './words.js';

const arrived = (o, over) => { if (!over) { scrollTo({ top: 0, behavior: 'instant' }); return; } document.getElementById('title')?.focus({ preventScroll: true }); say(`${o.name}. ${o.what}`); };
const { state, visit, leave } = walker({ read: readObject, draw: redraw, looked: () => (at.place !== 'explore' ? false : at.door ? null : true), arrived, silent: TELLS.silent });
const view = atlasView({ h, redraw, measured, href: (key) => hrefOf('explore', key === 'machine' ? null : key), go: (key) => go('explore', key) }, state);
export { leave, visit }; export const settled = view.settled;

export const explorePlace = (seen, domain) => {
  if (!seen.explore) return [h('header', { class: 'head' }, h('div', {}, h('h1', { id: 'title', tabindex: -1 }, domain.name), h('p', {}, domain.summary))), h('div', { class: 'sheet-of' }, empty('explore', 'Explore is off', TELLS.explore[0], h('p', {}, TELLS.explore[1]())))];
  if (!state.object) return state.refused ? [h('div', { class: 'sheet-of' }, empty('bad', 'It could not be read', state.refused, button('Try again', () => visit(state.key))))] : [loading()];
  const folder = toTerminal && state.object.kind === 'folder' && state.object.key.startsWith('path:') ? state.object.key.slice(5) : null;
  return [view.draw(), folder && h('p', { key: 'here' }, button('Open a terminal in this folder', () => toTerminal(seen, { at: folder })))];
};
