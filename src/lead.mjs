// LEADING A PROJECT: a session reads it against the practices of the trade, says where it stands and proposes the few next
// steps. A step becomes a request like any other: made clear, then accepted by a person before anything starts.
//
// `lead: idle` in peer.yaml: with nothing left to do, the loop does this by itself, one step at a time.

import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { underWay } from './change.mjs';
import { HostFailure, Stop, stop } from './config.mjs';
import { baseRef, ensureWorkTree, freshNotes, git, inTree, now, P, policy, readFromAgent, readTask, say } from './host.mjs';
import { ask } from './pipeline.mjs';
import { DISCIPLINES, readLead, standingLines } from './practices.mjs';
import { nameOf } from './rules.mjs';
import { openRequest, requests } from './requests.mjs';
import { baseSha, practicesText, standingHere } from './standing.mjs';
import { issuesHere } from './steer.mjs';

const TRIES = 3; const WEEK = 7 * 86_400_000; const LISTED = 60;
const FILE = () => join(P.root, 'lead.json');
export const lastLead = () => { try { return existsSync(FILE()) ? JSON.parse(readFileSync(FILE(), 'utf8')) : null; } catch { return null; } };
const keep = (lead) => { writeFileSync(`${FILE()}.new`, JSON.stringify(lead)); renameSync(`${FILE()}.new`, FILE()); return lead; };

// What is known already, so that it is not proposed again.
// → { live, asked, issues }, each a list of { name, title, … }.
export const knownWork = () => ({
  live: underWay(P.state).map((t) => ({ name: nameOf(t.number), title: t.title, at: `${t.stage}${t.stopped ? ', stopped' : ''}` })),
  asked: requests(P.name).filter((r) => !['cancelled', 'accepted'].includes(r.status)).map((r) => ({ name: r.number, title: r.proposal?.title ?? r.events.find((e) => e.type === 'said')?.text ?? '' })),
  issues: (issuesHere()?.issues ?? []).map((i) => ({ name: nameOf(i.number), title: i.title })),
});
const known = () => {
  const { live, asked, issues } = knownWork(); const list = (title, all) => (all.length > 0 ? `${title}\n${all.slice(0, LISTED).map((l) => `- ${l.replace(/\s+/g, ' ').slice(0, 160)}`).join('\n')}${all.length > LISTED ? `\n- and ${all.length - LISTED} more` : ''}` : `${title}\nnone`);
  return [list('Under way:', live.map((t) => `${t.name} ${t.title}, at ${t.at}`)), list('Asked for, not started:', asked.map((r) => `${r.name}: ${r.title}`)), list('Open issues:', issues.map((i) => `${i.name} ${i.title}`))].join('\n\n');
};
// In a tree on the base branch. `again` is called before each later call to the model.
export const lead = async (words = '', { again } = {}) => {
  const standing = standingHere(); const { agent, model } = policy().flow[0]; let refused = '';
  freshNotes();
  const facts = `## What Peer sees in the repository\n\nKinds of product: ${standing.kinds.join(', ') || 'not known'}\n\n${standingLines(standing.phases).join('\n')}\n\n## What is known already\n\n${known()}\n\n## Practices of the trade\n\n${practicesText(['lead', ...DISCIPLINES])}`;
  for (let attempt = 1; attempt <= TRIES; attempt += 1) {
    if (attempt > 1) await again?.();
    await ask({ issue: { number: 0, title: words ? 'what the owner says' : 'the next steps of this project', body: words || 'The owner said nothing more: judge from the repository.' } }, { step: 'lead', kind: 'lead', agent, model }, [facts, refused].filter(Boolean).join('\n\n'));
    const read = readLead(readFromAgent('lead.json'));
    if (!read.problem) return keep({ ...read, sha: standing.sha, at: Date.now(), words, taken: {} });
    refused = `What you wrote is refused, correct it in place:\n${read.problem.split('\n').map((p) => `- ${p}`).join('\n')}`; say(`refused: ${read.problem.split('\n')[0]}`);
  }
  return stop(`the model gave no usable next steps after ${TRIES} tries`);
};

// A step that a person chose, or that comes next: from here on it is a request.
export const takeStep = (n, { alone = false } = {}) => {
  const read = lastLead() ?? stop('nothing was proposed yet: "peer lead"'); const step = read.next[n - 1] ?? stop(`step ${n}: "peer lead" proposed ${read.next.length}`);
  if (read.taken[n]) stop(`step ${n} is already ${read.taken[n]}: peer talk ${read.taken[n]}`);
  const text = `${step.title}\n\n${step.text}\n\nWhy now: ${step.why}\nPhase: ${step.phase}${alone ? '\n\nPeer proposes this by itself, from where the project stands: nobody asked for it yet. Say so in the context.' : ''}`;
  const { number } = openRequest(P.name, text, undefined, { ...(step.kind === 'software' ? {} : { kind: step.kind }), ...(alone ? { lead: true } : {}) });
  keep({ ...read, taken: { ...read.taken, [n]: number } }); return number;
};

// --- by itself, when nothing is left to do ----------------------------------------------------------------
const FOR_PERSON = ['thinking', 'asks', 'proposed', 'failed'];
const delivered = (r) => r.kind !== undefined || readTask(r.number).stage === 'closed';
const fromBase = (work) => inTree('lead', async () => {
  rmSync(join(P.common, 'worktrees', basename(P.work), 'index.lock'), { force: true }); ensureWorkTree();
  git('checkout', '-q', '-f', '--detach', baseRef()); git('clean', '-ffdxq'); return work();
});
// One step at a time: the next one waits until a person has answered this one, or until it is delivered.
export const leadsOn = async () => {
  if (policy().lead !== 'idle') return false;
  const last = lastLead(); const chosen = Object.values(last?.taken ?? {}); const asked = requests(P.name);
  if (asked.some((r) => FOR_PERSON.includes(r.status) || (r.status === 'accepted' && chosen.includes(r.number) && !delivered(r)))) return false;
  const sha = baseSha(); let read = last;
  if (!last || last.sha !== sha || Date.now() - last.at > WEEK) {
    now({ project: P.name, title: 'the next steps of this project', stage: 'lead', doing: 'reading where it stands' }); say(`${P.name}: nothing is left to do, looking for the next step`);
    try { read = await fromBase(() => lead()); } catch (e) {
      if (!(e instanceof Stop) || e instanceof HostFailure) throw e;
      // Asked again once the project has moved, not at each turn.
      keep({ sha, at: Date.now(), state: '', next: [], taken: {}, problem: e.message.slice(0, 500) }); say(`${P.name}: ${e.message.split('\n')[0]}`); return false;
    }
  }
  const n = read.next.findIndex((_, i) => !read.taken[i + 1]) + 1; if (n === 0) return false;
  const number = takeStep(n, { alone: true }); say(`${number}: "${read.next[n - 1].title}", proposed by Peer`); return true;
};
