// PROVEN OR NOT: the facts behind an automatic merge, read again each time it is considered, and the merge itself.
//
// Nothing here waits: each call looks once, says what is missing, and leaves. The loop looks again at its next turn.
// Everything is asked about one commit, by its name: the work tree may already hold another task.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { touchesScreen } from './acceptance.mjs';
import { bringsDependencies, separate, zonesTouched } from './checks.mjs';
import { hostFailure } from './config.mjs';
import { jobFailed, machinesSay, owedJobs, readRuns } from './elsewhere.mjs';
import { baseRef, fetchBase, gh, git, gitList, hasCi, policy, project, readTask, say, taskFolder, tryGit, writeTask } from './host.mjs';
import { decidedIn, holdsNoProgram, isProse, isWords, kindOf, lastJudges, partFor, sensitiveReasons, stripJournalSection, trailer, writerOf } from './rules.mjs';
import { returnsOf } from './graph.mjs';
import { routed } from './route.mjs';
import { shapedFlow } from './shape.mjs';
import { unproven } from './team/contract.mjs';
import { changeId, ciVerdict, leftToPeople, mergeHolds, pullHolds, reviewOwed, secretsAdded, withSecurity } from './trust.mjs';

export const flowNow = () => withSecurity(policy().flow, project().zones);
// The flow of one task: with the limits that its size and its words ask for, fixed when it started (src/shape.mjs), and the
// part of it that plays what this task delivers.
export const flowFor = (task) => partFor(shapedFlow(routed(flowNow(), task.route), task.shape), task.work);
const PLAIN = ['--no-color', '--no-ext-diff', '--no-textconv', '--no-renames'];
export const changeOf = (base, head = 'HEAD') => changeId(git('diff', ...PLAIN, '--binary', '--full-index', `${base}...${head}`));
export const secretsOf = (base, head = 'HEAD') => secretsAdded(git('diff', ...PLAIN, '--text', '-U0', `${base}...${head}`), project().test_files);
export const owedReview = (task, paths, head = 'HEAD') => {
  const { merge } = policy(); const flow = flowFor(task);
  return reviewOwed(flow, task, paths, paths.length === 0 ? '' : changeOf(task.base, head), { strict: merge === 'auto' || Boolean(task.shape?.ways) });
};

const played = (number, ending) => { const f = join(taskFolder(number), 'hidden', ending); return existsSync(f) ? readFileSync(f, 'utf8') : null; };
// What the pull request says of a task, and what is held against merging it alone.
export const factsOf = (task, number, head) => {
  const { flow, questions, native } = { ...policy(), flow: flowFor(task) }; const p = project();
  const paths = gitList('diff', '--name-only', '-z', '--no-renames', `${task.base}...${head}`);
  const planFile = join(taskFolder(number), 'plan.md');
  const plan = existsSync(planFile) ? stripJournalSection(readFileSync(planFile, 'utf8')) : '';
  const kinds = (kind, all = flow) => all.filter((s) => kindOf(s) === kind).map((s) => s.step);
  // What is not made by generators, and holds words only. Code whose plan left the usual checks out is held for a person.
  const own = paths.filter((x) => !(task.assets ?? []).some((a) => a.path === x)); const prose = own.length > 0 && (own.every(isProse) || (own.every(isWords) && holdsNoProgram(gitList('ls-tree', '-r', '-z', '--name-only', head))));
  return {
    head, judged: task.judged, work: task.work, prose, paths, plan, questions, decided: decidedIn(plan), proofs: task.proofs, red: task.red,
    sensitive: sensitiveReasons(paths, p.sensitive),
    // Without an acceptance step, an interface that changed has been seen by nobody.
    seen: task.seen ?? (touchesScreen(paths) ? 'no' : 'none'), screen: task.screen,
    // An existing test that changed may have been weakened: a human looks at it. So may a proven test that the model rewrote.
    touched: separate(paths).tests.filter((x) => tryGit('cat-file', '-e', `${task.base}:${x}`).code === 0), corrected: Object.keys(task.corrected ?? {}),
    // Nobody has looked at what the generators made: only their words were approved.
    media: (task.assets ?? []).map((a) => a.path),
    hidden: { wanted: kinds('hidden').length > 0 || (!prose && !task.work && kinds('hidden', flowNow()).length > 0), played: task.hidden, doubt: Boolean(JSON.parse(played(number, 'checks.json') ?? '{}')?.doubt) },
    owed: owedReview(task, paths, head), reviews: kinds('review', lastJudges(flow)).some((s) => task.accepted?.[s]),
    security: kinds('security').flatMap((s) => task.findings?.[s] ?? []), secrets: secretsOf(task.base, head).map((f) => f.where),
    // What a neighbour says of its work, and that nothing has shown again here.
    unproven: task.adopted ? unproven(task.adopted, { red: task.red, proofs: task.proofs, accepted: task.accepted, hidden: Boolean(task.hidden), seen: task.seen ?? (touchesScreen(paths) ? 'no' : 'none') }) : [],
    // You read it before it ran, not before it is delivered.
    native: task.approved === head || (native === 'ask' && (task.proofs ?? []).some((x) => x.host)),
  };
};
export const holdsOf = (facts, issue, waiting = [], without = []) => mergeHolds({ ...facts, without, people: [...waiting.map((r) => `the issue changed: ${r}`), ...leftToPeople(issue, project().selection)] });

