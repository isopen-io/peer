// The same graph for a film, a piece of music, and work that Peer does not do.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { graphFrom, graphProblems, mostMade, workText } from '../src/graph.mjs';
import { productionGraph, productionWalk, standing } from '../src/studio-graph.mjs';
import { productionProblems, withDefaults } from '../src/studio-rules.mjs';

const { layout, limitsOf, saidOf } = await import('../templates/dashboard/graph.js');
const FACTS = { fromPicture: true, withImage: true, listens: true, separates: true };
const next = (g, to) => g.edges.filter((e) => e.kind === 'next' && e.to === to).map((e) => e.from);
// Numbers that look drawn at random, and are the same at each run.
const dice = (seed) => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const film = (roll) => withDefaults('film', {
  title: 'T', language: 'en', characters: roll() < 0.6 ? [{ name: 'Ana', ...(roll() < 0.7 ? { look: 'tall' } : {}) }] : [], ...(roll() < 0.5 ? { music: { brief: 'b' } } : {}), ...(roll() < 0.3 ? { storyboard: 'approve' } : {}), ...(roll() < 0.5 ? { judge: true } : {}),
  shots: Array.from({ length: 1 + Math.floor(roll() * 8) }, () => ({ seconds: 5, image: 'a', motion: 'b', ...(roll() < 0.3 ? { picture: 'p.png' } : {}), ...(roll() < 0.4 ? { dialogue: [{ speaker: 'Ana', line: 'x' }] } : {}), ...(roll() < 0.4 ? { sound: 's' } : {}), ...(roll() < 0.5 ? { characters: ['Ana'] } : {}) })),
  limits: { tries: 1 + Math.floor(roll() * 5), ...(roll() < 0.4 ? { each: { shots: 1 + Math.floor(roll() * 10) } } : {}) },
});

test('every film and every piece of music gives a proved graph, drawn without a step on another', () => {
  const roll = dice(7); const shapes = new Set();
  for (let i = 0; i < 1500; i += 1) {
    const kind = roll() < 0.8 ? 'film' : 'music'; const plan = kind === 'film' ? film(roll) : withDefaults('music', { lyrics: roll() < 0.5 ? 'la' : '', limits: { tries: 1 + Math.floor(roll() * 4) } });
    const g = productionGraph(kind, plan, Object.fromEntries(Object.keys(FACTS).map((k) => [k, roll() < 0.7]))); assert.deepEqual(graphProblems(g), [], JSON.stringify(plan)); shapes.add(JSON.stringify(g.edges.map((e) => `${e.from}>${e.to}:${e.kind}`)));
    for (const width of [300, 340, 700, 1100]) {
      const d = layout(g, null, width); assert.ok(!/NaN|undefined/.test(JSON.stringify([...d.lines, ...d.arcs].map((l) => [l.d, l.x1, l.y1]))));
      for (const [a, n] of d.nodes.entries()) { assert.ok(n.x >= 0 && n.x + n.w <= width + 0.01 && n.y + n.h <= d.height, `${n.name} leaves the drawing at ${width}`); for (const m of d.nodes.slice(a + 1)) assert.ok(n.x + n.w <= m.x || m.x + m.w <= n.x || n.y + n.h <= m.y || m.y + m.h <= n.y, `${n.name} lies on ${m.name} at ${width}`); }
    }
  }
  assert.ok(shapes.size > 40, `${shapes.size} different graphs`);
});
test('a film is branches that meet, and the graph says where it stands and what its loops cost', () => {
  const shot = { seconds: 5, image: 'a', motion: 'b', sound: 's', characters: ['Ana'], dialogue: [{ speaker: 'Ana', line: 'x' }] };
  const plan = withDefaults('film', { title: 'T', shots: [shot, shot], characters: [{ name: 'Ana', look: 'tall' }], music: { brief: 'b' }, judge: true, limits: { each: { shots: 8 } } });
  const g = productionGraph('film', plan, FACTS);
  assert.deepEqual(next(g, 'edit').sort(), ['listen', 'look', 'music', 'sounds']); assert.deepEqual([next(g, 'voices'), next(g, 'cast'), next(g, 'shots')], [['plan'], ['plan'], ['pictures']]);
  assert.equal(g.edges.find((e) => e.from === 'look' && e.kind === 'back').most, 7, 'the limit asked for the shots'); assert.equal(mostMade(g), 2 * 3 + 2 * 3 + 3 + 3 + 2 * 3 + 2 * 8);
  const over = (ready, more) => ({ ready, times: ready, refused: 0, seconds: 10, again: 0, sent: {}, over: true, ...more });
  const steps = { voices: over(2), sounds: over(2), music: over(1), cast: over(1), pictures: over(2), shots: over(1, { times: 3, refused: 2, again: 7, sent: { look: 1, shots: 1 }, over: false }) };
  const at = standing(g, steps, { plan: true }); const walk = productionWalk(at.graph, steps);
  assert.equal(at.stage, 'shots'); assert.deepEqual(at.graph.nodes.filter((n) => !n.done).map((n) => n.name), ['shots', 'look', 'edit', 'film']); assert.deepEqual([walk.returns, walk.again], [2, 7]);
  assert.match(workText(at.graph, walk), /✓ voices +after plan: 2 to make, 3 tries each at most · 2 of 2 ready/); assert.match(saidOf(at.graph, walk, at.stage), /Now at shots\. Ready: .*1 of 2 shots\. Limits: shots 8 times at most/); assert.deepEqual(limitsOf(at.graph), ['shots 8 times at most, in its plan']);
  assert.equal(standing(g, {}, {}).stage, 'plan'); assert.match(productionProblems('film', { ...plan, kind: 'film', limits: { each: { voice: 2 } } }).join(), /limits\.each\.voice: unknown setting/); assert.match(productionProblems('music', { limits: { each: { takes: 11 } } }).join(), /limits\.each\.takes: expected a whole number from 1 to 10/);
});
test('another domain is described with the same five roles, and the same faults are found', () => {
  const report = [{ name: 'question', does: 'start', by: 'you' }, { name: 'figures', does: 'make', by: 'model', count: 3, tries: 2, checked: true, needs: ['question'] }, { name: 'text', does: 'make', by: 'model', count: 5, tries: 4, needs: ['figures'] }, { name: 'sources', does: 'judge', by: 'model', needs: ['text'], back: 'text' }, { name: 'style', does: 'judge', by: 'model', needs: ['text'], back: 'text' }, { name: 'pages', does: 'assemble', by: 'peer', checked: true, needs: ['sources', 'style'] }, { name: 'report', does: 'approve', by: 'you', needs: ['pages', 'question'] }];
  const g = graphFrom(report); assert.deepEqual(graphProblems(g), []); assert.deepEqual(next(g, 'report'), ['pages'], 'what is already behind another need is not drawn twice');
  const without = (name, change) => graphProblems(graphFrom(report.map((w) => (w.name === name ? { ...w, ...change } : w)))).join('\n');
  assert.equal(without('style', { count: 0 }), '', 'a step that is not due is bypassed'); assert.match(without('report', { by: 'peer' }), /nobody approves the end/);
  assert.match(graphProblems(graphFrom(report.filter((w) => w.does !== 'judge').map((w) => (w.name === 'pages' ? { ...w, checked: false, needs: ['text'] } : w)))).join('\n'), /nothing judges what "text" makes/);
});
