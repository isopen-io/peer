// THE TERRITORY: things drawn at the size they have. Each one's area is its weight, and none is far from a square, so that
// two of them can be compared by eye. No page here: the tests read it without a browser.

// Squarified treemap (Bruls, Huizing, van Wijk): weights, the biggest first, in a box → one rectangle for each.
export const layOut = (weights, { w, h }) => {
  const total = weights.reduce((s, x) => s + x, 0); if (!(total > 0) || !(w > 0) || !(h > 0)) return [];
  const areas = weights.map((x) => (x / total) * w * h); const out = []; let [x, y, wide, high] = [0, 0, w, h]; let from = 0;
  const worst = (sum, most, least, side) => Math.max((side * side * most) / (sum * sum), (sum * sum) / (side * side * least));
  while (from < areas.length) {
    const side = Math.min(wide, high); let to = from + 1; let sum = areas[from];
    while (to < areas.length && worst(sum + areas[to], areas[from], areas[to], side) <= worst(sum, areas[from], areas[to - 1], side)) { sum += areas[to]; to += 1; }
    const deep = side > 0 ? sum / side : 0; let along = 0; const down = wide >= high;
    for (let i = from; i < to; i += 1) { const long = sum > 0 ? (areas[i] / sum) * side : 0; out.push(down ? { x, y: y + along, w: deep, h: long } : { x: x + along, y, w: long, h: deep }); along += long; }
    if (down) { x += deep; wide = Math.max(0, wide - deep); } else { y += deep; high = Math.max(0, high - deep); } from = to;
  }
  return out;
};

// What would be too small to be seen, or pressed, is put together: → { shown, small }.
export const readable = (parts, weigh, { w, h }, least = 420) => {
  const all = parts.filter((p) => weigh(p) > 0).sort((a, b) => weigh(b) - weigh(a)); const total = all.reduce((s, p) => s + weigh(p), 0); if (!(total > 0)) return { shown: [], small: [] };
  const big = all.filter((p) => (weigh(p) / total) * w * h >= least); const cut = all.length - big.length <= 1 ? all.length : big.length; return { shown: all.slice(0, cut), small: all.slice(cut) };
};

// The arrows go to the neighbour one sees on that side, and not to the next in the list.
export const beside = (boxes, from, key) => {
  const a = boxes[from]; const [mx, my] = [a.x + a.w / 2, a.y + a.h / 2]; let best = from; let least = Infinity;
  boxes.forEach((b, i) => {
    if (i === from) return; const gap = { ArrowRight: b.x - (a.x + a.w), ArrowLeft: a.x - (b.x + b.w), ArrowDown: b.y - (a.y + a.h), ArrowUp: a.y - (b.y + b.h) }[key]; if (gap === undefined || gap < -0.5) return;
    const flat = key === 'ArrowRight' || key === 'ArrowLeft'; const off = flat ? Math.max(b.y - my, my - (b.y + b.h), 0) : Math.max(b.x - mx, mx - (b.x + b.w), 0); const far = gap + off * 3; if (far < least) { least = far; best = i; }
  });
  return best;
};

// The way: going back to an object already on it cuts what came after.
const LONG = 10;
export const wayWith = (way, { key, name, kind }) => { const had = way.findIndex((s) => s.key === key); return had >= 0 ? [...way.slice(0, had), { key, name, kind }] : [...way, { key, name, kind }].slice(-LONG); };
