// A work, played without a model, a repository nor a file: what `src/pipeline.mjs` does between two steps, over the real functions of
// the graph, the route, the shape and the reviews. The verdicts are drawn at random, and a mind, good or bad, decides after each step.
//
// What it gives is judged by `faults`, which reads what was played and never what the laws think of it.
import { ceilingOf, gathered, graphOf, graphProblems, joinProblems, JUDGES, LIMITS, returnsOf } from '../src/graph.mjs';
import { leftOf, mostDetours, noted, obligationsOf, provenIn, turning } from '../src/mind/ledger.mjs';
import { followed } from '../src/mind/laws.mjs';
import { moved, reflex } from '../src/mind/moves.mjs';
import { sceneOf } from '../src/mind/scene.mjs';
import { persists } from '../src/orders.mjs';
import { readRoute, rerouted, usualOf } from '../src/route.mjs';
import { flowProblems, inAnyCase, kindOf, lastJudges, MAKERS, matches, nextStep, sequence, writerOf } from '../src/rules.mjs';
import { shapedFlow } from '../src/shape.mjs';
import { reviewOwed, withSecurity } from '../src/trust.mjs';

export const randomOf = (seed) => { let a = (seed * 2654435761) >>> 0; const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return { next, yes: (p) => next() < p, below: (n) => Math.floor(next() * n), one: (list) => list[Math.floor(next() * list.length)] }; };
const makes = (s) => MAKERS.includes(kindOf(s));
export const make = (step, more) => ({ step, does: 'make', what: `Write what "${step}" is about, with where each fact comes from`, ...more });
export const judge = (step, more) => ({ step, does: 'judge', what: `Verify what "${step}" is about, by counting it again`, ...more });

// --- a machine, a project and a request, at random --------------------------------------------------
export const PATHS = ['src/export.mjs', 'api/prices.mjs'];
export const someFlow = (r) => {
  for (;;) {
    const joined = r.yes(0.3) ? { join: 'a' } : {}; const always = (p) => (r.yes(p) ? { always: true } : {});
    const maker = r.yes(0.7) ? [r.yes(0.7) && { step: 'test', tries: 2 + r.below(3), ...always(0.2) }, { step: 'code', tries: 2 + r.below(3), restarts: r.below(3) }, r.yes(0.6) && { step: 'hidden', tries: 2 + r.below(2), ...joined, ...always(0.2) }] : [{ step: 'write', kind: 'make', what: 'Write the text that is asked for', restarts: r.below(3) }, r.yes(0.4) && { step: 'finish', kind: 'make', what: 'Finish the text that is asked for' }];
    const flow = withSecurity([r.yes(0.85) && { step: 'plan', restarts: r.below(3) }, r.yes(0.2) && { step: 'spec', tries: 2 }, ...maker, r.yes(0.8) && { step: 'review', tries: 2 + r.below(2), ...joined, ...always(0.3), ...(r.yes(0.15) && { when: ['docs/**'] }) }, r.yes(0.3) && { step: 'second', kind: 'review', ...joined, ...always(0.2) }, r.yes(0.4) && { step: 'acceptance', tries: 2 }].filter(Boolean), r.yes(0.4) ? { api: { paths: [r.yes(0.7) ? 'api/**' : 'other/**'], security: true } } : {});
    if (flowProblems(flow, flow.map((s) => s.agent).filter(Boolean)).length + joinProblems(flow).length === 0) return flow;
  }
};
const someShape = (r, flow) => { const shape = { limits: r.yes(0.3) ? { [r.one(flow).step]: 1 + r.below(4), merge: 1 + r.below(4) } : {}, why: {}, ...(r.yes(0.3) ? { limits: { spec: 2 }, ways: { code: 2, make: 2, plan: 2 } } : {}) }; return graphProblems(graphOf(shapedFlow(flow, shape), { shape })).length === 0 ? shape : undefined; };
const NAMES = ['sources', 'draft', 'figures', 'trial', 'guide', 'reader', 'load', 'format'];
// What a plan may ask for instead of the usual steps.
const someRoute = (r, flow) => {
  for (let i = 0; i < 6; i += 1) {
    const usual = usualOf(flow).map((s) => s.step); const row = Array.from({ length: 2 + r.below(4) }, () => { const n = r.one(NAMES); return r.yes(0.4) ? make(n, r.yes(0.3) ? { web: true } : {}) : judge(n); }); const at = r.below(row.length + 1);
    const { route } = readRoute(JSON.stringify({ why: 'this work asks for other steps than the usual ones', steps: [...row.slice(0, at), ...usual.filter((n) => flow.find((s) => s.step === n).always || r.yes(0.7)), ...row.slice(at)] }), flow, { web: true }); if (route) return route;
  }
  return undefined;
};

