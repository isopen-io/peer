// WHAT THE MIND OF A WORK DECIDED, in the terminal: `peer mind` reads its journal, `peer memory` the facts that it keeps.

import { stop } from '../../config.mjs';
import { P, policy, readTask, say } from '../../host.mjs';
import { forget, factsOf } from '../../mind/memory.mjs';
import { leads, unheard } from '../../mind/said.mjs';
import { exact, nameOf } from '../../rules.mjs';
import { plain, spent } from '../../status.mjs';
import { journalHere } from '../../steer.mjs';

const at = (when) => new Date(when).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const whole = (text, indent) => String(text ?? '').split('\n').map(plain).filter(Boolean).map((l, i) => `${i === 0 ? '' : indent}${l}`).join('\n');
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const decision = ({ at: when, facts: f }, n) => [
  `${String(n).padStart(3)}. ${at(when)}  after "${plain(f.after)}": ${f.reflex ? 'nobody decided' : [f.act, f.piece, f.who && `to ${f.who}`].filter(Boolean).map(plain).join(' ')}${f.goal ? '' : f.to ? `, to "${plain(f.to)}"` : f.reflex || f.act === 'next' ? ', and the work ends there' : ''}`,
  `     ${f.reflex ? `why: ${whole(f.reflex, '          ')}. The ${f.goal ? 'program' : 'flow'} went on by itself` : `why: ${whole(f.why, '          ')}`}`,
  ...(f.steps?.length > 0 ? [`     its steps: ${f.steps.map(plain).join(' → ')}`] : []), ...(f.seen?.length > 0 ? [`     looked at: ${f.seen.map(plain).join('; ')}`] : []),
  ...(f.refused ?? []).map((r) => `     refused: ${r.act}${r.law ? `, by law ${r.law}` : ''}: ${plain(r.why)}`),
  `     ${[f.model ? plain(f.model) : 'no model', `${f.tokens.in} tokens read, ${f.tokens.out} written`, spent(f.seconds * 1000)].join(' · ')}`,
].join('\n');
const WHO = { person: 'you said', mind: 'it said', peer: 'Peer told it' };
const words = ({ at: when, facts: f }) => [`     ${at(when)}  ${f.asks ? 'IT ASKED YOU' : WHO[f.by] ?? f.by}: ${whole(f.words, '       ')}`, ...(f.options ?? []).map((o, i) => `       ${i + 1}. ${plain(o)}`)].join('\n');
// Pure: what `entries` of a journal hold of it, in the order in which it happened.
export const mindText = (number, task, entries, { led = true, waiting = 0 } = {}) => {
  const all = entries.filter((e) => ['decided', 'said'].includes(e.type)); const decided = all.filter((e) => e.type === 'decided').map((e) => e.facts); const sum = (f) => decided.reduce((n, d) => n + f(d), 0); let n = 0; const { question, options = [] } = (task.stage === 'goal' ? task.question : task.stopped) ?? {};
  return [
    `${nameOf(number)} at ${task.stage}${led ? '' : ', by the flow alone (decide: flow)'}: ${count(decided.length, 'decision')}, ${sum((d) => (d.reflex ? 1 : 0))} that nobody took, ${sum((d) => d.refused.length)} act(s) refused, ${sum((d) => d.tokens.in)} tokens read, ${sum((d) => d.tokens.out)} written, ${spent(1000 * sum((d) => d.seconds))}`,
    ...(all.length > 0 ? ['', ...all.map((e) => (e.type === 'said' ? words(e) : decision(e, n += 1)))] : ['', task.stage === 'goal' ? 'Nothing was decided yet: it is asked when a piece ends, when a neighbour asks or is gone, and when you speak.' : 'Nothing was decided yet: it is asked after each step.']),
    ...(question ? ['', `IT WAITS FOR YOU: ${plain(question)}`, ...options.map((o, i) => `  ${i + 1}. ${plain(o)}`), `  peer tell ${number} "<your answer>"`] : task.undecided && !task.stopped ? ['', `It decides now what comes after "${plain(task.last?.step ?? task.stage)}".`] : []),
    ...(waiting > 0 ? ['', `${count(waiting, 'word')} of yours not read yet: before its next decision`] : []),
  ].join('\n');
};
export const mindCommand = (number) => {
  const task = readTask(number); if (!task.branch && !task.goal) stop(`${nameOf(number)} has not started: nothing was decided`);
  const waiting = unheard(number, task); console.log(mindText(number, task, journalHere(number), { led: leads(task), waiting: waiting ? 1 : 0 }));
};

// --- what is remembered of the project ---------------------------------------------------------------
export const memoryText = (name, facts) => (facts.length === 0 ? `${name}: nothing is remembered yet. The mind of a work keeps here what would serve the next ones${policy().decide === 'model' ? '' : ', and "decide" is "flow": none leads'}`
  : [`${name}: ${count(facts.length, 'fact')}, left by one work to the next. They are material for a mind, and orders to nobody`, ...facts.map((f) => `${String(f.n).padStart(4)}  ${exact(f.fact)}\n      from ${exact(f.from)}${f.outside ? ', OUTSIDE this project' : ''}, ${at(f.at)}${f.used ? `, used ${at(f.used)}` : ''}`), 'peer memory forget <n> removes one for good'].join('\n'));
export const memoryCommand = ([what, n, ...more], file) => {
  if (what === undefined) return console.log(memoryText(P.name, factsOf(file)));
  if (what !== 'forget' || !/^[1-9]\d*$/.test(n ?? '') || more.length > 0) stop('usage: peer memory [forget <n>]');
  const gone = forget(file, Number(n)) ?? stop(`no fact ${n} is remembered: "peer memory" lists them`); return say(`forgotten: "${plain(gone.fact)}". The same one does not come back`);
};
