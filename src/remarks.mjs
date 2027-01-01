// WHAT PEOPLE SAY of a pull request that Peer opened: on GitHub, and by hand on this machine. What it asks goes to the
// specialist (src/specialist.mjs); what it orders is read here, by a program (src/orders.mjs).
//
// Whoever may not merge in the repository gives Peer no right to: their order is said, and left out.

import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Offline, Stop } from './config.mjs';
import { gh, P, policy, readTask, taskFolder, writeTask } from './host.mjs';
import { ALONE, gives, linesIn, ordersFrom, ordersIn, WHOLE } from './orders.mjs';
import { isRequest } from './rules.mjs';
import { digestOf, heardOf } from './specialist.mjs';

// --- by hand ----------------------------------------------------------------------------------------
// A file of its own: a command, the page and the loop never write the same one.
const handFile = (number) => join(P.state, String(number), 'by-hand.json');
export const byHand = (number) => { try { return existsSync(handFile(number)) ? JSON.parse(readFileSync(handFile(number), 'utf8')) : []; } catch { return []; } };
export const sayByHand = (number, { words = '', effort, by } = {}) => {
  const said = [...byHand(number), { at: Date.now(), words: [words.trim(), effort && `Effort: ${effort}`].filter(Boolean).join('\n'), ...(by && { by }) }];
  taskFolder(number); writeFileSync(`${handFile(number)}.new`, JSON.stringify(said)); renameSync(`${handFile(number)}.new`, handFile(number));
};

// --- the orders -------------------------------------------------------------------------------------
const known = new Map();
const mayMerge = (login) => {
  if (!/^[A-Za-z0-9][A-Za-z0-9-]*$/.test(login ?? '')) return false;
  const key = `${P.repo} ${login}`;
  // Nobody who cannot be read has a right: only a network that is down is waited for.
  if (!known.has(key)) known.set(key, (() => { try { return ['admin', 'write'].includes(JSON.parse(gh('api', `repos/${P.repo}/collaborators/${login}/permission`)).permission); } catch (e) { if (e instanceof Offline || !(e instanceof Stop || e instanceof SyntaxError)) throw e; return false; } })());
  return known.get(key);
};
// The lines of the text that was asked for, then what was said since, the last word last.
// → { effort, merge, without, words, by, whole, alone, grant, dropped }. `whole`: its effort is "sama". `alone`: Peer merges it by itself, since this machine is set so
// or since its effort is "sama". `grant`: somebody on this machine said to merge this very one.
export const ordersOf = (issue, said = []) => {
  const dropped = []; const trusted = isRequest(issue.number);
  const all = [...linesIn(issue.body).map((o) => ({ ...o, by: issue.author, here: trusted })), ...said.flatMap((c) => ordersIn(c.text, { pull: true }).map((o) => ({ ...o, by: c.who, here: c.here, hand: c.kind === 'hand' })))];
  const kept = all.filter((o) => {
    const why = o.unread ?? (gives(o) && !o.here && !mayMerge(o.by) ? `${o.by ?? 'its author'} may not merge in ${P.repo}` : null);
    if (why) dropped.push(`"${o.words ?? `the line "${o.effort ? 'Effort' : 'Merge'}" of the issue`}": ${why}`);
    return !why;
  });
  const orders = ordersFrom(kept); const { merge, effort } = policy(); const whole = (orders.effort ?? effort) === WHOLE; const merges = whole && merge !== 'never';
  return { ...orders, whole, ...(merges ? { without: [...new Set([...orders.without, ...ALONE])] } : {}), alone: orders.merge !== 'no' && (merge === 'auto' || merges), grant: orders.merge !== 'no' && kept.some((o) => o.hand && o.merge === 'yes'), dropped: [...new Set(dropped)] };
};

// --- one look at what was written -------------------------------------------------------------------
const PAGES = 10;
const all = (path) => { const list = []; for (let page = 1; page <= PAGES; page += 1) { const got = JSON.parse(gh('api', `repos/${P.repo}/${path}?per_page=100&page=${page}`)); list.push(...got); if (got.length < 100) break; } return list; };
const numberOf = (url) => /\/pull\/(\d+)$/.exec(url)?.[1];
// What the next look compares is kept with the task. → { said, outside, bots, orders }.
export const listen = (number, issue) => {
  const { url } = readTask(number); const pull = numberOf(url); const hand = byHand(number);
  const { said, outside, bots } = heardOf({ comments: all(`issues/${pull}/comments`), lines: all(`pulls/${pull}/comments`), reviews: all(`pulls/${pull}/reviews`) }, hand);
  const orders = ordersOf(issue, said); const talk = { digest: digestOf(said), hand: hand.length, remarks: said.length, outside, orders };
  const task = readTask(number); if (JSON.stringify(task.talk) !== JSON.stringify(talk)) writeTask(number, { ...task, talk });
  return { said, outside, bots, orders };
};
