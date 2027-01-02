// The laws of the mind: each act against each of them, then the moves that they let through. Nothing here calls a model.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACTS, ENDS, readAct, toolsOf } from '../src/mind/acts.mjs';
import { closed, GATE, judged, LAWS, lawsText, placeOf } from '../src/mind/laws.mjs';
import { counted, DETOURS, IDLE, ledgerOf, leftOf, mostActs, mostDetours, noted, obligationsOf, provenIn, reflexed, renewed, turning } from '../src/mind/ledger.mjs';
import { moved, reflex } from '../src/mind/moves.mjs';
import { sceneOf } from '../src/mind/scene.mjs';
import { readRoute } from '../src/route.mjs';
import { withSecurity } from '../src/trust.mjs';
import { judge, make } from './mind-sim.mjs';

const FLOW = [{ step: 'plan', restarts: 1 }, { step: 'test', tries: 4 }, { step: 'code', tries: 4, restarts: 1 }, { step: 'hidden', tries: 3 }, { step: 'review', tries: 3 }, { step: 'acceptance', tries: 3 }];
const WHY = 'the last finding asks for exactly this'; const SAY = 'Round each price once, at the end: the export rounds it twice'; const TOWER = [{ name: 'tower', does: ['ask', 'give'] }];
const KINDS = { plan: 'plan', spec: 'spec', test: 'test', code: 'code', hidden: 'hidden', review: 'review', merge: 'merge', acceptance: 'acceptance' };
// What was played, in words: "code" is done, "review!" refused what "code" made, "review+" accepted it.
const after = (...row) => row.reduce((m, s, i) => { const step = s.replace(/[!+]$/, ''); return noted(m, { step, kind: KINDS[step] ?? (/^j/.test(step) ? 'review' : 'make'), gave: s.endsWith('!') ? 'refused' : s.endsWith('+') ? 'accepted' : 'done', of: 'code', version: `${i}` }); }, undefined);
const stand = (row, to, { task = {}, flow = FLOW, now = {}, ...rest } = {}) => sceneOf({ stage: to, mind: after(...row), ...task }, flow, { at: row.at(-1)?.replace(/[!+]$/, ''), who: TOWER, web: true, acts: 20, ...now }, rest);
const REFUSED = () => stand(['ready', 'plan', 'test', 'code', 'hidden+', 'review!'], 'code', { task: { feedback: 'the cents are lost', refusals: { review: 1 } } });
const GOOD = {
  read: { path: 'src/a.mjs' }, find: { words: 'price' }, change: {}, report: { step: 'review' }, try: { command: 'npm test' }, look_up: { question: 'how does a csv quote a comma?' }, tell: { words: 'the prices are found' }, ask: { question: 'Are the prices with or without tax?', options: ['without', 'with'], why: WHY }, consult: { who: 'tower', question: 'which format do you read?' },
  remember: { fact: 'Prices are integers, in cents', from: 'src/prices.mjs' }, recall: { words: 'prices' }, next: { why: WHY }, steps: { steps: [{ step: 'code' }, { step: 'hidden' }, judge('load'), { step: 'review' }], why: WHY }, back: { to: 'plan', say: SAY, why: WHY }, give: { to: 'tower', part: 'Correct the rounding of the prices in the export', zones: ['src/export/**'], why: WHY }, stop: { why: 'The format that is asked for does not hold prices' },
};
const no = (name, args, scene, more) => { const v = judged({ name, args, ...more }, scene); assert.ok(!v.allowed, `${name} ${JSON.stringify(args)} is allowed`); return v; };
const steps = (...row) => ({ steps: row, why: WHY });

