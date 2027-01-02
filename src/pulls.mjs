// THE SPECIALIST AT WORK: one pull request that Peer opened, read by sessions made for it, then taken where it has to go: out
// of its draft, back to its code, or in front of a person. What it looks for is decided in src/specialist.mjs; whether it
// merges, in src/pipeline.mjs and src/proven.mjs, which never take its word alone.
//
// It reads in a tree of its own, on the commit that was proven. Nothing it writes there is kept.

import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fromBase, investigate, reader } from './beside.mjs';
import { startFresh } from './checks.mjs';
import { BadSettings, HostFailure, Offline, Stop, stop } from './config.mjs';
import { readRuns } from './elsewhere.mjs';
import { returnsOf } from './graph.mjs';
import { baseRef, fetchBase, freshNotes, gh, git, gitList, isAside, NOTES, now, P, policy, project, readTask, say, taskFolder, usePart, writeTask } from './host.mjs';
import { EFFORTS, onlyOrders, ordersFrom, ordersIn, orderWords } from './orders.mjs';
import { readsHere } from './lanes.mjs';
import { appendJournal, ask, closeTask, heldFast, lookedUp, readIssue } from './pipeline.mjs';
import { baseMoved, changeOf, flowFor } from './proven.mjs';
import { byHand, listen, sayByHand } from './remarks.mjs';
import { isTest, kindOf, nameOf, partOf, sensitiveReasons, visible, writerOf } from './rules.mjs';
import { digestOf, HOW, mineOf, newIn, readingsFor, readSpecialist, REMARKS, remarksText, reportOf, returnsFor, stateText, together, tradesOf, tradeText, whoIs } from './specialist.mjs';
import { practicesText } from './standing.mjs';
import { ciVerdict, guardedPaths, secretIn } from './trust.mjs';

