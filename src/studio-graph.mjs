// THE GRAPH OF A FILM AND OF A PIECE OF MUSIC, from their plan. Pure functions, no input or output.
//
// `src/studio.mjs` makes exactly what is listed here: it takes its lists from `filmWork`, and stops if a step is not in the
// graph, or comes before what it needs.

import { graphFrom } from './graph.mjs';

// What the chosen models change in the graph.
//   fromPicture  the video model starts from a picture        withImage  the image model takes a reference picture
//   listens      a transcriber compares the words             separates  a separator gives the stems
export const filmWork = (plan, { fromPicture, withImage }) => {
  const shots = plan.shots.map((s, i) => ({ ...s, i })); const drawn = fromPicture ? shots.filter((s) => !s.picture) : [];
  const cast = plan.characters.filter((c) => drawn.some((s) => (s.characters ?? []).includes(c.name)));
  return {
    lines: shots.flatMap((s) => (s.dialogue ?? []).map((d) => ({ ...d, shot: s.i }))), loud: shots.filter((s) => s.sound),
    drawn, cast, looks: withImage ? cast.filter((c) => c.look && !c.picture) : [],
  };
};
// `limits.tries` counts for all that is made, `limits.each` for one step: { shots: 8 }.
const maker = ({ tries, each = {} }) => (name, count, ...needs) => ({ name, does: 'make', by: 'model', count, tries: each[name] ?? tries, ...(each[name] && { asked: 'plan' }), checked: true, needs });
const judge = (name, on, back) => ({ name, does: 'judge', by: 'model', needs: [back], back, ...(on ? {} : { count: 0 }) });
const joined = (name, ...needs) => ({ name, does: 'assemble', by: 'peer', checked: true, needs });
const yours = (name, on, ...needs) => ({ name, does: 'approve', by: 'you', needs, ...(on ? {} : { count: 0 }) });
const start = { name: 'plan', does: 'start', by: 'you' };

export const filmGraph = (plan, facts) => {
  const made = maker(plan.limits); const { lines, loud, drawn, looks } = filmWork(plan, facts);
  // Key pictures that you approve with the plan come before everything else. Otherwise the cheapest first.
  const board = Boolean(plan.storyboard && facts.fromPicture); const first = board ? 'board' : 'plan';
  const heard = [made('voices', lines.length, first), judge('listen', facts.listens && lines.length > 0, 'voices'), made('sounds', loud.length, first), made('music', plan.music ? 1 : 0, first)];
  const seen = [made('cast', looks.length, 'plan'), made('pictures', drawn.length, 'cast'), yours('board', board, 'pictures')];
  return graphFrom([
    start, ...(board ? [...seen, ...heard] : [...heard, ...seen]),
    made('shots', plan.shots.length, 'board'), judge('look', plan.judge, 'shots'),
    joined('edit', 'look', 'listen', 'sounds', 'music'), yours('film', true, 'edit'),
  ]);
};
export const musicGraph = (plan, facts) => {
  const made = maker(plan.limits);
  return graphFrom([
    start, made('takes', plan.seeds.length, 'plan'), judge('listen', facts.listens && Boolean(plan.lyrics?.trim()), 'takes'),
    joined('master', 'listen'), made('stems', facts.separates ? 1 : 0, 'listen'), yours('track', true, 'master', 'stems'),
  ]);
};
export const productionGraph = (kind, plan, facts) => ({ film: filmGraph, music: musicGraph })[kind](plan, facts);

// Where it stands, on the graph itself: a step is done, or the first one that is not is where it is.
//   steps: what the engine noted; `approved`: the plan, its key pictures, the finished file
export const standing = (graph, steps, { plan, board, final }) => {
  const last = graph.nodes.at(-1).name; const given = { plan, board, [last]: final };
  const over = new Map(); const before = (n) => graph.edges.filter((e) => e.kind === 'next' && e.to === n).map((e) => e.from);
  for (const n of graph.nodes) over.set(n.name, before(n.name).every((b) => over.get(b)) && (n.name in given ? Boolean(given[n.name]) : n.does === 'judge' || Boolean(steps[n.name]?.over)));
  const nodes = graph.nodes.map((n) => ({ ...n, done: over.get(n.name) }));
  return { graph: { ...graph, nodes }, stage: nodes.find((n) => !n.done)?.name ?? last };
};
// The same words as the way of a task: what was made again is what the loops cost.
export const productionWalk = (graph, steps) => {
  const moves = []; const all = Object.entries(steps);
  for (const [name, s] of all) for (const [by, times] of Object.entries(s.sent ?? {})) moves.push(by === name ? { from: name, to: name, by: 'try', times } : { from: by, to: name, by: 'back', times });
  const sum = (key) => all.reduce((n, [, s]) => n + (s[key] ?? 0), 0);
  return { steps: Object.fromEntries(all.map(([name, { times, seconds, refused, ready }]) => [name, { times, seconds, refused, ready }])), moves, seconds: sum('seconds'), again: sum('again'), returns: moves.reduce((n, m) => n + m.times, 0) };
};
