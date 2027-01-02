// THE MIND: one decision, from the scene to the act that moves the work. It touches nothing by itself: whatever it reads, runs or
// says goes through what it is given, and the laws answer before anything is played.
//
//   decide({ scene, prompt, talk, play, memory, acts, laws, write, limits, left }) → one of
//        { act, args, why, seen, refused, spent }   `act`: one of ENDS of src/mind/acts.mjs, allowed by the laws. src/mind/moves.mjs makes a move of it
//        { reflex: why, seen, refused, spent }      nobody decided: the step that the flow foresees is played (`reflex` of src/mind/moves.mjs)
//
//   scene    the facts, in the form of src/mind/scene.mjs
//   prompt   the text of prompts/mind.md. `__LAWS__` and `__FORM__` in it are filled here
//   talk     `converse` of src/models/talk.mjs (roadmap/33) with its agent already given: ({ system, messages, tools, minutes, most }) →
//            { text, calls: [{ id, name, args }], usage: { in, out }, stop }. Messages: { role: 'user', text }, { role: 'model', text, calls },
//            { role: 'result', id, text, bad }
//   play     what an act really does: ({ name, args }) → { text, bad }, for the families `see` and `say`. An error that it throws is told to the
//            model; a Stop of src/config.mjs, a person who speaks or a machine that fails, goes through to whoever called
//   memory   `memoryOf` of src/mind/memory.mjs, or nothing: then it can neither remember nor recall
//   acts     what it may do, a `catalogue` of src/mind/acts.mjs: the acts of one work unless another mind gives its own
//   laws     { closed, judged, lawsText }, those of src/mind/laws.mjs unless another mind gives its own
//   write    how its scene becomes a text, as `sceneText` does
//   limits   looks: acts before a decision · wrong: answers in a row that give nothing · result: characters of one result · context and answer:
//            tokens of the model · minutes: of one answer
//   left     { acts, hours, spend }, over what the scene says
//   seen     [{ act, args, gave, bad }], what it looked at and said; refused: [{ act, why, law }]; spent: { calls, in, out }
//
// It always ends: an answer that gives nothing counts as wrong, `wrong` of them in a row are a reflex, and a look that is played is counted.
// So a decision asks its model `wrong` × (`looks` + 1) times at most.

import { Stop } from '../config.mjs';
import { FORM, OWN } from './acts.mjs';
import * as own from './laws.mjs';
import { fenced, sceneText, shortened, tokensOf } from './scene.mjs';

export const LIMITS = { looks: 12, wrong: 3, result: 6000, context: 32_000, answer: 4000, minutes: 10 };
// How much of the room the scene takes at first: the rest is for what the mind looks at. What is never cut may take more.
const SCENE = 0.6; const FULL = 0.9;
const GONE = '(left out to make room: ask for it again if you still need it)';
const line = (v, most = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, most);
// What comes from others, whatever the model says of it: a page, an answer, or what a neighbour had said before.
const FAR = ['look_up', 'consult']; const told = (scene) => (scene.said ?? []).some((s) => s.by !== 'person') || (scene.events ?? []).some((e) => e.by);

