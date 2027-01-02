// THE LEDGER: what the decisions of one work have cost, what they have proven, and whether the work still moves. Pure functions.
//
// Nobody knows in advance the way that a mind will take, so what ends a work is counted here. Two things bound it. Its decisions, for
// the efforts that give a number. And, whatever the effort, the ways of its own: `steps`, `back` and `give` leave the way that the flow
// foresees, whose end is already proved (src/graph.mjs); each one is paid by something proven, or there are no more of them. Those of the
// mind of a goal are `give`, `take_back` and `cut_again` (src/mind/goal-rules.mjs).
//
// `task.mind` holds it. Every function takes it as it was, or nothing, and gives a new one:
//   acts      decisions taken, each one costs one          reflexes  times in a row that the mind gave no answer that holds
//   calls, in, out   what the model was asked and answered, in calls and tokens
//   detours   ways of its own, in all                      since     those since something was proven for the first time
//   idle      those since something was proven for the first time, or since the work looked like nothing seen before
//   proven    all that was proven once: proving it again is nothing new
//   versions  the last versions of the work that were there to be judged
//   played    the steps played since the last plan         wrote     those of the steps that the mind wrote itself
//   refused   { judge: { of, answered } }: who has refused last, what step made it, and whether something was made since
//   owed      { step: words }: what a step must still be told when its turn comes
//   sent      the last words that the mind sent a step back with
//
// What writes it: `counted` after a decision, `reflexed` when none came, `noted` after each step that was played, `renewed` when a
// person speaks (`{ person: true }`) or when the work begins another round (src/again.mjs).

import { persists } from '../orders.mjs';
import { MAKERS } from '../rules.mjs';

// Decisions of one work. `max` and `sama` have no number: there, only what follows ends it.
export const MOST_ACTS = { low: 30, medium: 80, high: 200 };
export const mostActs = (effort, own) => (persists(effort) ? null : own?.[effort] ?? MOST_ACTS[effort] ?? MOST_ACTS.medium);
// Ways of its own in a row: that change nothing, and that change the work without proving anything more.
export const IDLE = 3; export const DETOURS = 12;
const DETOUR = ['steps', 'back', 'give', 'take_back', 'cut_again'];
const KEPT = { versions: 30, sent: 12 };

export const ledgerOf = (mind) => ({ acts: 0, calls: 0, in: 0, out: 0, reflexes: 0, detours: 0, since: 0, idle: 0, proven: [], versions: [], played: [], wrote: [], refused: {}, owed: {}, sent: [], ...mind });
export const leftOf = (mind, effort, own) => { const most = mostActs(effort, own); return most === null ? null : Math.max(0, most - ledgerOf(mind).acts); };
const spending = (m, spent = {}) => ({ calls: m.calls + (spent.calls ?? 0), in: m.in + (spent.in ?? 0), out: m.out + (spent.out ?? 0) });
// `decision`: what `decide` gave, { act, args, spent }.
export const counted = (mind, { act, args = {}, spent }) => {
  const m = ledgerOf(mind); const way = DETOUR.includes(act) ? 1 : 0;
  return { ...m, ...spending(m, spent), acts: m.acts + 1, reflexes: 0, detours: m.detours + way, since: m.since + way, idle: m.idle + way, sent: act === 'back' ? [...m.sent, { to: args.to, say: args.say }].slice(-KEPT.sent) : m.sent };
};
export const reflexed = (mind, spent) => { const m = ledgerOf(mind); return { ...m, ...spending(m, spent), reflexes: m.reflexes + 1 }; };
// After each step. `gave`: 'done', 'accepted', 'refused', or 'failed' when it has made nothing that holds. `of`: for a refusal, the step
// that corrects it (writerOf of src/rules.mjs). `version`: what a judge would read now, by any mark that changes with it. `proven`: the names of all that
// is proven now (`provenIn`).
export const noted = (mind, { step, kind, gave, of, version, proven = [] }) => {
  const m = ledgerOf(mind); const more = proven.filter((p) => !m.proven.includes(p)); const seen = version === undefined || m.versions.includes(version);
  // A new plan begins again: what was played, refused or still to be told was about the former one.
  const now = kind === 'plan' && gave !== 'failed' ? { ...m, played: [], refused: {}, owed: {}, wrote: [] } : m;
  const made = [...MAKERS, 'test'].includes(kind) && gave === 'done';
  const refused = made ? Object.fromEntries(Object.entries(now.refused).map(([j, r]) => [j, { ...r, answered: true }])) : { ...now.refused };
  if (gave === 'refused') refused[step] = { of: of ?? null, answered: false }; else if (gave === 'accepted') delete refused[step];
  return {
    ...now, refused, played: now.played.includes(step) ? now.played : [...now.played, step],
    versions: seen ? now.versions : [...now.versions, version].slice(-KEPT.versions), proven: [...now.proven, ...more],
    ...(more.length > 0 ? { since: 0, sent: [] } : {}), ...(more.length > 0 || !seen ? { idle: 0 } : {}),
  };
};
// → why its own ways are over for now, or null. What is proven for the first time opens them again.
export const turning = (mind) => {
  const { idle, since } = ledgerOf(mind);
  if (idle >= IDLE) return `${idle} ways of its own in a row changed nothing and proved nothing new`;
  return since >= DETOURS ? `${since} ways of its own in a row changed the work and proved nothing new` : null;
};
export const renewed = (mind, { person = false } = {}) => { const m = ledgerOf(mind); return { ...m, since: 0, idle: 0, sent: [], ...(person ? { acts: 0, reflexes: 0, detours: 0 } : {}) }; };

// --- what a work owes, whatever its way -------------------------------------------------------------
// Industry asks for these, in this order. A program says which are met, never the mind.
export const PHASES = {
  frame: 'criteria that can be checked, accepted by the person',
  design: 'a plan that says what it chose and what it left',
  build: 'the change itself, where the plan said',
  verify: 'each criterion proven by somebody who did not make it, and the checks green on the merged tree',
  release: 'a pull request that says what is proven and what is not',
  operate: 'the base still green after the merge',
};
// `met`: { phase: who says so }, from programs, judges and git. What nobody says is not met.
export const obligationsOf = (met = {}) => Object.entries(PHASES).map(([phase, text]) => ({ phase, text, met: Boolean(met[phase]), ...(met[phase] && { by: String(met[phase]) }) }));
// The names of what is proven in a scene: its criteria by their number, its phases by their name. Nothing that the mind can add to.
export const provenIn = ({ criteria = [], obligations = [] }) => [...criteria.filter((c) => c.state === 'proven').map((c) => `criterion ${c.n}`), ...obligations.filter((o) => o.met).map((o) => o.phase)];
// The most ways of its own that a work can take: each series is paid by something proven for the first time, and there are only so many.
export const mostDetours = ({ criteria = [], obligations = [] }) => DETOURS * (1 + criteria.length + obligations.length);
