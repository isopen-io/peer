// THE STEERING: what a person asks of a task from outside its work, and what the page reads of its graph.
//
// The loop alone writes where a task stands. Whoever sends it back leaves a note beside it, which the loop takes up
// between two steps: a page and a task under way never write the same file.

import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hold as leaveHold, holdWhole, mayHold } from './change.mjs';
import { stop } from './config.mjs';
import { issueGraph, returnsFor, walkOf } from './graph.mjs';
import { P, readTask, say, taskFolder } from './host.mjs';
import { flowFor } from './proven.mjs';
import { piecesOf, requestOf, wake } from './requests.mjs';
import { isRequest, nameOf, standsAt } from './rules.mjs';

const noteOf = (number) => join(P.state, String(number), 'sent-back.json');
const read = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
const MOST = 4000;

export const forgetSent = (number) => rmSync(noteOf(number), { force: true });
// → { to, words }, or null. A step that is no longer behind the task, or no longer in the flow, is not a way back.
export const sentTo = (number, flow, stage) => {
  if (!existsSync(noteOf(number))) return null;
  const note = read(noteOf(number));
  if (note && typeof note.words === 'string' && returnsFor(flow, stage).includes(note.to)) return note;
  forgetSent(number); say(`${nameOf(number)}: the way back to "${note?.to}" is no longer open, it is left out`);
  return null;
};
// Where a person may send this task now. None once its branch is delivered, refused, or merged and only waiting for the CI.
export const waysBack = (number) => { const t = readTask(number); return !t.branch || t.merged || t.stopped?.delivered || ['ready', 'assets', 'closed'].includes(standsAt(t)) ? [] : returnsFor(flowFor(t), standsAt(t)); };
// Stops when it cannot be done, before a code is asked or anything is written.
export const canSendBack = (number, to, words) => {
  const ways = waysBack(number);
  if (ways.length === 0) stop(`${nameOf(number)} has nothing to go back to`);
  if (!ways.includes(to)) stop(`${nameOf(number)} can go back to ${ways.join(' or ')}: a step ahead is never skipped to`);
  if (typeof words !== 'string' || words.trim() === '') stop('say what is wrong: these words are all that the next session gets from you');
  if (words.length > MOST) stop(`${MOST} characters at most`);
};
export const sendBack = (number, to, words) => {
  canSendBack(number, to, words);
  const f = join(taskFolder(number), 'sent-back.json');
  writeFileSync(`${f}.new`, JSON.stringify({ to, words: words.trim(), at: Date.now() })); renameSync(`${f}.new`, f);
  wake(); say(`${nameOf(number)} goes back to "${to}" between two steps`);
};

// Only this task: the loop takes the next one. A goal stops with the pieces it has under way, and opens no other.
export const isGoal = (number) => { if (!isRequest(number)) return false; const r = requestOf(P.name, number); return Boolean(r.proposal?.goal) && r.status === 'accepted' && readTask(number).stage !== 'closed'; };
export const canHold = (number) => { if (!isGoal(number)) mayHold(P.state, number); else if (readTask(number).stopped) stop(`${number} is already stopped`); };
export const holdTask = (number, words) => {
  if (!isGoal(number)) return holdOne(number, words);
  holdWhole(P.state, number, piecesOf(P.name, number).filter((p) => ['at work', 'given'].includes(p.state)).map((p) => p.id), words); wake();
  return say(`${number} stops, with what it has under way. Nothing is lost: "peer retry ${number}" goes on`);
};
const holdOne = (number, words) => { leaveHold(P.state, number, words); wake(); say(`${nameOf(number)} stops within seconds, or once the check under way has ended. Its work is kept: "peer retry ${number}" goes on`); };

// --- what is read ------------------------------------------------------------------------------------
export const journalHere = (number) => {
  const f = join(P.state, String(number), 'journal.jsonl');
  return existsSync(f) ? readFileSync(f, 'utf8').split('\n').flatMap((l) => { try { return l ? [JSON.parse(l)] : []; } catch { return []; } }) : [];
};
export const walkHere = (number) => walkOf(journalHere(number));
// The open issues as the loop last read them: the page never asks GitHub.
const ISSUES = () => join(P.root, 'issues.json');
export const keepIssues = (issues) => { try { writeFileSync(`${ISSUES()}.new`, JSON.stringify(issues.map(({ number, title, body }) => ({ number, title, body: (body.match(/^.*depends on.*$/gim) ?? []).join('\n') })))); renameSync(`${ISSUES()}.new`, ISSUES()); } catch { /* it only informs */ } };
export const issuesHere = () => {
  if (!existsSync(ISSUES())) return null;
  const issues = read(ISSUES()) ?? []; const { nodes, ...rest } = issueGraph(issues); const titles = new Map(issues.map((i) => [i.number, i.title]));
  return { at: statSync(ISSUES()).mtimeMs, ...rest, issues: nodes.map((n) => ({ ...n, title: titles.get(n.number) })) };
};
