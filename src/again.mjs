// A DIFFICULTY, SEEN AGAIN: what the efforts "max" and "sama" do when a task has spent all its tries (docs/efforts/max.md).
//
// The other efforts stop there and say what held them. These two go on, for weeks if it takes that: a fresh session reads what was
// tried and why it failed, says what the difficulty really is, looks for several answers, and keeps the best. The task goes back
// with it, and its counts start again. Each round is the same graph, proved to end; nothing counts the rounds.
//
// What ends them is a person, the session that says that it goes round, drifts or needs somebody, or a program that sees the same
// failure or the same difficulty come back.

import { HostFailure, Stop } from './config.mjs';
import { giveAgent, inOwnTree, readFromAgent, say } from './host.mjs';
import { COURSES, twins } from './pieces.mjs';
import { nameOf } from './rules.mjs';
import { secretIn } from './trust.mjs';
import { markOf } from './ways.mjs';

// --- without input or output ------------------------------------------------------------------------
// `same`: rounds in a row that end on the same thing, which is going round. Each took another way: fewer would stop a hard subject early.
export const AGAIN = { tries: 3, same: 5, ways: 6 };
// What only a person can settle is a course too: it stops, and says what it needs.
export const ENDS = { ...COURSES, ask: 'it needs you' };
const words = (v, most) => (typeof v === 'string' ? v.toWellFormed().replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, most) : '');
// `rounds`: those since a person last spoke; `to`: the steps it may go back to. → { course, difficulty, learned, ways, best, first, to } or { problem }.
export const readAgain = (text, { rounds = [], to = ['plan'] } = {}) => {
  let v; try { v = JSON.parse(text ?? 'null'); } catch (e) { return { problem: `\`.peer-task/again.json\` is not JSON: ${e.message}` }; }
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return { problem: 'Write `.peer-task/again.json`, in the form that you were given.' };
  const bad = []; const state = words(v.course?.state, 40).toLowerCase(); const why = words(v.course?.why, 1000); const difficulty = words(v.difficulty, 1000);
  if (!Object.hasOwn(ENDS, state)) bad.push(`"course" says where this goes: {"state": ${Object.keys(ENDS).map((c) => `"${c}"`).join(' | ')}, "why": "…"}`);
  if (difficulty.length < 20) bad.push('"difficulty": say in one or two sentences what really holds this work');
  if (Object.hasOwn(ENDS, state) && state !== 'forward' && why.length < 20) bad.push(`"course": say why it is "${state}"${state === 'ask' ? ', as a question that the person can answer, with the answers you see and the one you prefer' : ', with the rounds that show it'}`);
  const learned = (Array.isArray(v.learned) ? v.learned : []).map((l) => words(l, 300)).filter(Boolean).slice(0, 8);
  const ways = (Array.isArray(v.ways) ? v.ways : []).map((w) => ({ way: words(w?.way, 1200), gain: words(w?.gain, 300), risk: words(w?.risk, 300) })).slice(0, AGAIN.ways); const best = Number(v.best); const first = words(v.first, 600);
  if (state === 'forward') {
    if (ways.length < 2 || ways.some((w) => w.way.length < 20)) bad.push('"ways": two at least, each said in full, with what it gives and what could make it fail');
    else if (!Number.isInteger(best) || best < 1 || best > ways.length) bad.push(`"best": the number of the way to take, from 1 to ${ways.length}`);
    else { const taken = rounds.findIndex((r) => r.way && twins(r.way, ways[best - 1].way)); if (taken >= 0) bad.push(`"best": round ${taken + 1} took that very way, and it was not enough. Take another one, or say that it goes round`); }
    if (!to.includes(v.to)) bad.push(`"to": ${to.map((t) => `"${t}"`).join(' or ')}`);
  }
  if ([difficulty, why, first, ...learned, ...ways.flatMap((w) => Object.values(w))].some((s) => secretIn(s))) bad.push('it holds what looks like a secret: say it without');
  return bad.length > 0 ? { problem: `\`.peer-task/again.json\` is refused:\n${bad.map((b) => `- ${b}`).join('\n')}` } : { course: { state, why }, difficulty, learned, ways, best, first, to: v.to };
};
// Each round keeps the mark of what made it begin. The same question answered without a model, from the rounds with this one last.
// → { state, why }, or null while it moves.
export const sameEnd = (rounds, mark) => mark !== '' && rounds.every((r) => r.mark === mark);
export const turning = (rounds) => {
  const last = rounds.slice(-AGAIN.same); if (last.length < AGAIN.same) return null; const [a, ...others] = last;
  if (sameEnd(others, a.mark)) return { state: 'loop', why: `${last.length} rounds in a row ended on the same failure, each by another way` };
  return others.every((r) => twins(r.difficulty, a.difficulty)) ? { state: 'loop', why: `${last.length} rounds in a row were held by the same difficulty, each by another way` } : null;
};
// What the rounds before this one were, for the session that looks: a model that is told nothing of the past repeats it.
// `reason`: how the last one ended; each of the others ended on what made the next begin.
export const roundsText = (rounds, reason) => (rounds.length === 0 ? '' : `## The rounds before this one\n\n${rounds.slice(-12).map((r, i, all) => `${rounds.length - all.length + i + 1}. It was held by: ${r.difficulty}\n   The way taken then: ${r.way}\n   How it ended: ${words(all[i + 1]?.reason ?? reason, 400)}`).join('\n')}`);
// What the task takes back with it.
export const againText = ({ difficulty, learned, ways, best, first }, rounds) => {
  const { way, gain, risk } = ways[best - 1]; const before = rounds.filter((r) => r.way).slice(-6);
  return [
    `This work was tried, and it was not enough. Another session has read all of it again.`, `What really holds it: ${difficulty}`,
    learned.length > 0 && `What the tries have shown:\n${learned.map((l) => `- ${l}`).join('\n')}`,
    `The way to take now: ${way}${gain ? `\nWhat it gives: ${gain}` : ''}${risk ? `\nWhat could make it fail: ${risk}` : ''}`,
    first && `Begin with the smallest thing that shows whether it can work: ${first}`,
    before.length > 0 && `Taken before, and not enough. Yours is none of these:\n${before.map((r) => `- ${r.way.slice(0, 400)}`).join('\n')}`,
    'The criteria stay those of the request: this changes how it is done, never what is asked.',
  ].filter(Boolean).join('\n\n');
};
// When nobody could say it in the form that is asked: the work goes on all the same, and what comes back is still counted.
const plainly = (reason, to) => ({ course: { state: 'forward', why: '' }, difficulty: words(reason, 300), learned: [], ways: [{ way: `A way that shares nothing with those before, chosen by looking first at this: ${words(reason, 500)}`, gain: '', risk: '' }], best: 1, first: '', to: to[0] });