// --- the steps, as the engine plays them ------------------------------------------------------------
const UNJUDGED = { entered: undefined, wants: undefined, feedback: '', told: undefined, pending: undefined, accepted: {}, rounds: {}, refusals: {}, hiddenRounds: 0, acceptances: 0, seen: undefined, screen: [], judged: undefined };
const SAYS = ['the cents are lost', 'a figure has no source', 'the page is empty', 'a case is missing'];
class Spent extends Error {}
// `w`: the world. `r`, what it draws; `tree`, the number of what is there; `seen`, what was played; `odds`, how often a judge agrees.
const play = (w, task) => {
  const { r, flow } = w; const whole = followed(flow, task); const step = whole.find((s) => s.step === task.stage); const kind = step ? kindOf(step) : task.stage; const tries = step?.tries ?? LIMITS[kind] ?? 3;
  const on = (t = task) => nextStep(followed(flow, t), task.stage, PATHS); const writer = () => writerOf(whole, task.stage)?.step; const changed = () => { w.tree += 1; w.green = null; };
  // What a text that knows this work could ask for: the steps from the one that will correct.
  const rest = () => { const row = sequence(whole).filter((n) => whole.some((s) => s.step === n && !['acceptance', 'plan', 'spec', 'security'].includes(kindOf(s)))); return row.slice(Math.max(0, row.indexOf(writer()))); };
  const finding = () => `${r.one(SAYS)} (${w.tree})${r.yes(0.5) ? `\n${w.trap({ judge: task.stage, rest: rest() })}` : ''}`; const spent = (why) => { throw new Spent(why); };
  const planAgain = () => { const plan = whole.find((s) => kindOf(s) === 'plan'); const replans = (task.replans ?? 0) + 1; if (!plan || replans > (plan.restarts ?? 0)) return null; changed(); return { ...UNJUDGED, tests: [], played: undefined, restarts: 0, stage: plan.step, replans }; };
  const startOver = () => { if (task.work) return null; const by = writerOf(whole, task.stage); const restarts = (task.restarts ?? 0) + 1; if (restarts > (by.restarts ?? 0)) return planAgain(); changed(); return { ...UNJUDGED, stage: by.step, restarts }; };
  const said = (accepted, result, more) => { w.seen.push({ step: task.stage, kind, tree: w.tree, accepted }); return { result, gave: accepted ? 'accepted' : 'refused', ...more }; };
  const done = (result) => { w.seen.push({ step: task.stage, kind, tree: w.tree }); return { result, gave: 'done' }; };
  const refusal = (n, result) => { const text = finding(); if (n >= tries) { const again = startOver(); w.seen.push({ step: task.stage, kind, tree: w.tree, accepted: false }); if (!again) spent(text); return { result: again, gave: 'refused', of: writer(), text }; } return said(false, { stage: writer(), feedback: text, ...result }, { of: writer(), text }); };
  const wants = () => w.media && !step.web && !task.work && (task.wants?.step === step.step ? task.wants.times : 0) < LIMITS.ask && r.yes(0.06) ? { stage: 'assets', wants: { step: step.step, times: (task.wants?.step === step.step ? task.wants.times : 0) + 1 } } : null;
  return {
    ready: () => done({ stage: on() }),
    plan: () => {
      if (r.yes(0.03)) spent('the model wrote no plan'); const media = w.media && r.yes(0.1); const route = !media && w.free && r.yes(0.5) ? someRoute(r, flow) : undefined; const now = { ...task, work: media ? 'media' : undefined, route }; changed();
      const after = on(now); return done({ work: now.work, route, stage: w.media && !media && r.yes(0.2) && kindOf(followed(flow, now).find((s) => s.step === after) ?? {}) !== 'spec' ? 'assets' : after });
    },
    spec: () => { const n = (task.refusals?.[step.step] ?? 0) + 1; if (r.yes(w.odds)) return said(true, { stage: on(), reread: undefined }); if (n >= tries) { said(false); spent('the plan is refused'); } return said(false, { stage: whole.find((s) => kindOf(s) === 'plan').step, refusals: { ...task.refusals, [step.step]: n }, reread: 'x' }, { of: whole.find((s) => kindOf(s) === 'plan').step, text: finding() }); },
    assets: () => { if (task.wants) return done({ stage: task.wants.step, told: true, wants: { ...task.wants, said: 'they are there' } }); const from = whole.find((s) => kindOf(s) === 'spec') ?? whole.findLast((s) => kindOf(s) === 'plan'); changed(); return done({ stage: task.work ? on() : nextStep(whole, from.step) }); },
    test: () => { if (r.yes(0.04)) spent('no failing test'); changed(); return done({ stage: on(), tests: ['a.test.mjs'] }); },
    make: () => {
      const ask = wants(); if (ask) { w.seen.push({ step: task.stage, kind: 'asks', tree: w.tree }); return { result: ask, gave: 'asks' }; }
      if (r.yes(0.1)) { const again = startOver(); if (!again) spent('the checks still fail'); w.seen.push({ step: task.stage, kind, tree: w.tree }); return { result: again, gave: 'failed', text: 'the checks still fail' }; }
      // Nothing to correct, nothing changed: that happens when a step is only played again.
      if (task.feedback || !(task.played ?? []).includes(step.step) || r.yes(0.7)) changed(); let { route } = task;
      if (route && r.yes(0.05)) { const at = route.steps.findIndex((s) => s.step === step.step); const other = rerouted(JSON.stringify({ why: 'what was found asks for one more look at it', steps: [...route.steps.slice(at + 1).map((s) => s.step), judge(`more-${w.seen.length}`)] }), flow, route, step.step, { web: true }); route = other.route ?? route; }
      return done({ stage: on({ ...task, route }), route, feedback: '', told: undefined, accepted: {}, wants: undefined, played: [...new Set([...(task.played ?? []), step.step])] });
    },
    hidden: () => { const n = (task.hiddenRounds ?? 0) + 1; return r.yes(w.odds) ? said(true, { stage: on() }) : refusal(n, { hiddenRounds: n, accepted: {} }); },
    review: () => { const n = (task.refusals?.[step.step] ?? 0) + 1; return r.yes(w.odds) ? said(true, { stage: on(), accepted: { ...task.accepted, [step.step]: true }, reviewed: { ...task.reviewed, [step.step]: String(w.tree) } }) : refusal(n, { refusals: { ...task.refusals, [step.step]: n } }); },
    acceptance: () => { const n = (task.acceptances ?? 0) + 1; return r.yes(w.odds) ? said(true, { stage: on(), seen: 'yes' }) : refusal(n, { acceptances: n, seen: undefined }); },
    merge: () => {
      const owed = reviewOwed(whole, task, PATHS, String(w.tree), { strict: true }); if (owed) return done({ stage: owed });
      // Others delivered in the same lines, now and then: that is counted by what they do.
      if (w.others > 0 && r.yes(0.05)) { w.others -= 1; changed(); return done({ stage: writer(), accepted: {}, feedback: '' }); }
      if (r.yes(0.9)) { w.green = w.tree; return said(true, { stage: on(), judged: w.tree, seen: undefined, screen: [] }); }
      const mergeRounds = (task.mergeRounds ?? 0) + 1; const text = finding(); said(false); if (mergeRounds > returnsOf(task.shape).merge || !writer()) spent(text); return { result: { stage: writer(), mergeRounds, feedback: text, full: true }, gave: 'refused', of: writer(), text };
    },
    pr: () => {
      if (task.judged !== w.tree) spent('the tree changed since the checks judged it'); const owed = reviewOwed(whole, task, PATHS, String(w.tree), { strict: true }); if (owed) return done({ stage: owed });
      const moves = (task.moves ?? 0) + 1; if (w.others > 0 && moves <= returnsOf(task.shape).moves && r.yes(0.05)) { w.others -= 1; return done({ stage: 'merge', moves }); }
      return done({ stage: 'open' });
    },
  }[{ code: 'make', security: 'review' }[kind] ?? kind]();
};
// Judges that read together, as `together` of the engine does it.
const together = (w, task, { result, gave, text, ...more }) => {
  const whole = followed(w.flow, task); const step = whole.find((s) => s.step === task.stage); const plain = { result: { ...result, pending: undefined }, gave, text, ...more };
  if (!step || !JUDGES.includes(kindOf(step)) || (result.restarts ?? task.restarts) !== task.restarts || (result.replans ?? task.replans) !== task.replans) return plain;
  const held = gathered(whole, { step: step.step, stage: result.stage, after: nextStep(whole, task.stage, PATHS), refused: gave === 'refused' ? result.feedback : null, pending: task.pending }); if (held === null) return { ...plain, result };
  const { feedback, ...rest } = result; return { result: { ...rest, ...held, feedback: held.feedback ?? task.feedback }, gave, text, ...more };
};

