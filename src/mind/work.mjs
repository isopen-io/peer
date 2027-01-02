// THE MIND OF ONE TASK: what `decide` of src/mind/mind.mjs reads, asks and does when the work is a real one.
//
// src/pipeline.mjs plays the steps and writes where a task stands. Between two of them it calls this file, and gives it `engine`, what only
// the pipeline can do: the journal, the sessions, the tree, the notes that steps leave. Nothing here writes a task.
//
//   afterStep(task, issue, what, engine)   what is written of the task with a step that has ended: what it gave, what is proven now, and that a
//                                          decision is due. `what`: { step, kind, gave, of, own, text, spent }, `gave` as in src/mind/ledger.mjs
//   thought(task, issue, engine)           → the decision, to be written before it is played: { at, act, args, why, spent, reflex, facts }.
//                                          `facts` is the line of the journal (docs/engine/mind.md)
//   moveFor(task, engine, entry)           → its move, as src/mind/moves.mjs gives it. Asked again after an interruption, it is the same
//
// Kept with the task: `last`, what the last step gave; `found`, the last word of each step and the version that it was said of; `talk`,
// what a person said; `undecided`, { at, spent, question, entry }, until the decision is played.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { converseWith, minds, settings, textAgent } from '../ask.mjs';
import { isSteered } from '../change.mjs';
import { HostFailure, machine, Spent, Stop } from '../config.mjs';
import { JUDGES } from '../graph.mjs';
import { agentNamed, APP, git, gitList, inSandbox, localEntry, now as doing, P, policy, say, taskFolder, tryGit } from '../host.mjs';
import { converse } from '../models/talk.mjs';
import { moneyText, spentOn } from '../models/spend.mjs';
import { simple } from '../orders.mjs';
import { criteriaOf } from '../pieces.mjs';
import { changeOf, flowFor, flowNow } from '../proven.mjs';
import { lookUp, mayLookUp } from '../research.mjs';
import { routeText } from '../route.mjs';
import { isRequest, kindOf, lastJudges, MAKERS, nameOf, stripJournalSection } from '../rules.mjs';
import { helpers } from '../team/give.mjs';
import { askNeighbour, neighbours } from '../team/neighbours.mjs';
import { leftOf, noted, obligationsOf, provenIn } from './ledger.mjs';
import { factsOf, memoryOf, near } from './memory.mjs';
import { decide, LIMITS } from './mind.mjs';
import { moved, reflex } from './moves.mjs';
import { sceneOf, shortened } from './scene.mjs';

export const memoryFile = () => join(P.root, 'memory.jsonl');
const first = (text, most = 200) => String(text ?? '').split('\n').find((l) => l.trim() !== '')?.trim().slice(0, most) ?? '';
const tail = (text, most) => (text.length > most ? `(…)\n${text.slice(-most)}` : text);
const fileIn = (number, name) => { const f = join(taskFolder(number), name); return existsSync(f) ? readFileSync(f, 'utf8') : ''; };
const planOf = (number) => stripJournalSection(fileIn(number, 'plan.md')).trim();

