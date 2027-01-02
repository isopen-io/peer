// THE ROUTE: the steps of one work, written by the model for the need in hand. Pure functions, no input or output.
//
// No list of steps in a program fits every need: a study has no test that fails first, a migration wants a rehearsal, a campaign
// wants its message before its pictures. So the session that plans says which steps its work asks for, in which order, and what
// each one makes or judges. A program reads that, adds what no model may leave out, and proves the graph (src/graph.mjs) before
// the first step is played. The steps of `flow` in peer.yaml are those of a work whose plan asks for no others.

import { graphOf, graphProblems } from './graph.mjs';
import { flowProblems, kindOf, lastJudges, MAKERS } from './rules.mjs';

// A model that writes forty steps has not understood its work: a large one is cut into pieces (src/pieces.mjs).
export const ROUTE = { most: 12, what: [20, 1500], why: [10, 400] };
// What Peer plays by itself around them, whatever the plan says: who reads the guarded folders, and who uses the screen.
const ALWAYS = ['security', 'acceptance'];
const FIRST = ['plan', 'spec'];
// What the plan may take as it is.
export const usualOf = (flow) => flow.filter((s) => ![...FIRST, ...ALWAYS].includes(kindOf(s)));

// The flow that such a work follows. Each step borrows the hands of the flow: who writes, who judges, who reads the web. No
// step names its own agent, its model or its rights: those are the settings of a person.
export const routed = (flow, route) => {
  if (!route) return flow;
  const of = (kind) => flow.find((s) => kindOf(s) === kind); const hands = (s, more) => ({ ...(s?.agent && { agent: s.agent }), ...(s?.model && { model: s.model }), ...(s?.minutes && { minutes: s.minutes }), ...(s?.tries && more.includes('tries') && { tries: s.tries }), ...(s?.restarts && more.includes('restarts') && { restarts: s.restarts }) });
  const maker = flow.find((s) => MAKERS.includes(kindOf(s))); const judge = of('review') ?? { agent: 'reviewer' };
  const own = route.steps.flatMap(({ step, does, what, back, web }) => {
    if (does === 'make') return [{ step, kind: 'make', what, ...(web ? { web, ...hands(of('plan'), []) } : hands(maker, ['tries', 'restarts'])) }];
    if (does === 'judge') return [{ step, kind: 'review', what, ...(back && { back }), ...hands(judge, ['tries']) }];
    // One that left the flow since: the others go on without it.
    const usual = flow.find((s) => s.step === step); return usual ? [usual] : [];
  });
  return [...flow.filter((s) => FIRST.includes(kindOf(s))), ...own, ...flow.filter((s) => ALWAYS.includes(kindOf(s)))];
};

