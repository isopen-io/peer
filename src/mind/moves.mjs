// THE MOVES: the one place that turns a decision into what is written of a task. Pure functions, no input or output.
//
//   moved(task, flow, decision, now) → { write, empties?, rests?, asks?, stops? } or { refused, law }
//        `task`, `flow`, `now`: as `placeOf` of src/mind/laws.mjs takes them, and `task.stage` is what the flow foresees. `decision`: what
//        `decide` gave, { act, args, spent }. The laws are asked again here: no move is made without them, whoever calls
//        write     the part of the task to write over it: stage, route, feedback, mind… What is not named stays. A value that is undefined
//                  is taken away
//        empties   'plan' or 'tests': the tree goes back to the base first, `tests` with the files that the plan asked for. Write this over what emptying gives
//                  (`emptied` of src/pipeline.mjs sets the counts to zero, and no decision does)
//        rests     `next` of a step that has used all its tries: the work ends as it does without a mind
//        asks      { question, options }: it waits for the person, who finds the work where the flow was going
//        stops     why it cannot be done
//   reflex(task, flow, now, spent) → { write } : the step that the flow foresees, when no mind has answered. It is not counted as a decision
//
// `write.given`, { to, step, part, zones }: that step is made by this neighbour, and comes back as the work of a hand (roadmap/34).

import { MAKERS } from '../rules.mjs';
import { counted, ledgerOf, reflexed } from './ledger.mjs';
import { judged, placeOf } from './laws.mjs';
import { lessonOf } from '../ways.mjs';

const LONG = 16_000;
const joined = (...parts) => parts.filter(Boolean).join('\n\n').slice(0, LONG);
const fromMind = (words) => `# From the mind that leads this work\n${words}`;
// What a step must still hear goes with it, once.
const withOwed = (mind, step) => { const { [step]: words, ...owed } = mind.owed; return { words, mind: { ...mind, owed } }; };
const onward = (place, mind) => {
  const due = withOwed(mind, place.to); if (place.spent || !due.words) return { write: { mind }, ...(place.spent && { rests: true }) };
  return { write: { stage: place.to, feedback: joined(place.feedback, due.words), told: true, mind: due.mind } };
};
export const reflex = (task, flow, now, spent) => { const place = placeOf(task, flow, now); return onward(place, reflexed(task.mind, spent)); };

// What was said of a version does not hold for the next one. Every count stays as it was.
const AGAIN = { entered: undefined, wants: undefined, pending: undefined, accepted: {}, passed: undefined, readied: undefined, elsewhere: undefined, merging: undefined, specialist: undefined, seen: undefined, screen: [], hard: undefined, given: undefined };
const COUNTS = ['rounds', 'refusals', 'hiddenRounds', 'acceptances', 'mergeRounds', 'elsewhereRounds', 'moves', 'restarts', 'replans', 'disputes'];
const countsOf = (task) => Object.fromEntries(COUNTS.filter((c) => task[c] !== undefined).map((c) => [c, task[c]]));

const back = (place, { to, say }, mind) => {
  const { task, kindAt, whole, played, refused, order } = place; const kind = kindAt(to); const found = joined(...(task.pending ?? []).map((p) => p.feedback), place.feedback); const due = withOwed(mind, to);
  // Who made what was refused hears it too, when its turn comes after this step.
  const of = refused.map((r) => r.of).find((s) => s !== to && order.indexOf(s) > order.indexOf(to)); const owing = of && found && MAKERS.includes(kindAt(of)) ? { ...due.mind, owed: { ...due.mind.owed, [of]: found } } : due.mind;
  const said = joined(fromMind(say), found && `# What the last step found\n${found}`, due.words);
  if (MAKERS.includes(kind)) return { write: { ...AGAIN, stage: to, feedback: said, told: true, mind: owing } };
  // Files alone are made again from their plan, which is told why.
  if (task.work) return { write: { ...AGAIN, stage: to, reread: undefined, feedback: said, mind: owing } };
  const lesson = joined(said, lessonOf(task.ways)); const built = whole.some((s) => ['test', ...MAKERS].includes(kindAt(s.step)) && played(s.step));
  // Nothing was made from this plan yet: it is there to be corrected, with what its reader found.
  if (kind === 'plan' && !built) return { write: { ...AGAIN, stage: to, feedback: '', lesson, mind: owing } };
  return { empties: kind === 'plan' ? 'plan' : 'tests', write: { ...AGAIN, ...countsOf(task), stage: to, feedback: '', told: undefined, lesson, ...(kind === 'plan' ? { reread: undefined, work: undefined, assets: undefined } : {}), mind: { ...owing, owed: kind === 'plan' ? {} : owing.owed } } };
};
const steps = (place, { route, first, wrote }, mind) => {
  const { task, to, kindAt, refused, spent, own } = place; const write = { route, mind: { ...mind, wrote } };
  // The reader of the plan, or the files that it asked for, come before any of these steps.
  if (['spec', 'assets'].includes(kindAt(to)) && own.length === place.open.length) return { write };
  const found = joined(...(task.pending ?? []).map((p) => p.feedback), place.feedback); const due = withOwed(write.mind, first); const maker = (n) => MAKERS.includes(kindAt(n)) || route.steps.some((s) => s.step === n && s.does === 'make');
  // Whoever has to correct something hears what was found, at once or when its turn comes.
  const of = refused[0]?.of ?? (maker(to) && (spent || found) ? to : undefined); const owing = of && of !== first && found ? { ...due.mind, owed: { ...due.mind.owed, [of]: joined(found, due.mind.owed[of]) } } : due.mind;
  return { write: { route, stage: first, feedback: maker(first) ? joined(of && found, due.words) : '', told: undefined, pending: undefined, wants: undefined, entered: undefined, mind: owing } };
};
export const moved = (task, flow, { act, args, spent }, now = {}) => {
  const place = placeOf(task, flow, now); const verdict = judged({ name: act, args }, { place, who: place.who }); if (!verdict.allowed) return { refused: verdict.refused, ...(verdict.law && { law: verdict.law }) };
  const mind = counted(task.mind, { act, args: verdict.act.args, spent }); const { args: v } = verdict.act;
  return {
    next: () => onward(place, mind), back: () => back(place, v, mind), steps: () => steps(place, verdict.route, mind),
    give: () => ({ write: { given: { to: v.to, step: place.to, part: v.part, zones: v.zones }, mind } }),
    ask: () => ({ write: { mind }, asks: { question: v.question, options: v.options ?? [] } }), stop: () => ({ write: { mind }, stops: v.why }),
  }[act]?.() ?? { refused: `"${act}" moves nothing` };
};