const TWICE = 2; const FAILS = 3;
// Words of a model on GitHub: on one line and as code, so that they mention nobody and close nothing. A finding about a secret
// may quote it: it is not written once more.
const code = (text) => { const line = String(text).replace(/[`\s]+/g, ' ').trim(); if (secretIn(line)) return '`(hidden: it looks like a secret)`'; return `\`${line.slice(0, 600)}\`${line.length > 600 ? ' (cut)' : ''}`; };

// The very commit, without a trace of the session before. `installs`: with its dependencies, so that it may be run.
const freshTree = async (number, head, installs) => {
  git('checkout', '-q', '-f', '--detach', head); freshNotes();
  // Beside a task, what is installed there is left alone: this one reads only.
  if (!installs || isAside()) { git('clean', '-ffdxq', '-e', `/${NOTES}`); return; }
  const failed = await startFresh(join(taskFolder(number), 'prepare.log'));
  if (failed) say(`its dependencies could not be installed, so its specialist reads without running anything: ${failed.split('\n').at(-1).slice(0, 200)}`);
};
const ciNow = (task, pr) => {
  const { workflow } = project().ci;
  try { const v = ciVerdict({ ...readRuns(task.head, []), checks: pr.statusCheckRollup ?? [] }, { head: task.head, workflow, waited: Date.now() - (task.publishedAt ?? 0) }); return v.red ?? v.waits ?? 'green'; } catch (e) { if (!(e instanceof Stop || e instanceof SyntaxError) || e instanceof Offline) throw e; return 'it cannot be read'; }
};

// Every session of one review, one after the other. → { verdict, readings }, or { silent } when one gives no usable word.
const read = async ({ task, issue, effort, trades, remarks, state }, again) => {
  const how = HOW[effort]; const { number } = issue; const { step: _, when, prompt, tries, ...as } = reader('review');
  const names = [...new Set(trades.map((t) => t.practice).filter(Boolean))];
  let readings = 0;
  const session = async (reading, known = []) => {
    const mine = reading.trades.map((t) => t.practice).filter(Boolean); const asked = reading.answers ? remarks : [];
    const more = [stateText(state), tradeText(reading, known), remarksText(asked), (mine.length > 0 || reading.whole) && names.length > 0 && `## Practices of the trade\n\n${practicesText(mine.length > 0 ? [...new Set(mine)] : names)}`].filter(Boolean).join('\n\n');
    for (let n = 1; ; n += 1) {
      await again?.(); await freshTree(number, task.head, how.installs);
      say(`${nameOf(number)}: ${reading.name}, read by a specialist of ${whoIs(trades)} (effort ${effort})`);
      readings += 1;
      const said = readSpecialist(await ask({ issue, base: task.base, assets: task.assets, work: task.work }, { ...as, step: 'specialist', kind: 'specialist' }, more, { __WHO__: whoIs(trades) }), asked.length);
      if (!said.silent || n >= TWICE) return said;
      say(`no usable answer (${said.silent}): asked again`);
    }
  };
  const all = [];
  for (const reading of readingsFor(effort, trades)) { const said = await session({ ...reading, answers: reading.whole }); if (said.silent) return { silent: said.silent, readings }; all.push(said); }
  // As long as one finds what the others missed, another one looks. After one that found nothing, the next does not look the same
  // way: it takes every trade at once.
  for (let more = 0, quiet = 0; more < how.again && quiet < (how.quiet ?? 1); more += 1) {
    const known = together(all).findings; const said = await session({ name: 'what the others missed', trades: quiet > 0 ? trades : [], whole: true }, known);
    if (said.silent) break;
    if (newIn(known, said.findings).length === 0) { quiet += 1; continue; }
    quiet = 0; all.push(said);
  }
  return { verdict: together(all), readings };
};

const tellThere = (task, number, text) => {
  const file = join(taskFolder(number), 'specialist.md'); writeFileSync(file, text);
  try { gh('pr', 'comment', task.url, '--body-file', file); } catch (e) { if (!(e instanceof Stop)) throw e; say(`its review was not written on the pull request, it stays in ${file}: ${e.message.split('\n')[0].slice(0, 200)}`); }
};
// What goes back to the code: every finding, and the words of the team that are still to be done.
const backWith = (who, verdict, remarks) => {
  const undone = verdict.answers.filter((a) => !a.done).map((a) => remarks[a.remark - 1]).filter(Boolean);
  return [`## The pull request, read by a specialist of ${who}\n${JSON.stringify(verdict.findings, null, 2)}`, undone.length > 0 && `## Asked by the team on the pull request, and still to do\n${undone.map((c) => `- ${c.where ? `on ${c.where}, ` : ''}by ${c.who}:\n${c.text.slice(0, 4000).split('\n').map((l) => `  | ${l}`).join('\n')}`).join('\n')}`].filter(Boolean).join('\n\n');
};

// One review, from what the pull request is now to where it goes. Played in the tree `look` (src/beside.mjs).
const review = async (number, again) => {
  const began = Date.now(); const issue = readIssue(number); let task = readTask(number); const { base, head, url } = task;
  usePart(issue.part ?? partOf(issue, policy().parts));
  now({ project: P.name, number, title: issue.title, stage: 'specialist', doing: 'reading its pull request' });
  const pr = JSON.parse(gh('pr', 'view', url, '--json', 'state,headRefOid,isDraft,mergeable,reviewDecision,statusCheckRollup'));
  // Closed, merged, or pushed to by somebody meanwhile: the next look says which.
  if (pr.state !== 'OPEN' || pr.headRefOid !== head) return say(`${nameOf(number)}: its pull request has moved, there is nothing to read for now`);
  const paths = gitList('diff', '--name-only', '-z', '--no-renames', `${base}...${head}`); const { zones, sensitive: more, test_files: tests } = project();
  // What it reads is what would be merged: a base that moved under it is joined first, and judged again.
  fetchBase(); const moves = (task.moves ?? 0) + 1;
  if (moves <= returnsOf(task.shape).moves && baseMoved(task, head, paths)) {
    say(`${nameOf(number)}: ${policy().base} moved in the same zones, joining it before its specialist reads`);
    writeTask(number, { ...readTask(number), stage: 'merge', moves, merging: undefined }); return undefined;
  }
  const { said, outside, orders } = listen(number, issue); task = readTask(number);
  const effort = orders.effort ?? policy().effort; const change = changeOf(base, head); const remarks = said.filter((c) => !onlyOrders(c.text)).slice(-REMARKS);
  const trades = tradesOf({ paths, guarded: guardedPaths(paths, zones), sensitive: sensitiveReasons(paths, more), tested: (p) => isTest(p, tests) }); const { mine, left } = mineOf(effort, trades); const who = whoIs(mine);
  const mark = { who, effort, change, head, heard: digestOf(said), hand: byHand(number).length };
  // A person who said something since has answered: the count of its refusals starts again.
  const former = task.specialist; const refusals = former && former.heard === mark.heard ? former.refusals ?? 0 : 0;
  const state = { pr, ci: ciNow(task, pr), behind: Number(git('rev-list', '--count', `${base}..${baseRef()}`)), base: policy().base, round: refusals + 1, former: former?.accepted === false ? former.findings?.filter((f) => f.severity === 'blocking') : [], orders };
  await lookedUp({ issue }, 'specialist', effort);
  const { verdict, readings, silent } = await read({ task, issue, effort, trades: mine, remarks, state }, again);
  const seconds = Math.round((Date.now() - began) / 1000); const noted = { who, effort, readings, head, seconds };
  if (silent) return unread(number, mark, silent, noted);

  const { accepted, findings } = verdict; const count = accepted ? refusals : refusals + 1; const most = returnsFor(effort, task.shape); const writer = writerOf(flowFor(task));
  const goes = !accepted && writer && count <= most;
  // `spent`: sent back as often as it may be. A goal then takes another way (src/goal.mjs), an effort that goes on sees the
  // difficulty again (src/again.mjs), and otherwise a person decides.
  const specialist = { ...mark, accepted, findings, readings, refusals: count, ...(!accepted && writer && !goes ? { spent: true } : {}), at: Date.now() };
  // Another reading of the task may have moved it while this one read: what it says is about a pull request that is still open.
  if (readTask(number).stage !== 'open' || readTask(number).head !== head) return say(`${nameOf(number)} has moved while it was read: that review is left out`);
  appendJournal(number, 'specialist', { ...noted, accepted, findings: findings.length, ...(goes && { to: writer.step }), ...(orderWords(orders) && { orders: orderWords(orders) }) });
  let held = false;
  if (!accepted) {
    writeTask(number, { ...readTask(number), specialist, merging: undefined, ...(goes && { stage: writer.step, feedback: backWith(who, verdict, remarks), accepted: {}, passed: undefined, readied: undefined, elsewhere: undefined }) });
    held = !goes && writer && heldFast(number, `its pull request is refused by a specialist of ${who}:\n${JSON.stringify(findings, null, 2)}`, effort);
    if (!pr.isDraft) { try { gh('pr', 'ready', url, '--undo'); if (!goes) writeTask(number, { ...readTask(number), readied: undefined }); } catch (e) { if (!(e instanceof Stop) || e instanceof Offline) throw e; say('it stays out of its draft: GitHub refused to change that'); } }
  } else {
    writeTask(number, { ...readTask(number), specialist, merging: undefined });
    if (pr.isDraft) { gh('pr', 'ready', url); writeTask(number, { ...readTask(number), readied: Date.now() }); }
    // The same look as at any turn: it merges now if nothing holds it.
    closeTask(number, { quiet: true });
  }
  const { merged, merging, stage } = readTask(number); const holds = merging?.holds ?? [];
  const outcome = goes ? `It goes back to its ${kindOf(writer)}: correction ${count} of ${most} at most.`
    : held ? `It was sent back ${most} time(s) already: another session looks at what really holds it, and the work goes on.`
    : !accepted ? `${writer ? `It was sent back ${most} time(s) already` : 'Nobody here may change what a person approved'}: a person decides now.`
      : merged ? `Accepted, and merged${merged.without ? `, ${orderWords({ without: merged.without })}, as asked` : ''}.`
        : stage !== 'open' ? 'Accepted. The base moved meanwhile: it is judged again first.'
          : holds.length > 0 ? `Accepted. Peer does not merge it by itself: ${holds.map(code).join(', ')}.` : `Accepted. Peer merges it by itself, and waits: ${code(merging?.waits ?? 'its CI')}.`;
  const report = reportOf({ who, effort, head, readings, verdict, outcome, said: remarks, left, orders: orderWords(orders), dropped: orders.dropped.map(code), outside }, code);
  tellThere(task, number, report); say(`${nameOf(number)}: ${outcome}`);
  return report;
};
// Nobody can use what it said: a person is told, and it is not asked for the same thing at each turn.
const unread = (number, mark, silent, noted) => {
  writeTask(number, { ...readTask(number), misread: undefined, merging: undefined, specialist: { ...readTask(number).specialist, ...mark, accepted: false, silent, findings: [], at: Date.now() } });
  if (noted) appendJournal(number, 'specialist', { ...noted, accepted: false, silent });
  say(`${nameOf(number)}: its specialist gave no answer that can be used (${silent}). "peer review ${number}" asks it again`);
  closeTask(number, { quiet: true });
};
// A failure of this machine is tried again at the next turns; one of the work itself waits for a person.
const readPull = async (number, again) => {
  try { const report = await review(number, again); const { misread, ...task } = readTask(number); if (misread) writeTask(number, task); return report; } catch (e) {
    if (e instanceof BadSettings || e instanceof Offline) throw e;
    const task = readTask(number); const misread = (task.misread ?? 0) + 1;
    if (task.stage !== 'open') throw e;
    if (e instanceof HostFailure && misread < FAILS) { writeTask(number, { ...task, misread }); throw e; }
    const why = (e instanceof Stop ? e.message : `Peer crashed: ${e.stack}`).slice(0, 600);
    return unread(number, { who: 'software', effort: task.talk?.orders?.effort ?? policy().effort, change: changeOf(task.base, task.head), head: task.head, heard: task.talk?.digest, hand: task.talk?.hand ?? 0 }, why);
  }
};

// --- who calls it -----------------------------------------------------------------------------------
// The loop, with the pull requests it has just looked at: one review, then the next turn looks again.
export const toRead = (tasks) => tasks.find((t) => t.stage === 'open' && !t.stopped && !t.merged && t.merging?.reading)?.number;
export const readNext = (number) => fromBase(async () => { await readsHere(number, reader('review')); return readPull(number); });

// By hand: `peer review 12 "do not wait for the CI"`. Your words are kept first: the loop follows them if this is cut.
export const noteReview = (number, { words = '', effort, by } = {}) => {
  const task = readTask(number);
  if (task.stage !== 'open' || !task.url) stop(`${nameOf(number)} has no pull request open: ${existsSync(join(P.state, String(number))) ? `it is at "${task.stage}"` : 'Peer does not know it'}`);
  if (task.work === 'production') stop('a film or a track has no specialist: you approved that very file, and you merge it');
  if (words.length > 4000) stop('4000 characters at most');
  if (effort !== undefined && !EFFORTS.includes(effort)) stop(`effort: ${EFFORTS.join(', ')}`);
  sayByHand(number, { words, effort, by });
  const orders = orderWords(ordersFrom(ordersIn(words, { pull: true }))); const refused = ordersIn(words, { pull: true }).filter((o) => o.unread).map((o) => o.unread);
  if (words.trim() !== '') say(orders ? `read as an order: ${orders}` : 'read as a remark for its specialist: no order in it');
  refused.forEach((w) => say(`not followed: ${w}`));
};
export const reviewTask = async (number, said) => {
  noteReview(number, said);
  let started = false;
  try {
    await investigate(async (again) => { started = true; closeTask(number, { quiet: true }); const report = readTask(number).stage === 'open' && await readPull(number, again); if (report) console.log(`\n${visible(report.split('\n').slice(1).join('\n'))}\n`); }, { kind: 'review' });
  } catch (e) { if (started || !(e instanceof Stop)) throw e; stop(`${e.message}\nWhat you asked is kept: Peer has it read between two tasks`); }
};
