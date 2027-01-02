// WHAT MAY BE TRUSTED ALONE: the security review and the automatic merge. Pure functions, no input or output.
//
// Each one fails closed: what is missing, unreadable or about another commit is not a proof.

import { createHash } from 'node:crypto';
import { inAnyCase, isTest, kindOf, matches, missingReview, readReview } from './rules.mjs';

// --- the security review ----------------------------------------------------------------------------
// The project says which zones need it (`security: true`). The file is the one of the base branch, never the task's.
const flagged = (zones) => Object.values(zones).filter((z) => z.security).flatMap((z) => z.paths);
export const guardedPaths = (paths, zones) => inAnyCase(paths, flagged(zones));
export const foldersOf = (paths) => [...new Set(paths.map((p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '.')))].sort();
// The flow as it is played: a flagged zone is enough, whether or not the machine's flow names a security step.
export const withSecurity = (flow, zones) => {
  const when = flagged(zones);
  const own = flow.map((s) => (kindOf(s) === 'security' ? { ...s, when } : s));
  if (when.length === 0 || own.some((s) => kindOf(s) === 'security')) return own;
  let step = 'security'; while (own.some((s) => s.step === step)) step += '-zones';
  const at = own.findIndex((s) => kindOf(s) === 'acceptance'); const model = own.findLast((s) => kindOf(s) === 'review');
  // Beside judges that read together, it reads with them.
  const last = own[at < 0 ? own.length - 1 : at - 1];
  const added = { step, kind: 'security', agent: model?.agent ?? 'reviewer', ...(last?.join && { join: last.join }), ...(model?.model && { model: model.model }), ...(model?.minutes && { minutes: model.minutes }), when };
  return at < 0 ? [...own, added] : own.toSpliced(at, 0, added);
};
// Stricter than another review: a severity it invents blocks, and an answer that says nothing usable is no answer.
export const readSecurity = (output) => {
  const { accepted, findings, unread } = readReview(output);
  const real = findings.filter((f) => typeof f?.text === 'string' && f.text.trim() !== '');
  const heavy = real.some((f) => f.severity !== 'minor');
  if (unread || real.length < findings.length || (!accepted && real.length === 0)) return { silent: true, accepted: false, findings: [] };
  return { accepted: accepted && !heavy, findings: real };
};