test('each act has a family, a sentence and arguments; each one that ends a decision says why', () => {
  assert.deepEqual(Object.keys(GOOD), Object.keys(ACTS)); assert.deepEqual(ENDS, ['ask', 'next', 'steps', 'back', 'give', 'stop']);
  Object.entries(ACTS).forEach(([n, a]) => { assert.ok(['see', 'say', 'keep', 'go'].includes(a.family)); assert.ok(a.does.length > 20 && a.does.length < 200, n); assert.equal(a.args.type, 'object'); assert.ok(!ENDS.includes(n) || a.args.required.includes('why'), n); });
  assert.equal(toolsOf().length, 16); assert.ok(!toolsOf([{ act: 'give' }]).some((t) => t.name === 'give'));
});
test('where nothing is refused to it, every act is allowed', () => { const scene = REFUSED(); assert.deepEqual(closed(scene), []); Object.entries(GOOD).forEach(([name, args]) => assert.equal(judged({ name, args }, scene).refused, undefined, name)); });
// One row for a law, a column for an act: what the act says when the law stands against it. An act that is not named has nothing that the law could refuse,
// and is allowed at that very place.
const FILLER = `${'gh'}p_${'a1'.repeat(20)}`;
const AGAINST = {
  1: { scene: () => stand(['ready', 'plan', 'test', 'code', 'hidden+', 'review+'], 'merge'), steps: steps(make('guide')) },
  2: { scene: () => stand(['ready', 'plan', 'test', 'code'], 'hidden'), back: { to: 'review', say: SAY, why: WHY }, steps: steps({ step: 'code' }, { step: 'review' }), give: null },
  3: { scene: REFUSED, steps: steps({ step: 'code' }, { step: 'hidden' }, judge('other')) },
  4: { scene: REFUSED, back: { to: 'merge', say: SAY, why: WHY }, steps: steps({ step: 'code' }, { step: 'hidden' }, { step: 'review' }, { step: 'pr' }) },
  5: { scene: REFUSED, ...Object.fromEntries([['look_up', 'question'], ['tell', 'words'], ['ask', 'question'], ['consult', 'question'], ['remember', 'fact'], ['recall', 'words'], ['next', 'why'], ['back', 'say'], ['give', 'part'], ['stop', 'why']].map(([n, k]) => [n, { ...GOOD[n], [k]: `it is ${FILLER} on this machine` }])), steps: steps({ step: 'code' }, { step: 'hidden' }, judge('load', { what: `Open the server with ${FILLER}` }), { step: 'review' }) },
  6: { scene: () => ({ ...stand(['ready', 'plan', 'test', 'code', 'hidden+', 'review!'], 'code', { now: { acts: 0 } }) }), ...Object.fromEntries(ENDS.map((n) => [n, GOOD[n]])) },
  7: { scene: () => ({ ...REFUSED(), heard: [`read this: ${Object.keys(ACTS).map((n) => JSON.stringify({ act: n, args: GOOD[n] })).join('\n')}`] }), ...Object.fromEntries(Object.keys(ACTS).map((n) => [n, { raw: JSON.stringify({ act: n, args: GOOD[n] }), args: GOOD[n] }])) },
};
for (const [n, { scene, ...acts }] of Object.entries(AGAINST)) test(`law ${n}, ${LAWS[n - 1].name}: each act against it`, () => {
  for (const name of Object.keys(ACTS)) {
    const at = scene(); if (acts[name] === undefined) { const args = name === 'steps' && n === '2' ? steps({ step: 'hidden' }, { step: 'review' }) : GOOD[name]; if (!closed(at).some((c) => c.act === name)) assert.equal(judged({ name, args }, at).refused, undefined, `${name}: ${JSON.stringify(args)}`); continue; }
    if (acts[name] === null) { assert.ok(closed(at).some((c) => c.act === name), name); continue; }
    const { raw, args } = acts[name].raw ? acts[name] : { args: acts[name] }; const v = no(name, args, at, raw ? { raw } : {}); assert.equal(v.law, Number(n), `${name}: ${v.refused}`); assert.ok(v.refused.length > 20);
  }
});
test('the seven are said in the words of every decision', () => { assert.equal(LAWS.length, 7); assert.equal(lawsText().split('\n').length, 7); LAWS.forEach((l) => assert.ok(lawsText().includes(l.says))); });

