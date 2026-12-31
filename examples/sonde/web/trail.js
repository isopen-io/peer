// A TRAIL OF STEPS THAT ALWAYS FITS: what has no room is folded behind "…", at the start, at the end, or at both. Pointing at
// "…" lists what is behind it, each one a press away; pressing it unfolds that side and folds the other one.
//
// The room is what the window gives, and the steps are measured as the screen draws them: another window, another size of
// text or a screen with other points per inch, and the count is made again.

// widths of the steps, the room there is → [from, to[, the steps that are shown. `tail`: a "…" stays at the end whatever is
// shown. `hold`: the step that must be seen, and the side that is unfolded first from it.
export const foldedTo = (widths, room, { dots = 0, tail = false, hold = { at: widths.length - 1, side: 'before' } } = {}) => {
  const n = widths.length; if (n === 0) return [0, 0];
  const fits = (from, to) => widths.slice(from, to).reduce((s, w) => s + w, 0) + (from > 0 ? dots : 0) + (to < n || tail ? dots : 0) <= room;
  if (fits(0, n)) return [0, n];
  let from = Math.max(0, Math.min(n - 1, hold.at)); let to = from + 1;
  const before = () => { while (from > 0 && fits(from - 1, to)) from -= 1; }; const after = () => { while (to < n && fits(from, to + 1)) to += 1; };
  if (hold.side === 'before') { before(); after(); } else { after(); before(); }
  return [from, to];
};

// The way walked: to go back on it keeps what came after, so that one can go forward again. Something new from there replaces it.
const LONG = 40;
export const walkedTo = ({ steps, at }, { key, name, kind }) => {
  const step = { key, name, kind }; const had = steps.findIndex((s) => s.key === key); if (had >= 0) return { steps: steps.map((s, i) => (i === had ? step : s)), at: had };
  const next = [...steps.slice(0, at + 1), step].slice(-LONG); return { steps: next, at: next.length - 1 };
};

const said = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;
// `kit`: { h, redraw, sign(step) → its mark, to(key) → what makes a link of it }. → { draw, settled }
export const trail = ({ h, redraw, sign, to }, id) => {
  const s = { of: '', steps: [], tail: false, widths: [], room: 0, dots: 0, hold: null, cut: [0, 0], open: null, shut: null };
  const fold = () => foldedTo(s.widths, s.room, { dots: s.dots, tail: s.tail, hold: s.hold });
  const measure = () => {
    const node = document.getElementById(id); if (!node) return; const wide = (n) => n.getBoundingClientRect().width;
    const all = [...node.querySelectorAll('.trail-ruler > li')].map(wide); s.dots = all.pop() ?? 0; s.widths = all; s.room = node.querySelector('.trail-steps').getBoundingClientRect().width;
    const cut = fold(); if (cut[0] !== s.cut[0] || cut[1] !== s.cut[1]) { s.cut = cut; redraw(); }
    // A list opens under its "…", and never out of the trail.
    for (const more of node.querySelectorAll('.trail-steps > .trail-more')) { const list = more.querySelector('.trail-list'); const [a, b] = [node, more].map((x) => x.getBoundingClientRect()); list.style.setProperty('--from', `${Math.max(0, Math.min(b.left - a.left, a.width - list.offsetWidth))}px`); }
  };
  let watch = null; let watched = null;
  const settled = () => {
    const node = document.getElementById(id); if (node !== watched) { watch ??= new ResizeObserver(measure); if (watched) watch.unobserve(watched); watched = node; if (node) watch.observe(node); } measure();
  };
  // Moved to a screen with other points per inch, a window may keep its size: its text is drawn anew all the same.
  const dense = () => { matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change', () => { measure(); dense(); }, { once: true }); };
  if (typeof document !== 'undefined') { dense(); document.addEventListener('pointerdown', (e) => { if (s.open && !e.target.closest?.('.trail-more')) { s.open = null; redraw(); } }); }

  const inside = (step) => [sign(step), h('span', {}, step.name)];
  const list = (items) => h('ul', { role: 'list' }, items.map((i) => h('li', { key: i.key }, h('a', { ...to(i.key), title: i.name }, inside(i)))));
  const more = (side, label, press, ...lists) => h('li', { key: `more ${side}`, class: 'trail-more', 'data-side': side, 'data-open': s.open === side, 'data-shut': s.shut === side,
    onpointerleave: () => { if (s.shut) { s.shut = null; redraw(); } }, onkeydown: (e) => { if (e.key !== 'Escape') return; e.stopPropagation(); s.open = null; s.shut = side; e.currentTarget.querySelector('button').focus(); redraw(); }, onfocusout: (e) => { if (!e.currentTarget.contains(e.relatedTarget) && s.shut) { s.shut = null; redraw(); } } },
  h('button', { type: 'button', 'aria-label': label, title: label, onclick: press }, h('span', { 'aria-hidden': 'true' }, '…')), h('div', { class: 'trail-list' }, lists));
  // `here`: the step one is at. `kids`: { name, items }, what it holds: they are behind the last "…".
  const draw = (steps, { label, here = steps.length - 1, kids = null, title = null } = {}) => {
    const of = JSON.stringify([steps.map((x) => [x.key, x.name]), here]); if (of !== s.of) { s.of = of; s.hold = { at: here, side: 'before' }; s.open = null; } s.tail = Boolean(kids?.items.length);
    const [from, to_] = s.widths.length === steps.length ? (s.cut = fold()) : (s.cut = [0, steps.length]); const [hidden, next] = [steps.slice(0, from), steps.slice(to_)];
    const unfold = (at, side) => () => { s.hold = { at, side }; s.open = null; redraw(); };
    return h('nav', { id, key: id, class: 'trail', 'aria-label': label }, title && h('span', { class: 'trail-title' }, title),
      h('ol', { class: 'trail-steps', role: 'list' },
        from > 0 && more('before', `Show ${said(from, 'step')} before`, unfold(from - 1, 'before'), list(hidden.toReversed())),
        steps.slice(from, to_).map((x, i) => h('li', { key: x.key, 'data-after': from + i > here }, h('a', { ...to(x.key), 'aria-current': from + i === here ? 'location' : undefined, title: x.name }, inside(x)))),
        (next.length > 0 || s.tail) && more('after', next.length > 0 ? `Show ${said(next.length, 'step')} after` : `Show what is in ${kids.name}`, next.length > 0 ? unfold(to_, 'after') : () => { s.open = s.open === 'after' ? null : 'after'; redraw(); },
          next.length > 0 && list(next), s.tail && [h('p', { key: 'in' }, `In ${kids.name}`), list(kids.items)])),
      // The same steps, never seen nor read: they are only there to be measured.
      h('ul', { class: 'trail-ruler', 'aria-hidden': 'true', inert: true }, steps.map((x) => h('li', { key: x.key }, h('span', { class: 'trail-step' }, inside(x)))), h('li', { key: 'dots', class: 'trail-more' }, h('span', { class: 'trail-dots' }, '…'))));
  };
  return { draw, settled };
};
