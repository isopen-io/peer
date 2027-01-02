// A QUESTION ABOUT A PROJECT, asked by another agent and answered by a session that only reads: no web, no tool lent from outside, and no
// file that it may change. Its words come from somebody else, so what the session writes is read by a program before it leaves: an
// answer that holds what looks like a secret does not leave at all.

import { rmSync } from 'node:fs';
import { basename, join } from 'node:path';
import { HostFailure, Stop } from '../config.mjs';
import { ifOnline } from '../hindrance.mjs';
import { agentNamed, baseRef, ensureWorkTree, fetchBase, freshNotes, git, inTree, isAside, P, policy, readFromAgent, say } from '../host.mjs';
import { ask } from '../pipeline.mjs';
import { kindOf } from '../rules.mjs';
import { secretIn } from '../trust.mjs';
import { answerHere, noAnswer, waitingQuestions } from './desk.mjs';

const MOST = 20_000;
// The step that lends its agent: the review, or another one that reads. What reaches the web could carry the code away.
const reader = () => { const { flow } = policy(); return [...flow.filter((s) => kindOf(s) === 'review'), ...flow].find((s) => { const a = agentNamed(s.agent, s.model); return !a.web && Object.keys(a.mcp ?? {}).length === 0; }) ?? null; };
const answered = (q) => inTree('ask', async () => {
  rmSync(join(P.common, 'worktrees', basename(P.work), 'index.lock'), { force: true }); try { ifOnline(fetchBase); } catch (e) { if (!isAside()) throw e; }
  ensureWorkTree(); git('checkout', '-q', '-f', '--detach', baseRef()); git('clean', '-ffdxq'); freshNotes(); const as = reader(); if (!as) return { why: 'no agent here reads without the web: this project cannot be consulted' };
  await ask({ issue: { number: 0, title: `a question from ${q.by}`, body: q.words }, base: baseRef() }, { step: 'consult', kind: 'consult', agent: as.agent, model: as.model });
  const words = readFromAgent('answer.md')?.trim(); if (!words) return { why: 'the session wrote no answer' }; const secret = secretIn(words); return secret ? { why: `the answer held what looks like ${secret}: it stayed here` } : { words: words.slice(0, MOST) };
});
// The questions that wait for this project, oldest first. What this machine fails at stays, and is taken again.
export const answerQuestions = async () => {
  for (const q of waitingQuestions(P.name)) {
    try { const { words, why } = await answered(q); if (words) answerHere(q.id, words); else noAnswer(q.id, why); say(`${q.id}: ${words ? `an answer for ${q.by}` : `no answer for ${q.by}, ${why}`}`); } catch (e) {
      if (!(e instanceof Stop) || e instanceof HostFailure) { say(`${q.id}: not answered yet, ${e.message.slice(0, 300)}`); continue; } noAnswer(q.id, 'the session failed here'); say(`${q.id}: no answer for ${q.by}, ${e.message.split('\n')[0].slice(0, 300)}`);
    }
  }
};