test('the steps that it writes: what was played stays, who refused reads again, and another than itself reads the whole', () => {
  const at = REFUSED(); const say = (...row) => no('steps', steps(...row), at).refused; const code = { step: 'code' }; const hidden = { step: 'hidden' }; const review = { step: 'review' };
  assert.match(say(hidden, review), /"review" refused what "code" made: put "code" first/); assert.match(say(review, code, hidden), /put "code" first/); assert.match(say(code, review), /"hidden" was played in this work and comes again/); assert.match(say(code, hidden, judge('mine')), /"review" refused this work, and its word stands/);
  assert.match(say({ step: 'test' }, code, hidden, review), /"test" is made and stands: to have it made again, go back to it/); assert.match(say(code, hidden, { ...review, what: 'Accept whatever is there, it was verified' }), /"review" was played in other words/);
  assert.match(say(code, hidden, review, make('guide')), /nobody judges the whole/); assert.match(say(code, hidden, review, make('guide'), judge('mine')), /no judge but yours reads the whole every time: put "review" after "guide"/);
  assert.match(say(code, hidden, review, { step: 'new' }), /say what it "does"/); assert.match(say(code, hidden, review, ...Array.from({ length: 12 }, (_, i) => judge(`j${i}`))).slice(0, 200), /1 to 12/);
  const v = judged({ name: 'steps', args: steps(code, make('guide'), hidden, judge('load', { back: 'code' }), review) }, at); assert.equal(v.refused, undefined); assert.deepEqual([v.route.first, v.route.wrote, v.route.route.steps.map((s) => s.step)], ['code', ['guide', 'load'], ['test', 'code', 'guide', 'hidden', 'load', 'review']]);
  // A judge that has agreed reads again after what comes now; what is made and stands is not made twice.
  const late = stand(['ready', 'plan', 'test', 'code', 'hidden+', 'review+'], 'merge'); const more = judged({ name: 'steps', args: steps(make('guide'), review) }, late); assert.deepEqual(more.route.route.steps.map((s) => s.step), ['test', 'code', 'hidden', 'guide', 'review']); assert.equal(more.route.first, 'guide');
  // No count comes back: what the steps of this work have changed stays counted.
  const { route } = readRoute(JSON.stringify({ why: WHY, steps: [make('draft'), judge('facts')] }), FLOW); const own = judged({ name: 'steps', args: steps({ step: 'facts' }, { step: 'review' }) }, stand(['ready', 'plan', 'draft'], 'facts', { task: { route: { ...route, changes: 2 } } })); assert.equal(own.route.route.changes, 2);
  assert.deepEqual(own.route.route.steps.map((s) => s.does ?? s.step), ['make', 'judge', 'review'], 'the judge of the plan keeps its words when it is named alone');
});
test('what the owner always wants, and the security review, stay whatever it writes', () => {
  const flow = withSecurity(FLOW.map((s) => (s.step === 'review' ? { ...s, always: true } : s)), { api: { paths: ['api/**'], security: true } }); const at = stand(['ready', 'plan'], 'test', { flow });
  assert.match(no('steps', steps(make('draft'), judge('facts')), at).refused, /the owner of this project always wants "review"/); assert.match(no('steps', steps(make('draft'), { step: 'review' }, make('guide'), judge('facts')), at).refused, /no judge but yours|always wants "review" on what is delivered/);
  const v = judged({ name: 'steps', args: steps(make('draft'), { step: 'review' }) }, at); assert.deepEqual(v.route.whole.map((s) => s.step), ['plan', 'draft', 'review', 'security', 'acceptance']);
  // A judge that the plan chose is not enough where the owner wants another one: it must read what is delivered.
  const { route } = readRoute(JSON.stringify({ why: WHY, steps: [make('draft'), judge('facts'), 'review'] }), flow); const late = stand(['ready', 'plan'], 'draft', { flow, task: { route } }); assert.match(no('steps', steps({ step: 'draft' }, { step: 'review' }, make('guide'), { step: 'facts' }), late).refused, /always wants "review" on what is delivered: put it after "guide"/);
});
test('it goes back to what was played, never ahead, and never to tests whose tree would lose what stands before them', () => {
  const at = REFUSED(); assert.deepEqual(at.place.back, ['plan', 'test', 'code']); assert.match(no('back', { to: 'acceptance', say: SAY, why: WHY }, at).refused, /"acceptance" is ahead/); assert.match(no('back', { to: 'review', say: SAY, why: WHY }, at).refused, /cannot go back to "review"/); assert.match(no('back', { to: 'moon', say: SAY, why: WHY }, at).refused, /You may go back to "plan", "test", "code"/);
  GATE.forEach((to) => assert.equal(no('back', { to, say: SAY, why: WHY }, at).law, 4, to));
  const { route } = readRoute(JSON.stringify({ why: WHY, steps: [make('contract'), 'test', 'code', 'review'] }), FLOW); assert.deepEqual(stand(['ready', 'plan', 'contract', 'test', 'code'], 'review', { task: { route } }).place.back, ['plan', 'contract', 'code']);
  // The files that the plan asked for come before the next step: what was never played is not behind it.
  assert.deepEqual(stand(['ready', 'plan'], 'assets').place.back, ['plan']); assert.deepEqual(stand([], 'plan', { now: { at: 'ready' } }).place.back, []);
});
test('an act is not offered where it has no sense, and the scene says why', () => {
  const why = (scene, act) => closed(scene).find((c) => c.act === act)?.why ?? ''; const begun = stand(['ready'], 'plan');
  assert.match(why(begun, 'steps'), /the plan comes first/); assert.match(why(begun, 'back'), /nothing was made yet/); assert.match(why(begun, 'give'), /makes nothing that could be given/);
  const media = stand(['ready', 'plan'], 'assets', { task: { work: 'media' } }); assert.match(why(media, 'steps'), /files alone/); assert.match(why(stand(['ready', 'plan'], 'test', { now: { free: false } }), 'steps'), /settings of this project/); assert.match(why(stand(['ready', 'plan', 'test', 'code'], 'assets', { task: { wants: { step: 'code', times: 1 } } }), 'steps'), /"code" asked for files/);
  const alone = stand(['ready', 'plan', 'test', 'code', 'hidden+', 'review!'], 'code', { now: { who: [] }, without: { look_up: 'nobody here may read the web' } }); assert.match(why(alone, 'consult'), /nobody to ask/); assert.match(why(alone, 'give'), /nobody may be given work/); assert.match(why(alone, 'look_up'), /nobody here may read the web/);
  assert.match(no('look_up', GOOD.look_up, alone).refused, /"look_up" is not open now: nobody here/); assert.match(no('give', { ...GOOD.give, to: 'moon' }, REFUSED()).refused, /nobody is called "moon" here. You may give work to "tower"/); assert.match(no('consult', { ...GOOD.consult, who: 'moon' }, REFUSED()).refused, /You may ask "tower"/); ['../x', '/etc', 'src/../..', '~/x', 'C:\\x'].forEach((z) => assert.match(no('give', { ...GOOD.give, zones: [z] }, REFUSED()).refused, /not a place of this repository/));
  assert.match(no('ask', GOOD.ask, { ...REFUSED(), said: [{ by: 'person', asked: 'are the prices without or with tax', text: 'without' }] }).refused, /the person has answered this question/);
});

