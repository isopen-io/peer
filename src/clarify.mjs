// THE CLARIFICATION of a request made without an issue: the model reads the repository, then either asks what only
// the person can say, or writes what it understood. Nothing is developed before the person accepts that text.

import { rmSync } from 'node:fs';
import { basename, join } from 'node:path';
import { HostFailure, Stop } from './config.mjs';
import { baseRef, ensureWorkTree, fetchBase, freshNotes, git, inTree, now, P, policy, project, readFromAgent, say, usePart } from './host.mjs';
import { ask } from './pipeline.mjs';
import { QUESTIONS, readProposal, readQuestions, transcript } from './rules.mjs';
import { note, requestOf, unanswered } from './requests.mjs';

const ROUNDS = 3; const TRIES = 3;

const reply = async ({ number, events, rounds, part }) => {
  const { issues } = project();
  if (part) usePart(part);
  const { agent, model } = policy().flow[0];
  const sections = `Required sections of request.md, in this order: ${issues.required_sections.map(([n]) => `"## ${n}"`).join(', ')}.`;
  const over = rounds >= ROUNDS ? 'You have asked enough questions. Write `.peer-task/request.md` now, and say under `## Assumptions` what you decided without an answer.' : `You may ask, ${QUESTIONS} questions at most.`;
  let refused = '';
  for (let attempt = 1; attempt <= TRIES; attempt += 1) {
    freshNotes();
    await ask({ issue: { number, title: 'what a person asks for, and the conversation so far', body: transcript(events) } }, { step: 'clarify', kind: 'clarify', agent, model }, [sections, over, refused].filter(Boolean).join('\n\n'));
    const questions = readFromAgent('questions.json'); const written = readFromAgent('request.md');
    const read = written !== null ? readProposal(written, issues)
      : questions !== null ? (rounds >= ROUNDS ? { problem: 'No more questions: write `.peer-task/request.md`.' } : readQuestions(questions))
        : { problem: 'You wrote neither `.peer-task/questions.json` nor `.peer-task/request.md`.' };
    if (!read.problem) return read.questions ? { type: 'asked', questions: read.questions } : { type: 'proposed', revision: events.filter((e) => e.type === 'proposed').length + 1, title: read.title, body: read.body };
    refused = read.problem;
    say(`${number}: ${refused.split('\n')[0]}`);
  }
  return { type: 'failed', text: `the model gave no usable answer after ${TRIES} tries. Say it in other words, or with an example.` };
};

export const clarify = async (id) => {
  const request = requestOf(P.name, id);
  if (request.status !== 'thinking') return request;
  now({ project: P.name, number: id, title: 'your request', stage: 'clarify', doing: 'reading the repository' });
  // Its own tree, always the base branch: a task may be waiting in the other one.
  const said = await inTree('ask', async () => {
    try {
      rmSync(join(P.common, 'worktrees', basename(P.work), 'index.lock'), { force: true });
      fetchBase(); ensureWorkTree();
      git('checkout', '-q', '-f', '--detach', baseRef()); git('clean', '-ffdxq');
      return await reply(request);
    } catch (e) {
      // This machine failed: the message stays unanswered, and is taken again.
      if (!(e instanceof Stop) || e instanceof HostFailure) throw e;
      return { type: 'failed', text: e.message.slice(0, 2000) };
    }
  });
  note(P.name, id, { ...said, read: request.events.length });
  say(`${id}: ${{ asked: 'questions for you', proposed: 'a proposal for you', failed: 'no answer' }[said.type]}`);
  return requestOf(P.name, id);
};

// Everyone who waits for an answer, oldest first. A failure here never stops the task that lets them in.
export const answerAll = async () => {
  for (const { number } of unanswered(P.name)) {
    try { await clarify(number); } catch (e) { say(`${number}: not answered yet, ${e.message.slice(0, 300)}`); }
  }
};