export const decide = async ({ scene, prompt = '', talk, play, memory, acts: known = OWN, laws = own, write = sceneText, limits = {}, left = {} }) => {
  const { endsIt, readAnswer, toolsOf } = known;
  const most = { ...LIMITS, ...limits }; const heard = [...(scene.heard ?? [])]; const here = { ...scene, heard, left: { ...scene.left, looks: most.looks, ...left } };
  const seen = []; const refused = []; const spent = { calls: 0, in: 0, out: 0 }; const reflex = (why) => ({ reflex: line(why, 400), seen, refused, spent });
  if (typeof here.left.acts === 'number' && here.left.acts <= 0) return reflex('every decision of this work is spent');
  const shut = [...laws.closed(here), ...(memory ? [] : ['remember', 'recall'].map((act) => ({ act, why: 'this project has no memory' })))]; const tools = toolsOf(shut); const ending = tools.filter((t) => endsIt(t.name)); const named = (all) => all.map((t) => `\`${t.name}\``).join(', ');
  const system = prompt.replaceAll('__LAWS__', (laws.lawsText ?? own.lawsText)()).replaceAll('__FORM__', FORM); const room = most.context - most.answer - tokensOf(system) - tokensOf(JSON.stringify(tools));
  const first = write(here, { tokens: Math.floor(room * SCENE) }); if (first.tokens > room * FULL) return reflex(`what it must read has ${first.tokens} tokens, and its model has room for ${Math.max(0, Math.floor(room * FULL))}`);
  const messages = [{ role: 'user', text: first.text }]; let looks = 0; let wrong = 0;
  const fit = () => { let size = messages.reduce((n, m) => n + tokensOf(m.text ?? '') + (m.calls?.length > 0 ? tokensOf(JSON.stringify(m.calls)) : 0), 0); for (const m of messages.slice(1, -1)) { if (size <= room) break; if (m.role === 'model' || m.text === GONE) continue; size -= tokensOf(m.text) - tokensOf(GONE); m.text = GONE; } };
  const look = async (act) => {
    if (act.name === 'remember') { const r = memory.remember({ ...act.args, outside: told(here) || seen.some((s) => FAR.includes(s.act) && !s.bad) || /^[a-z]+:\/\//i.test(act.args.from) }); return r.refused ? { text: `Not kept: ${r.refused}.`, bad: true } : { text: `Kept, as fact ${r.n}.` }; }
    if (act.name === 'recall') { const facts = memory.recall(act.args.words); return facts.length === 0 ? { text: 'Nothing is remembered about that.' } : { heard: facts.map((f) => f.fact).join('\n'), text: fenced(facts.map((f) => `${f.fact} (${f.outside ? 'from outside, not checked: ' : ''}${f.from})`).join('\n'), 'What is remembered of this project.') }; }
    try {
      const { text, bad = false } = await play(act) ?? {}; const gave = shortened(text, most.result); if (act.name === 'tell') return { text: bad ? `Not said: ${line(gave)}` : 'The person will read it.', bad };
      return { heard: gave, text: gave.trim() === '' ? 'It gave nothing.' : fenced(gave, `What \`${act.name}\` gave, for ${line(Object.values(act.args).join(', '), 120)}.`), bad };
    } catch (e) { if (e instanceof Stop) throw e; return { text: `It could not be done: ${line(e?.message, 300)}`, bad: true }; }
  };
  for (;;) {
    const last = looks >= most.looks; fit(); let said;
    try { said = await talk({ system, messages, tools: last ? ending : tools, minutes: most.minutes, most: most.answer }); } catch (e) { if (e instanceof Stop) throw e; return reflex(`its model did not answer: ${e?.message ?? e}`); }
    spent.calls += 1; spent.in += said?.usage?.in ?? 0; spent.out += said?.usage?.out ?? 0;
    if (said?.stop === 'refused') return reflex('its model refused to answer');
    const calls = (said?.calls ?? []).map((c, i) => ({ ...c, id: c.id ?? `call-${spent.calls}-${i + 1}` })); const text = String(said?.text ?? ''); if (calls.length === 0 && text.trim() === '') return reflex('its model said nothing');
    const { acts, wrong: bad } = readAnswer({ text, calls }); messages.push({ role: 'model', text, calls });
    const answers = bad.map((b) => ({ id: b.id, text: `Nothing was done: ${b.why}.`, bad: true })); let gained = 0; let final = null;
    for (const act of acts) {
      if (!endsIt(act.name) && looks >= most.looks) { answers.push({ id: act.id, text: 'Not played: no look is left.', bad: true }); continue; }
      const verdict = laws.judged(act, here);
      if (!verdict.allowed) { refused.push({ act: act.name, why: verdict.refused, ...(verdict.law && { law: verdict.law }) }); if (!endsIt(act.name)) looks += 1; answers.push({ id: act.id, text: `Refused${verdict.law ? `, by law ${verdict.law}` : ''}: ${verdict.refused}.`, bad: true }); continue; }
      if (endsIt(act.name)) { final = verdict.act ?? act; break; }
      looks += 1; const r = await look(verdict.act ?? act); if (r.heard) heard.push(r.heard); seen.push({ act: act.name, args: act.args, gave: line(r.heard ?? r.text), bad: Boolean(r.bad) }); gained += 1;
      answers.push({ id: act.id, text: r.text, bad: Boolean(r.bad) });
    }
    if (final) return { act: final.name, args: final.args, why: final.args.why, seen, refused, spent };
    // A decision that is refused is a wrong answer, whatever was looked at beside it.
    wrong = gained > 0 && !acts.some((a) => endsIt(a.name)) ? 0 : wrong + 1;
    if (wrong >= most.wrong) return reflex(`${wrong} answers in a row gave nothing that can be played. The last: ${answers.at(-1)?.text ?? 'no act in what it wrote'}`);
    const now = looks >= most.looks ? `That was your last look. Decide now, with one of ${named(ending)}.` : `${most.looks - looks} look(s) left before you must decide.`;
    if (acts.length + bad.length === 0) answers.push({ text: `${said.stop === 'length' ? 'Your answer was cut before its end: say less. ' : ''}There is no act in what you wrote. Call one of ${named(last ? ending : tools)}, or write it alone, in this form: ${FORM}` });
    // Each call has its answer, in the order of the calls; what was written in a text is answered in one.
    if (calls.length > 0) { const of = calls.map((c) => answers.find((a) => a.id === c.id) ?? { id: c.id, text: 'Not played.', bad: true }); of.forEach((a, i) => messages.push({ role: 'result', id: a.id, text: i === of.length - 1 ? `${a.text}\n\n${now}` : a.text, bad: Boolean(a.bad) })); } else messages.push({ role: 'user', text: [...answers.map((a) => a.text), now].join('\n\n') });
  }
};