// Others keep delivering while this task is judged. What they changed elsewhere does not question its proofs:
// only a change in the same zones, in what they feed, or in the dependencies has the checks played again.
export const baseMoved = (task, head, paths) => {
  const theirs = gitList('diff', '--name-only', '-z', '--no-renames', task.base, baseRef());
  const mine = zonesTouched(paths);
  return theirs.length > 0 && (bringsDependencies(theirs) || zonesTouched(theirs).some((z) => mine.includes(z)) || theirs.some((p) => paths.includes(p)) || tryGit('merge-tree', '--write-tree', head, baseRef()).code !== 0);
};
const STARTS = 2 * 60_000;
// A study or a set of documents often lives in a repository without any CI: nobody will ever answer there. Only the effort "sama"
// goes on without that answer, since whoever chose it is not waited for (docs/efforts/sama.md). The base says it, never the branch.
export const withoutCi = (task) => !hasCi() || Boolean(task.shape?.ways) && tryGit('ls-tree', '--name-only', `${baseRef()}:.github/workflows`).text.trim() === '';
// A check judged elsewhere refused this commit: the task goes back to its code, like after one played here.
export const sentBack = (task, { name, details }) => {
  const { elsewhere: most } = returnsOf(task.shape);
  const elsewhereRounds = (task.elsewhereRounds ?? 0) + 1; const writer = writerOf(flowFor(task));
  if (!writer) return { holds: [`${name} refuses it, and nobody here may change what you approved`] };
  if (elsewhereRounds > most) return { holds: [`${name} still refuses it after ${most} corrections`], spent: true };
  say(`${name} refuses ${task.head.slice(0, 10)}: back to the ${kindOf(writer)}`);
  return { stage: writer.step, elsewhereRounds, feedback: `## ${name}\n${details}`, accepted: {}, passed: undefined, readied: undefined, elsewhere: undefined };
};

