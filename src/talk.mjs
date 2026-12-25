// THE CHAT in the terminal. What it shows and what the API returns come from the same files.

import { createInterface } from 'node:readline/promises';
import { clarify } from './clarify.mjs';
import { stop } from './config.mjs';
import { activity, alone, P, say, sleep } from './host.mjs';
import { accept, answer, cancel, openRequest, requestOf, requests } from './requests.mjs';
import { exact, isRequest, listed, nameOf } from './rules.mjs';

const show = (r) => console.log(`\n${exact({
  asks: () => listed(r.questions), proposed: () => `# ${r.proposal.title}\n\n${r.proposal.body}`, failed: () => `No answer: ${r.why}`,
  accepted: () => `Accepted: ${r.proposal.title}`, cancelled: () => 'Given up.', thinking: () => 'Peer has not answered yet.',
}[r.status]())}\n`);

// The model is asked here when it is free; otherwise whoever holds it answers between two steps.
const answered = async (id) => {
  let told = false;
  for (;;) {
    const r = requestOf(P.name, id);
    if (r.status !== 'thinking') return r;
    const busy = activity();
    if (!busy) {
      try { await alone(() => clarify(id)); continue; } catch (e) { if (!activity()) throw e; continue; }
    }
    if (!told && busy.number !== id) { say(`Peer is working${busy.number ? ` on ${nameOf(busy.number)}` : ''}: it answers between two steps. You may leave with Ctrl-C, then: peer talk ${id} -p ${P.name}`); told = true; }
    await sleep(2000);
  }
};
const next = (id) => say(`${id} goes next. "peer status" shows it; without the loop: peer run ${id} -p ${P.name}`);

export const agree = (id) => {
  const r = requestOf(P.name, id ?? stop('usage: peer go <request id>'));
  accept(P.name, id, r.proposal?.revision);
  next(id);
};
export const drop = (id) => { cancel(P.name, id ?? stop('usage: peer drop <request id>')); say(`${id} is given up`); };

export const talk = async (args, part) => {
  const known = isRequest(args[0]); const words = args.slice(known ? 1 : 0).join(' ');
  const person = process.stdin.isTTY && process.stdout.isTTY;
  if (!known && words === '') {
    const all = requests(P.name).filter((r) => r.status !== 'cancelled');
    return console.log(all.map((r) => `${r.number}  ${r.status.padEnd(8)}  ${exact(r.proposal?.title ?? r.events.find((e) => e.type === 'said')?.text ?? '').replace(/\s+/g, ' ').slice(0, 100)}`).join('\n') || 'no request yet: peer talk "<what you want>"');
  }
  let r = known ? (words === '' ? requestOf(P.name, args[0]) : answer(P.name, args[0], words)) : openRequest(P.name, words, part);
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
    if (r.status === 'proposed' && said.toLowerCase() === 'go') { accept(P.name, number, r.proposal.revision); return next(number); }
    answer(P.name, number, said);
  }
};