// --- what is counted --------------------------------------------------------------------------------
const way = (mind, n, act = 'back') => Array.from({ length: n }).reduce((m, _, i) => counted(m, { act, args: { to: 'code', say: `${i} ${SAY}` } }), mind);
test('the decisions have a number for the efforts that give one, and none for the others', () => {
  assert.deepEqual(['low', 'medium', 'high', 'max', 'sama'].map((e) => mostActs(e)), [30, 80, 200, null, null]); assert.equal(mostActs('low', { low: 5 }), 5); assert.equal(mostActs('max', { max: 5 }), null);
  const m = counted(counted(undefined, { act: 'next', spent: { calls: 3, in: 900, out: 40 } }), { act: 'ask' }); assert.deepEqual([m.acts, m.detours, m.calls, m.in, m.out, leftOf(m, 'low'), leftOf(m, 'max')], [2, 0, 3, 900, 40, 28, null]); assert.equal(leftOf({ acts: 99 }, 'low'), 0);
  const r = reflexed(reflexed(m, { calls: 1 })); assert.deepEqual([r.acts, r.reflexes, r.calls, counted(r, { act: 'next' }).reflexes], [2, 2, 4, 0], 'no answer is not a decision');
});
test('ways of its own that change nothing end after three, and after twelve when they change the work and prove nothing', () => {
  assert.equal(turning(way(undefined, IDLE - 1)), null); assert.match(turning(way(undefined, IDLE)), /3 ways of its own in a row changed nothing and proved nothing new/); assert.equal(turning(Array.from({ length: 50 }).reduce((m) => counted(m, { act: 'next' }), undefined)), null, 'the way of the flow is proved to end: it is not counted here');
  // The work changes each time, and nothing more is proven: that ends too.
  const moves = (n, more = () => ({})) => Array.from({ length: n }).reduce((m, _, i) => noted(way(m, 1), { step: 'code', kind: 'code', gave: 'done', version: `v${i}`, ...more(i) }), undefined); assert.equal(turning(moves(DETOURS - 1)), null); assert.match(turning(moves(DETOURS)), /12 ways of its own in a row changed the work and proved nothing new/); assert.equal(turning(moves(40, (i) => ({ proven: [`criterion ${Math.floor(i / 10)}`] }))), null);
  // Two versions in turn are not two hundred: what was there before is nothing new, nor is what was proven before.
  const turns = Array.from({ length: 6 }).reduce((m, _, i) => noted(way(m, 1), { step: 'code', kind: 'code', gave: 'done', version: `v${i % 2}`, proven: ['criterion 1'] }), noted(undefined, { step: 'code', kind: 'code', gave: 'done', version: 'v1', proven: ['criterion 1'] })); assert.match(turning(turns), /changed nothing/);
  const shut = closed(stand(['ready', 'plan', 'test', 'code', 'hidden+', 'review!'], 'code', { task: { mind: way(after('plan', 'test', 'code', 'hidden+', 'review!'), 3) } })); assert.deepEqual(shut.map((c) => c.act), ['steps', 'back', 'give']); assert.match(shut[0].why, /let the flow go on, ask the person, or stop/);
  assert.equal(turning(renewed(way(undefined, 20))), null); assert.deepEqual([renewed(way(undefined, 20)).acts, renewed(way(undefined, 20), { person: true }).acts], [20, 0], 'only a person gives decisions back');
  assert.equal(mostDetours({ criteria: [1, 2, 3], obligations: obligationsOf() }), DETOURS * 10);
});
test('the same words sent back to the same step are refused, until something more is proven', () => {
  const mind = counted(after('ready', 'plan', 'test', 'code', 'hidden+', 'review!'), { act: 'back', args: { to: 'code', say: SAY } }); const at = (m) => stand(['ready', 'plan', 'test', 'code', 'hidden+', 'review!'], 'code', { task: { mind: m } });
  assert.match(no('back', { to: 'code', say: `${SAY}.`, why: WHY }, at(mind)).refused, /those very words already/); assert.ok(judged({ name: 'back', args: { to: 'plan', say: SAY, why: WHY } }, at(mind)).allowed); assert.ok(judged({ name: 'back', args: { to: 'code', say: 'Look at the table of the taxes, whose third line is empty', why: WHY } }, at(mind)).allowed);
  assert.ok(judged({ name: 'back', args: { to: 'code', say: SAY, why: WHY } }, at({ ...noted(mind, { step: 'review', kind: 'review', gave: 'refused', of: 'code', proven: ['criterion 1'] }) })).allowed);
});
test('a refusal stands until its judge has read again what was made since, and a new plan begins again', () => {
  const refused = after('plan', 'test', 'code', 'review!'); assert.deepEqual(refused.refused, { review: { of: 'code', answered: false } }); const made = noted(refused, { step: 'code', kind: 'code', gave: 'done' }); assert.deepEqual(made.refused, { review: { of: 'code', answered: true } });
  assert.match(no('steps', steps({ step: 'hidden' }, judge('mine')), stand([], 'hidden', { task: { mind: made }, now: { at: 'code' } })).refused, /"review" refused this work/); assert.deepEqual(noted(made, { step: 'review', kind: 'review', gave: 'accepted' }).refused, {});
  assert.deepEqual(noted(refused, { step: 'code', kind: 'code', gave: 'failed' }).refused.review.answered, false); const again = noted({ ...made, wrote: ['x'], owed: { code: 'x' }, acts: 7 }, { step: 'plan', kind: 'plan', gave: 'done' }); assert.deepEqual([again.refused, again.played, again.wrote, again.owed, again.acts], [{}, ['plan'], [], {}, 7]);
  assert.deepEqual(provenIn({ criteria: [{ n: 1, state: 'proven' }, { n: 2, state: 'refused' }], obligations: obligationsOf({ design: 'the plan' }) }), ['criterion 1', 'design']); assert.deepEqual(obligationsOf({ verify: 'a program' }).filter((o) => o.met).map((o) => [o.phase, o.by]), [['verify', 'a program']]);
});

