// THE GRAPH: a development as steps and moves. Pure functions, no input or output.
//
// A sequence is a move forward, a loop is a move back that somebody counts. `graphOf` draws what `pipeline.mjs` plays, from
// the same flow: the checks below prove, before anything runs, that every loop ends and that nothing reaches the pull
// request without its judges. docs/graph.md says why.

import { dependsOn, flowFor, kindOf, nextStep, sequence, writerOf } from './rules.mjs';

// How often a step that Peer plays itself may send a task back, over its whole life.
export const LIMITS = { merge: 3, elsewhere: 3, moves: 3, plan: 3, test: 4, code: 4, judge: 3 };
export const JUDGES = ['hidden', 'review', 'security', 'acceptance'];
export const JOINED = ['hidden', 'review', 'security'];
const triesOf = (s) => s.tries ?? LIMITS[kindOf(s)] ?? LIMITS.judge;
const ofKind = (flow, kind) => flow.find((s) => kindOf(s) === kind);

// --- judges that read together ----------------------------------------------------------------------
// Steps with the same `join` judge one version of the code, and what they all found goes back to it at once.
export const matesOf = (flow, step) => { const join = flow.find((s) => s.step === step)?.join; return join === undefined ? [step] : flow.filter((s) => s.join === join).map((s) => s.step); };
export const joinProblems = (flow) => [...new Set(flow.map((s) => s.join).filter((j) => j !== undefined))].flatMap((join) => {
  const at = flow.flatMap((s, i) => (s.join === join ? [i] : []));
  return [
    ...at.map((i) => flow[i]).filter((s) => !JOINED.includes(kindOf(s))).map((s) => `step "${s.step}" cannot join "${join}": only ${JOINED.join(', ')} judge the same version`),
    at.length < 2 && `"${join}" joins one step only: give its name to another judge, or remove it`,
    at.at(-1) - at[0] !== at.length - 1 && `the steps that join "${join}" must follow each other`,
  ].filter(Boolean);
});
// Where a judge's word leads. `refused`: what it found, or null when it agrees. → { stage, pending, feedback }, or null
// when nothing is held and the step's own answer stands.
export const gathered = (flow, { step, stage, after, refused, pending = [] }) => {
  const held = refused === null ? pending : [...pending, { step, feedback: refused }];
  if (held.length === 0) return null;
  const mates = matesOf(flow, step); const onward = refused === null ? stage : after;
  if (mates.slice(mates.indexOf(step) + 1).includes(onward)) return { stage: onward, pending: held };
  return { stage: writerOf(flow).step, pending: undefined, feedback: held.map((h) => h.feedback).join('\n\n') };
};

// --- the graph of a task ----------------------------------------------------------------------------
// `most`: how many times a task may take this move. `outside`: only what others deliver, or a person, can cause it.
export const graphOf = (flow) => {
  const order = [...sequence(flow), 'open']; const code = ofKind(flow, 'code'); const writer = writerOf(flow); const plan = ofKind(flow, 'plan'); const at = (n) => flow.find((s) => s.step === n);
  const nodes = order.map((name) => { const s = at(name); return { name, kind: s ? kindOf(s) : name, by: s && kindOf(s) !== 'assets' ? 'model' : name === 'open' ? 'you' : 'peer', ...(s?.agent && { agent: s.agent }), ...(s && kindOf(s) !== 'assets' && { tries: triesOf(s) }), ...(s?.join && { join: s.join }), ...(s?.when && { sometimes: true }) }; });
  const skippable = (n) => Boolean(at(n)?.when) && JUDGES.includes(kindOf(at(n)));
  const forward = order.flatMap((from, i) => { const to = []; for (let j = i + 1; j < order.length; j += 1) { to.push({ from, to: order[j], kind: j === i + 1 ? 'next' : 'skip' }); if (!skippable(order[j])) break; } return to; });
  const back = (from, to, most, more) => ({ from, to, kind: 'back', most, ...more });
  const judges = flow.filter((s) => JUDGES.includes(kindOf(s))); const readers = judges.filter((s) => ['review', 'security'].includes(kindOf(s)));
  const sources = [code, ...judges].filter(Boolean).map((s) => s.step);
  return {
    nodes,
    edges: [
      ...forward,
      ...flow.filter((s) => ['plan', 'test', 'code'].includes(kindOf(s))).map((s) => ({ from: s.step, to: s.step, kind: 'try', most: triesOf(s) - 1 })),
      // Without a writer, a refusal stops the task: nobody here may change what a person approved.
      ...(writer ? [...judges.map((s) => back(s.step, writer.step, triesOf(s) - 1)), back('merge', writer.step, LIMITS.merge), back('open', writer.step, LIMITS.elsewhere)] : []),
      ...judges.filter((s) => kindOf(s) === 'hidden').map((s) => back('merge', s.step, LIMITS.merge)),
      ...((code?.restarts ?? 0) > 0 ? sources.map((from) => ({ from, to: code.step, kind: 'restart', most: code.restarts })) : []),
      ...(code && (plan?.restarts ?? 0) > 0 ? sources.map((from) => ({ from, to: plan.step, kind: 'replan', most: plan.restarts })) : []),
      // Others moved the same lines or the same zones: the text that was judged is no longer the one to deliver.
      ...['pr', 'open'].map((from) => ({ from, to: 'merge', kind: 'again', most: LIMITS.moves, outside: true })),
      ...readers.flatMap((s) => ['merge', 'pr'].map((from) => ({ from, to: s.step, kind: 'again', outside: true }))),
    ],
  };
};

