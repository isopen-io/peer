// EXPLORE: the atlas of this machine, in the page of Sonde.
import { h } from './dom.js';
import { atlasView } from './atlas-view.js';
import { walker } from './atlas-walk.js';
import { button, code, empty, loading } from './parts.js';
import { at, go, headers, hrefOf, redraw, say } from './store.js';
import { measured } from './words.js';

const read = async (key) => { const r = await fetch(`/api/object?key=${encodeURIComponent(key)}`, { headers: headers(), signal: AbortSignal.timeout(20_000) }); const o = await r.json(); if (!r.ok) throw Object.assign(new Error(o.refused?.[0] ?? 'Sonde could not read it'), { told: true }); return o; };
const arrived = (o, over) => { if (!over) { scrollTo({ top: 0, behavior: 'instant' }); return; } document.getElementById('title')?.focus({ preventScroll: true }); say(`${o.name}. ${o.what}`); };
const { state, visit, leave } = walker({ read, draw: redraw, looked: () => (at.place !== 'explore' ? false : at.door ? null : true), arrived, silent: 'Sonde does not answer: is it still running?' });
const view = atlasView({ h, redraw, measured, href: (key) => hrefOf('explore', key === 'machine' ? null : key), go: (key) => go('explore', key) }, state);
export { leave, visit }; export const settled = view.settled;

const HOW = 'It names your files, your programs and your connections. So it is off until you ask for it, and the page then has a key.';
export const explorePlace = (seen, domain) => {
  if (!seen.explore) return [h('header', { class: 'head' }, h('div', {}, h('h1', { id: 'title', tabindex: -1 }, domain.name), h('p', {}, domain.summary))), h('div', { class: 'sheet-of' }, empty('explore', 'Explore is off', HOW, h('p', {}, code('sonde serve --explore'))))];
  if (!state.object) return state.refused ? [h('div', { class: 'sheet-of' }, empty('bad', 'It could not be read', state.refused, button('Try again', () => visit(state.key))))] : [loading()];
  return [view.draw()];
};
