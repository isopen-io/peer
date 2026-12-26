// THE PRODUCTIONS asked for in a conversation: a film or a track that the loop advances between two software tasks.
//
// The request holds the words and the agreement; the folder holds the work, as with `peer new`. Where a production
// stands is read from its folder each time, so what the person changes there by hand counts.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME, policyFor, stop } from './config.mjs';
import { now, P, PAUSE_FILE, say, usePart } from './host.mjs';
import { KIND_WORDS, withinHours } from './rules.mjs';
import { requestOf, requests, unanswered, wake } from './requests.mjs';
import { adoptPlan, approve, planRequest, produce, progress } from './studio.mjs';

export const productionFolder = (project, id) => join(HOME, 'projects', project, 'productions', id);
const accepted = (project, id) => {
  const r = requestOf(project, id);
  if (!r.kind) stop(`${id} is not a film or a piece of music`);
  if (r.status !== 'accepted') stop(`${id} is not accepted, it is ${r.status}: peer talk ${id}`);
  adoptPlan(productionFolder(project, id), r.proposal.body, r.pictures);
  return r;
};
// A stop belongs to the plan that was stopped: once the person approves another one, it no longer counts.
const stopOf = (project, id, digest) => {
  const f = join(HOME, 'projects', project, 'state', id, 'task.json');
  const { stopped } = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {};
  return stopped && stopped.digest === digest ? stopped.reason : undefined;
};
// What the loop, `peer status`, the chat and the API know of it.
export const productionOf = (project, r) => {
  if (!r.kind || r.status !== 'accepted') return null;
  const folder = productionFolder(project, r.number);
  if (!existsSync(folder)) accepted(project, r.number);
  const { studio_hours: hours } = policyFor(project).limits;
  const at = progress(folder); const stopped = at.step === 'studio' ? stopOf(project, r.number, at.digest) : undefined;
  return { folder, ...at, ...(stopped ? { stopped } : {}), ...(withinHours(hours, new Date().getHours()) ? {} : { hours }) };
};

const ROUNDS = 3;
export const answerForStudio = async ({ number, kind, events, rounds, pictures }, { said, silent }) => {
  const over = silent ? 'Ask nothing: this person lets you decide. Answer with the plan.' : rounds >= ROUNDS ? 'You have asked enough questions: answer with the plan, and decide the rest yourself.' : null;
  const words = events.filter((e) => e.type === 'said').map((e) => e.text).join('\n');
  const read = await planRequest({ number, kind, words, said, pictures }, { over });
  if (!read) return { type: 'failed', text: `the model gave no valid plan for this ${KIND_WORDS[kind]}. Say it in other words, or with an example.` };
  return read.questions ? { type: 'asked', questions: read.questions } : { type: 'proposed', revision: events.filter((e) => e.type === 'proposed').length + 1, ...read };
};

// The oldest one that can go on now.
export const nextProduction = (project) => requests(project).find((r) => {
  const at = productionOf(project, r);
  return at?.step === 'studio' && !at.stopped && !at.hours;
});

// One turn: it ends with the result, or between two assets once its time is up or somebody needs the machine.
export const advanceProduction = async (id, { minutes } = {}) => {
  const r = accepted(P.name, id);
  usePart(r.part);
  const { studio_minutes: most, studio_hours: hours } = policyFor(P.name).limits;
  const end = Date.now() + (minutes ?? most) * 60_000;
  now({ project: P.name, number: id, title: r.proposal.title, stage: 'studio', doing: 'starting' });
  const leave = () => minutes !== Infinity && (Date.now() >= end || existsSync(PAUSE_FILE) || !withinHours(hours, new Date().getHours()) || requestOf(P.name, id).status === 'cancelled' || unanswered(P.name).length > 0);
  const done = await produce(productionFolder(P.name, id), { leave });
  say(done === 'storyboard' ? `${id}: approve its key pictures with its plan: peer approve ${id} -p ${P.name}` : done ? `${id} is finished and waits for you: peer approve ${id} -p ${P.name}` : `${id}: the machine goes to other work, the rest at the next turn`);
  return done;
};
export const approveProduction = (project, id, { take } = {}) => {
  accepted(project, id);
  approve(productionFolder(project, id), { take });
  wake();
};
