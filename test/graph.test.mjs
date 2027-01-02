// The graph of a task and of a product: what is proved of them before anything runs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ceilingOf, flowText, gathered, graphOf, graphProblems, issueGraph, joinProblems, moveOf, moveWords, returnsFor, trailOf, walkOf, whoChose } from '../src/graph.mjs';
import { partFor, flowProblems, mediaOnly, rowOf, sequence, taskOrder, writerOf } from '../src/rules.mjs';
import { withSecurity } from '../src/trust.mjs';

const FLOW = [{ step: 'plan' }, { step: 'test', tries: 4 }, { step: 'code', tries: 4, restarts: 1 }, { step: 'hidden', tries: 3 }, { step: 'review', tries: 3 }, { step: 'acceptance', tries: 3 }];
const has = (g, from, to, kind) => g.edges.some((e) => e.from === from && e.to === to && e.kind === kind);

test('every flow that peer.yaml accepts gives a graph whose loops end and whose judges cannot be walked around', () => {
  let tried = 0;
  // Every choice of steps, with or without restarts, a step that is not always due, and judges that read together.
  for (let mask = 0; mask < 1024; mask += 1) {
    const on = (bit) => Boolean(mask & (1 << bit));
    const flow = [on(0) && { step: 'plan', restarts: on(8) ? 2 : 0 }, on(1) && { step: 'test' }, { step: 'code', restarts: on(7) ? 1 : 0 }, on(2) && { step: 'hidden', ...(on(9) && { join: 'a' }) }, on(3) && { step: 'review', ...(on(6) && { when: ['src/**'] }), ...(on(9) && { join: 'a' }) },
      on(4) && { step: 'second', kind: 'review', ...(on(9) && { join: 'a' }) }, on(5) && { step: 'acceptance' }].filter(Boolean);
    if (flowProblems(flow, []).length + joinProblems(flow).length > 0) continue;
    for (const f of [flow, withSecurity(flow, { api: { paths: ['api/**'], security: true } })]) {
      tried += 1; assert.deepEqual(graphProblems(graphOf(f)), [], JSON.stringify(f)); assert.deepEqual(joinProblems(f), []);
      // The same flow, for a task that delivers media only, and for a film that a person approved. Only a plan asks for media.
      if (f.some((s) => s.step === 'plan')) assert.deepEqual(graphProblems(graphOf(partFor(f, 'media'))), [], `media: ${JSON.stringify(f)}`);
      assert.deepEqual(graphProblems(graphOf(partFor(f, 'production'))), []);
    }
  }
  assert.ok(tried > 1000, `${tried} flows`);
});
test('a loop that nobody counts, a step out of reach and a way around a judge are each named', () => {
  const g = graphOf(FLOW); const said = (edges, nodes = g.nodes) => graphProblems({ nodes, edges }).join('\n');
  assert.match(said(g.edges.map((e) => (e.from === 'merge' && e.kind === 'back' ? { ...e, most: undefined } : e))), /the loop through "merge" and "code" may never end/, 'the graph Peer had before: a merge without a count');
  assert.match(said([...g.edges, { from: 'code', to: 'merge', kind: 'skip' }]), /reached around "hidden"\n.*around "review"/);
  assert.match(said(g.edges.filter((e) => e.to !== 'review')), /nothing leads to "review"/); assert.match(said(g.edges.filter((e) => e.from !== 'pr')), /"pr" never reaches the end/);
  assert.match(said([...g.edges, { from: 'pr', to: 'nowhere', kind: 'next' }]), /leads nowhere/);
});
test('the moves are those of the flow, and a person only goes back', () => {
  const g = graphOf(FLOW);
  assert.ok(has(g, 'review', 'merge', 'next') && has(g, 'review', 'code', 'back') && has(g, 'review', 'code', 'restart') && !has(g, 'review', 'plan', 'replan'));
  assert.equal(g.edges.find((e) => e.from === 'review' && e.kind === 'back').most, 2, 'the third refusal stops, it does not go back');
  assert.deepEqual([moveOf(FLOW, 'review', 'code'), moveOf(FLOW, 'review', 'code', { restarted: true }), moveOf(FLOW, 'pr', 'merge'), moveOf(FLOW, 'code', 'pr'), moveOf(FLOW, 'code', 'plan', { replanned: true })], ['back', 'restart', 'again', null, null]);
  const guarded = withSecurity(FLOW, { api: { paths: ['api/**'], security: true } });
  assert.equal(moveOf(guarded, 'review', 'merge'), 'skip'); assert.equal(moveOf(guarded, 'hidden', 'security'), null, 'a review that is always due is not jumped over');
  assert.deepEqual([returnsFor(FLOW, 'open'), returnsFor(FLOW, 'code'), returnsFor(FLOW, 'plan'), returnsFor(FLOW, 'ready'), returnsFor(FLOW, 'closed')], [['plan', 'test', 'code'], ['plan', 'test', 'code'], ['plan'], [], []]);
});
test('media alone has a graph of its own: no test, no code, and every refusal goes back to the plan, counted', () => {
  const media = partFor(FLOW, 'media'); const g = graphOf(media);
  assert.deepEqual(sequence(media), ['ready', 'plan', 'assets', 'review', 'merge', 'acceptance', 'pr']); assert.equal(writerOf(media).step, 'plan');
  assert.deepEqual(['review', 'acceptance', 'merge'].map((s) => [moveOf(media, s, 'plan'), g.edges.find((e) => e.from === s && e.to === 'plan').most]), [['back', 2], ['back', 2], ['back', 3]]);
  assert.match(graphProblems({ nodes: g.nodes, edges: [...g.edges, { from: 'plan', to: 'merge', kind: 'skip' }] }).join('\n'), /around "assets"\n.*around "review"/);
  assert.deepEqual(returnsFor(media, 'open'), ['plan']); assert.equal(g.nodes.find((n) => n.name === 'assets').by, 'model');
  // What a person approved is written by nobody here: no way back, for anyone.
  const film = partFor(FLOW, 'production'); assert.deepEqual(sequence(film), ['ready', 'assets', 'merge', 'pr']); assert.equal(writerOf(film), null); assert.deepEqual(returnsFor(film, 'open'), []);
  assert.ok(graphOf(film).edges.every((e) => e.kind !== 'back')); assert.equal(partFor(FLOW, undefined), FLOW);
  assert.deepEqual(['MEDIA ONLY\n- x', '**MEDIA ONLY**', '# MEDIA ONLY: a logo', 'Change x\nMEDIA ONLY', 'MEDIA ONLYISH', 'no MEDIA ONLY'].map(mediaOnly), [true, true, true, false, false, false]);
  assert.match(flowText(FLOW), /media only ready → plan → assets → review → merge → acceptance → pr → open/);
});
test('a step that makes something may ask for files and goes on with them: counted, and no other step is reached that way', () => {
  const g = graphOf(FLOW, { media: true }); assert.deepEqual(graphProblems(g), []); assert.equal(g.edges.find((e) => e.from === 'code' && e.to === 'assets').most, 3); assert.ok(!has(g, 'test', 'assets', 'ask') && has(g, 'assets', 'code', 'made'));
  assert.deepEqual([moveOf(FLOW, 'code', 'assets', { asked: true }), moveOf(FLOW, 'assets', 'code', { asked: true }), moveOf(FLOW, 'assets', 'test'), moveOf(FLOW, 'review', 'assets', { asked: true })], ['ask', 'made', 'next', null]);
  assert.match(graphProblems({ nodes: g.nodes, edges: [...g.edges, { from: 'assets', to: 'pr', kind: 'made' }] }).join('\n'), /"assets" goes on to "pr", which asked for nothing/);
  assert.match(graphProblems({ nodes: g.nodes, edges: g.edges.map((e) => (e.kind === 'ask' ? { ...e, most: undefined } : e)) }).join('\n'), /the loop through "code" and "assets" may never end/);
  assert.equal(ceilingOf(FLOW, { media: true }).attempts, 26 * 7); assert.match(flowText(FLOW, { media: true }), /code → assets → code, for files that it needs: 3 time/);
  assert.deepEqual([rowOf(FLOW, { stage: 'assets' }), rowOf(FLOW, { stage: 'assets', wants: { step: 'code' } }), rowOf(FLOW, { stage: 'code' })].map((r) => r.indexOf('assets')), [2, 3, -1]);
});
test('the ceiling is counted from the flow', () => {
  // 2 starts, each with 1 visit and the 2 + 2 + 2 returns of its judges; then 3 from the merge, 3 from the other machines and 4 from the specialist.
  assert.deepEqual(ceilingOf(FLOW), { starts: 2, returns: 6, visits: 26, attempts: 104 });
  assert.deepEqual(ceilingOf([{ step: 'code', tries: 2 }]), { starts: 1, returns: 0, visits: 13, attempts: 26 });
  assert.match(flowText(FLOW), /ready → plan → test → code → hidden → review → merge → acceptance → pr → open[\s\S]*merge → code: 3 time[\s\S]*104 attempts/);
});
test('judges that join follow each other, and only those that judge one version may', () => {
  const j = (...s) => joinProblems([{ step: 'code' }, ...s]).join('\n');
  assert.equal(j({ step: 'hidden', join: 'a' }, { step: 'review', join: 'a' }), '');
  assert.match(j({ step: 'review', join: 'a' }), /joins one step only/); assert.match(j({ step: 'review', join: 'a' }, { step: 'acceptance', join: 'a' }), /"acceptance" cannot join/);
  assert.match(j({ step: 'hidden', join: 'a' }, { step: 'review' }, { step: 'r2', kind: 'review', join: 'a' }), /must follow each other/);
});
test('what joined judges find goes back at once, whoever agrees last', () => {
  const flow = [{ step: 'code' }, { step: 'review', join: 'a' }, { step: 'style', kind: 'review', join: 'a' }, { step: 'late', kind: 'review' }];
  const first = gathered(flow, { step: 'review', stage: 'code', after: 'style', refused: 'one' });
  assert.deepEqual(first, { stage: 'style', pending: [{ step: 'review', feedback: 'one' }] });
  assert.deepEqual(gathered(flow, { step: 'style', stage: 'late', after: 'late', refused: null, pending: first.pending }), { stage: 'code', pending: undefined, feedback: 'one' });
  assert.equal(gathered(flow, { step: 'style', stage: 'code', after: 'late', refused: 'two', pending: first.pending }).feedback, 'one\n\ntwo');
  assert.equal(gathered(flow, { step: 'review', stage: 'style', after: 'style', refused: null }), null);
  assert.equal(gathered(flow, { step: 'review', stage: 'code', after: 'late', refused: 'one' }).stage, 'code', 'the other one does not concern this change');
  assert.equal(gathered(flow, { step: 'late', stage: 'code', after: 'merge', refused: 'x' }).stage, 'code');
});
test('the walk says what the loops cost', () => {
  const done = (step, to, by, seconds, more) => ({ type: 'step-done', facts: { step, to, by, seconds, ...more } });
  const w = walkOf([done('code', 'review', 'next', 100), done('review', 'code', 'back', 20, { refused: true }), { type: 'cut', facts: { step: 'code' } }, done('code', 'review', 'next', 60), done('review', 'merge', 'next', 20), { type: 'sent-back', facts: { from: 'open', to: 'code' } }, { type: 'step-stopped', facts: { step: 'code', seconds: 5 } }]);
  assert.deepEqual([w.seconds, w.again, w.returns], [205, 85, 2]); assert.deepEqual(w.steps.review, { times: 2, seconds: 40, refused: 1 });
  assert.deepEqual(w.moves.find((m) => m.from === 'code'), { from: 'code', to: 'review', by: 'next', times: 2 });
  assert.deepEqual(walkOf([{ type: 'step-done', facts: { step: 'plan', kind: 'plan' } }]).moves, [], 'a journal written before says less, and is still read');
});

