// WALKING THROUGH AN ATLAS: the object on the screen, the way walked to it, and the asking again while it moves. The page
// says how an object is read, whether one still looks at it, and what is drawn.
import { walkedTo } from './trail.js';

const SOON = 250; const LIVE = 4000;
// `read(key)` → the object; what it throws with `told` is said as it is. `looked()`: whether this atlas is on the screen now.
// `arrived(object)`: another object is on the screen. `silent`: what is said when nothing answers.
export const walker = ({ read, draw, looked, arrived = () => {}, silent, soon = SOON }) => {
  const w = { key: null, object: null, steps: [], at: -1, busy: false, refused: null, measure: null, list: false, zoom: null, open: new Set(), text: '', turns: 0 }; let timer = 0; let turn = 0;
  const again = () => { clearTimeout(timer); const o = w.object; if (o && (o.counting || o.live)) timer = setTimeout(look, o.counting ? soon : LIVE); };
  const look = async () => {
    if (looked() === false) return; if (document.hidden || looked() === null) { again(); return; } const mine = turn;
    try { const o = await read(w.key); if (mine !== turn) return; w.object = o; w.refused = null; draw(); } catch { /* the next look: the page says itself when nothing answers */ } if (mine === turn) again();
  };
  const still = typeof matchMedia === 'undefined' ? { matches: true } : matchMedia('(prefers-reduced-motion: reduce)');
  // The tile that was pressed grows into the territory of what it holds.
  const shown = async (change) => {
    const from = w.zoom; w.zoom = null; if (!document.startViewTransition || still.matches || document.hidden) { change(); return; }
    if (from?.isConnected) { document.body.dataset.zoom = 'in'; from.style.setProperty('view-transition-name', 'territory'); }
    const t = document.startViewTransition(() => { from?.style.removeProperty('view-transition-name'); delete document.body.dataset.zoom; change(); }); await t.updateCallbackDone.catch(() => {});
  };
  const leave = () => { turn += 1; clearTimeout(timer); w.busy = false; };
  const visit = async (asked) => {
    const key = asked ?? 'machine'; turn += 1; const mine = turn; clearTimeout(timer); const first = !w.object; w.key = key; w.busy = true; w.refused = null; draw();
    let o = null; let why = null; try { o = await read(key); } catch (e) { why = e.told ? e.message : silent; } if (mine !== turn) return;
    const change = () => { w.busy = false; w.refused = why; if (o) { w.object = o; w.measure = null; w.text = ''; w.turns += 1; if (!['find', 'none'].includes(o.kind)) { const { steps, at } = walkedTo(w, o); Object.assign(w, { steps, at }); } } draw(); };
    if (first || why) change(); else await shown(() => { change(); arrived(o, false); });
    if (o && !first) arrived(o, true); again();
  };
  return { state: w, visit, leave };
};
