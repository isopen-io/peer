// WHAT THIS MACHINE CANNOT JUDGE: who does, and what they answered.
//
// A check or a screen may belong to a job of the project's CI, or to another machine of the fleet. Peer never says that
// it passed here. It asks, looks once each time it is called, and holds the pull request until each one has answered for
// that very commit. Silence, a skipped job and a missing one are not answers.

import { accessSync, constants, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { HOME, machine, readProjectFile, Stop } from './config.mjs';
import { gh, P, PATH, policy, project } from './host.mjs';
import { OS, platform } from './platform.mjs';
import { asPlaced, judgedElsewhere, placementProblems, placeOf, sayPlace, testsNotPlayed } from './places.mjs';
import { signatures } from './rules.mjs';
import { jobVerdict, lastRuns, NEVER } from './trust.mjs';

// --- this machine -----------------------------------------------------------------------------------
const isProgram = (file) => { try { accessSync(file, constants.X_OK); return statSync(file).isFile(); } catch { return false; } };
export const hasProgram = (name, path = PATH, { os = OS } = {}) => {
  const names = os === 'windows' ? [name, ...['exe', 'cmd', 'bat'].map((e) => `${name}.${e}`)] : [name];
  return path.split(os === 'windows' ? ';' : ':').some((d) => d && names.some((n) => isProgram(join(d, n))));
};
// The system's own way of finding a program, when it has one, is the one the sandbox will use.
export const thisHost = () => ({ os: OS, has: (name) => Boolean(platform().shell?.which ? platform().shell.which(name) : hasProgram(name)) });

// --- the other machines -----------------------------------------------------------------------------
// Read when it is there: `ask` and `verdictFor` of handoff.mjs. Without it no machine can be asked, and what only another one could judge has no place.
let handoff = null; let broken = '';
export const others = import('./handoff.mjs').then((m) => { if (typeof m.ask === 'function' && typeof m.verdictFor === 'function') handoff = m; }, (e) => { if (e.code !== 'ERR_MODULE_NOT_FOUND') broken = e.message; });
export const useHandoff = (h) => { const before = handoff; handoff = h; return before; };
const fleetNow = () => (handoff ? machine().fleet ?? null : null);

export const placeHere = (item) => placeOf(item, thisHost(), fleetNow());
// A screen needs an agent that looks at it: no other machine is asked for one.
export const placeTarget = (target) => placeOf(asPlaced(target), thisHost(), null);

// --- what is owed -----------------------------------------------------------------------------------
const away = (task, kind) => [...(task.proofs ?? []).filter((p) => p.state === 'elsewhere'), ...(task.screen ?? []).filter((c) => c.place)].filter((x) => x.place?.[kind]);
export const owedJobs = (task) => [...new Set(away(task, 'ci').map((x) => x.place.ci))];
export const owedMachines = (task) => away(task, 'fleet');
export const isOwed = (task) => owedJobs(task).length + owedMachines(task).length > 0;
// For the pull request: what was not played here, and who judges it.
export const notPlayedHere = (task) => [...away(task, 'ci'), ...away(task, 'fleet')].map((x) => `${x.name ?? x.criterion}: judged by ${sayPlace(x.place)}`);

// Asks for what is owed, one system after the other, and reads what was answered. Asked twice for the same commit, the
// hand-over sends nothing again, so an interruption between the two loses nothing.
// → { holds } | { waits } | { back: { name, details } } | { proofs }, or null when no other machine owes anything.
export const machinesSay = (task) => {
  const { head, branch } = task; const owed = owedMachines(task);
  if (owed.length === 0) return null;
  const { os } = owed[0].place; const now = owed.filter((p) => p.place.os === os); const quoted = (l) => l.map((p) => `"${p.name}"`).join(', ');
  if (!handoff) return { holds: [`no other machine can be asked any more: ${quoted(owed)} not judged`] };
  let said;
  try { handoff.ask(head, now.map((p) => p.name), { os, branch }); said = handoff.verdictFor(head, { branch }); } catch (e) { if (!(e instanceof Stop)) throw e; return { holds: [e.message.slice(0, 300)] }; }
  if (said?.state === 'waits') return { waits: `${quoted(now)}: ${said.why}` };
  const answer = (p) => said?.results?.find((r) => r?.name === p.name);
  if (said?.state === 'failed') {
    const failed = now.find((p) => answer(p)?.passes === false);
    if (failed) return { back: { name: `${failed.name}, on ${said.machine}`, details: (answer(failed).signatures ?? []).join('\n') || `it ended with code ${answer(failed).code}` } };
  }
  // Only a yes for each one, by name, is a yes.
  if (said?.state !== 'passed' || !now.every((p) => answer(p)?.passes === true)) return { holds: [`${quoted(now)} not judged: ${said?.why ?? 'no readable answer'}`] };
  const proofs = task.proofs.map((p) => (now.includes(p) ? { ...p, state: `passes, on ${said.machine}`, seconds: answer(p).seconds, place: undefined } : p));
  return { proofs, ...(now.length < owed.length ? { waits: `${quoted(owed.filter((p) => !now.includes(p)))}: asked next` } : {}) };
};

// --- the jobs of the CI -----------------------------------------------------------------------------
const list = (...more) => JSON.parse(gh('run', 'list', '-R', P.repo, '--workflow', project().ci.workflow, ...more, '--limit', '50', '--json', 'databaseId,headSha,event,status,conclusion,url'));
const jobsOf = (run) => (JSON.parse(gh('run', 'view', String(run.databaseId), '-R', P.repo, '--json', 'jobs')).jobs ?? []).map((j) => ({ ...j, run: run.databaseId }));
export const readRuns = (head, required) => {
  const runs = list('--commit', head);
  return { runs, jobs: required.length > 0 ? lastRuns(runs, head).flatMap(jobsOf) : [] };
};
// The end of what a job wrote, without the names and the times that GitHub puts before each line.
const logOf = (job) => {
  try { return gh('run', 'view', String(job.run), '-R', P.repo, '--job', String(job.databaseId), '--log-failed').split('\n').map((l) => l.split('\t').slice(2).join('\t').replace(/^\uFEFF?\d{4}-\d\d-\d\dT\S+Z /, '')).join('\n'); } catch { return ''; }
};
// The base may be red there too: the task is then not blamed, as with a check played here.
const redOnBase = (name) => {
  const done = list('--branch', policy().base, '--event', 'push').filter((r) => ['completed', 'COMPLETED'].includes(r.status)).slice(0, 5);
  for (const run of done) { const mine = jobsOf(run).filter((j) => j.name === name && !['skipped', 'cancelled'].includes(String(j.conclusion).toLowerCase())); if (mine.length > 0) return mine.some((j) => j.conclusion !== 'success'); }
  return false;
};
// A job that failed on this commit: → { back } for the code step, or { holds } when the base is no better.
export const jobFailed = (job) => {
  try { if (redOnBase(job.name)) return { holds: [`the job "${job.name}" fails on ${policy().base} too: repair the base first`] }; } catch (e) { return { holds: [`the job "${job.name}" failed, and the base cannot be compared: ${e.message.split('\n')[0].slice(0, 200)}`] }; }
  const log = logOf(job); const read = signatures(log);
  return { back: { name: `the CI job "${job.name}"`, details: `${read.length > 0 ? `To fix, and nothing else:\n${read.slice(0, 40).join('\n')}\n\n` : ''}End of its log:\n${log.trim().slice(-6000) || `(it cannot be read here: ${job.url ?? 'see the CI'})`}` } };
};
// One look at what a draft left to you still owes. → { back } | { holds, waits }; both empty: everything was judged, green.
export const lookElsewhere = (task) => {
  const waited = Date.now() - (task.publishedAt ?? 0); const { head } = task;
  const there = machinesSay(task) ?? {};
  if (there.back) return there;
  const required = owedJobs(task); const holds = [...(there.holds ?? [])]; const waits = [there.waits].filter(Boolean);
  if (required.length > 0) {
    const { runs, jobs } = readRuns(head, required); const last = lastRuns(runs, head);
    const over = last.length > 0 ? last.every((r) => ['completed', 'COMPLETED'].includes(r.status)) : waited >= NEVER;
    const said = required.map((job) => jobVerdict(jobs, job, { head, over }));
    const failed = said.find((v) => v.failed);
    if (failed) { const r = jobFailed(failed.failed); if (r.back) return r; holds.push(...r.holds); }
    holds.push(...said.filter((v) => v.red && !v.failed).map((v) => v.red)); waits.push(...said.filter((v) => v.waits).map((v) => v.waits));
  }
  return { holds, waits, ...(there.proofs ? { proofs: there.proofs } : {}) };
};

// --- the check-up -----------------------------------------------------------------------------------
export const doctorLines = async () => {
  await others;
  const host = thisHost(); const fleet = fleetNow();
  return [...(broken ? [{ ok: false, good: '', bad: `the other machines cannot be asked: ${broken}` }] : []), ...Object.keys(machine().projects).flatMap((name) => {
    const root = join(HOME, 'projects', name);
    const file = [join(root, 'project.yaml'), join(root, 'repo/.peer/project.yaml')].find((f) => existsSync(f));
    // Its own part of the check-up says that it is missing, or cannot be read.
    let p; try { p = file && readProjectFile(file); } catch { return []; }
    if (!p) return [];
    const said = judgedElsewhere(p, host, fleet).map((x) => ({ ok: true, good: `${name}: ${x.name} is judged by ${sayPlace(x.place)}, not here`, bad: '' }));
    const untested = testsNotPlayed(p, host).map((z) => ({ ok: true, good: `${name}: the tests of "${z}" do not play here, so no task proves there that its test failed first`, bad: '' }));
    return [...placementProblems(p, host, fleet).map((bad) => ({ ok: false, good: '', bad: `${name}: ${bad}` })), ...said, ...untested];
  })];
};