const said = (x, [least, most]) => typeof x === 'string' && x.trim().length >= least && x.trim().length <= most;
// What the plan wrote in `.peer-task/steps.json`. → { route: { why, steps } }, or { problem } in words that the session can act on.
// `web`: whether somebody here may read it.
export const readRoute = (text, flow, { web = false } = {}) => {
  let v; try { v = JSON.parse(text); } catch (e) { return { problem: `\`.peer-task/steps.json\` is not JSON: ${e.message}` }; }
  if (v === null || typeof v !== 'object' || !Array.isArray(v.steps)) return { problem: 'Write `.peer-task/steps.json` in this form: {"why": "…", "steps": [ … ]}' };
  const usual = usualOf(flow).map((s) => s.step); const bad = []; const steps = [];
  if (!said(v.why, ROUTE.why)) bad.push(`"why": what in this work asks for these steps, in ${ROUTE.why.join(' to ')} characters`);
  if (v.steps.length === 0 || v.steps.length > ROUTE.most) bad.push(`"steps": 1 to ${ROUTE.most}. A work that needs more is several works`);
  v.steps.slice(0, ROUTE.most).forEach((raw, i) => {
    const s = typeof raw === 'string' ? { step: raw } : raw; const at = `step ${i + 1}`;
    if (s === null || typeof s !== 'object' || typeof s.step !== 'string' || !/^[a-z][a-z0-9-]{1,18}$/.test(s.step)) { bad.push(`${at}: "step" is a short name, in lower-case letters, digits and dashes, 19 characters at most`); return; }
    if (s.does === undefined) { if (usual.includes(s.step)) steps.push({ step: s.step }); else bad.push(`${at}, "${s.step}": ${ALWAYS.includes(s.step) || FIRST.includes(s.step) ? 'Peer places it by itself, leave it out' : `say what it "does": "make" or "judge". Only ${usual.join(', ')} ${usual.length > 1 ? 'are' : 'is'} known by name`}`); return; }
    if (!['make', 'judge'].includes(s.does)) { bad.push(`${at}, "${s.step}": "does" is "make" or "judge"`); return; }
    if (flow.some((x) => x.step === s.step)) { bad.push(`${at}: "${s.step}" is the name of a usual step. Take it as it is, by its name alone, or choose another name`); return; }
    if (!said(s.what, ROUTE.what)) bad.push(`${at}, "${s.step}": "what" says ${s.does === 'make' ? 'what it makes and where it leaves it' : 'what it verifies, and how'}, in ${ROUTE.what.join(' to ')} characters: its session knows nothing else of your idea`);
    if (s.web !== undefined && typeof s.web !== 'boolean') bad.push(`${at}, "${s.step}": "web" is true or false`);
    if (s.web === true && s.does === 'judge') bad.push(`${at}, "${s.step}": only a step that makes may read the web. Have one bring the sources, for this judge to read`);
    else if (s.web === true && !web) bad.push(`${at}, "${s.step}": nobody here may read the web`);
    if (s.back !== undefined && (typeof s.back !== 'string' || s.does === 'make')) bad.push(`${at}, "${s.step}": "back" is for a judge, and names the step that corrects what it refuses`);
    steps.push({ step: s.step, does: s.does, what: String(s.what ?? '').trim(), ...(s.does === 'judge' && typeof s.back === 'string' && { back: s.back }), ...(s.web === true && { web: true }) });
  });
  const left = flow.filter((s) => s.always && usual.includes(s.step) && !steps.some((x) => x.step === s.step && !x.does)).map((s) => s.step);
  if (left.length > 0) bad.push(`the owner of this project always wants ${left.map((s) => `"${s}"`).join(', ')}: put ${left.length > 1 ? 'them' : 'it'} where ${left.length > 1 ? 'they serve' : 'it serves'}`);
  if (bad.length > 0) return { problem: bad.join('\n') };
  const route = { why: v.why.trim(), steps }; const whole = routed(flow, route);
  // The rules of any flow, then the proof: every loop ends, and whatever is made is judged by somebody who did not make it.
  // The folders that a security review guards come from the project (`withSecurity`), and not from whoever wrote these steps.
  const wrong = [...flowProblems(whole.map(({ when, ...s }) => (kindOf(s) === 'security' || when === undefined ? s : { ...s, when })), whole.map((s) => s.agent).filter(Boolean))]; if (wrong.length === 0) wrong.push(...graphProblems(graphOf(whole)));
  return wrong.length > 0 ? { problem: wrong.join('\n') } : { route };
};
// A step that is under way finds that what should follow is something else: `text` holds those that come after it from now on, those it
// keeps by their name alone. What was played stays, and it is counted: a work that changes its steps for ever would never end. The
// judges that the plan chose stay too, in the same words and as late: nobody chooses who judges their own work.
export const CHANGES = 3;
export const rerouted = (text, flow, route, at, { web } = {}) => {
  let v; try { v = JSON.parse(text); } catch (e) { return { problem: `\`.peer-task/steps.json\` is not JSON: ${e.message}` }; }
  if ((route.changes ?? 0) >= CHANGES) return { problem: `the steps of this work have changed ${CHANGES} times already: go on with those that are there, without that file` };
  const i = route.steps.findIndex((s) => s.step === at); if (i < 0) return { problem: 'the steps of this work are not its own to change' };
  if (!Array.isArray(v?.steps)) return { problem: 'Write `.peer-task/steps.json` in this form: {"why": "…", "steps": [ those that come after yours ]}' };
  const rest = route.steps.slice(i + 1); const next = v.steps.map((s) => (typeof s === 'string' && rest.find((x) => x.step === s)) || s);
  const read = readRoute(JSON.stringify({ why: v.why, steps: [...route.steps.slice(0, i + 1), ...next] }), flow, { web }); if (read.problem) return read;
  const last = lastJudges(routed(flow, read.route)).map((s) => s.step);
  const judges = lastJudges(routed(flow, route)).map((s) => s.step); const judging = (s) => s.does === 'judge' || (!s.does && kindOf(flow.find((x) => x.step === s.step) ?? s) === 'review');
  const gone = rest.filter((s) => judging(s) && (!read.route.steps.some((x) => x.step === s.step && x.does === s.does && x.what === s.what) || (judges.includes(s.step) && !last.includes(s.step)))).map((s) => s.step);
  return gone.length > 0 ? { problem: `"${gone.join('", "')}": the plan chose who judges, and you do not choose who judges your work. Keep it by its name alone, ${gone.some((s) => judges.includes(s)) ? 'after the last step that makes something' : 'among the steps after yours'}` } : { route: { ...read.route, changes: (route.changes ?? 0) + 1 } };
};
// Where a session stands in the work, and the words it has to act on.
export const placeText = (flow, step) => {
  if (!flow.some((s) => s.what)) return '';
  const row = flow.filter((s) => !FIRST.includes(kindOf(s)) && !ALWAYS.includes(kindOf(s))); if (!row.some((s) => s.step === step.step)) return '';
  const one = (s) => `${s.step === step.step ? '**' : ''}${s.step}${s.step === step.step ? '**' : ''}${kindOf(s) === 'review' ? ' (judges)' : ''}`;
  return [`## Your step: "${step.step}"`, step.what, `The steps of this work: ${row.map(one).join(' → ')}. Do yours, and leave the others to those who come after.`].filter(Boolean).join('\n\n');
};
export const routeText = (route) => `${route.steps.map((s) => s.step).join(' → ')}: ${route.why}`;
