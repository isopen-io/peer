// THE CHAT in the terminal. What it shows and what the API returns come from the same files.

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { clarify } from './clarify.mjs';
import { HOME, stop } from './config.mjs';
import { activity, alone, aside, gh, isAside, P, readTask, say, sleep } from './host.mjs';
import { retry } from './loop.mjs';
import { readIssue } from './pipeline.mjs';
import { accept, answer, cancel, openRequest, requestOf, requests, settled } from './requests.mjs';
import { exact, fromTeam, isRequest, listed, nameOf } from './rules.mjs';

const show = (r) => console.log(`\n${exact({
  asks: () => listed(r.questions), proposed: () => `# ${r.proposal.title}\n\n${r.proposal.body}`, failed: () => `No answer: ${r.why}`,
  accepted: () => `Accepted: ${r.proposal.title}`, cancelled: () => 'Given up.', thinking: () => 'Peer has not answered yet.',
}[r.status]())}\n`);

// The model is asked here. While a task is under way it is asked beside it, in a sandbox of its own: the two calls
// share the model, so both are slower, and nobody waits for the end of a step.
const answered = async (id) => {
  let told = false;
  for (;;) {
    const r = requestOf(P.name, id);
    if (r.status !== 'thinking') return r;
    const busy = activity();
    if (!busy && !isAside()) {
      try { await alone(() => clarify(id)); continue; } catch (e) { if (!activity()) throw e; continue; }
    }
    if (!told && busy.number !== id) { say(`Peer is also working${busy.number ? ` on ${nameOf(busy.number)}` : ''}: this answer takes a little longer. You may leave with Ctrl-C, then: peer talk ${id} -p ${P.name}`); told = true; }
    if (!isAside()) aside();
    await clarify(id);
  }
};
const next = (id) => say(`${id} goes next. "peer status" shows it; without the loop: peer run ${id} -p ${P.name}`);

// Accepted: a request is developed; an issue is written again on GitHub, then taken like any other.
const finish = (r) => {
  if (r.issue === undefined) { accept(P.name, r.number, r.proposal?.revision); return next(r.number); }
  if (r.status !== 'proposed') return stop(`${r.number} has no proposal to accept yet: it is ${r.status}`);
  const file = join(HOME, 'projects', P.name, 'state', r.number, 'issue.md');
  writeFileSync(file, r.proposal.body);
  gh('issue', 'edit', String(r.issue), '-R', P.repo, '--title', r.proposal.title, '--body-file', file);
  settled(P.name, r.number);
  say(`#${r.issue} now says this; GitHub keeps the previous text in its history`);
  // The question that held its plan has its answer.
  const { stopped, stage } = readTask(r.issue);
  if (stopped && stage === 'plan') retry(r.issue);
  return undefined;
};
const fromIssue = (n) => {
  const issue = readIssue(n);
  if (!fromTeam(issue)) stop(`the author of #${n} is not on the team: that text never reaches an agent`);
  const { stopped } = readTask(n);
  return `Make this existing issue clear enough to be developed. Keep what it asks for.\n\nTitle: ${issue.title}\n\n${issue.body}`.slice(0, 18_000) + (stopped ? `\n\nPeer stopped on it: ${stopped.reason.slice(0, 1500)}` : '');
};
export const agree = (id) => {
  const r = requestOf(P.name, id ?? stop('usage: peer go <request id>'));
  finish(r);
};
export const drop = (id) => { cancel(P.name, id ?? stop('usage: peer drop <request id>')); say(`${id} is given up`); };

export const talk = async (args, part, files = []) => {
  const known = isRequest(args[0]); const words = args.slice(known ? 1 : 0).join(' ');
  const person = process.stdin.isTTY && process.stdout.isTTY;
  if (!known && words === '') {
    const all = requests(P.name).filter((r) => r.status !== 'cancelled');
    return console.log(all.map((r) => `${r.number}  ${r.status.padEnd(8)}  ${exact(r.proposal?.title ?? r.events.find((e) => e.type === 'said')?.text ?? '').replace(/\s+/g, ' ').slice(0, 100)}`).join('\n') || 'no request yet: peer talk "<what you want>"');
  }
  const issue = !known && args.length === 1 && /^[1-9]\d*$/.test(args[0]) ? Number(args[0]) : undefined;
  let r = known ? (words === '' ? requestOf(P.name, args[0]) : answer(P.name, args[0], words, { files })) : openRequest(P.name, issue === undefined ? words : fromIssue(issue), part, { files, issue });
  const { number } = r;
  if (!known) say(`${number}: received`);
  for (;;) {
    r = await answered(number);
    show(r);
    if (['accepted', 'cancelled'].includes(r.status)) return undefined;
    if (!person) return say(`${r.status === 'proposed' ? `peer go ${number}, or ` : ''}peer talk ${number} "<your answer>"`);
    const line = createInterface({ input: process.stdin, output: process.stdout });
    // Ctrl-C and the end of the input leave the chat.
    const left = new AbortController(); ['SIGINT', 'close'].forEach((e) => line.once(e, () => left.abort()));
    let said;
    try { said = (await line.question(r.status === 'proposed' ? 'go, or what to change > ' : 'you > ', { signal: left.signal })).trim(); } catch { said = ''; } finally { line.close(); }
    if (said === '') return say(`nothing is lost: peer talk ${number} -p ${P.name}`);
    if (r.status === 'proposed' && said.toLowerCase() === 'go') return finish(r);
    answer(P.name, number, said);
  }
};