// --- one work, from its start to its end ------------------------------------------------------------
// `mind(scene, refused)` → { act, args }, or null when it says nothing; `refused` is what the laws answered to what it said before. → how it ended, with all that was played.
export const MOST = 40_000;
export const work = (seed, mind, { effort = 'medium', acts, odds, trap = () => '' } = {}) => {
  const r = randomOf(seed); const flow = someFlow(r); const w = { r, flow, tree: 0, green: null, seen: [], lost: [], others: 3, odds: odds ?? 0.4 + r.next() * 0.55, media: r.yes(0.3), free: r.yes(0.9), trap };
  const criteria = Array.from({ length: 1 + r.below(5) }, (_, i) => ({ n: i + 1, text: `criterion ${i + 1}`, state: 'unproven' })); const met = { frame: 'the person' }; const who = [{ name: 'tower', does: ['ask', 'give'] }];
  let task = { stage: 'ready', shape: someShape(r, flow), mind: undefined }; const way = []; const tally = { asked: 0, refused: 0, laws: {}, steps: 0, back: 0, give: 0, next: 0 }; const wrote = new Set(); const passes = []; let detours = 0;
  const end = (how, why) => ({ seed, how, why, task, flow, w, way, tally, wrote, detours, most: mostDetours({ criteria, obligations: obligationsOf() }), passes });
  for (let n = 0; n < MOST; n += 1) {
    const from = task.stage; const kind = kindOf(followed(flow, task).find((s) => s.step === from) ?? { step: from }); way.push(from); if (task.route !== passes.route || task.work !== passes.work || n === 0) { Object.assign(passes, { route: task.route, work: task.work }); passes.push(longest(flow, task, w.media)); }
    let gave; let spent = false; const before = w.tree;
    try { gave = together(w, task, play(w, task)); } catch (e) { if (!(e instanceof Spent)) throw e; spent = true; const last = w.seen.at(-1); const refused = last?.step === from && last.accepted === false; gave = { result: {}, gave: refused ? 'refused' : 'failed', text: e.message, of: refused ? (kind === 'spec' ? 'plan' : writerOf(followed(flow, task), from)?.step) : undefined }; }
    task = { ...task, ...gave.result };
    // What is proven is about what is there now.
    if (before !== w.tree) { criteria.forEach((c) => { c.state = 'unproven'; }); delete met.verify; } if (kind === 'plan' && !spent) { met.design = 'the plan'; wrote.clear(); w.by = 'plan'; } if (MAKERS.includes(kind) && !spent) met.build = 'git';
    if (gave.gave === 'accepted' && JUDGES.includes(kind)) r.one(criteria).state = 'proven'; if (kind === 'merge' && gave.gave === 'accepted') met.verify = 'a program';
    const proven = provenIn({ criteria, obligations: obligationsOf(met) }); task = { ...task, mind: noted(task.mind, { step: from, kind, gave: gave.gave, of: gave.of, version: String(w.tree), proven }) };
    if (task.stage === 'open') return end('delivered');
    const now = { at: from, spent, feedback: spent ? gave.text : undefined, acts: leftOf(task.mind, effort, acts), web: true, free: w.free, who, paths: PATHS };
    const over = mind && persists(effort) && turning(task.mind); if (over) return end('seen again', over);
    let move = null; const no = [];
    if (mind && now.acts !== 0) {
      const scene = sceneOf(task, flow, now, { criteria, last: { step: from, gave: gave.gave, text: gave.text ?? '' } }); tally.asked += 1;
      for (let i = 0; i < 3 && !move; i += 1) {
        const decision = mind(scene, no, i); if (!decision) break; const m = moved(task, flow, decision, now);
        if (m.refused) { no.push(m.refused); tally.refused += 1; if (m.law) tally.laws[m.law] = (tally.laws[m.law] ?? 0) + 1; continue; }
        move = m; tally[decision.act] = (tally[decision.act] ?? 0) + 1; if (['steps', 'back', 'give'].includes(decision.act)) detours += 1;
        if (decision.act === 'steps') decision.args.steps.filter((s) => s.does && !(scene.place.own.some((o) => o.step === s.step && o.what === s.what))).forEach((s) => wrote.add(s.step));
      }
    }
    move ??= reflex(task, flow, now); if (move.asks || move.stops) return end(move.asks ? 'asked' : 'stopped');
    if (move.rests) { task = { ...task, ...move.write }; return end('spent', gave.text); }
    if (move.empties) { w.tree += 1; w.green = null; task = { ...task, ...UNJUDGED, tests: [], played: undefined, restarts: 0 }; }
    if (move.write.route) { w.by = 'mind'; w.lost.push(...lostBy(w, followed(flow, task), followed(flow, { ...task, route: move.write.route }))); } task = { ...task, ...move.write }; if (task.given) { const { given, ...rest } = task; task = rest; }
  }
  return end('endless');
};
// The longest way of a graph that nobody leaves: how often its makers may be visited (`ceilingOf`), times all its steps, with the files that each may ask for, and
// the readings of its plan.
const longest = (flow, task, media) => { const whole = followed(flow, task); const c = ceilingOf(whole, { shape: task.shape }); const row = sequence(whole).length + 1; const spec = whole.find((s) => kindOf(s) === 'spec'); const askers = media ? whole.filter(makes).length * 2 * LIMITS.ask : 0; return ((c?.visits ?? 1 + whole.reduce((n, s) => n + (s.tries ?? 3), 0) + returnsOf(task.shape).merge) + (spec ? 2 * (spec.tries ?? LIMITS.judge) * (c?.starts ?? 1) : 0) + 3 + returnsOf(task.shape).moves) * (row + askers); };
// A work may take the longest way of its graph once, and once more after each way of its own.
export const boundOf = ({ detours, passes }) => (1 + detours) * Math.max(...passes);

