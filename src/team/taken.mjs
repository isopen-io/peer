// THE WORK THAT ANOTHER PEER GAVE, while it is made here: a request like any other, with its own mind, hands, judges and sandbox.
// Four things differ, and they are all here. It starts from the commit that was agreed, whatever others deliver meanwhile; it keeps to
// its files; it asks the one who gave it, before the person of this machine; and it ends with a delivery in place of a pull request.
//
// The desk (desk.mjs) holds what was agreed and said, the task where the work stands. `tendTaken` brings one to the other, once a turn
// of the loop and without a model: cut anywhere, it finds the same thing to do.

import { renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Stop, stop } from '../config.mjs';
import { git, P, readTask, say, taskFolder, writeTask } from '../host.mjs';
import { heardFrom, leads } from '../mind/said.mjs';
import { flowFor } from '../proven.mjs';
import { requestOf } from '../requests.mjs';
import { isRequest, kindOf, nameOf, writerOf } from '../rules.mjs';
import { deliver } from './answer.mjs';
import { allTaken, askGiver, failWork, tellGiver, workOf } from './desk.mjs';

const HOUR = 3_600_000; const OVER = ['delivered', 'failed', 'canceled']; const first = (text) => String(text ?? '').split('\n').find((l) => l.trim() !== '')?.slice(0, 600) ?? 'it did not say why';
// What a work of this machine keeps to when another Peer gave it, or null. `underContract` of src/host.mjs puts it in force.
export const termsOf = (number) => { if (!isRequest(number)) return null; const { from } = requestOf(P.name, number); return from ? { start: from.commit, zones: from.zones, tests: from.tests ?? [], build: from.build === true, by: from.by } : null; };

// Where it is, in one line: read by the other side at the next time it asks.
export const news = (number, words) => { if (!P.contract) return; const t = workOf(P.name, number); if (t && t.number > 0 && !OVER.includes(t.state)) tellGiver(t.id, words); };
// The end of it: one commit on top of the one that was agreed. What came and went on the way stays here. `said`: { words, proven, not_proven }.
// Cut once it was handed in, it is handed in.
export const handBack = (number, head, { title, ...said }) => {
  const t = workOf(P.name, number) ?? stop(`${nameOf(number)} was given by nobody`); if (t.state === 'delivered') return { work: t.id, number: t.number, commit: t.delivery.commit, to: t.by };
  const commit = git('commit-tree', `${head}^{tree}`, '-p', P.contract.start, '-m', title); deliver(t.id, { commit, ...said }); return { work: t.id, number: t.number, commit, to: t.by };
};

// --- between the desk and the task ---------------------------------------------------------------------------
const closed = (number, why) => { const { stopped, undecided, ...rest } = readTask(number); writeTask(number, { ...rest, stage: 'closed', refused: true, why }); say(`${number}: closed, ${why}`); };
// Refused there, once: it goes back to who wrote what is wrong, here, as if it had been said about an open pull request.
const again = (t, { handed, ...task }) => {
  const flow = flowFor(task); const to = (t.refused.tests && flow.find((s) => kindOf(s) === 'test')?.step) || writerOf(flow)?.step; const file = join(taskFolder(t.request), 'sent-back.json');
  writeFileSync(`${file}.new`, JSON.stringify({ to, words: t.refused.words, by: t.by, title: `${t.by} gave this work, and refuses what was delivered`, at: Date.now() })); renameSync(`${file}.new`, file);
  writeTask(t.request, { ...task, stage: 'pr', retries: 0 }); say(`${t.request}: ${t.by} refuses it, back to "${to}"`);
};
// Its question goes to the one who gave the work, with the answers that were found. The answer comes back as the words of that Peer.
const askThere = (t, task) => {
  const { stopped } = task; const words = (stopped.question ? [stopped.question, ...(stopped.options ?? []).map((o, i) => `${i + 1}. ${o}${i === 0 ? ' (the one it would take)' : ''}`)].join('\n') : stopped.reason).slice(0, 10_000);
  let q = t.asked.find((x) => x.number === stopped.asked) ?? t.asked.findLast((x) => x.words === words);
  if (!q) { q = askGiver(t.id, words).asked.at(-1); say(`${t.request} asks ${t.by}: ${first(words)}`); } if (stopped.asked !== q.number) writeTask(t.request, { ...task, stopped: { ...stopped, asked: q.number } });
  if (q.answer === null) return; say(`${t.request}: ${t.by} has answered`);
  if (leads(task) && task.last) return heardFrom(t.request, t.by, q.answer);
  const { stopped: _, ...rest } = task; writeTask(t.request, { ...rest, retries: 0, lesson: `# ${t.by}, which gave this work, answers\n\nYou asked:\n${words}\n\nIt answers:\n${q.answer}` });
};
const tendOne = (t) => {
  const task = readTask(t.request); const { stopped } = task;
  // Taken back there, or given up here: nobody is asked about it any more. Its branch stays.
  if (['canceled', 'failed'].includes(t.state)) { if (stopped && task.stage !== 'closed') closed(t.request, t.state === 'canceled' ? `${t.by} took it back` : first(t.why)); return; }
  if (t.state === 'delivered') return; if (t.refused && task.handed && task.handed.number !== t.number) { again(t, task); return; } if (!stopped) return;
  if (stopped.course === 'ask' || stopped.asks) { askThere(t, task); return; }
  // It had tried all it could: the one who gave it knows at once, and takes it back or gives it to somebody else.
  if (stopped.itself || stopped.delivered) { failWork(t.id, stopped.delivered ? `it seems to be there already: ${first(stopped.delivered.reason)}` : first(stopped.reason)); closed(t.request, first(stopped.reason)); return; }
  // Only a person of this machine lets the rest go on. That is waited for as long as any other silence.
  const words = `it waits there for a person: ${first(stopped.reason)}`; if (Date.now() - Date.parse(stopped.when) > t.offer.lease_hours * HOUR) { failWork(t.id, words); return; } if (t.news !== words) tellGiver(t.id, words);
};
export const tendTaken = () => { const last = new Map(allTaken().filter((t) => t.project === P.name && t.request).map((t) => [t.request, t])); for (const t of last.values()) try { tendOne(t); } catch (e) { if (!(e instanceof Stop)) throw e; say(`${t.request}: ${e.message.split('\n')[0]}`); } };
