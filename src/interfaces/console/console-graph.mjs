// THE CONSOLE'S GRAPHS: one task on its steps and loops, and the open issues of a project on theirs. docs/engine/graph.md says what
// they are; src/steer.mjs is what changes them.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { policyFor, Stop } from '../../config.mjs';
import { graphOf, trailOf } from '../../graph.mjs';
import { P, readTask, usePart, useProject } from '../../host.mjs';
import { mediaFor } from '../../assets.mjs';
import { productionOf } from '../../productions.mjs';
import { flowNow } from '../../proven.mjs';
import { requestOf } from '../../requests.mjs';
import { shapedFlow } from '../../shape.mjs';
import { lastLead } from '../../lead.mjs';
import { lastStanding } from '../../standing.mjs';
import { routed } from '../../route.mjs';
import { isRequest, nameOf, partFor } from '../../rules.mjs';
import { plain } from '../../status.mjs';
import { pullOnly } from './console-rules.mjs';
import { wayOfProduction } from '../../studio.mjs';
import { issuesHere, journalHere, walkHere, waysBack } from '../../steer.mjs';
import { secretIn } from '../../trust.mjs';

// One line of what a program or a model said, with nothing in it that looks like a secret.
export const oneLine = (text, most = 400) => { const l = plain(String(text ?? '')); return secretIn(l) ? '(hidden: it looks like a secret)' : l.slice(0, most); };
export const link = pullOnly;
// With the security review that the project's zones add. A project file that cannot be read is said elsewhere.
export const flowOf = (name) => { useProject(name); try { return flowNow(); } catch { return policyFor(name).flow; } };

// With the media that a plan may ask for, when this project takes some, or when a task is at them. A task has its own shape.
export const taskGraph = (name, { stage, shape, work, route } = {}) => { const own = routed(flowOf(name), route); const flow = partFor(shape ? shapedFlow(own, shape) : own, work); let media = stage === 'assets'; try { media ||= Boolean(mediaFor()); } catch { /* said where the project file is read */ } return graphOf(flow, { media, shape }); };

export const titleOf = (number) => {
  const f = join(P.state, String(number), 'issue.json');
  try { return isRequest(number) ? requestOf(P.name, number).proposal?.title ?? '' : JSON.parse(readFileSync(f, 'utf8')).title ?? ''; } catch { return ''; }
};
// A review that refused left its findings as a list: they are read one by one, not as JSON.
const whyOf = (reason = '') => {
  const from = reason.indexOf('\n['); let found; try { found = JSON.parse(reason.slice(from)); } catch { /* cut, or not a list */ }
  const lines = from >= 0 && Array.isArray(found) ? [reason.slice(0, from), ...found.map((f) => `${f?.where ?? ''} ${f?.text ?? f?.criterion ?? JSON.stringify(f)}`)] : reason.split('\n');
  return lines.map((l) => oneLine(l)).filter(Boolean).slice(0, 20);
};
// A film or a piece of music on its own graph. It has no way back to send it to: whoever wants another one changes its plan.
export const productionWay = (project, number) => {
  useProject(project); let r; try { r = requestOf(project, number); } catch { return null; }
  if (!r.kind || r.status !== 'accepted') return null;
  usePart(r.part); const at = productionOf(project, r); let way; try { way = wayOfProduction(at.folder); } catch (e) { if (!(e instanceof Stop)) throw e; return null; }
  const why = at.stopped ?? (at.step === 'changed' ? at.why : undefined);
  return { project, number, name: nameOf(number), title: oneLine(way.title), stage: way.stage, url: null, stopped: why === undefined ? null : whyOf(why), graph: way.graph, foreseen: way.graph.nodes.map((n) => n.name), walk: way.walk, trail: [], ways: [], retry: Boolean(at.stopped), approval: false, sent: false };
};
const delivering = (project, number) => { useProject(project); return existsSync(join(P.state, number, 'task.json')) && readTask(number).work === 'production'; };
// The last legs of the way it went, one after the other: a long work has more than a page reads.
const LEGS = 200; const legsOf = (number) => trailOf(journalHere(number)).slice(-LEGS).map((l) => ({ ...l, why: l.why === null ? null : oneLine(l.why, 600) }));
// → null when this project has no such task.
export const wayOf = (project, number) => {
  // Once approved for the repository, a film goes on as a task.
  const made = isRequest(number) && !delivering(project, number) && productionWay(project, number); if (made) return made;
  useProject(project); if (!existsSync(join(P.state, number, 'task.json'))) return null;
  const t = readTask(number); const { stopped } = t; if (t.goal) return null; // a goal has pieces, and no steps
  // What waits for an approval is approved on the machine, after reading it there.
  const approval = Boolean(stopped?.native || stopped?.assets || stopped?.script); const why = whyOf(stopped?.reason);
  return {
    project, number, name: nameOf(number), title: oneLine(titleOf(number)), stage: t.stage, url: link(t.url), stopped: !stopped ? null : why.length > 0 ? why : ['stopped'],
    // What the flow of the project foresaw, before this work had steps of its own.
    graph: taskGraph(project, t), foreseen: taskGraph(project, { ...t, route: undefined }).nodes.map((n) => n.name), walk: walkHere(number), trail: legsOf(number), ways: waysBack(number), retry: Boolean(stopped) && !stopped.delivered && !approval, approval, sent: existsSync(join(P.state, number, 'sent-back.json')),
  };
};
export const mapOf = (project) => {
  useProject(project); const g = issuesHere();
  return g ? { ...g, issues: g.issues.map((i) => ({ ...i, title: oneLine(i.title, 200) })) } : { at: null, issues: [], longest: [], circles: [] };
};

// Where the project stands. Only what its loop, or "peer project", last read: a page does not read a repository.
export const standingOf = (project, repo) => {
  useProject(project); const s = lastStanding(); const lead = lastLead();
  return {
    project, repo, at: s?.at ?? null, kinds: s?.kinds ?? [], state: lead?.state ? oneLine(lead.state, 1200) : null, moved: Boolean(s && lead && lead.sha !== s.sha),
    phases: (s?.phases ?? []).map(({ phase, items }) => ({ phase, items: items.map((i) => ({ name: i.name, what: i.what, seen: i.seen ? oneLine(i.seen) : null, ask: i.ask })) })),
    next: (lead?.next ?? []).map((n, i) => ({ title: oneLine(n.title), text: secretIn(n.text) ? '' : n.text, why: oneLine(n.why), phase: n.phase, kind: n.kind, taken: lead.taken[i + 1] ?? null })),
  };
};