const reach = (edges, from) => { const seen = new Set([from]); const todo = [from]; while (todo.length > 0) { const n = todo.pop(); edges.filter((e) => e.from === n && !seen.has(e.to)).forEach((e) => { seen.add(e.to); todo.push(e.to); }); } return seen; };
// What must be true of any graph before a task follows it. An empty list is the proof.
export const graphProblems = ({ nodes, edges }) => {
  const names = nodes.map((n) => n.name); const [first] = names; const last = names.at(-1);
  const all = reach(edges, first);
  // A loop ends if at least one of its moves is counted: without those, no way leads back to where it left.
  const free = edges.filter((e) => e.most === undefined && !e.outside);
  const forward = edges.filter((e) => ['next', 'skip'].includes(e.kind));
  const around = (name) => reach(forward.filter((e) => e.from !== name && e.to !== name), first).has('pr');
  return [
    ...edges.filter((e) => !names.includes(e.from) || !names.includes(e.to)).map((e) => `"${e.from}" to "${e.to}" leads nowhere`),
    ...names.filter((n) => !all.has(n)).map((n) => `nothing leads to "${n}"`),
    ...names.filter((n) => !reach(edges, n).has(last)).map((n) => `"${n}" never reaches the end`),
    ...free.filter((e) => reach(free, e.to).has(e.from)).map((e) => `the loop through "${e.from}" and "${e.to}" may never end`),
    ...nodes.filter((n) => (['code', 'assets', 'merge'].includes(n.kind) || JUDGES.includes(n.kind)) && !n.sometimes && around(n.name)).map((n) => `the pull request can be reached around "${n.name}"`),
  ];
};
// The most times the model may be asked for code, whatever happens. What others deliver, and what a person sends back, come on top.
export const ceilingOf = (flow) => {
  const code = ofKind(flow, 'code'); const plan = ofKind(flow, 'plan');
  const starts = (1 + (code.restarts ?? 0)) * (1 + (plan?.restarts ?? 0));
  const returns = flow.filter((s) => JUDGES.includes(kindOf(s))).reduce((n, s) => n + triesOf(s) - 1, 0);
  const visits = starts * (1 + returns) + LIMITS.merge + LIMITS.elsewhere;
  return { starts, returns, visits, attempts: visits * triesOf(code) };
};

// --- the way a task went ----------------------------------------------------------------------------
// The name of a move that was made, or null when the graph has none: the tests refuse that.
export const moveOf = (flow, from, to, { restarted = false, replanned = false } = {}) => {
  // The media of a plan are made on the way from it to the next step. A task of media alone has a step for them.
  if (from === 'assets' || to === 'assets') return 'next';
  const { edges } = graphOf(flow); const found = edges.filter((e) => e.from === from && e.to === to && e.kind !== 'try');
  const wanted = replanned ? ['replan'] : restarted ? ['restart'] : ['next', 'skip', 'back', 'again'];
  return wanted.find((k) => found.some((e) => e.kind === k)) ?? null;
};
// A person may send a task back to where something is written, never forward: no judge is skipped.
export const returnsFor = (flow, stage) => {
  const order = [...sequence(flow), 'open']; const now = order.indexOf(stage);
  return flow.filter((s) => ['plan', 'test', 'code'].includes(kindOf(s)) && order.indexOf(s.step) <= now).map((s) => s.step);
};
// Read from the journal: how many times each step was played, for how long, and each move with its count. A step that was
// played again is what loops cost.
export const walkOf = (entries) => {
  const steps = {}; const moves = []; let again = 0; let total = 0;
  for (const { type, facts: f = {} } of entries) {
    if (type === 'sent-back') { const m = moves.find((x) => x.from === f.from && x.to === f.to && x.by === 'person'); if (m) m.times += 1; else moves.push({ from: f.from, to: f.to, by: 'person', times: 1 }); continue; }
    if (!['step-done', 'step-stopped'].includes(type) || !f.step) continue;
    const s = steps[f.step] ??= { times: 0, seconds: 0, refused: 0 }; const seconds = f.seconds ?? 0;
    if (s.times > 0) again += seconds;
    total += seconds; s.times += 1; s.seconds += seconds; if (f.refused) s.refused += 1;
    if (type === 'step-stopped' || !f.to) continue;
    const by = f.by ?? 'next'; const m = moves.find((x) => x.from === f.step && x.to === f.to && x.by === by);
    if (m) m.times += 1; else moves.push({ from: f.step, to: f.to, by, times: 1 });
  }
  return { steps, moves, seconds: total, again, returns: moves.filter((m) => !['next', 'skip'].includes(m.by)).reduce((n, m) => n + m.times, 0) };
};

