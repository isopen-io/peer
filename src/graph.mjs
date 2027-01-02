// THE GRAPH: any work as steps and moves. Pure functions, no input or output.
//
// A step does one of five things, whatever the domain: start, make, judge, assemble, approve. It starts once every step that
// leads to it by `next` is done: one after the other is a sequence, several at once are branches that meet later. A loop is a
// move back that somebody counts. `graphOf` draws the software that `pipeline.mjs` plays, src/studio-graph.mjs the films and
// the music: the same checks prove, before anything runs, that every loop ends and that nobody goes around a judge.

import { dependsOn, kindOf, MAKERS, nextStep, partFor, sequence, writerOf } from './rules.mjs';

// How often a step may be played when nobody says otherwise. For what Peer plays itself, `merge`, `ci` and `moves`, it is
// how often it may send a task back, over its whole life. `specialist`: at most, since its effort says how far it goes. `ask`: how
// often a step may ask for files that it cannot write, each time it is played.
export const LIMITS = { merge: 3, elsewhere: 3, moves: 3, specialist: 6, plan: 3, test: 4, code: 4, make: 4, judge: 3, ask: 3 };
// The same, for one task: "merge 8" is read eight times, so it sends back seven times at most (src/shape.mjs).
export const returnsOf = ({ limits = {} } = {}) => ({ merge: limits.merge ? limits.merge - 1 : LIMITS.merge, elsewhere: limits.ci ? limits.ci - 1 : LIMITS.elsewhere, moves: limits.moves ? limits.moves - 1 : LIMITS.moves, specialist: limits.specialist ? limits.specialist - 1 : LIMITS.specialist });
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
  return { stage: writerOf(flow, step).step, pending: undefined, feedback: held.map((h) => h.feedback).join('\n\n') };
};

// --- the graph of any work ---------------------------------------------------------------------------
// From a list of works to its graph. A work: { name, does, by, needs, count, tries, checked, back }.
//   needs     the works it reads: they come first
//   count     how many things it makes, each with its own tries; at 0 it is not due, and who needed it needs what it needed
//   checked   a program measures each thing it makes, or the whole
//   back      for a judge: the work whose thing is made again when it refuses. Both share the tries of that work
export const graphFrom = (works) => {
  const by = new Map(works.map((w) => [w.name, w])); const due = works.filter((w) => w.count !== 0);
  const needs = (w) => [...new Set((w.needs ?? []).flatMap((n) => (by.get(n)?.count === 0 ? needs(by.get(n)) : [n])))];
  const direct = new Map(due.map((w) => [w.name, needs(w)]));
  const behind = (n, seen = new Set()) => { for (const d of direct.get(n) ?? []) if (!seen.has(d)) { seen.add(d); behind(d, seen); } return seen; };
  const triesFor = (w) => w.tries ?? 1;
  return {
    nodes: due.map(({ needs: _, back, ...w }) => ({ kind: w.name, ...w })),
    edges: due.flatMap((w) => {
      // What is already behind another need is not said twice.
      const froms = direct.get(w.name).filter((n) => !direct.get(w.name).some((o) => o !== n && behind(o).has(n)));
      return [
        ...froms.map((from) => ({ from, to: w.name, kind: 'next' })),
        ...(w.does === 'make' && triesFor(w) > 1 ? [{ from: w.name, to: w.name, kind: 'try', most: triesFor(w) - 1 }] : []),
        ...(w.back ? [{ from: w.name, to: w.back, kind: 'back', most: triesFor(by.get(w.back)) - 1 }] : []),
      ];
    }),
  };
};
// The most things that generators may be asked to make before Peer stops, one run after an approval.
export const mostMade = ({ nodes }) => nodes.filter((n) => n.does === 'make').reduce((all, n) => all + (n.count ?? 1) * (n.tries ?? 1), 0);