test('where its mind sent it is the way it went, and not where the flow was going', () => {
  const done = (step, to, by, more) => ({ type: 'step-done', facts: { step, to, by, seconds: 10, ...more } }); const decided = (after, act, to, more) => ({ type: 'decided', facts: { after, act, to, why: 'x', reflex: null, seconds: 2, ...more } });
  const all = [done('plan', 'code', 'next'), decided('plan', 'next', 'code'), done('code', 'review', 'next'), decided('code', 'steps', 'figures'), done('figures', 'review', 'next'), decided('figures', 'next', 'review', { reflex: 'silent', why: null }), done('review', 'code', 'back', { refused: true }), decided('review', 'back', 'plan'), { type: 'step-stopped', facts: { step: 'plan', seconds: 5 } }, decided('plan', 'ask', null), decided('plan', 'back', 'plan')];
  const w = walkOf(all); assert.deepEqual(w.moves.map((m) => [m.from, m.to, m.by, m.times]), [['plan', 'code', 'next', 1], ['code', 'figures', 'turn', 1], ['figures', 'review', 'next', 1], ['review', 'plan', 'mind', 1], ['plan', 'plan', 'mind', 1]]);
  assert.deepEqual([w.returns, w.seconds], [2, 57]); assert.deepEqual(whoChose(all), { mind: 5, other: 4, flow: 1 }); assert.match(moveWords(w.moves[3]), /^sent back by its mind to "plan"$/);
  // One leg after the other, with who chose it, and where the flow was going when that is elsewhere.
  const legs = trailOf([...all, { type: 'sent-back', facts: { from: 'plan', to: 'plan' } }, done('plan', 'code', 'next'), done('pr', 'open', 'next'), { type: 'specialist', facts: { to: 'code' } }]);
  assert.deepEqual(legs.map((l) => [l.from, l.to, l.by, l.who, l.act, l.foreseen]), [['plan', 'code', 'next', 'mind', null, null], ['code', 'figures', 'turn', 'mind', null, 'review'], ['figures', 'review', 'next', 'flow', null, null], ['review', 'plan', 'mind', 'mind', null, 'code'], ['plan', null, 'next', 'mind', 'ask', null], ['plan', 'plan', 'mind', 'mind', null, null],
    ['plan', 'plan', 'person', 'person', null, null], ['plan', 'code', 'next', 'flow', null, null], ['pr', 'open', 'next', 'flow', null, null], ['open', 'code', 'back', 'judge', null, null]]);
  assert.deepEqual([legs[2].why, legs[3].why], ['silent', 'x']); assert.deepEqual(trailOf([done('code', 'review', 'next'), decided('code', 'ask', null), decided('code', 'next', 'review')]).map((l) => [l.to, l.act, l.foreseen]), [[null, 'ask', 'review'], ['review', null, null]], 'once answered, it goes where the flow was going');
});
const issue = (number, ...on) => ({ number, title: `i${number}`, body: on.length ? `Depends on: ${on.map((n) => `#${n}`).join(', ')}` : '', labels: [{ name: 'peer' }], state: 'OPEN', authorAssociation: 'OWNER' });
test('the issues of a product: waves, the longest row, how many each one holds up', () => {
  const g = issueGraph([issue(1), issue(2), issue(3, 2), issue(4, 3), issue(5, 1, 3, 99), issue(6, 6)]); const at = (n) => g.nodes.find((x) => x.number === n);
  assert.deepEqual(g.nodes.map((n) => n.wave), [0, 0, 1, 2, 2, 0], 'a closed issue, or itself, holds nobody'); assert.deepEqual([at(2).chain, at(2).behind, at(1).behind], [3, 3, 1]);
  assert.deepEqual(g.longest, [2, 3, 4]); assert.deepEqual(g.circles, []); assert.deepEqual(issueGraph([]), { nodes: [], longest: [], circles: [] });
});
test('issues that wait for each other are found, apart from those that only wait behind them', () => {
  const g = issueGraph([issue(1, 2), issue(2, 1), issue(3, 2), issue(4)]);
  assert.deepEqual(g.circles, [1, 2]); assert.deepEqual(g.nodes.map((n) => n.wave), [null, null, null, 0]); assert.deepEqual(g.longest, [4]);
});
test('a thousand issues in a row are read in no time', () => { const s = Date.now(); assert.equal(issueGraph(Array.from({ length: 1000 }, (_, i) => (i ? issue(i + 1, i) : issue(1)))).longest.length, 1000); assert.ok(Date.now() - s < 3000, `${Date.now() - s} ms`); });
test('at equal rank, the issue that frees the longest row goes first; your label and the date still win', () => {
  const rules = { pick: 'label', native: 'ask', seen: new Set(), issues: { priority_label: "peer", required_sections: [], require_milestone: false, waiting_labels: [] }, selection: { native_titles: [], native_labels: [], skip_titles: [], skip_labels: [] }, sensitive: [] };
  const all = [issue(1), issue(2), issue(3, 2)]; const chain = new Map(issueGraph(all).nodes.map((n) => [n.number, n.chain]));
  assert.deepEqual(taskOrder(all, { ...rules, chain }).map((i) => i.number), [2, 1]); assert.deepEqual(taskOrder(all, rules).map((i) => i.number), [1, 2]);
  assert.deepEqual(taskOrder([{ ...all[0], milestone: { dueOn: '2026-01-01' } }, ...all.slice(1)], { ...rules, chain }).map((i) => i.number), [1, 2]);
});