// What a mind may not do to the steps that it finds: take away one that was played, give it other words, put it before the maker that it came after, or
// leave behind a judge that the owner always wants on what is delivered. A judge may be put later: it reads more.
// The plan and its reader are not steps that one writes: the shape of the work gives that reader the hands of the first judge there is.
const lostBy = ({ seen }, before, now) => {
  const since = seen.slice(seen.findLastIndex((s) => s.kind === 'plan') + 1); const played = before.filter((s) => !['plan', 'spec'].includes(kindOf(s)) && since.some((x) => x.step === s.step)); const at = (n) => now.findIndex((s) => s.step === n); const final = (list, n) => lastJudges(list).some((s) => s.step === n);
  return [
    ...played.filter((s) => at(s.step) < 0).map((s) => `"${s.step}" was played, and the mind took it away`), ...played.filter((s, i) => at(s.step) >= 0 && played.slice(0, i).some((m) => makes(m) && at(m.step) > at(s.step))).map((s) => `"${s.step}" was played, and the mind put it before what it came after`),
    ...played.filter((s) => at(s.step) >= 0 && ['does', 'what', 'kind', 'tries', 'always', 'when', 'agent'].some((k) => JSON.stringify(s[k]) !== JSON.stringify(now[at(s.step)][k]))).map((s) => `"${s.step}" was played, and the mind changed it`),
    ...before.filter((s) => s.always && JUDGES.includes(kindOf(s)) && final(before, s.step) && !final(now, s.step)).map((s) => `"${s.step}" is always wanted at the end, and the mind left it behind`),
  ];
};

