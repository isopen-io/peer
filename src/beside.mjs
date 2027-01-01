// THE INVESTIGATORS: work that only reads, beside the task under way. `peer design`, `peer draft` and `peer review`.
//
// They claim nothing, and write in a tree and sandboxes of their own. The model stays the one the task put in memory: it
// is shared, never changed. Before each call they look at the machine, and wait as long as the task needs all of it.

import { rmSync } from 'node:fs';
import { basename, join } from 'node:path';
import { HOME, machine, same, stop } from './config.mjs';
import { hindrances, ifOnline } from './hindrance.mjs';
import { activity, agentNamed, alone, aside, baseRef, cloneGit, ensureWorkTree, engineReady, fetchBase, freshNotes, git, inTree, lives, localEntry, modelChanging, P, policy, run, say, served, sleep, tryGit, wanted } from './host.mjs';
import { ask } from './pipeline.mjs';
import { engineFor, kindOf, nameOf, readReview, visible } from './rules.mjs';
import { exclusively, take } from './slots.mjs';
import { investigatorsFor, memoryHere, tierOf } from './tiers.mjs';

const LOCK = join(HOME, 'look.pid'); const EVERY = 15_000; const STARTS = 3;

// → null, or why it stands back. Heat, a low battery and a full disk send it away first: the task itself goes on.
export const keepsBack = ({ lent, changing, found, answers }) => {
  if (lent) return 'the memory is lent to a generator';
  if (changing) return 'the model is about to change';
  return found[0]?.text ?? (answers ? null : 'the model is busy or not loaded');
};
// The step that lends its agent: the first one, or the review. The model of either may run on another machine.
export const reader = (kind) => { const { flow } = policy(); return flow.find((s) => kindOf(s) === kind) ?? { ...flow[0], prompt: undefined }; };
const whyNot = async (kind) => {
  const m = machine(); const as = reader(kind); const agent = agentNamed(as.agent, as.model); const here = localEntry(agent) !== null; const name = wanted(); const there = served();
  const seen = { lent: here && name === null, changing: here && (modelChanging() || Boolean(name !== null && there && !same(there.engine, engineFor(m, name)))), found: hindrances(m.limits, { isPaused: () => false }), answers: true };
  // Asked last: it takes a moment of the model that the task is using.
  return keepsBack(seen) ?? keepsBack({ ...seen, answers: await engineReady({ agent }) });
};

// Its own tree, on the base branch, whatever a task left in the other one.
// `tree`: whoever may work at the same time as another one has a tree of its own.
export const fromBase = (work, tree = 'look') => inTree(tree, async () => {
  rmSync(join(P.common, 'worktrees', basename(P.work), 'index.lock'), { force: true });
  ifOnline(fetchBase); ensureWorkTree();
  git('checkout', '-q', '-f', '--detach', baseRef()); git('clean', '-ffdxq');
  return work();
});
const modelNow = () => JSON.stringify([wanted(), served()?.since]);
// `work` receives a function to call before each of its later calls to the model.
export const investigate = async (work, { why = whyNot, nap = sleep, model = modelNow, kind } = {}) => {
  const doing = activity();
  if (!doing) return alone(() => fromBase(() => work()));
  const m = machine(); const tier = tierOf(memoryHere(), m.tier);
  if (investigatorsFor(tier) === 0) stop(`${doing.number ? nameOf(doing.number) : 'another command'} is under way, and on this machine (profile ${tier}) Peer does one thing at a time: "peer pause", then wait for it to end`);
  if (!take(LOCK, (pid) => !lives(pid))) stop('another question is already being worked out beside the task: one at a time');
  aside('look');
  const turn = async () => {
    for (let told = ''; ; await nap(EVERY)) {
      const reason = await why(kind); if (reason === null) return;
      if (reason !== told) { say(`waiting: ${reason}. Ctrl-C leaves, the task goes on`); told = reason; }
    }
  };
  try {
    say(`${doing.number ? nameOf(doing.number) : 'another command'} is under way: this goes on beside it, and both are slower`);
    for (let start = 1; ; start += 1) {
      await turn(); const before = model();
      try { return await fromBase(() => work(turn)); } catch (e) { if (start >= STARTS || model() === before) throw e; say('the task changed the model meanwhile: this starts again'); }
    }
  } finally { rmSync(LOCK, { force: true }); }
};

// --- a review asked by hand ---------------------------------------------------------------------------
// Only a branch of the project itself: whoever can push there is trusted, as for a task. A fork's words never reach an agent.
export const reviewBranch = async (branch) => {
  const { base } = policy();
  if (!branch || branch.startsWith('-') || run('git', ['check-ref-format', `refs/heads/${branch}`]).code !== 0) stop('usage: peer review <branch>, a branch pushed to the project');
  if (branch === base) stop(`${base} is the base itself: there is nothing to compare it with`);
  const ref = `refs/remotes/origin/${branch}`;
  if (!cloneGit('ls-remote', '--heads', 'origin', `refs/heads/${branch}`)) stop(`${P.repo} has no branch "${branch}": push it first`);
  exclusively('git', () => cloneGit('fetch', '-q', '--no-tags', 'origin', `+refs/heads/${branch}:${ref}`));
  const from = tryGit('merge-base', baseRef(), ref).text; if (!from) stop(`"${branch}" shares nothing with ${base}`);
  if (tryGit('diff', '--quiet', from, ref).code === 0) stop(`"${branch}" changes nothing that ${base} does not have`);
  git('checkout', '-q', '-f', '--detach', ref); freshNotes();
  const said = git('log', '--reverse', '--format=%B', `${from}..${ref}`).slice(0, 20_000);
  const { step, when, ...as } = reader('review');
  const verdict = readReview(await ask({ issue: { number: 0, title: `the branch ${branch}, in the words of its commits`, body: said }, base: from }, { ...as, step: 'look', kind: 'review' }));
  if (verdict.unread) stop(`${verdict.findings[0].text}: ask again, or give the review another model`);
  console.log(`\n${branch} at ${git('rev-parse', '--short', ref)}: ${verdict.accepted ? 'accepted' : 'refused'}\n${verdict.findings.map((f) => visible(`  ${String(f?.severity ?? 'note').padEnd(9)} ${f?.where ?? ''}  ${f?.text ?? ''}`)).join('\n')}\n`);
  say('this is one opinion: no check was played, nothing was published');
};