// What a change adds, line by line, with its place. A hunk says how many lines it holds, so an added line that looks
// like a header is still read as a line.
const added = (diff) => {
  let file = ''; let removed = 0; let left = 0; let line = 0;
  return diff.split('\n').flatMap((l) => {
    const inside = removed + left > 0; const hunk = !inside && l.match(/^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
    if (hunk) { removed = Number(hunk[1] ?? 1); line = Number(hunk[2]); left = Number(hunk[3] ?? 1); return []; }
    const named = !inside && l.match(/^\+\+\+ "?b\/(.*?)"?\t?$/);
    if (named) { [, file] = named; return []; }
    if (!inside || l[0] === '\\') return [];
    if (l[0] === '-') { removed -= 1; return []; }
    left -= 1; line += 1;
    if (l[0] !== '+') { removed -= 1; return []; }
    return [{ file, line: line - 1, text: l.slice(1) }];
  });
};
// Each search is bounded: the lines come from a model, and one long line must not hold Peer for hours.
const SECRETS = [
  ['a private key', /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/], ['an AWS key', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ['a GitHub token', /\bgh[pousr]_[A-Za-z0-9]{36,}|\bgithub_pat_\w{40,}/], ['a Slack token', /\bxox[abprs]-[\w-]{10,}/],
  ['a payment key', /\b[sr]k_live_[0-9A-Za-z]{16,}/], ['a Google key', /\bAIza[\w-]{35}/], ['a model provider key', /\bsk-(?=[\w-]{0,200}\d)(?:ant-|proj-)?[\w-]{32,}/],
];
const WRITTEN = /(?:password|passwd|secret|token|api_?key|private_?key|access_?key)\w{0,60}["'`]?\s*(?::|=>?)\s*["'`](?=[^"'`]*\d)(?=[^"'`]*[A-Za-z])[\w+/=-]{20,}["'`]/i;
export const secretIn = (text, { test = false } = {}) => SECRETS.find(([, r]) => r.test(text))?.[0] ?? (!test && WRITTEN.test(text) ? 'a secret written in the code' : null);
// A program looks for the known shapes, so that they do not depend on a model's attention. The value is never repeated.
export const secretsAdded = (diff, tests = []) => added(diff).flatMap(({ file, line, text }) => {
  const kind = secretIn(text, { test: isTest(file, tests) });
  return kind ? [{ severity: 'blocking', where: `${file}:${line}`, text: `this line adds what looks like ${kind}. Remove it, and read it from the environment or the project's secret store. A test makes its own at run time.` }] : [];
});

// What a review has read, whatever its line numbers: the same change on a base that moved elsewhere keeps its reviews.
export const changeId = (diff) => {
  let removed = 0; let left = 0;
  const kept = diff.split('\n').filter((l) => {
    const hunk = removed + left === 0 && l.match(/^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/);
    if (hunk) { removed = Number(hunk[1] ?? 1); left = Number(hunk[2] ?? 1); return true; }
    if (removed + left > 0 && l[0] !== '\\') { if (l[0] !== '+') removed -= 1; if (l[0] !== '-') left -= 1; return true; }
    return !/^index [0-9a-f]+\.\.[0-9a-f]+/.test(l);
  }).map((l) => (/^@@ -\d+/.test(l) ? '@@' : l));
  return createHash('sha256').update(kept.join('\n')).digest('hex').slice(0, 24);
};
// The first review still owed: never given, or, for security and for what merges alone, given to another text.
export const reviewOwed = (flow, { accepted = {}, reviewed = {} }, paths, change, { strict = false } = {}) => {
  const stands = Object.fromEntries(flow.filter((s) => accepted[s.step] && ((kindOf(s) !== 'security' && !strict) || reviewed[s.step] === change)).map((s) => [s.step, true]));
  return missingReview(flow, stands, paths);
};

// --- the automatic merge ----------------------------------------------------------------------------
const some = (list, most = 3) => `${list.slice(0, most).join(', ')}${list.length > most ? ` and ${list.length - most} more` : ''}`;
// An issue that its project leaves to people: Peer may have been asked to develop it, not to merge it.
export const leftToPeople = (issue, selection) => {
  const labels = (issue.labels ?? []).map((l) => l.name ?? l).filter((l) => matches(l, selection.skip_labels));
  return [matches(issue.title, selection.skip_titles) && 'its title is one this project leaves to people (selection.skip_titles)', labels.length > 0 && `its label ${some(labels)} leaves it to people (selection.skip_labels)`].filter(Boolean);
};
// Everything that keeps a pull request from merging by itself, whatever GitHub says. An empty list, and only that,
// lets it go on to the CI. `without`: what a person who may merge said it can do without (src/orders.mjs), and nothing else.
export const mergeHolds = ({ without = [], ...f }) => {
  const but = (waiver, holds) => (without.includes(waiver) ? [] : holds);
  return [
    !(f.head && f.head === f.judged) && 'the checks judged another commit',
    ...(f.people ?? ['the issue could not be read']),
    // Words have no check that runs: a session that did not write them has read them, below.
    !f.prose && !(f.proofs?.length > 0) && 'no check judged it',
    // What a CI job judges is asked of that very job, by `ciVerdict`: it is not green yet, and nobody pretends it is.
    ...(f.proofs ?? []).filter((p) => !/^passes/.test(p.state ?? '') && !(p.state === 'elsewhere' && p.place?.ci)).map((p) => `"${p.name}" is not green: ${p.state ?? 'no result'}`),
    ...but('tests', [
      // Without code, no test can fail before it: what is left is that somebody looks.
      !f.work && !f.prose && f.red !== 'proven' && 'its tests were not all proven to fail before the code',
      f.hidden?.wanted && !f.hidden.played && 'no hidden check judged it',
      f.hidden?.wanted && f.hidden.doubt && 'nobody could say whether a hidden check was fair',
      f.touched?.length !== 0 && `it changes existing tests: ${some(f.touched ?? ['unknown'])}`,
      f.corrected?.length > 0 && `it corrects a proven test: ${some(f.corrected)}`,
    ]),
    f.unproven?.length > 0 && `a neighbour says it, and nothing has shown it again here: ${some(f.unproven)}`,
    f.owed && `the review "${f.owed}" has not accepted this version`,
    f.work !== 'production' && !f.reviews && 'no review has accepted it',
    f.work === 'production' && 'a film or a track is merged by a person',
    f.work && !(f.media?.length > 0) && 'it brings nothing',
    f.security?.length > 0 && `the security review left ${f.security.length} finding(s)`,
    f.secrets?.length > 0 && `it adds what looks like a secret: ${some(f.secrets)}`,
    f.sensitive?.length !== 0 && `it is sensitive: ${some(f.sensitive ?? ['unknown'])}`,
    ...but('screen', [
      !['yes', 'none'].includes(f.seen) && 'its screen was not verified',
      (f.screen ?? []).some((c) => c.state !== 'proven') && `not proven on screen: ${f.screen.filter((c) => c.state !== 'proven').length} criterion(s)`,
    ]),
    f.native && 'it needed your approval to run outside the sandbox',
    ...but('media', [f.work !== 'production' && f.media?.length > 0 && `nobody has looked at the media it brings: ${some(f.media)}`]),
    ...but('choices', [f.decided && 'its plan made choices in your place', f.decided === null && f.questions === 'decide' && 'its plan does not say which choices it made']),
  ].filter(Boolean);
};

// GitHub's word on one commit. `red` holds, `waits` may still change by itself, neither merges.
const OVER = new Set(['completed', 'COMPLETED']);
export const NEVER = 60 * 60_000;
// Only these two events test the pull request's own code: another one may have run the base, or a part.
const runsOf = (runs, head) => runs.filter((r) => r.headSha === head && ['pull_request', 'push'].includes(r.event));
const lastOf = (mine) => [...new Set(mine.map((r) => r.event))].map((e) => mine.filter((r) => r.event === e).reduce((a, b) => (b.databaseId > a.databaseId ? b : a)));
export const lastRuns = (runs, head) => lastOf(runsOf(runs, head));
// The jobs that judge what this machine cannot play. A run is green when one of its jobs was skipped, or never existed:
// only a success of that very job counts. `jobs` are those of the last runs of this commit.
export const jobVerdict = (jobs, job, { head, over }) => {
  const mine = jobs.filter((j) => j.name === job); const done = mine.filter((j) => OVER.has(j.status));
  const word = (j) => String(j.conclusion ?? '').toLowerCase() || 'no result';
  const at = head.slice(0, 10); const bad = done.find((j) => !['success', 'skipped'].includes(word(j)));
  if (bad) return { red: `the job "${job}" ended with "${word(bad)}" on ${at}`, failed: word(bad) === 'failure' ? bad : undefined };
  if (done.length < mine.length) return { waits: `the job "${job}" is running on ${at}` };
  if (done.some((j) => word(j) === 'success')) return { green: true };
  if (!over) return { waits: `the job "${job}" has not judged ${at} yet` };
  return { red: `the job "${job}" did not judge ${at}: ${mine.length > 0 ? 'it was skipped' : 'no run of the CI holds it'}`, silent: true };
};
// `silent`: red because nobody answered, not because somebody refused.
export const ciVerdict = ({ runs, checks, jobs = [] }, { head, workflow, waited = 0, required = [] }) => {
  const mine = runsOf(runs, head);
  const none = `no CI run of ${workflow} for ${head.slice(0, 10)}`;
  if (mine.length === 0) return waited < NEVER ? { waits: `${none} yet` } : { red: `${none}: it never started`, silent: true };
  const last = lastOf(mine); const over = last.every((r) => OVER.has(r.status));
  const asked = required.map((job) => jobVerdict(jobs, job, { head, over }));
  const refused = asked.find((v) => v.failed) ?? asked.find((v) => v.red && !v.silent); const absent = asked.find((v) => v.silent);
  if (refused) return { red: refused.red, ...(refused.failed ? { failed: refused.failed } : {}) };
  const bad = last.find((r) => OVER.has(r.status) && r.conclusion !== 'success');
  if (bad) return { red: `CI is not green: ${workflow} ended with "${bad.conclusion}", ${bad.url}` };
  // The other checks of the same commit: one that ran again counts by its last result.
  const ended = (c) => (c.context !== undefined ? !['PENDING', 'EXPECTED'].includes(c.state) : OVER.has(c.status));
  const latest = new Map();
  checks.forEach((c) => {
    const name = c.context ?? [c.workflowName, c.name ?? 'unnamed'].filter(Boolean).join(' / '); const before = latest.get(name);
    if (!before || !ended(c) || (ended(before) && (c.startedAt ?? '') >= (before.startedAt ?? ''))) latest.set(name, c);
  });
  const results = [...latest].map(([name, c]) => ({ name, over: ended(c), result: String(c.context !== undefined ? c.state : c.conclusion).toLowerCase() }));
  const failed = results.filter((c) => c.over && !['success', 'neutral', 'skipped'].includes(c.result));
  if (failed.length > 0) return { red: `CI is not green: ${some(failed.map((c) => `${c.name} (${c.result})`))}` };
  // Last of the reds: whoever goes on without waiting (src/orders.mjs) must have heard every refusal first.
  if (absent) return { red: absent.red, silent: true };
  const running = [...last.filter((r) => !OVER.has(r.status)).map(() => workflow), ...results.filter((c) => !c.over).map((c) => c.name)];
  if (running.length > 0) return { waits: `CI is running on ${head.slice(0, 10)}: ${some([...new Set(running)])}` };
  const pending = asked.find((v) => !v.green);
  return pending ? { waits: pending.waits } : { green: last[0].url };
};
// The pull request itself, as GitHub shows it now: what people did there since counts.
export const pullHolds = (pr, { head, base, ready }) => [
  pr.headRefOid !== head && `the branch holds ${String(pr.headRefOid).slice(0, 10)}, not the commit that was proven`,
  pr.baseRefName !== base && `it targets ${pr.baseRefName}, not ${base}`,
  pr.isCrossRepository !== false && 'it comes from another repository',
  ready && pr.isDraft && 'somebody turned it back into a draft',
  pr.reviewDecision === 'CHANGES_REQUESTED' && 'a person asked for changes',
].filter(Boolean);