// --- what is proven, and who says so ----------------------------------------------------------------
const wordsIn = (text) => new Set(simple(String(text ?? '')).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2));
// A finding, a hidden check or an entry of the screen is about a criterion when it holds most of its words. Nothing else links them.
export const isAbout = (criterion, text) => { const mine = [...wordsIn(criterion)]; const its = wordsIn(text); return mine.length > 0 && mine.filter((w) => its.has(w)).length / mine.length >= 0.6; };
const HEADING = /^#{1,6}\s+(?:done when|(?:acceptance )?criteria|crit[èe]res?\b.*|termin[ée]\b.*|fini quand.*)\s*:?\s*$/i;
// The boxes of the text, or the lines under "Done when", or the whole request as one.
export const criteriaIn = ({ body }) => {
  const boxes = criteriaOf(body); if (boxes.length > 0) return boxes; const lines = String(body ?? '').split('\n'); const at = lines.findIndex((l) => HEADING.test(l.trim()));
  const end = lines.findIndex((l, i) => i > at && /^#{1,6}\s/.test(l)); const listed = at < 0 ? [] : lines.slice(at + 1, end < 0 ? undefined : end).flatMap((l) => /^\s*(?:[-*+]|\d+[.)])\s+(\S.*)$/.exec(l)?.[1].trim() ?? []);
  return listed.length > 0 ? listed : ['everything that the request asks'];
};
// `found`: the last word of each step, { gave, version, text }. Said of another version, it proves nothing of this one.
export const criteriaNow = (texts, { flow, found = {}, version, screen = [], requirements = [] }) => {
  const word = (n) => (found[n]?.version === version ? found[n] : null); const readers = flow.filter((s) => JUDGES.includes(kindOf(s))); const those = (gave, list = readers) => list.filter((s) => word(s.step)?.gave === gave);
  const no = those('refused'); const whole = no.length > 0 ? [] : those('accepted', lastJudges(flow)).filter((s) => kindOf(s) === 'review').map((s) => s.step); const hidden = those('accepted').find((s) => kindOf(s) === 'hidden');
  return texts.map((text, i) => {
    const on = (said) => texts.length === 1 || isAbout(text, said); const against = no.find((s) => on(word(s.step).text)); const seen = screen.filter((c) => isAbout(text, c.criterion));
    const by = [...whole, ...(hidden && requirements.some((r) => r.file && on(r.requirement)) ? [hidden.step] : []), ...(seen.length > 0 && seen.every((c) => c.state === 'proven') ? ['the screen'] : [])];
    return { n: i + 1, text, ...(against ? { state: 'refused', by: against.step } : by.length > 0 ? { state: 'proven', by: [...new Set(by)].join(', ') } : { state: 'unproven' }) };
  });
};
// What is read at this moment: the change, the plan and the notes. What others deliver meanwhile does not make it another one.
const versionOf = (task, number, engine) => createHash('sha256').update(JSON.stringify([task.base ? changeOf(task.base) : '', planOf(number), engine.notes()])).digest('hex').slice(0, 24);
const proofsOf = (task, issue, version, engine) => {
  const { number } = issue; const flow = flowFor(task); const { found = {} } = task; const plan = flow.find((s) => kindOf(s) === 'plan'); const reader = flow.find((s) => kindOf(s) === 'spec'); const files = task.base ? engine.since(task.base).length : 0;
  const holds = (n) => found[n]?.gave === 'accepted' && found[n].version === version;
  return {
    criteria: criteriaNow(criteriaIn(issue), { flow, found, version, screen: task.screen, requirements: engine.requirements() }),
    obligations: obligationsOf({
      frame: isRequest(number) ? 'the person, who accepted its text' : 'the rules of this project for an issue',
      design: !plan ? 'the flow of its owner' : !task.reread && planOf(number) !== '' && (reader ? found[reader.step]?.gave === 'accepted' && reader.step : 'the proof of its graph'),
      build: files > 0 && `git, ${files} file(s)`, verify: holds('merge') && 'the checks, on the merged tree',
    }),
  };
};

// --- what a step gave -------------------------------------------------------------------------------
const LONG = 16_000;
const states = (proofs = []) => proofs.map((p) => `- ${p.name}: ${p.state}`).join('\n');
const requirementsText = (engine, gave) => engine.requirements().map((r) => `- ${r.file ? (gave === 'accepted' ? 'proven' : 'checked') : `NOT CHECKED${r.why ? ` (${r.why})` : ''}`}: ${r.requirement}`).join('\n');
// Never the text of a hidden check, nor the name of its file: the one who leads would tell it to the one who writes the code.
const textOf = (task, issue, { step, kind, gave, own = {} }, engine) => {
  const { number } = issue; const against = own.feedback || own.reread || own.lesson; if (['refused', 'failed'].includes(gave) && against) return against;
  const files = () => (task.base ? tryGit('diff', '--stat=100', `${task.base}...HEAD`).text : ''); const note = engine.notes()[step];
  return {
    plan: () => [planOf(number), task.route && `Its steps: ${routeText(task.route)}`, task.work === 'media' && 'Files alone are delivered: no code.'],
    test: () => [task.tests?.length > 0 && `Tests written: ${task.tests.join(', ')}`, task.red && `They fail before the code: ${task.red}`],
    hidden: () => [requirementsText(engine, gave) || 'No hidden check could be written.'], spec: () => ['The plan holds against the request.'],
    assets: () => [`In place: ${(task.assets ?? []).map((a) => a.path).join(', ') || 'nothing'}`], merge: () => [gave === 'accepted' ? `On the merged tree:\n${states(task.proofs)}` : 'The base was joined, and somebody has to read the work again.'],
    acceptance: () => [(task.screen ?? []).map((c) => `- ${c.state}: ${c.criterion} (${c.seen})`).join('\n') || 'There was nothing to see on the screen.'],
    review: () => { const minor = task.findings?.[step] ?? []; return [minor.length > 0 ? `It agrees, with minor remarks:\n${JSON.stringify(minor, null, 2)}` : 'It agrees.']; },
  }[{ security: 'review', code: 'make' }[kind] ?? kind]?.().filter(Boolean).join('\n\n') ?? [files() && `The work changes, so far:\n${files()}`, states(task.proofs), note && `Its note:\n${note}`].filter(Boolean).join('\n\n');
};
export const afterStep = (task, issue, what, engine) => {
  const { step, kind, gave, of, spent } = what; const version = versionOf(task, issue.number, engine); const text = (what.text ?? textOf(task, issue, what, engine)).slice(0, LONG);
  // What was said of the former plan, and of what was made from it, is over.
  const found = { ...(kind === 'plan' && gave === 'done' ? {} : task.found), [step]: { gave, version, text: text.slice(0, 3000) } }; const proven = provenIn(proofsOf({ ...task, found }, issue, version, engine));
  return { last: { step, kind, gave, text }, found, mind: noted(task.mind, { step, kind, gave, of, version, proven }), undecided: { at: Date.now(), ...(spent && { spent: true }) } };
};

// --- what it can do ---------------------------------------------------------------------------------
// It reads the last commit, where the steps leave their work: no link is followed there, `.git` is not in it, nor anything that is not of the
// repository. `at`: another commit, for who leads no step (src/mind/goal.mjs).
const inRepo = (path) => { const p = path.trim().replace(/^(?:\.\/)+/, '').replace(/\/+$/, ''); return p === '' || p === '.' ? '' : /^[/~:]|^[A-Za-z]:|(^|[\\/])\.\.([\\/]|$)|\0/.test(p) ? null : p; };
const bad = (text) => ({ text, bad: true }); const OUT = 'this is not a place of the repository: give a path from its root';
const entries = (where, at = 'HEAD') => gitList('ls-tree', '-z', '-l', at, ...where).map((l) => { const [, mode, , sha, size, name] = /^(\d+) (\w+) (\w+)\s+(\d+|-)\t([\s\S]*)$/.exec(l); return { mode, sha, size: Number(size) || 0, name }; });
export const read = ({ path, from = 1, to }, most, at = 'HEAD') => {
  const p = inRepo(path); if (p === null) return bad(OUT); const e = p === '' ? null : entries(['--', p], at).find((x) => x.name === p);
  if (p === '' || e?.mode === '040000') { const all = entries(p === '' ? [] : ['--', `${p}/`], at); return { text: `The folder ${p || 'at the root'} holds:\n${all.slice(0, 300).map((x) => `${x.name}${x.mode === '040000' ? '/' : ''}`).join('\n')}${all.length > 300 ? `\n(and ${all.length - 300} more)` : ''}` }; }
  if (!e) return bad(`no file "${p}" in the repository as this work has left it: \`find\` looks for words, and \`read\` of a folder lists it`);
  if (e.mode === '120000') return { text: `${p} is a link, to: ${git('cat-file', 'blob', e.sha)}` }; if (e.mode === '160000') return bad(`${p} is another repository`); if (e.size > 2 * 1024 ** 2) return bad(`${p} has ${e.size} bytes: \`find\` looks for words in it`);
  const text = tryGit('cat-file', 'blob', e.sha).raw; if (text.includes('\0')) return bad(`${p} is not a text, and has ${e.size} bytes`);
  const lines = text.replace(/\n$/, '').split('\n'); if (from > lines.length) return bad(`${p} has ${lines.length} lines`);
  let end = from - 1; let size = 0; const last = Math.min(to ?? lines.length, lines.length); while (end < last && (size === 0 || size + lines[end].length < most - 200)) { size += lines[end].length + 1; end += 1; }
  return { text: `${p}, lines ${from} to ${end} of ${lines.length}${end < last ? ': ask for the rest with `from`' : ''}\n${lines.slice(from - 1, end).join('\n')}` };
};
const FOUND = 80;
export const find = ({ words, in: where }, at = 'HEAD') => {
  const place = where === undefined ? '' : inRepo(where); if (place === null) return bad(OUT); const r = tryGit('grep', '-n', '-I', '-i', '-F', '-e', words, at, '--', ...(place === '' ? [] : [place])); if (r.code > 1) return bad(`git cannot look for that: ${first(r.output)}`);
  const lines = r.raw.split('\n').filter(Boolean).map((l) => l.slice(at.length + 1, 300 + at.length)); return { text: lines.length === 0 ? 'These words are nowhere there.' : `${lines.slice(0, FOUND).join('\n')}${lines.length > FOUND ? `\n(and ${lines.length - FOUND} more lines: look for something narrower)` : ''}` };
};
const change = (task, { path }) => {
  const p = path === undefined ? '' : inRepo(path); if (p === null) return bad(OUT); if (!task.base) return { text: 'Nothing was changed yet.' }; const at = [`${task.base}...HEAD`, '--', ...(p === '' ? [] : [`:(literal)${p}`])];
  const text = tryGit('diff', '--no-ext-diff', '--no-textconv', ...at).raw; if (text.trim() === '') return { text: p === '' ? 'Nothing was changed yet.' : `${p} is as it was at the start.` }; return { text: `${tryGit('diff', '--stat=100', ...at).text}\n\n${text}` };
};
const report = (task, issue, { step }, engine, most) => {
  const { number } = issue; const name = step.trim(); if (name === 'request') return { text: `${issue.title}\n\n${issue.body}` }; const flow = flowFor(task); const here = flow.find((s) => s.step === name); const kind = here ? kindOf(here) : name; const word = task.found?.[name];
  if (!here && !word && !['merge', 'assets'].includes(name)) return bad(`no step is called "${name}" here: ${['request', ...flow.map((s) => s.step), 'merge'].join(', ')}`);
  const notes = engine.notes()[name]; const part = (title, text) => text && `${title}\n${text}`; const said = (log, title) => part(title, tail(fileIn(number, log), Math.floor(most / 2)).trim());
  const more = { plan: () => [planOf(number), task.route && `Its steps: ${JSON.stringify(task.route, null, 1)}`], hidden: () => [part('What they check, which the code never sees:', requirementsText(engine, word?.gave))], merge: () => [said('checks.log', 'The end of the checks:')] }[kind]?.()
    ?? [part('Its note:', notes), MAKERS.includes(kind) && said('checks.log', 'The end of the last checks:'), kind === 'test' && said('red.log', 'How the tests failed before the code:'), said(`${name}.log`, 'The end of what its session said:')];
  const text = [word && kind !== 'plan' && `It ${{ accepted: 'accepted', refused: 'refused', failed: 'has made nothing that holds' }[word.gave] ?? 'was done'}.\n${word.text}`, ...more].filter(Boolean).join('\n\n'); return text.trim() === '' ? bad(`"${name}" was not played yet`) : { text };
};
const TRY = 5;
// In the sandbox of the checks, and the tree comes back as it was. What git ignores stays: the checks of the merged tree start from nothing.
const tried = async ({ command }, number, engine) => {
  if (engine.changes().length > 0) return bad('the tree holds work that is not finished'); doing({ doing: `the mind tries: ${command.replace(/\s+/g, ' ').slice(0, 120)}` });
  try {
    const r = await inSandbox(['/bin/sh', '-c', command], { minutes: TRY, trace: join(taskFolder(number), 'tried.log'), leave: () => isSteered(P.state, number) });
    return { text: `${r.cut ? `It did not end within ${TRY} minutes, and was cut.` : `It ended with ${r.code}.`}\n${r.output.trim() || 'It printed nothing.'}`, bad: false };
  } finally { engine.restore(engine.changes()); engine.handOver(); }
};
const consulted = async ({ who, question }, asks) => {
  const n = (await neighbours()).find((x) => x.name === who); const repo = machine().projects[P.name]?.repo;
  // Somebody else's agent is told the name of a project only when its owner named both.
  const { words, state } = await askNeighbour(who, question, { project: n && (n.circle !== 'outside' || n.projects?.includes(repo)) ? P.name : null, nap: async (ms) => { await sleep(ms); asks(); } });
  return { text: `${state === 'input-required' ? 'It answers with a question of its own:\n' : ''}${words}` };
};
const IS = { here: 'another Peer of this machine', fleet: 'a Peer of this fleet', outside: 'an agent of somebody else' };
// Who may be asked, and who takes work now: the program that gives it asks each again, under a contract (src/team/share.mjs).
const whoIsThere = async () => { try { const able = (await helpers(policy().repo)).filter((h) => h.team).map((h) => h.name); return (await neighbours()).map((n) => ({ name: n.name, does: [...(n.may.includes('consult') ? ['ask'] : []), ...(able.includes(n.name) ? ['give'] : [])], is: IS[n.circle] })).filter((n) => n.does.length > 0); } catch (e) { if (!(e instanceof Stop)) throw e; say(`nobody can be asked: ${first(e.message)}`); return []; } };

// --- who thinks -------------------------------------------------------------------------------------
// The one that `use.mind` names, or several, each asked when the one before does not answer. Without it, the one that writes: and when
// another model of this machine has just worked, that one, since the memory holds one at a time.
export const thinkers = (step) => { const all = settings(); const mine = minds(all); if (all.use.mind !== undefined || localEntry(mine[0]) === null || !step) return mine; const there = localEntry(agentNamed(step.agent, step.model)); return there === null ? mine : [textAgent(all, there)]; };
// A person who speaks is heard before each answer, and while it thinks: the question is then left.
export const talkTo = (agents, number, asks) => {
  const at = { by: null };
  const put = async (request) => {
    if (!at.by) { const r = await converseWith(agents, request); at.by = r.by; return r; }
    // Asked once whether it answers: to ask again before each look would take its conversation out of its memory.
    try { return await converse(at.by, request); } catch (e) { if (!(e instanceof HostFailure) || e instanceof Spent || request.signal.aborted) throw e; at.by = null; return put(request); }
  };
  at.talk = async (request) => {
    asks(); const left = new AbortController(); const watch = setInterval(() => { if (isSteered(P.state, number)) left.abort(); }, 1000);
    try { return await put({ ...request, role: 'mind', signal: left.signal }); } catch (e) {
      asks(); if (e instanceof Spent || e.person || !(e instanceof Stop)) throw e;
      throw new Error(first(e.message, 400));
    } finally { clearInterval(watch); }
  };
  return at;
};
// The one with the least room says how much is read, whichever answers.
export const limitsFor = (agents, looks) => { const context = Math.min(...agents.map((a) => a.context ?? LIMITS.context)); return { looks, context, answer: Math.max(LIMITS.answer, Math.min(16_000, Math.floor(context / 8))), result: Math.max(LIMITS.result, Math.min(24_000, Math.floor(context / 5))) }; };

// --- what it reads ----------------------------------------------------------------------------------
// Since the text that the work is made for now: what was done for a former one is over.
const nowOnly = (all) => all.slice(all.findLastIndex((e) => e.type === 'amended') + 1);
const STEPS = ['step-done', 'step-stopped'];
export const stepsDone = (journal, found = {}) => {
  const all = new Map(); for (const { type, facts: f } of nowOnly(journal)) if (STEPS.includes(type) && f.step !== 'ready') { const s = all.get(f.step) ?? { times: 0, refused: 0 }; s.times += 1; s.refused += f.refused ? 1 : 0; all.set(f.step, s); }
  return [...all].map(([step, s]) => ({ step, ...s, gave: found[step] ? `${found[step].gave}. ${first(found[step].text)}` : 'done, before the plan changed' }));
};
export const decidedBefore = (journal) => nowOnly(journal).flatMap(({ type, facts: f }, i, all) => {
  if (type !== 'decided' || f.reflex) return []; const then = all.slice(i + 1).find((e) => STEPS.includes(e.type) || e.type === 'decided');
  return [{ act: f.act + (f.to ? ` ("${f.to}")` : ''), why: f.why, ...(STEPS.includes(then?.type) && { gave: `"${then.facts.step}" ${then.facts.refused ? 'refused' : then.type === 'step-stopped' ? 'gave up' : 'was done'}` }) }];
});
const GAVE = { done: 'done', accepted: 'it agrees', refused: 'it refuses', failed: 'nothing that holds' };
const sceneFor = (task, issue, now, engine) => {
  const { number } = issue; const { last, undecided = {}, talk = [] } = task; const journal = engine.journal(); const most = machine().limits.spend?.work; const spent = spentOn(`${P.name} ${number}`);
  return sceneOf(task, flowNow(), now, {
    work: { name: nameOf(number), title: issue.title, text: issue.body, effort: engine.level }, ...proofsOf(task, issue, versionOf(task, number, engine), engine),
    done: stepsDone(journal, task.found), last: { step: last.step, gave: undecided.spent ? 'it has used all its tries' : GAVE[last.gave] ?? last.gave, text: last.text }, decided: decidedBefore(journal), said: talk, alone: engine.alone,
    left: { hours: engine.hours, ...(most ? { spend: `${moneyText(spent?.since === task.since ? spent.counted ?? 0 : 0)} of ${most}` } : {}) },
    facts: near(factsOf(memoryFile()), `${issue.title} ${issue.body} ${last.text.slice(0, 1000)}`, { most: 12 }), without: mayLookUp() ? {} : { look_up: 'nobody here may read the web' },
  });
};

// --- one decision -----------------------------------------------------------------------------------
const placeNow = (task, engine, who = []) => { const spent = Boolean(task.undecided?.spent); return { at: task.last.step, spent, ...(spent && { feedback: task.last.text }), web: engine.web, free: policy().steps === 'auto', acts: leftOf(task.mind, engine.level, policy().mind.acts), who, paths: task.base ? engine.since(task.base) : [] }; };
// Whom it chose was there when it chose: whether it still is, the one who gives it asks (src/team/share.mjs).
export const moveFor = (task, engine, entry) => { const now = placeNow(task, engine, entry.act === 'give' ? [{ name: entry.args.to, does: ['give'] }] : []); return entry.reflex ? reflex(task, flowNow(), now, entry.spent) : moved(task, flowNow(), entry, now); };

const short = ({ act, args = {}, bad: no }) => `${act} ${Object.values(args).join(', ').replace(/\s+/g, ' ')}`.trim().slice(0, 160) + (no ? ' (gave nothing)' : '');
export const thought = async (task, issue, engine) => {
  const { number } = issue; const began = Date.now(); const { last } = task;
  const written = (entry, model) => {
    const move = moveFor(task, engine, entry); const { act, args, why, reflex: silent, seen = [], refused = [], spent } = entry; const moves = !(move.rests || move.asks || move.stops);
    return { at: Date.now(), act: silent ? 'next' : act, ...(silent ? { reflex: silent } : { args, why }), spent, facts: { after: last.step, act: silent ? 'next' : act, why: silent ? null : why, to: moves ? move.write.stage ?? task.stage : null, steps: act === 'steps' ? args.steps.map((s) => s.step) : null, refused: refused.map((r) => ({ act: r.act, why: first(r.why, 300), law: r.law ?? null })), seen: seen.map(short), reflex: silent ?? null, model, tokens: { in: spent.in, out: spent.out }, seconds: Math.round((Date.now() - began) / 1000) } };
  };
  const nobody = (why, spent = { calls: 0, in: 0, out: 0 }, model = null) => written({ reflex: why, spent }, model);
  if (policy().decide !== 'model') return nobody('the settings say "decide: flow"');
  let agents; try { agents = thinkers(flowFor(task).find((s) => s.step === last.step)); } catch (e) { return nobody(`no model can decide: ${first(e.message)}`); }
  // What a person says cuts it, in its own words: `decide` only lets a Stop through.
  let cut; const asks = () => { try { engine.asks(); } catch (e) { cut = e; throw new Stop('a person spoke about this task'); } };
  const named = (a) => a.entry ?? a.model; const thinker = talkTo(agents, number, asks); const limits = limitsFor(agents, policy().mind.looks); const now = placeNow(task, engine, await whoIsThere()); const scene = sceneFor(task, issue, now, engine);
  const session = (as, more, holes) => engine.session(as, more, holes); const note = (facts) => engine.note('research', facts);
  const acts = {
    read: (a) => read(a, limits.result), find: (a) => find(a), change: (a) => change(task, a), report: (a) => report(task, issue, a, engine, limits.result), try: (a) => tried(a, number, engine), consult: (a) => consulted(a, asks),
    look_up: async ({ question }) => { const r = await lookUp(question, session, note); return r.failed ? bad(r.failed) : { text: r.words }; },
    tell: ({ words }) => { engine.note('said', { by: 'mind', words }); say(`${nameOf(number)}: ${words}`); return { text: '' }; },
  };
  const play = async ({ name, args }) => {
    asks(); doing({ doing: `the mind looks: ${name}` });
    try { return await acts[name](args); } catch (e) { asks(); if (!(e instanceof Stop) || e instanceof Spent || e.person || (e instanceof HostFailure && !['consult', 'look_up'].includes(name))) throw e; return bad(first(e.message, 400)); } finally { doing({ doing: 'the mind decides what comes next' }); }
  };
  say(`${nameOf(number)}: what comes after "${last.step}" is decided by ${agents.map(named).join(', or ')}`); doing({ doing: `the mind decides what comes next, with ${named(agents[0])}` });
  let heard = true; const talk = (request) => { if (heard) { heard = false; writeFileSync(join(taskFolder(number), 'scene.md'), request.messages[0].text); } return thinker.talk(request); };
  let found; try { found = await decide({ scene, prompt: readFileSync(join(APP, 'prompts/mind.md'), 'utf8'), talk, play, memory: memoryOf(memoryFile()), limits }); asks(); } catch (e) { throw cut ?? e; }
  return written(found, thinker.by ? named(thinker.by) : null);
};