// --- the graph of a product: its issues -------------------------------------------------------------
// Only the open ones: a closed issue holds nobody. `behind`: how many wait for this one, directly or not; `chain`: the
// longest row of issues that starts with it.
export const issueGraph = (issues) => {
  const known = new Map(issues.map((i) => [i.number, dependsOn(i.body).filter((n) => n !== i.number)]));
  const needs = (n) => known.get(n).filter((d) => known.has(d));
  const followers = new Map([...known.keys()].map((n) => [n, []])); known.forEach((_, n) => needs(n).forEach((d) => followers.get(d).push(n)));
  // Taken away one after the other, starting with those that wait for nobody: what is left holds itself.
  const left = new Map([...known.keys()].map((n) => [n, needs(n).length])); const row = [...left].filter(([, k]) => k === 0).map(([n]) => n); const wave = new Map(row.map((n) => [n, 0]));
  for (let i = 0; i < row.length; i += 1) for (const f of followers.get(row[i])) { left.set(f, left.get(f) - 1); wave.set(f, Math.max(wave.get(f) ?? 0, wave.get(row[i]) + 1)); if (left.get(f) === 0) row.push(f); }
  const sorted = new Set(row); const chain = new Map();
  for (const n of row.toReversed()) chain.set(n, 1 + Math.max(0, ...followers.get(n).filter((f) => sorted.has(f)).map((f) => chain.get(f))));
  const all = (n) => { const seen = new Set(); const todo = [n]; while (todo.length > 0) followers.get(todo.pop()).filter((f) => !seen.has(f)).forEach((f) => { seen.add(f); todo.push(f); }); seen.delete(n); return seen.size; };
  // In a circle, or only behind one? The first is to correct, the second waits for that.
  const around = (n) => { const seen = new Set(); const todo = [...needs(n)]; while (todo.length > 0) { const d = todo.pop(); if (d === n) return true; if (!seen.has(d)) { seen.add(d); todo.push(...needs(d)); } } return false; };
  const nodes = [...known.keys()].map((n) => ({ number: n, needs: needs(n), wave: sorted.has(n) ? wave.get(n) : null, chain: chain.get(n) ?? 0, behind: all(n) }));
  const longest = []; for (let n = nodes.filter((x) => x.wave === 0).sort((a, b) => b.chain - a.chain || a.number - b.number)[0]?.number; n !== undefined;) { longest.push(n); n = followers.get(n).filter((f) => sorted.has(f)).sort((a, b) => chain.get(b) - chain.get(a) || a - b)[0]; }
  return { nodes, longest, circles: nodes.filter((x) => x.wave === null && around(x.number)).map((x) => x.number) };
};

// --- what it says -----------------------------------------------------------------------------------
const MOVES = { next: 'goes on to', skip: 'goes on to', back: 'sent back to', restart: 'started again from', replan: 'planned again from', again: 'judged again from', person: 'sent back by you to' };
export const moveWords = ({ by, to }) => `${MOVES[by] ?? 'went to'} "${to}"`;
export const flowText = (flow) => {
  const { nodes, edges } = graphOf(flow); const { starts, visits, attempts } = ceilingOf(flow); const plan = ofKind(flow, 'plan'); const joins = [...new Set(flow.map((s) => s.join).filter(Boolean))];
  return [
    `sequence   ${nodes.map((n) => `${n.name}${n.sometimes ? '?' : ''}`).join(' → ')}`,
    ...(nodes.some((n) => n.sometimes) ? ['           ? only when a changed file concerns it'] : []),
    ...(plan ? [`media only ${sequence(flowFor(flow, 'media')).join(' → ')} → open, when files are all that is asked for; a refusal goes back to "${plan.step}"`] : []),
    ...joins.map((j) => `together   ${flow.filter((s) => s.join === j).map((s) => s.step).join(' + ')}: one version read, one list of corrections`),
    'loops', ...edges.filter((e) => e.kind === 'try').map((e) => `  ${e.from}: ${e.most + 1} tries at most`),
    ...edges.filter((e) => e.kind === 'back').map((e) => `  ${e.from} → ${e.to}: ${e.most} time(s) at most`),
    ...['restart', 'replan'].flatMap((k) => edges.filter((e) => e.kind === k).slice(0, 1).map((e) => `  ${k === 'restart' ? 'all tries failed → code again from its tests' : 'all starts failed → a new plan'}: ${e.most} time(s) at most`)),
    `ceiling    ${attempts} attempts at the code, in ${visits} visits and ${starts} start(s); far fewer in practice`,
  ].join('\n');
};