// --- the graph of a task ----------------------------------------------------------------------------
// `most`: how many times a task may take this move. `outside`: only what others deliver, or a person, can cause it.
// `media`: the plan may ask for pictures, sounds or documents, which are made before the next step (docs/settings/project.md#media), and
// so may each step that makes something: it then goes on with them, so nothing is jumped over. A task of media alone has a step of
// its own for them.
const DOES = { ready: 'start', merge: 'assemble', pr: 'assemble', open: 'approve' };
export const graphOf = (flow, { media = false, shape } = {}) => {
  const order = [...sequence(flow), 'open']; const last = flow.find((s) => kindOf(s) === 'spec') ?? flow.findLast((s) => kindOf(s) === 'plan'); const ours = returnsOf(shape); const maybe = media && last && !ofKind(flow, 'assets'); if (maybe) order.splice(order.indexOf(last.step) + 1, 0, 'assets');
  const code = ofKind(flow, 'code'); const writer = writerOf(flow); const plan = ofKind(flow, 'plan'); const at = (n) => flow.find((s) => s.step === n);
  const nodes = order.map((name) => { const s = at(name); const kind = s ? kindOf(s) : name; const does = DOES[kind] ?? (kind === 'spec' || JUDGES.includes(kind) ? 'judge' : 'make'); return { name, kind, does, by: s || name === 'assets' ? 'model' : name === 'open' ? 'you' : 'peer', ...(s?.agent && { agent: s.agent }), ...(s && kind !== 'assets' && { tries: triesOf(s) }), ...(s?.asked && { asked: s.asked }), ...(name === 'merge' && shape?.limits?.merge && { tries: shape.limits.merge, asked: shape.why?.merge }), ...(s?.join && { join: s.join }), ...(['merge', 'assets'].includes(name) && { checked: true }), ...((s?.when || (maybe && name === 'assets')) && { sometimes: true }) }; });
  const skippable = (n) => (maybe && n === 'assets') || Boolean(at(n)?.when) && JUDGES.includes(kindOf(at(n)));
  const forward = order.flatMap((from, i) => { const to = []; for (let j = i + 1; j < order.length; j += 1) { to.push({ from, to: order[j], kind: j === i + 1 ? 'next' : 'skip' }); if (!skippable(order[j])) break; } return to; });
  const back = (from, to, most, more) => ({ from, to, kind: 'back', most, ...more });
  const judges = flow.filter((s) => JUDGES.includes(kindOf(s))); const readers = judges.filter((s) => ['review', 'security'].includes(kindOf(s)));
  const makers = flow.filter((s) => MAKERS.includes(kindOf(s))); const sources = [...makers, ...judges].map((s) => s.step); const askers = maybe ? makers.filter((s) => !s.web) : [];
  return {
    nodes,
    edges: [
      ...forward,
      ...flow.filter((s) => ['plan', 'test', ...MAKERS].includes(kindOf(s))).map((s) => ({ from: s.step, to: s.step, kind: 'try', most: triesOf(s) - 1 })),
      ...askers.flatMap((s) => [{ from: s.step, to: 'assets', kind: 'ask', most: LIMITS.ask }, { from: 'assets', to: s.step, kind: 'made' }]),
      ...flow.filter((s) => kindOf(s) === 'spec').map((s) => back(s.step, plan.step, triesOf(s) - 1)),
      // Without a writer, a refusal stops the task: nobody here may change what a person approved.
      ...(writer ? [...judges.map((s) => back(s.step, writerOf(flow, s.step).step, triesOf(s) - 1)), back('merge', writer.step, ours.merge), back('open', writer.step, ours.elsewhere + ours.specialist)] : []),
      ...judges.filter((s) => kindOf(s) === 'hidden').map((s) => back('merge', s.step, ours.merge)),
      ...makers.filter((m) => (m.restarts ?? 0) > 0).flatMap((m) => [m, ...judges.filter((s) => writerOf(flow, s.step) === m)].map((s) => ({ from: s.step, to: m.step, kind: 'restart', most: m.restarts }))),
      ...(makers.length > 0 && (plan?.restarts ?? 0) > 0 ? sources.map((from) => ({ from, to: plan.step, kind: 'replan', most: plan.restarts })) : []),
      // Others moved the same lines or the same zones: the text that was judged is no longer the one to deliver.
      ...['pr', 'open'].map((from) => ({ from, to: 'merge', kind: 'again', most: ours.moves, outside: true })),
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
  // A step waits for all that leads to it, so only a move that skips can leave one out.
  const next = edges.filter((e) => e.kind === 'next'); const at = new Map(nodes.map((n) => [n.name, n]));
  const jumped = new Set(edges.filter((e) => e.kind === 'skip').flatMap((e) => { const ahead = reach(next, e.from); return names.filter((n) => n !== e.from && n !== e.to && ahead.has(n) && reach(next, n).has(e.to)); }));
  const watched = (n) => n.checked || [...reach(next, n.name)].map((x) => at.get(x)).some((x) => x && x.name !== n.name && (x.does === 'judge' || x.checked));
  return [
    ...edges.filter((e) => !names.includes(e.from) || !names.includes(e.to)).map((e) => `"${e.from}" to "${e.to}" leads nowhere`),
    ...names.filter((n) => !all.has(n)).map((n) => `nothing leads to "${n}"`),
    ...names.filter((n) => !reach(edges, n).has(last)).map((n) => `"${n}" never reaches the end`),
    ...free.filter((e) => reach(free, e.to).has(e.from)).map((e) => `the loop through "${e.from}" and "${e.to}" may never end`),
    ...edges.filter((e) => e.kind === 'made' && !edges.some((a) => a.kind === 'ask' && a.from === e.to && a.to === e.from)).map((e) => `"${e.from}" goes on to "${e.to}", which asked for nothing`),
    ...nodes.filter((n) => !n.sometimes && jumped.has(n.name)).map((n) => `the end can be reached around "${n.name}"`),
    ...nodes.filter((n) => n.does === 'make' && !watched(n)).map((n) => `nothing judges what "${n.name}" makes`),
    ...(at.get(last)?.does === 'approve' && at.get(last).by === 'you' ? [] : [`nobody approves the end: "${last}" is not yours`]),
  ];
};
// The most times the model may be asked for code, or for what its steps make, whatever happens. What others deliver, and what a person sends back, come on top.
export const ceilingOf = (flow, { shape, media = false } = {}) => {
  const ours = returnsOf(shape);
  const makers = flow.filter((s) => MAKERS.includes(kindOf(s))); const plan = ofKind(flow, 'plan'); if (makers.length === 0) return null;
  const starts = (1 + Math.max(...makers.map((s) => s.restarts ?? 0))) * (1 + (plan?.restarts ?? 0));
  const returns = flow.filter((s) => JUDGES.includes(kindOf(s))).reduce((n, s) => n + triesOf(s) - 1, 0);
  const visits = starts * (1 + returns) + ours.merge + ours.elsewhere + ours.specialist;
  return { starts, returns, visits, attempts: visits * makers.reduce((n, s) => n + triesOf(s) + (media && plan && !s.web ? LIMITS.ask : 0), 0) };
};

// --- the way a task went ----------------------------------------------------------------------------
// The name of a move that was made, or null when the graph has none: the tests refuse that.
export const moveOf = (flow, from, to, { restarted = false, replanned = false, asked = false } = {}) => {
  const { edges } = graphOf(flow, { media: [from, to].includes('assets') }); const found = edges.filter((e) => e.from === from && e.to === to && e.kind !== 'try');
  const wanted = replanned ? ['replan'] : restarted ? ['restart'] : asked ? ['ask', 'made'] : ['next', 'skip', 'back', 'again'];
  return wanted.find((k) => found.some((e) => e.kind === k)) ?? null;
};
// A person may send a task back to where something is written, never forward: no judge is skipped.
export const returnsFor = (flow, stage) => {
  const order = [...sequence(flow), 'open']; const now = order.indexOf(stage);
  return flow.filter((s) => ['plan', 'test', ...MAKERS].includes(kindOf(s)) && order.indexOf(s.step) <= now).map((s) => s.step);
};
// Read from the journal: how many times each step was played, for how long, and each move with its count. A step that was
// played again is what loops cost.
export const walkOf = (entries) => {
  const steps = {}; const moves = []; let again = 0; let total = 0; let due = null;
  const move = (from, to, by) => { const m = moves.find((x) => x.from === from && x.to === to && x.by === by); if (m) m.times += 1; else moves.push({ from, to, by, times: 1 }); };
  const unmove = ({ from, to, by }) => { const i = moves.findIndex((x) => x.from === from && x.to === to && x.by === by); if (i < 0) return; moves[i].times -= 1; if (moves[i].times === 0) moves.splice(i, 1); };
  for (const { type, facts: f = {} } of entries) {
    // What held it was seen again (src/again.mjs): time spent, then a move by another way.
    if (type === 'again') { total += f.seconds ?? 0; again += f.seconds ?? 0; if (!f.to) continue; }
    // A person moved it: with a word to the task, or by writing its issue again.
    const person = { 'sent-back': 'person', amended: 'amend', again: 'round' }[type];
    if (person) { move(f.from, f.to, person); due = null; continue; }
    // Where the flow was going is not where it went: the mind of the work chose another way.
    if (type === 'decided') {
      total += f.seconds ?? 0; if (!f.to || f.to === due?.to) continue; if (due?.to) unmove(due);
      due = { from: f.after, to: f.to, by: steps[f.to] ? 'mind' : 'turn' }; move(due.from, due.to, due.by); continue;
    }
    // Its specialist read the pull request: the task stands at "open", and goes back from there when it refuses.
    if (type === 'specialist') { const s = steps.open ??= { times: 0, seconds: 0, refused: 0 }; if (s.times > 0) again += f.seconds ?? 0; total += f.seconds ?? 0; s.times += 1; s.seconds += f.seconds ?? 0; if (!f.accepted) s.refused += 1; if (f.to) move('open', f.to, 'back'); continue; }
    if (!['step-done', 'step-stopped'].includes(type) || !f.step) continue;
    const s = steps[f.step] ??= { times: 0, seconds: 0, refused: 0 }; const seconds = f.seconds ?? 0;
    if (s.times > 0) again += seconds;
    total += seconds; s.times += 1; s.seconds += seconds; if (f.refused) s.refused += 1;
    due = null; if (type === 'step-stopped' || !f.to) continue;
    due = { from: f.step, to: f.to, by: f.by ?? 'next' }; move(due.from, due.to, due.by);
  }
  return { steps, moves, seconds: total, again, returns: moves.filter((m) => !['next', 'skip', 'turn', 'ask', 'made'].includes(m.by)).reduce((n, m) => n + m.times, 0) };
};

// The same way, one leg after the other, for somebody who reads it: [{ from, to, by, who, act, foreseen, why }].
//   who        'mind': a model chose it; 'person'; 'judge': its reader of the pull request; 'flow': it went on by itself
//   act        what a mind did that is not a move: 'ask' or 'stop', and then `to` is null
//   foreseen   where the flow was going, when it is not where it went
const TOLD = { 'sent-back': 'person', amended: 'amend', again: 'round' };
export const trailOf = (entries) => {
  const legs = []; let due = null; const leg = (more) => { const l = { from: null, to: null, by: 'next', who: 'flow', act: null, foreseen: null, why: null, ...more }; legs.push(l); return l; };
  for (const { type, facts: f = {} } of entries) {
    if (type === 'step-done' && f.step) due = f.to ? leg({ from: f.step, to: f.to, by: f.by ?? 'next' }) : null;
    if (['step-stopped', 'specialist', ...Object.keys(TOLD)].includes(type)) due = null;
    if (TOLD[type] && f.to) leg({ from: f.from, to: f.to, by: TOLD[type], who: type === 'again' ? 'flow' : 'person' });
    if (type === 'specialist' && f.to) leg({ from: 'open', to: f.to, by: 'back', who: 'judge' });
    if (type === 'decided') {
      const going = due?.from === f.after ? due : null; const before = going && (going.foreseen ?? going.to); const rests = ['ask', 'stop'].includes(f.act) && !f.reflex; if (!rests && !f.to && !before) continue;
      // It asked first, and decides once it has its answer: that is another leg, from the same place.
      const l = going && !going.act ? going : leg({ from: f.after }); const to = rests ? null : f.to ?? before;
      Object.assign(l, { to, who: f.reflex ? 'flow' : 'mind', act: rests ? f.act : null, why: f.reflex ?? f.why ?? null, foreseen: before && before !== to ? before : null, by: rests || f.reflex || before === to ? going?.by ?? 'next' : f.act === 'back' ? 'mind' : 'turn' }); due = f.act === 'ask' ? l : null;
    }
  }
  return legs;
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
// Who chose what came after each step: a mind, and how often another way than the flow would have; or the flow, when nobody did.
export const whoChose = (entries) => entries.filter((e) => e.type === 'decided').reduce((n, { facts: f }) => ({ mind: n.mind + (f.reflex ? 0 : 1), other: n.other + (!f.reflex && f.act !== 'next' ? 1 : 0), flow: n.flow + (f.reflex ? 1 : 0) }), { mind: 0, other: 0, flow: 0 });
const MOVES = { next: 'goes on to', skip: 'goes on to', back: 'sent back to', restart: 'started again from', replan: 'planned again from', again: 'judged again from', ask: 'asks for files, at', made: 'the files are there, back to', person: 'sent back by you to', mind: 'sent back by its mind to', turn: 'its mind chose what comes next,', amend: 'the issue was rewritten, back to', round: 'by another way, back to' };
export const moveWords = ({ by, to }) => by === 'try' ? 'made again' : `${MOVES[by] ?? 'went to'} "${to}"`;
export const flowText = (flow, more) => {
  const { nodes, edges } = graphOf(flow, more); const { starts, visits, attempts } = ceilingOf(flow, more) ?? {}; const plan = ofKind(flow, 'plan'); const code = ofKind(flow, 'code'); const joins = [...new Set(flow.map((s) => s.join).filter(Boolean))];
  return [
    `sequence   ${nodes.map((n) => `${n.name}${n.sometimes ? '?' : ''}`).join(' → ')}`,
    ...(nodes.some((n) => n.sometimes) ? ['           ? only when a changed file, or the plan, asks for it'] : []),
    ...(plan && code ? [`media only ${sequence(partFor(flow, 'media')).join(' → ')} → open, when files are all that is asked for; a refusal goes back to "${plan.step}"`] : []),
    ...joins.map((j) => `together   ${flow.filter((s) => s.join === j).map((s) => s.step).join(' + ')}: one version read, one list of corrections`),
    'loops', ...edges.filter((e) => e.kind === 'try').map((e) => `  ${e.from}: ${e.most + 1} tries at most`),
    ...edges.filter((e) => e.kind === 'back').map((e) => `  ${e.from} → ${e.to}: ${e.most} time(s) at most`),
    ...edges.filter((e) => e.kind === 'ask').map((e) => `  ${e.from} → ${e.to} → ${e.from}, for files that it needs: ${e.most} time(s) at most, each time it is played`),
    ...['restart', 'replan'].flatMap((k) => edges.filter((e) => e.kind === k).slice(0, 1).map((e) => `  ${k === 'restart' ? 'all tries failed → code again from its tests' : 'all starts failed → a new plan'}: ${e.most} time(s) at most`)),
    ...(attempts ? [`ceiling    ${attempts} attempts at ${code ? 'the code' : 'what it makes'}, in ${visits} visits and ${starts} start(s); far fewer in practice`] : []),
  ].join('\n');
};
// Any other work, one line for each step: what it waits for, how many things it makes, how often each may be made again.
export const workText = ({ nodes, edges }, { steps = {} } = {}) => {
  const from = (n, kind) => edges.filter((e) => e.to === n && e.kind === kind).map((e) => e.from); const says = { start: () => 'you approve it before anything is made', assemble: () => 'Peer puts it together and measures it', approve: () => 'yours to approve' };
  const does = (n) => (says[n.does]?.() ?? (n.does === 'make' ? `${n.count} to make, ${n.tries} tries each at most` : `a model checks each one, and sends it back to "${edges.find((e) => e.from === n.name && e.kind === 'back').to}"`));
  const went = (n) => { const s = steps[n.name]; return !s ? '' : [n.count && `${s.ready} of ${n.count} ready`, n.does !== 'assemble' && `${s.times} ${n.does === 'judge' ? 'read' : 'made'}`, s.refused > 0 && `${s.refused} refused`].filter(Boolean).join(', '); };
  return [...nodes.map((n) => `${n.done ? '✓' : ' '} ${n.name.padEnd(10)}${from(n.name, 'next').length > 0 ? `after ${from(n.name, 'next').join(' + ')}: ` : ''}${does(n)}${went(n) && ` · ${went(n)}`}`),
    `  at most   ${mostMade({ nodes })} things made, then Peer stops and shows the last one of what failed`].join('\n');
};