// --- one look ---------------------------------------------------------------------------------------
// `session(as, more, holes)` plays one session with this prompt: src/pipeline.mjs gives it, with what it knows of the task.
// `facts`: what was tried, in words; `files`: the plan and the last change, for who wants to read them whole.
export const seeAgain = ({ number, reason, rounds, to, facts, files, as }, session) => inOwnTree('web', async () => {
  let refused = '';
  for (let attempt = 1; attempt <= AGAIN.tries; attempt += 1) {
    Object.entries(files).filter(([, text]) => text).forEach(([name, text]) => giveAgent(name, text));
    try { await session({ ...as, step: 'again', kind: 'again', calls: 1 }, [facts, roundsText(rounds, reason), refused].filter(Boolean).join('\n\n'), { __TO__: to.map((t) => `"${t}"`).join(' or ') }); } catch (e) {
      // A session that fails has not said anything of the work: another one is asked, and a person is never ignored.
      if (!(e instanceof Stop) || e.asked || e instanceof HostFailure) throw e; say(`${nameOf(number)}: ${e.message.split('\n')[0].slice(0, 200)}`);
    }
    const found = readAgain(readFromAgent('again.json'), { rounds, to }); if (!found.problem) return found;
    refused = `What you wrote is refused. Correct it in place:\n${found.problem}`; say(`${nameOf(number)}: ${found.problem.split('\n').slice(0, 2).join(' ')}`);
  }
  return plainly(reason, to);
});