// One look at a pull request that may merge by itself: `holds` says why it does not, `waits` what it waits for.
// `check` is the last word of the caller before the merge, such as its journal. `without`: what a person said this merge can do
// without (src/orders.mjs). Not waiting for the CI is not going against it: what it has already refused still holds.
export const settle = (task, number, { issue, waiting, pr, without = [], check = () => {} }) => {
  const { base } = policy(); const { head, url } = task;
  const hold = (...holds) => ({ holds });
  const waited = Date.now() - (task.publishedAt ?? 0); const there = machinesSay(task);
  if (there?.back) return pr.headRefOid === head ? sentBack(task, there.back) : hold(...pullHolds(pr, { head, base, ready: task.readied }));
  if (there?.proofs) { task = { ...task, proofs: there.proofs }; writeTask(number, { ...readTask(number), proofs: there.proofs }); }
  if (there?.holds || there?.waits) return { holds: there.holds, waits: there.waits };
  const facts = factsOf(task, number, head);
  const holds = [...holdsOf(facts, issue, waiting, without), ...pullHolds(pr, { head, base, ready: task.readied })];
  if (holds.length > 0) return { holds };
  // Some projects only play their CI on a pull request that is ready.
  let { readied } = task;
  if (pr.isDraft) { gh('pr', 'ready', url); readied = Date.now(); writeTask(number, { ...readTask(number), readied }); say(`${url}: everything is proven here, the CI has the last word`); }
  const { workflow } = project().ci;
  const required = owedJobs(task);
  const bare = required.length === 0 && !(pr.statusCheckRollup?.length > 0) && withoutCi(task);
  let read = { runs: [] };
  if (!bare) try { read = readRuns(head, required); } catch (e) { return hold(`the CI cannot be read (${workflow}): ${e.message.split('\n').at(-1).slice(0, 200)}`); }
  const ci = ciVerdict({ ...read, checks: pr.statusCheckRollup ?? [] }, { head, workflow, waited, required });
  if (ci.failed) { const r = jobFailed(ci.failed); return r.back ? sentBack(task, r.back) : r; }
  const alone = (bare || without.includes('ci')) && !ci.green && (!ci.red || ci.silent);
  if (ci.red && !alone) return hold(ci.red);
  if (!ci.green && !alone) return { waits: ci.waits };
  // What is green may be the short run of a draft: the one that being ready starts is not listed at once.
  if (!bare && !without.includes('ci') && Date.now() - (readied ?? 0) < STARTS) return { waits: 'the CI runs that start once a pull request is ready' };
  fetchBase();
  if (baseMoved(task, head, facts.paths)) {
    const moves = (task.moves ?? 0) + 1;
    const { moves: most } = returnsOf(task.shape); if (moves > most) return hold(`${base} moved in the same zones ${most} times while it was judged`);
    say(`${url}: ${base} moved in the same zones, joining it and judging again`);
    return { stage: 'merge', moves };
  }
  check();
  // GitHub refuses if the branch has moved since: what was proven is what is merged.
  try { gh('pr', 'merge', url, '--merge', '--match-head-commit', head); } catch (e) { return hold(`${hasCi() ? 'GitHub refused the merge' : 'the merge was refused'}: ${e.message.split('\n').filter(Boolean).at(-1).slice(0, 200)}`); }
  say(`${url}: merged into ${base}`);
  return { merged: { head, base, ci: ci.green ?? (bare ? 'this project has none' : undefined) ?? `not waited for, as a person asked: ${ci.waits ?? ci.red}`, ...(without.length > 0 && { without }) } };
};

// A secret that was committed, then removed, would still be published with the branch. The commits that nobody has
// received are replaced by one that holds the same files. What was already pushed cannot be taken back: it is returned.
export const forgetSecrets = (task, number) => {
  const inHistory = (...range) => secretsAdded(git('log', '-p', '--remerge-diff', ...PLAIN, '--text', '-U0', '--format=', ...range), project().test_files).map((f) => f.where);
  if (inHistory(`${task.base}..HEAD`).length === 0) return [];
  const remote = tryGit('ls-remote', '--heads', 'origin', `refs/heads/${task.branch}`);
  if (remote.code !== 0) hostFailure(`the remote branch cannot be read: ${remote.output.trim().slice(-300)}`);
  const sent = remote.text.split('\t')[0];
  if (sent && tryGit('merge-base', '--is-ancestor', sent, 'HEAD').code !== 0) hostFailure(`${task.branch} holds commits that are not on this machine`);
  if (inHistory(...(sent ? [`${sent}..HEAD`, `^${task.base}`] : [`${task.base}..HEAD`])).length > 0) {
    const parents = [sent, task.base].filter(Boolean).filter((c, i, all) => !(i === 1 && tryGit('merge-base', '--is-ancestor', c, all[0]).code === 0));
    const commit = git('commit-tree', 'HEAD^{tree}', ...parents.flatMap((c) => ['-p', c]), '-m', `chore(peer): the work so far, in one commit\n\n${trailer(number)}`);
    git('reset', '-q', '--soft', commit);
    say('a secret was committed on the way: the commits that hold it are replaced, they were never pushed');
  }
  return sent ? inHistory(`${task.base}..${sent}`) : [];
};