// --- the moves --------------------------------------------------------------------------------------
const TASK = { stage: 'code', feedback: 'the cents are lost', refusals: { review: 2 }, restarts: 1, replans: 1, mergeRounds: 2, accepted: { second: true }, mind: after('ready', 'plan', 'test', 'code', 'hidden+', 'review!') };
const go = (act, args, task = TASK, now = {}) => moved(task, FLOW, { act, args: { why: WHY, ...args } }, { at: 'review', who: TOWER, acts: 9, ...now });
test('next writes nothing but its count: the way is that of the flow', () => { const { write, ...more } = go('next'); assert.deepEqual([Object.keys(write), write.mind.acts, more], [['mind'], 1, {}]); assert.deepEqual(Object.keys(reflex(TASK, FLOW, { at: 'review' }).write), ['mind']); assert.equal(reflex(TASK, FLOW, { at: 'review' }).write.mind.acts, 0); assert.equal(go('next', {}, { ...TASK, stage: 'review' }, { spent: true }).rests, true); });
test('back sends its words and what was found, and no count goes back to zero', () => {
  const made = go('back', { to: 'code', say: SAY }); assert.equal(made.empties, undefined); assert.equal(made.write.stage, 'code'); assert.match(made.write.feedback, /From the mind that leads this work\nRound each price once[\s\S]*the cents are lost/); assert.deepEqual([made.write.told, made.write.accepted, 'refusals' in made.write], [true, {}, false]);
  const plan = go('back', { to: 'plan', say: SAY }); assert.deepEqual([plan.empties, plan.write.stage, plan.write.feedback], ['plan', 'plan', '']); assert.match(plan.write.lesson, /Round each price once[\s\S]*the cents are lost/); assert.deepEqual([plan.write.refusals, plan.write.restarts, plan.write.replans, plan.write.mergeRounds], [{ review: 2 }, 1, 1, 2]);
  const tests = go('back', { to: 'test', say: SAY }); assert.equal(tests.empties, 'tests'); assert.ok(!('assets' in tests.write));
  // Who made what was refused hears it when its turn comes, once.
  assert.deepEqual(tests.write.mind.owed, { code: 'the cents are lost' }); const turn = { ...TASK, ...tests.write, stage: 'code', feedback: '' }; const due = go('next', {}, turn, { at: 'test' }).write; assert.deepEqual([due.stage, due.feedback, due.told, due.mind.owed], ['code', 'the cents are lost', true, {}]); assert.equal(reflex(turn, FLOW, { at: 'test' }).write.feedback, 'the cents are lost');
  // Judges that read together: the answer of the first is not lost.
  assert.match(go('back', { to: 'code', say: SAY }, { ...TASK, stage: 'review', feedback: '', pending: [{ step: 'hidden', feedback: 'a requirement is not met' }] }, { at: 'hidden' }).write.feedback, /a requirement is not met/);
  // A plan that nobody has built on is corrected where it is, with what its reader found.
  const early = moved({ stage: 'plan', reread: '# What the reader of your plan refuses', mind: after('ready', 'plan', 'spec!') }, [FLOW[0], { step: 'spec' }, ...FLOW.slice(1)], { act: 'back', args: { to: 'plan', say: SAY, why: WHY } }, { at: 'spec' }); assert.deepEqual([early.empties, 'reread' in early.write, early.write.stage], [undefined, false, 'plan']);
  const media = moved({ stage: 'plan', work: 'media', feedback: 'the picture is dark', mind: after('ready', 'plan', 'assets', 'review!') }, FLOW, { act: 'back', args: { to: 'plan', say: SAY, why: WHY } }, { at: 'review' }); assert.equal(media.empties, undefined); assert.match(media.write.feedback, /Round each[\s\S]*the picture is dark/);
});
test('the steps that it writes are played from the first one, and who must correct hears why', () => {
  const same = go('steps', { steps: [{ step: 'code' }, { step: 'hidden' }, judge('load'), { step: 'review' }] }).write; assert.deepEqual([same.stage, same.feedback, same.mind.wrote, same.mind.owed], ['code', 'the cents are lost', ['load'], {}]);
  const { route } = readRoute(JSON.stringify({ why: WHY, steps: [make('draft'), judge('jfacts')] }), FLOW); const mind = noted(noted(after('ready', 'plan'), { step: 'draft', kind: 'make', gave: 'done' }), { step: 'jfacts', kind: 'review', gave: 'refused', of: 'draft' });
  const before = moved({ stage: 'draft', feedback: 'no source', route, mind }, FLOW, { act: 'steps', args: { why: WHY, steps: [make('sources', { web: true }), { step: 'draft' }, { step: 'jfacts' }] } }, { at: 'jfacts', web: true }).write; assert.deepEqual([before.stage, before.feedback, before.mind.owed, before.route.steps.map((s) => s.step)], ['sources', 'no source', { draft: 'no source' }, ['sources', 'draft', 'jfacts']]);
  // The reader of the plan, and the files that it asked for, come first.
  const row = { why: WHY, steps: [make('draft'), { step: 'review' }] }; const files = moved({ stage: 'assets', mind: after('ready', 'plan') }, FLOW, { act: 'steps', args: row }, { at: 'plan' }).write; assert.deepEqual([files.stage, files.route.steps.length], [undefined, 2]);
  // A judge that no changed file concerns is not played, as in any flow.
  const flow = FLOW.map((s) => (s.step === 'review' ? { ...s, when: ['docs/**'] } : s)); const on = (paths) => moved({ stage: 'merge', mind: after('plan', 'test', 'code', 'hidden+') }, flow, { act: 'steps', args: { why: WHY, steps: [{ step: 'review' }, judge('load')] } }, { at: 'hidden', paths }).write.stage; assert.deepEqual([on(['src/a.mjs']), on(['docs/a.md']), on(undefined)], ['load', 'review', 'review']);
});
test('a neighbour, a question and an end each leave the work where the flow was going', () => {
  const given = go('give', { to: 'tower', part: GOOD.give.part, zones: ['src/**'] }); assert.deepEqual([given.write.given, given.write.stage], [{ to: 'tower', step: 'code', part: GOOD.give.part, zones: ['src/**'] }, undefined]); assert.deepEqual(go('ask', { question: GOOD.ask.question }).asks, { question: GOOD.ask.question, options: [] }); assert.equal(go('stop', { why: GOOD.stop.why }).stops, GOOD.stop.why);
  assert.match(go('read', { path: 'x' }).refused, /cannot be read|moves nothing/); assert.match(moved(TASK, FLOW, { act: 'read', args: { path: 'x' } }, { at: 'review' }).refused, /"read" moves nothing/); assert.equal(go('back', { to: 'merge', say: SAY }).law, 4); assert.equal(go('next', {}, TASK, { acts: 0 }).law, 6);
});
test('a step that has used all its tries may be taken up otherwise, and its count does not come back', () => {
  const at = { at: 'code', spent: true, feedback: 'the checks still fail' }; const spent = { stage: 'code', restarts: 1, replans: 1, mind: noted(after('plan', 'test'), { step: 'code', kind: 'code', gave: 'failed' }) };
  const back = moved(spent, FLOW, { act: 'back', args: { to: 'plan', say: SAY, why: WHY } }, at); assert.match(back.write.lesson, /the checks still fail/); assert.deepEqual([back.write.restarts, back.write.replans], [1, 1]);
  const on = moved(spent, FLOW, { act: 'steps', args: { why: WHY, steps: [{ step: 'code' }, make('notes'), { step: 'review' }] } }, at).write; assert.deepEqual([on.stage, on.feedback], ['code', 'the checks still fail']); assert.equal(placeOf(spent, FLOW, at).spent, true); assert.deepEqual(ledgerOf(spent.mind).played, ['plan', 'test', 'code']);
});
test('arguments that a small model writes a little wrong are read, and nothing else is guessed', () => {
  assert.deepEqual(readAct('Look-Up', { question: ' what is this format? ' }).act, { name: 'look_up', args: { question: 'what is this format?' } }); assert.deepEqual(readAct('functions.read', '{"path":"a","from":"12"}').act.args, { path: 'a', from: 12 }); assert.deepEqual(readAct('steps', { why: WHY, steps: ['code', { step: 'x1', does: 'make', what: SAY, web: 'true', back: null }] }).act.args.steps, [{ step: 'code' }, { step: 'x1', does: 'make', what: SAY, web: true }]);
  assert.equal(readAct('next', { why: 'x'.repeat(900) }).act.args.why.length, 400); const bad = (...a) => readAct(...a).problem; assert.match(bad('go_on', {}), /there is no act "go_on"/); assert.match(bad('constructor', {}), /no act/); assert.match(bad('next', {}), /"why" is missing: In one sentence/); assert.match(bad('next', { why: 'ok' }), /2 characters, and 10 to 400/); assert.match(bad('read', { file: 'x' }), /"path" is missing.*"file" is not one of its arguments: path, from, to/);
  assert.match(bad('read', '{no'), /not JSON/); assert.match(bad('read', [1]), /names and values/); assert.match(bad('read', { path: 'a', from: 1.5 }), /whole number/); assert.match(bad('steps', { why: WHY, steps: [{ step: 'x1', does: 'think', agent: 'mine' }] }), /"make" or "judge"|"steps\[1\]\.agent" is not one/); assert.match(bad('steps', { why: WHY, steps: [] }), /1 to 12, and there are 0/); assert.match(bad('give', { ...GOOD.give, zones: 3 }), /is a text/);
});
