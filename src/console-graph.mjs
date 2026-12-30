// THE CONSOLE'S GRAPHS: one task on its steps and loops, and the open issues of a project on theirs. docs/graph.md says what
// they are; src/steer.mjs is what changes them.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { policyFor } from './config.mjs';
import { graphOf } from './graph.mjs';
import { P, readTask, useProject } from './host.mjs';
import { flowNow } from './proven.mjs';
import { requestOf } from './requests.mjs';
import { flowFor, isRequest, nameOf } from './rules.mjs';
import { plain } from './status.mjs';
import { issuesHere, walkHere, waysBack } from './steer.mjs';
import { secretIn } from './trust.mjs';

// One line of what a program or a model said, with nothing in it that looks like a secret.
export const oneLine = (text, most = 400) => { const l = plain(String(text ?? '')); return secretIn(l) ? '(hidden: it looks like a secret)' : l.slice(0, most); };
export const link = (url) => (/^https:\/\//.test(url ?? '') ? url : null);
// With the security review that the project's zones add. A project file that cannot be read is said elsewhere.
export const flowOf = (name) => { useProject(name); try { return flowNow(); } catch { return policyFor(name).flow; } };

const titleOf = (number) => {
  const f = join(P.state, String(number), 'issue.json');
  try { return isRequest(number) ? requestOf(P.name, number).proposal?.title ?? '' : JSON.parse(readFileSync(f, 'utf8')).title ?? ''; } catch { return ''; }
};
// A review that refused left its findings as a list: they are read one by one, not as JSON.
const whyOf = (reason = '') => {
  const from = reason.indexOf('\n['); let found; try { found = JSON.parse(reason.slice(from)); } catch { /* cut, or not a list */ }
  const lines = from >= 0 && Array.isArray(found) ? [reason.slice(0, from), ...found.map((f) => `${f?.where ?? ''} ${f?.text ?? f?.criterion ?? JSON.stringify(f)}`)] : reason.split('\n');
  return lines.map((l) => oneLine(l)).filter(Boolean).slice(0, 20);
};
// → null when this project has no such task.
export const wayOf = (project, number) => {
  useProject(project); if (!existsSync(join(P.state, number, 'task.json'))) return null;
  const t = readTask(number); const { stopped } = t;
  // What waits for an approval is approved on the machine, after reading it there.
  const approval = Boolean(stopped?.native || stopped?.assets); const why = whyOf(stopped?.reason);
  return {
    project, number, name: nameOf(number), title: oneLine(titleOf(number)), stage: t.stage, url: link(t.url), stopped: !stopped ? null : why.length > 0 ? why : ['stopped'],
    graph: graphOf(flowFor(flowOf(project), t.work)), walk: walkHere(number), ways: waysBack(number), retry: Boolean(stopped) && !stopped.delivered && !approval, approval, sent: existsSync(join(P.state, number, 'sent-back.json')),
  };
};
export const mapOf = (project) => {
  useProject(project); const g = issuesHere();
  return g ? { ...g, issues: g.issues.map((i) => ({ ...i, title: oneLine(i.title, 200) })) } : { at: null, issues: [], longest: [], circles: [] };
};
