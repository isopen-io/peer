// Where each step and each move of the graph is drawn. Numbers in, numbers out: nothing here touches the page.
const BACK = ['back', 'restart', 'replan', 'again', 'person'];
const LETTER = 7.2;

// One arc for each pair of steps: how often it was taken, by whom, and how often it may be.
export const arcsOf = ({ nodes, edges }, walk) => {
  const at = new Map(nodes.map((n, i) => [n.name, i])); const arcs = new Map();
  const arc = (from, to) => { const k = `${from} ${to}`; if (!arcs.has(k)) arcs.set(k, { from, to, times: 0, person: 0 }); return arcs.get(k); };
  edges.filter((e) => e.kind === 'back' && e.from !== 'open' && !(e.from === 'merge' && nodes[at.get(e.to)].kind === 'hidden')).forEach((e) => { arc(e.from, e.to).most = e.most; });
  (walk?.moves ?? []).filter((m) => BACK.includes(m.by) && at.has(m.from) && at.has(m.to)).forEach((m) => { const a = arc(m.from, m.to); a.times += m.times; if (m.by === 'person') a.person += m.times; if (m.by !== 'back') a.most = undefined; });
  return [...arcs.values()].map((a) => ({ ...a, i: at.get(a.from), j: at.get(a.to) })).filter((a) => a.j <= a.i)
    .sort((a, b) => (a.i - a.j) - (b.i - b.j) || a.i - b.i).map((a, level) => ({ ...a, level, label: a.times > 0 ? `${a.person === a.times ? 'you, ' : ''}${a.times}${a.most ? ` of ${a.most}` : '×'}` : '' }));
};
// In a row when every name fits, closer together (`tight`) when that is what it takes, in a column otherwise: a phone shows
// the same graph, turned.
export const layout = (graph, walk, width) => {
  const shown = { ...graph, nodes: graph.nodes.filter((n) => n.name !== 'ready') };
  const { nodes } = shown; const arcs = arcsOf(shown, walk);
  const cells = (least, gap) => { const needs = nodes.map((n) => Math.max(least, n.name.length * LETTER + 6)); return { gap, needs, spare: width - 4 - gap * (nodes.length - 1) - needs.reduce((a, b) => a + b, 0) }; };
  const loose = cells(62, 10); const tight = loose.spare < 0; const { gap, needs, spare } = tight ? cells(46, 6) : loose;
  const row = spare >= 0; const wide = needs.map((n) => n + spare / nodes.length);
  const h = 46; const step = row ? 15 : 26; const top = 18;
  const box = row ? nodes.map((n, i) => ({ ...n, x: 2 + wide.slice(0, i).reduce((a, b) => a + b + gap, 0), y: top, w: wide[i], h })) : nodes.map((n, i) => ({ ...n, x: 2, y: top + i * (h + 14), w: Math.min(170, width * 0.52), h }));
  const deep = arcs.length;
  // Each arc leaves and arrives at a place of its own, so that two never lie on one another.
  const placed = arcs.map((a) => {
    const [from, to] = [box[a.i], box[a.j]]; const out = 16 + a.level * step; const shift = ((a.level + 1) / (deep + 1) - 0.5);
    if (row) { const [x1, x2] = [from.x + from.w * (a.i === a.j ? 0.8 : 0.5), to.x + to.w * (a.i === a.j ? 0.2 : 0.5 + shift * 0.7)]; const y = top + h; const b = y + out; return { ...a, d: `M${x1} ${y}V${b - 6}Q${x1} ${b} ${x1 - 6} ${b}H${x2 + 6}Q${x2} ${b} ${x2} ${b - 6}V${y + 3}`, tip: [x2, y + 1, 'up'], lx: (x1 + x2) / 2, ly: b + 4 }; }
    const right = from.x + from.w; const [y1, y2] = [from.y + from.h * (a.i === a.j ? 0.8 : 0.5), to.y + to.h * (a.i === a.j ? 0.2 : 0.5 + shift * 0.7)]; const b = right + out * Math.min(1, (width - right - 62) / (16 + deep * step));
    return { ...a, d: `M${right} ${y1}H${b - 6}Q${b} ${y1} ${b} ${y1 - 6}V${y2 + 6}Q${b} ${y2} ${b - 6} ${y2}H${right + 3}`, tip: [right + 1, y2, 'left'], lx: b, ly: (y1 + y2) / 2 + 4 };
  });
  const lines = box.slice(1).map((b, i) => (row ? { x1: box[i].x + box[i].w, y1: top + h / 2, x2: b.x, y2: top + h / 2 } : { x1: b.x + 24, y1: box[i].y + h, x2: b.x + 24, y2: b.y }));
  const groups = [...new Set(nodes.map((n) => n.join).filter(Boolean))].map((join) => { const all = box.filter((b) => b.join === join); const [first] = all; const last = all.at(-1); return { join, x: first.x - (row ? 5 : 1), y: first.y - 5, w: last.x + last.w - first.x + (row ? 10 : 2), h: last.y + h - first.y + 10 }; });
  return { row, tight: row && tight, width, height: row ? top + h + 16 + deep * step + 6 : box.at(-1).y + h + 8, nodes: box, arcs: placed, lines, groups };
};
// The same, for whoever does not see the drawing.
export const saidOf = (graph, walk, stage) => {
  const moves = arcsOf(graph, walk).filter((a) => a.times > 0).map((a) => `from ${a.from} back to ${a.to} ${a.times} time${a.times > 1 ? 's' : ''}`);
  return `Steps: ${graph.nodes.map((n) => n.name).join(', ')}. Now at ${stage}. ${moves.length > 0 ? `Went ${moves.join('; ')}.` : 'It has not gone back.'}`;
};
