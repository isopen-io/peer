// WHERE ONE IS IN THE ATLAS: the object on the screen, the way walked to it, and the asking again while it moves.
import { at, headers, hrefOf, redraw, say } from './store.js';
import { wayWith } from './territory.js';

export const walk = { key: null, object: null, way: [], busy: false, refused: null, measure: null, list: false, zoom: null };
const SOON = 250; const LIVE = 4000; let timer = 0; let turn = 0;
export const keyHref = (key) => hrefOf('explore', key === 'machine' ? null : key);

const read = async (key) => { const r = await fetch(`/api/object?key=${encodeURIComponent(key)}`, { headers: headers(), signal: AbortSignal.timeout(20_000) }); const o = await r.json(); if (!r.ok) throw Object.assign(new Error(o.refused?.[0] ?? 'Sonde could not read it'), { told: true }); return o; };
const again = () => { clearTimeout(timer); const o = walk.object; if (o && (o.counting || o.live)) timer = setTimeout(look, o.counting ? SOON : LIVE); };
const look = async () => {
  if (at.place !== 'explore') return; if (document.hidden || at.door) { again(); return; } const mine = turn;
  try { const o = await read(walk.key); if (mine !== turn) return; walk.object = o; walk.refused = null; redraw(); } catch { /* the next look: the page says itself when Sonde is gone */ } if (mine === turn) again();
};
export const leave = () => { turn += 1; clearTimeout(timer); walk.busy = false; };

const still = matchMedia('(prefers-reduced-motion: reduce)');
// The tile that was pressed grows into the territory of what it holds.
const shown = async (change) => {
  const from = walk.zoom; walk.zoom = null; if (!document.startViewTransition || still.matches || document.hidden) { change(); return; }
  if (from?.isConnected) { document.body.dataset.zoom = 'in'; from.style.setProperty('view-transition-name', 'territory'); }
  const t = document.startViewTransition(() => { from?.style.removeProperty('view-transition-name'); delete document.body.dataset.zoom; change(); }); await t.updateCallbackDone.catch(() => {});
};
export const visit = async (asked) => {
  const key = asked ?? 'machine'; turn += 1; const mine = turn; clearTimeout(timer); const first = !walk.object; walk.key = key; walk.busy = true; walk.refused = null; redraw();
  let o = null; let why = null; try { o = await read(key); } catch (e) { why = e.told ? e.message : 'Sonde does not answer: is it still running?'; } if (mine !== turn) return;
  const change = () => { walk.busy = false; walk.refused = why; if (o) { walk.object = o; walk.measure = null; if (!['find', 'none'].includes(o.kind)) walk.way = wayWith(walk.way, o); at.filters.atlas = ''; } redraw(); scrollTo({ top: 0, behavior: 'instant' }); };
  if (first || why) change(); else await shown(change);
  if (o && !first) { document.getElementById('title')?.focus({ preventScroll: true }); say(`${o.name}. ${o.what}`); } again();
};
