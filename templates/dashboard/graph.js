// Where each step and each move of the graph is drawn. Numbers in, numbers out: nothing here touches the page.
const BACK = ['back', 'restart', 'replan', 'again', 'person', 'mind', 'amend', 'round', 'ask'];
const LETTER = 8; const HIGH = 50;

// One arc for each pair of steps: how often it was taken, by whom, and how often it may be.
export const arcsOf = ({ nodes, edges }, walk) => {
  const at = new Map(nodes.map((n, i) => [n.name, i])); const arcs = new Map();
  const arc = (from, to) => { const k = `${from} ${to}`; if (!arcs.has(k)) arcs.set(k, { from, to, times: 0, person: 0, mind: 0 }); return arcs.get(k); };
  edges.filter((e) => e.kind === 'back' && e.from !== 'open' && !(e.from === 'merge' && nodes[at.get(e.to)].kind === 'hidden')).forEach((e) => { arc(e.from, e.to).most = e.most; });
  (walk?.moves ?? []).filter((m) => BACK.includes(m.by) && at.has(m.from) && at.has(m.to)).forEach((m) => { const a = arc(m.from, m.to); a.times += m.times; if (m.by === 'person') a.person += m.times; if (m.by === 'mind') a.mind += m.times; if (m.by !== 'back') a.most = undefined; });
  return [...arcs.values()].map((a) => ({ ...a, i: at.get(a.from), j: at.get(a.to) })).filter((a) => a.j <= a.i)
    .sort((a, b) => (a.i - a.j) - (b.i - b.j) || a.i - b.i).map((a, level) => ({ ...a, level, label: a.times > 0 ? `${a.person === a.times ? 'you, ' : a.mind === a.times ? 'mind, ' : ''}${a.times}${a.most ? ` of ${a.most}` : '×'}` : '' }));
};
// Steps that go on side by side, such as the voices and the pictures of a film. The longest chain is the first lane, each
// other chain has its own until it joins: a lane never crosses a step. Lanes are rows, or columns where the page is narrow.
const branches = (graph, walk, width) => {
  const { nodes } = graph; const next = graph.edges.filter((e) => e.kind === 'next');
  const before = (n) => next.filter((e) => e.to === n).map((e) => e.from); const after = (n) => next.filter((e) => e.from === n).map((e) => e.to);
  const rank = {}; for (const { name } of nodes) rank[name] = Math.max(-1, ...before(name).map((b) => rank[b])) + 1;
  const main = [nodes.at(-1).name]; while (before(main[0]).length > 0) main.unshift(before(main[0]).toSorted((a, b) => rank[b] - rank[a])[0]);
  const lane = Object.fromEntries(main.map((n) => [n, 0])); const busy = [Infinity];
  for (const { name } of nodes.toSorted((a, b) => rank[a.name] - rank[b.name])) {
    if (lane[name] !== undefined) continue;
    const from = before(name).find((b) => lane[b] > 0 && after(b).find((x) => lane[x] === undefined || lane[x] === lane[b]) === name); let l = from ? lane[from] : 1; if (!from) while (busy[l] >= rank[name]) l += 1;
    lane[name] = l; busy[l] = Math.max(rank[name], ...after(name).map((x) => rank[x] - 1));
  }
  const ranks = Math.max(...Object.values(rank)) + 1; const lanes = Math.max(...Object.values(lane)) + 1; const h = HIGH; const gap = 22;
  const widest = Math.max(...nodes.map((n) => n.name.length)) * LETTER + 10; const long = (width - 4 - gap * (ranks - 1)) / ranks; const row = long >= Math.max(66, widest); const across = (width - 4 - 18 * lanes) / lanes; const w = row ? Math.min(long, 150) : Math.min(across, 150);
  const box = nodes.map((n) => (row ? { ...n, x: 2 + rank[n.name] * (w + gap), y: 4 + lane[n.name] * (h + 34), w, h } : { ...n, x: 2 + lane[n.name] * (w + 18), y: 4 + rank[n.name] * (h + gap), w, h }));
  const at = (name) => box.find((b) => b.name === name);
  // It turns as it leaves the lane it had, or as it joins another: never in front of a step.
  const lines = next.map(({ from, to }) => { const [a, b] = [at(from), at(to)]; const down = lane[to] > lane[from];
    if (row) { const [x1, y1, x2, y2] = [a.x + w, a.y + h / 2, b.x, b.y + h / 2]; const turn = down ? x1 + gap / 2 : x2 - gap / 2; return { d: y1 === y2 ? `M${x1} ${y1}H${x2}` : `M${x1} ${y1}H${turn}V${y2}H${x2}` }; }
    const [x1, y1, x2, y2] = [a.x + w / 2, a.y + h, b.x + w / 2, b.y]; const turn = down ? y1 + gap / 2 : y2 - gap / 2; return { d: x1 === x2 ? `M${x1} ${y1}V${y2}` : `M${x1} ${y1}V${turn}H${x2}V${y2}` }; });
  const arcs = graph.edges.filter((e) => e.kind === 'back').map(({ from, to, most }) => { const [a, b] = [at(from), at(to)]; const times = (walk?.moves ?? []).filter((m) => m.from === from && m.to === to).reduce((n, m) => n + m.times, 0);
    const [x1, x2, y1, y2] = [a.x + w * 0.4, b.x + w * 0.6, a.y + h * 0.4, b.y + h * 0.6]; const [low, right] = [a.y + h, a.x + w];
    return { from, to, most, times, person: 0, mind: 0, label: times > 0 ? `${times}×` : '', ...(row ? { d: `M${x1} ${low}V${low + 14}H${x2}V${low + 3}`, tip: [x2, low + 1, 'up'], lx: (x1 + x2) / 2, ly: low + 28 } : { d: `M${right} ${y1}H${right + 11}V${y2}H${right + 3}`, tip: [right + 1, y2, 'left'], lx: right + 6, ly: (y1 + y2) / 2 + 4 }) }; });
  return { row, tight: w < 84, width, height: Math.max(...box.map((b) => b.y + h)) + (row ? 34 : 6), nodes: box, arcs, lines, groups: [] };
};
// In a row when every name fits, closer together (`tight`) when that is what it takes, in a column otherwise: a phone shows
// the same graph, turned.
export const layout = (graph, walk, width) => {
  const branched = graph.nodes.some((n) => ['from', 'to'].some((end) => graph.edges.filter((e) => e.kind === 'next' && e[end] === n.name).length > 1)); if (branched) return branches(graph, walk, width);
  const shown = { ...graph, nodes: graph.nodes.filter((n) => n.name !== 'ready') };
  const { nodes } = shown; const arcs = arcsOf(shown, walk);
  const cells = (least, gap) => { const needs = nodes.map((n) => Math.max(least, n.name.length * LETTER + 6)); return { gap, needs, spare: width - 4 - gap * (nodes.length - 1) - needs.reduce((a, b) => a + b, 0) }; };
  const loose = cells(86, 10); const tight = loose.spare < 0; const { gap, needs, spare } = tight ? cells(46, 6) : loose;
  const row = spare >= 0; const wide = needs.map((n) => n + spare / nodes.length);
  const h = HIGH; const step = row ? 17 : 28; const top = 18;
  const box = row ? nodes.map((n, i) => ({ ...n, x: 2 + wide.slice(0, i).reduce((a, b) => a + b + gap, 0), y: top, w: wide[i], h })) : nodes.map((n, i) => ({ ...n, x: 2, y: top + i * (h + 14), w: Math.min(170, width * 0.52), h }));
  const deep = arcs.length;
  // Each arc leaves and arrives at a place of its own, so that two never lie on one another.
  const placed = arcs.map((a) => {
    const [from, to] = [box[a.i], box[a.j]]; const out = 16 + a.level * step; const shift = ((a.level + 1) / (deep + 1) - 0.5);
    if (row) { const [x1, x2] = [from.x + from.w * (a.i === a.j ? 0.8 : 0.5), to.x + to.w * (a.i === a.j ? 0.2 : 0.5 + shift * 0.7)]; const y = top + h; const b = y + out; return { ...a, d: `M${x1} ${y}V${b - 6}Q${x1} ${b} ${x1 - 6} ${b}H${x2 + 6}Q${x2} ${b} ${x2} ${b - 6}V${y + 3}`, tip: [x2, y + 1, 'up'], lx: (x1 + x2) / 2, ly: b + 4 }; }
    const right = from.x + from.w; const [y1, y2] = [from.y + from.h * (a.i === a.j ? 0.8 : 0.5), to.y + to.h * (a.i === a.j ? 0.2 : 0.5 + shift * 0.7)]; const b = right + out * Math.min(1, (width - right - 68) / (16 + deep * step));
    return { ...a, d: `M${right} ${y1}H${b - 6}Q${b} ${y1} ${b} ${y1 - 6}V${y2 + 6}Q${b} ${y2} ${b - 6} ${y2}H${right + 3}`, tip: [right + 1, y2, 'left'], lx: b, ly: (y1 + y2) / 2 + 4 };
  });
  const lines = box.slice(1).map((b, i) => (row ? { x1: box[i].x + box[i].w, y1: top + h / 2, x2: b.x, y2: top + h / 2 } : { x1: b.x + 24, y1: box[i].y + h, x2: b.x + 24, y2: b.y }));
  const groups = [...new Set(nodes.map((n) => n.join).filter(Boolean))].map((join) => { const all = box.filter((b) => b.join === join); const [first] = all; const last = all.at(-1); return { join, x: first.x - (row ? 5 : 1), y: first.y - 5, w: last.x + last.w - first.x + (row ? 10 : 2), h: last.y + h - first.y + 10 }; });
  return { row, tight: row && tight, width, height: row ? top + h + 16 + deep * step + 6 : box.at(-1).y + h + 8, nodes: box, arcs: placed, lines, groups };
};
// The limits that somebody or something asked for, beyond those of the flow.
const WHY = { words: 'you asked', size: 'for its long list of criteria', settings: 'from the settings', plan: 'in its plan' };
export const limitsOf = ({ nodes }) => nodes.filter((n) => n.asked).map((n) => `${n.name} ${n.tries} time${n.tries > 1 ? 's' : ''} at most, ${WHY[n.asked] ?? WHY.words}`);
const limitsSaid = (graph) => { const all = limitsOf(graph); return all.length > 0 ? `Limits: ${all.join('; ')}. ` : ''; };
// The same, for whoever does not see the drawing.
export const saidOf = (graph, walk, stage) => {
  const moves = arcsOf(graph, walk).filter((a) => a.times > 0).map((a) => `from ${a.from} back to ${a.to} ${a.times} time${a.times > 1 ? 's' : ''}`); const made = graph.nodes.filter((n) => n.count > 0 && walk?.steps[n.name]).map((n) => `${walk.steps[n.name].ready} of ${n.count} ${n.name}`);
  return `Steps: ${graph.nodes.map((n) => n.name).join(', ')}. Now at ${stage}. ${made.length > 0 ? `Ready: ${made.join(', ')}. ` : ''}${limitsSaid(graph)}${moves.length > 0 ? `Went ${moves.join('; ')}.` : 'It has not gone back.'}`;
};
