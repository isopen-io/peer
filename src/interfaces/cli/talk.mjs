// THE CHAT in the terminal. What it shows and what the API returns come from the same files.

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { clarify } from '../../clarify.mjs';
import { HOME, stop } from '../../config.mjs';
import { activity, alone, aside, gh, isAside, P, readTask, say, sleep } from '../../host.mjs';
import { FILE_MAX, sendFile } from '../../files.mjs';
import { retry } from '../../loop.mjs';
import { readIssue } from '../../pipeline.mjs';
import { answersText, standWords } from '../../pieces.mjs';
import { accept, answer, cancel, openRequest, requestOf, requests, settled, standIn } from '../../requests.mjs';
import { exact, fromTeam, isRequest, KIND_WORDS, listed, nameOf } from '../../rules.mjs';
import { productionOf } from '../../productions.mjs';
import { needsAnother } from '../../senses.mjs';
import { productionText } from '../../status.mjs';

// A goal, once accepted: its pieces in order, then what the last look found of each criterion.
const goalLines = ({ pieces, criteria, looks }) => [
  pieces.length > 0 ? standWords(pieces) : 'The loop opens its pieces: "peer start"', ...pieces.map((p) => `  ${p.id.padEnd(5)}${p.state === 'waits' ? (p.waits.length > 0 ? `after ${p.waits.join(', ')}` : 'goes next') : p.state}: ${p.title}`),
  ...(looks > 0 ? ['', `Compared with your goal ${looks} time(s):`, answersText(criteria.map((c) => c.text), criteria.flatMap((c, i) => (c.reached === undefined ? [] : [{ ...c, criterion: i + 1 }])))] : []),
].join('\n');
export const showGoal = (r) => { const { goal } = standIn(P.name)(r); return goal ? goalLines(goal) : null; };
const show = (r) => console.log(`\n${exact({
  asks: () => listed(r.questions), proposed: () => `# ${r.proposal.title}\n\n${r.proposal.body}`, failed: () => `No answer: ${r.why}`,
  accepted: () => `Accepted: ${r.proposal.title}${r.kind ? `\n${productionText(r, productionOf(P.name, r), P.name)}` : r.proposal.goal ? `\n${showGoal(r)}` : ''}`, cancelled: () => (r.over ? `Accepted: ${r.over}` : 'Given up.'), thinking: () => 'Peer has not answered yet.',
}[r.status]())}\n`);

// The model is asked here. While a task is under way it is asked beside it, in a sandbox of its own: the two calls
// share the model, so both are slower, and nobody waits for the end of a step.
const answered = async (id) => {
  let told = false;
  for (;;) {
    const r = requestOf(P.name, id);
    if (r.status !== 'thinking') return r;
    const busy = activity();
    // The studio holds the memory: it gives it back after the asset it is making.
    if (busy?.stage === 'studio' && !isAside()) {
      if (!told) { say(`Peer is making ${busy.number}, and answers you when it gives the memory back, after the asset under way. You may leave with Ctrl-C, then: peer talk ${id} -p ${P.name}`); told = true; }
      await sleep(3000); continue;
    }
    // Another model than the one in memory has to read what was given: the loop changes models, and only between two steps.
    if (busy && !isAside() && needsAnother(r.given, r.pictures)) {
      if (!told) { say(`another model has to read what you gave: Peer answers you between two steps of the work under way. You may leave with Ctrl-C, then: peer talk ${id} -p ${P.name}`); told = true; }
      await sleep(3000); continue;
    }
    if (!busy && !isAside()) {
      try { await alone(() => clarify(id)); continue; } catch (e) { if (!activity()) throw e; continue; }
    }
    if (!told && busy.number !== id) { say(`Peer is also working${busy.number ? ` on ${nameOf(busy.number)}` : ''}: this answer takes a little longer. You may leave with Ctrl-C, then: peer talk ${id} -p ${P.name}`); told = true; }
    if (!isAside()) aside();
    await clarify(id);
  }
};
const next = ({ number: id, kind, over, proposal }) => say(proposal?.goal ? `${id}: ${proposal.goal.pieces.length} pieces. The loop opens them, takes each in its turn, then compares the product with your goal: "peer start" when it is off, "peer talk ${id}" to see where it stands` : over ? `${over}. "peer status" shows it` : `${id} ${kind ? 'takes turns with the software' : 'goes next'}. "peer status" shows it; without the loop: peer ${kind ? 'produce' : 'run'} ${id} -p ${P.name}`);

// Accepted: a request is developed; an issue is written again on GitHub, then taken like any other.
const finish = (r) => {
  if (r.issue === undefined) { return next(accept(P.name, r.number, r.proposal?.revision)); }
  if (r.status !== 'proposed') return stop(`${r.number} has no proposal to accept yet: it is ${r.status}`);
  const file = join(HOME, 'projects', P.name, 'state', r.number, 'issue.md');
  writeFileSync(file, r.proposal.body);
  gh('issue', 'edit', String(r.issue), '-R', P.repo, '--title', r.proposal.title, '--body-file', file);
  settled(P.name, r.number);
  say(`#${r.issue} now says this${P.forge === 'peer' ? '' : '; GitHub keeps the previous text in its history'}`);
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

// "--file": a file of this machine, which Peer then keeps with the project, or the name of one that it has already, such as f3 or d1.
const handed = (names) => names.map((name) => {
  const at = resolve(name); if (!existsSync(at) && /^[fd][1-9]\d{0,8}$/.test(name)) return name; if (name === '' || !existsSync(at) || !statSync(at).isFile()) stop(`no file "${name}": give its path, or the name of a document that Peer has, such as f3 or d1`);
  if (statSync(at).size > FILE_MAX) stop(`${basename(at)} weighs more than ${FILE_MAX / 1024 ** 2} MB`); return sendFile(P.name, { name: basename(at), bytes: readFileSync(at), by: { owner: true, hub: null } }).id;
});

export const talk = async (args, part, files = [], kind, { about, apart = false, given: names = [], effort } = {}) => {
  const known = isRequest(args[0]); const words = args.slice(known ? 1 : 0).join(' ');
  if (kind && (known || words === '')) stop(`usage: peer talk --${kind} "<your idea>"`);
  if (about !== undefined && (known || kind || words === '')) stop('usage: peer talk --about <issue | request id> "<what changes>"');
  if (apart && (!known || words === '')) stop('usage: peer talk <request id> --apart "<your message>"');
  if (names.length > 0 && words === '') stop('usage: peer talk "<what to do with it>" --file <path | f3 | d1>');
  const person = process.stdin.isTTY && process.stdout.isTTY;
  if (!known && words === '') {
    const all = requests(P.name).filter((r) => r.status !== 'cancelled');
    return console.log(all.map((r) => `${r.number}  ${r.status.padEnd(8)}  ${r.kind ? `${KIND_WORDS[r.kind]}: ` : ''}${exact(r.proposal?.title ?? r.events.find((e) => e.type === 'said')?.text ?? '').replace(/\s+/g, ' ').slice(0, 100)}`).join('\n') || 'no request yet: peer talk "<what you want>"');
  }
  const issue = !known && !kind && about === undefined && args.length === 1 && /^[1-9]\d*$/.test(args[0]) ? Number(args[0]) : undefined;
  const given = handed(names); let r = known ? (words === '' ? requestOf(P.name, args[0]) : answer(P.name, args[0], words, { files, given, apart })) : openRequest(P.name, issue === undefined ? words : fromIssue(issue), part, { files, given, issue, kind, about, effort });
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
