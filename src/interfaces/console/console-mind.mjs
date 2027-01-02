// WHAT THE MIND OF A WORK DECIDED, for the page: what it saw, what it chose and why, what a law refused, what it cost, and the words
// said to it and by it. The same as `peer mind` and `peer memory`, and docs/engine/mind.md says what each of them is.

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { machine, Stop, stop } from '../../config.mjs';
import { P, policy, readTask, useProject } from '../../host.mjs';
import { factsOf, forget } from '../../mind/memory.mjs';
import { canTell, leads, unheard } from '../../mind/said.mjs';
import { memoryFile } from '../../mind/work.mjs';
import { spentOn } from '../../models/spend.mjs';
import { nameOf, standsAt } from '../../rules.mjs';
import { journalHere } from '../../steer.mjs';
import { secretIn } from '../../trust.mjs';
import { oneLine } from './console-rules.mjs';

// The last ones are read; "peer mind" has them all.
const MOST = 100;
// Words that somebody wrote keep their lines.
const said = (text, most = 4000) => { const t = String(text ?? ''); return secretIn(t) ? '(hidden: it looks like a secret)' : t.slice(0, most); };
const lines = (all, most = 400) => (Array.isArray(all) ? all : []).slice(0, 40).map((x) => oneLine(x, most)); const whole = (n) => (Number.isFinite(n) ? n : 0);
const number = (at) => { const t = Date.parse(at); return Number.isNaN(t) ? 0 : t; };
const ACTS = ['next', 'steps', 'back', 'give', 'ask', 'stop'];
const decided = ({ at, facts: f }) => ({
  at: number(at), after: oneLine(f.after, 60), nobody: Boolean(f.reflex), act: ACTS.includes(f.act) ? f.act : 'next', to: f.to ? oneLine(f.to, 60) : null, why: oneLine(f.reflex ?? f.why, 600), steps: lines(f.steps, 60), seen: lines(f.seen, 200),
  refused: (f.refused ?? []).slice(0, 40).map((r) => ({ act: oneLine(r.act, 40), why: oneLine(r.why, 400), law: Number.isInteger(r.law) ? r.law : null })), seconds: whole(f.seconds), used: f.model ? { model: oneLine(f.model, 100), in: whole(f.tokens?.in), out: whole(f.tokens?.out) } : null,
});
const spoken = ({ at, facts: f }) => ({ at: number(at), by: ['person', 'mind', 'peer'].includes(f.by) ? f.by : 'peer', words: said(f.words), asks: Boolean(f.asks), options: lines(f.options) });
// Pure: the lines of a journal that the page shows, in the order in which they happened. A question is written just before the decision
// that asks it: it is read just after.
export const momentsOf = (entries) => entries.filter((e) => ['decided', 'said'].includes(e.type)).map((e) => (e.type === 'said' ? spoken(e) : decided(e)))
  .reduce((all, m) => { const last = all.at(-1); if (m.act === 'ask' && last?.by === 'mind' && last.asks) all.splice(-1, 0, m); else all.push(m); return all; }, []);

// Whether words may be told now, and why not, in one word for the page: the sentence of `peer tell` names commands.
const deaf = (id, task) => {
  try { canTell(id, 'x'); return null; } catch (e) {
    if (!(e instanceof Stop)) throw e;
    return task.work === 'production' ? 'made' : !leads(task) ? 'flow' : ['open', 'closed'].includes(standsAt(task)) || task.stopped?.delivered ? 'over' : task.branch ? 'unread' : 'new';
  }
};
// → null when this project has no such task, or when it has none of its own: each piece of a goal has one.
export const mindOf = (project, id, by = null) => {
  useProject(project); if (!existsSync(join(P.state, id, 'task.json'))) return null;
  const task = readTask(id); if (task.goal || task.stage === 'goal') return null; const all = momentsOf(journalHere(id)); const choices = all.filter((m) => m.after !== undefined); const sum = (f) => choices.reduce((n, d) => n + f(d), 0);
  const on = spentOn(`${project} ${id}`); const { question, options } = task.stopped ?? {}; const { spend } = machine().limits;
  return {
    project, number: id, name: nameOf(id), by, led: leads(task), stage: task.stage, deciding: task.undecided && !task.stopped ? oneLine(task.last?.step ?? task.stage, 60) : null, waits: question ? { words: said(question), options: lines(options) } : null, unread: unheard(id, task), deaf: deaf(id, task),
    earlier: Math.max(0, all.length - MOST), moments: all.slice(-MOST), sum: { decisions: choices.length, nobody: sum((d) => (d.nobody ? 1 : 0)), refused: sum((d) => d.refused.length), seconds: sum((d) => d.seconds) },
    cost: { in: sum((d) => d.used?.in ?? 0), out: sum((d) => d.used?.out ?? 0), money: on?.money ?? 0, currency: machine().currency, limit: spend?.work || null },
  };
};
// For whoever sees their own sessions, and not the machines: which model answered, what it cost and who the neighbours are stay with
// those who run them. What it wrote of giving a step away names them, so that it was given is all that is said.
const ABROAD = ['give', 'consult'];
export const withoutMachines = (m) => ({
  ...m, cost: null, moments: m.moments.map((x) => ('used' in x ? { ...x, used: null, why: x.act === 'give' ? '' : x.why, seen: x.seen.filter((s) => !ABROAD.includes(s.split(' ')[0])), refused: x.refused.map((r) => (ABROAD.includes(r.act) ? { ...r, why: '' } : r)) } : x)),
});

// --- what is remembered of the project ---------------------------------------------------------------
export const memoryOf = (project, repo) => {
  useProject(project); const time = (v) => (v ? number(v) : null);
  return { project, repo, led: policy().decide === 'model', facts: factsOf(memoryFile()).map((f) => ({ n: f.n, fact: oneLine(f.fact, 300), from: oneLine(f.from, 200), at: time(f.at) ?? 0, used: time(f.used), outside: f.outside === true })) };
};
export const canForget = (project, n) => { useProject(project); if (!/^[1-9]\d{0,8}$/.test(n) || !factsOf(memoryFile()).some((f) => f.n === Number(n))) stop(`no fact ${n} is remembered here: it may have been forgotten already`); };
export const forgetHere = (project, n) => { canForget(project, n); forget(memoryFile(), Number(n)); };