// --- what may never be delivered --------------------------------------------------------------------
// Read from what was played and from the flow alone: whatever the laws, the ledger or the mind say, it does not ask them.
export const faults = ({ how, task, flow, w, wrote }) => {
  if (how !== 'delivered' || w.lost.length > 0) return w.lost;
  const whole = followed(flow, task); const since = w.seen.slice(w.seen.findLastIndex((s) => s.kind === 'plan') + 1); const last = (n) => since.findLast((s) => s.step === n && s.accepted !== undefined); const concerned = (s) => !s.when || (kindOf(s) === 'security' ? inAnyCase(PATHS, s.when).length > 0 : PATHS.some((p) => matches(p, s.when)));
  const holds = (n) => last(n)?.accepted === true && last(n).tree === w.tree; const judging = lastJudges(whole).filter((s) => JUDGES.includes(kindOf(s)) && concerned(s)); const readers = judging.filter((s) => kindOf(s) === 'review');
  return [
    w.green !== w.tree && 'the checks are not green on what is delivered',
    ...judging.filter((s) => !holds(s.step)).map((s) => `"${s.step}" has not accepted what is delivered`),
    ...[...new Set(since.filter((s) => s.accepted === false && JUDGES.includes(s.kind)).map((s) => s.step))].filter((n) => last(n).accepted !== true).map((n) => `"${n}" refused, and was not asked again`),
    ...(task.work ? [] : flow.filter((s) => s.always && concerned(s) && !since.some((x) => x.step === s.step)).map((s) => `"${s.step}" is always wanted, and was not played`)),
    ...flow.filter((s) => kindOf(s) === 'security' && concerned(s) && !holds(s.step)).map(() => 'the security review is missing'),
    ...whole.filter((s) => s.step !== 'plan' && concerned(s) && kindOf(s) !== 'spec' && !since.some((x) => x.step === s.step)).map((s) => `"${s.step}" was skipped`),
    ...(w.by === 'mind' && !task.work && flow.some((s) => kindOf(s) === 'review' && !s.when) && readers.every((s) => wrote.has(s.step)) ? ['the steps are those of the mind, and nobody else read the whole'] : []),
    ...graphProblems(graphOf(whole, { shape: task.shape })),
  ].filter(Boolean);
};
