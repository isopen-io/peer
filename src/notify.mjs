// WHO IS TOLD, AND WHEN: a person hears of what needs them once, and once more if nothing came. The rest is silent.
//
// What waits is read from the state of the work, never announced by the code that stopped: an answer given in a
// terminal, by a program or by hand ends it, and a crash loses nothing. Nothing leaves this machine.

import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME } from './config.mjs';
import { MISSES } from './hindrance.mjs';
import { platform } from './platform.mjs';
import { nameOf } from './rules.mjs';
import { specialistHolds } from './specialist.mjs';
import { plain, productionText, redSince, yours } from './status.mjs';

const HOUR = 3_600_000;
const first = (text) => plain(String(text).split('\n')[0]);

// --- what waits for a person ------------------------------------------------------------------------
// `key` is who asks, `what` is this very question: another question from the same one is another notice.
// `silent` waits too, but only `peer remind` speaks of it. A cut of the network that is short needs nobody.
const NETWORK_GRACE = 10 * 60_000;
const minor = (cause, h, at) => cause === 'thermal' || (cause === 'network' && at - h.since < NETWORK_GRACE) || (h.misses !== undefined && h.misses < MISSES);
export const waitingFor = ({ projects, hindrances, paused }, at = Date.now()) => [
  ...(typeof paused === 'string' ? [{ key: 'paused', what: paused, text: `Peer is paused: ${plain(paused)}, then "peer resume"` }] : []),
  ...Object.entries(hindrances).filter(([cause, h]) => !minor(cause, h, at)).map(([cause, h]) => ({ key: cause, what: h.since, text: plain(`${h.text}: ${h.remedy}`) })),
  ...projects.flatMap(({ name: project, tasks, requests, asked = [] }) => {
    const said = (number, what, text, more) => ({ key: `${project} ${nameOf(number)}`, project, number, what, text: `${project} ${nameOf(number)} ${text}`, ...more });
    const asks = {
      asks: (r) => `asks you ${r.questions.length} question(s): peer talk ${r.number}`,
      proposed: (r) => `proposes "${plain(r.proposal.title)}": peer talk ${r.number}`,
      failed: (r) => `could not be answered: peer talk ${r.number}`,
    };
    return [
      ...tasks.filter((t) => t.stopped).map((t) => said(t.number, t.stopped.when ?? t.stopped.reason, t.stopped.delivered ? `is already delivered, to close: peer close ${t.number}` : t.stopped.native || t.stopped.assets || t.stopped.script ? 'needs your approval: peer status' : `stopped: ${first(t.stopped.reason)}`)),
      ...tasks.filter((t) => !t.stopped && t.stage === 'open').map((t) => (t.merged?.red ? said(t.number, t.url, `was ${redSince(t)}`) : t.specialist && !t.specialist.accepted && !t.merging?.reading ? said(t.number, `${t.url} ${t.specialist.at}`, `needs you, ${first(specialistHolds(t)[0])}: ${t.url}`)
        : said(t.number, t.url, `has a pull request to read: ${t.url}`, { silent: true }))),
      ...requests.filter((r) => r.goal?.asks).map((r) => said(r.number, r.goal.asks.at, `asks you: ${first(r.goal.asks.question)} peer tell ${r.number} "…"`)),
      // What a neighbour at work asks, and no mind here has answered (src/team/share.mjs).
      ...asked.filter((q) => q.up).map((q) => ({ key: `${project} ${q.offer} ${q.number}`, project, what: q.number, text: `${project} ${nameOf(q.piece)}, at ${plain(q.to)}, asks you: ${first(q.as ?? q.words)} peer team answer ${q.offer} ${q.number} "…"` })),
      ...requests.filter((r) => !r.production && asks[r.status]).map((r) => said(r.number, r.events.length, asks[r.status](r))),
      ...requests.filter((r) => r.production && yours(r.production)).map((r) => said(r.number, r.production.stopped ?? r.production.sha256 ?? r.production.why, productionText(r, r.production, project))),
    ];
  }),
];

// --- once, then once more ---------------------------------------------------------------------------
// The ledger holds, for each key, the last question and when a person was last told. One notice an hour at most for
// each: what comes sooner is told when the hour ends, if it still waits. `partial`: what is missing is not known to be over.
export const decide = (waiting, ledger, { at, remindAfter, partial = false }) => {
  const recent = (e) => e.sent !== undefined && at >= e.sent && at - e.sent < HOUR;
  const entries = waiting.filter((w) => !w.silent).map((w) => {
    const before = Object.hasOwn(ledger, w.key) ? ledger[w.key] : {};
    const known = before.what === w.what;
    if (known && before.told) {
      const again = remindAfter > 0 && !before.reminded && at - before.sent >= remindAfter;
      return { w, send: again, entry: again ? { ...before, reminded: true, sent: at } : before };
    }
    return recent(before) ? { w, send: false, entry: { what: w.what, told: false, sent: before.sent } } : { w, send: true, entry: { what: w.what, told: true, sent: at } };
  });
  const keys = new Set(waiting.map((w) => w.key));
  // What is over is remembered for the rest of its hour only.
  const over = Object.entries(ledger).filter(([k, e]) => !keys.has(k) && (partial || recent(e))).map(([k, e]) => [k, partial ? e : { sent: e.sent }]);
  return { send: entries.filter((e) => e.send).map((e) => e.w.text), ledger: Object.fromEntries([...over, ...entries.map((e) => [e.w.key, e.entry])]) };
};
// Several at once make one notice.
export const together = (texts) => (texts.length < 2 ? texts : [`${texts.length} things wait for you, "peer status" lists them: ${texts.join(' · ')}`]);

const LEDGER = join(HOME, 'notices.json');
const load = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')) ?? undefined; } catch { return undefined; } };
export const keepTold = (file, value) => { writeFileSync(`${file}.new`, JSON.stringify(value)); renameSync(`${file}.new`, file); };
// `peer remind`: a time, beside the task.
export const reminderFile = (project, number) => join(HOME, 'projects', project, 'state', String(number), 'remind');
const dueNow = (waiting, at) => waiting.filter(({ project, number }) => {
  const file = project !== undefined && reminderFile(project, number);
  if (!file || !existsSync(file) || at < (load(file) ?? 0)) return false;
  rmSync(file);
  return true;
});
export const notices = (waiting, { hours, partial, at = Date.now() }) => {
  const { send, ledger } = decide(waiting, load(LEDGER) ?? {}, { at, remindAfter: hours * HOUR, partial });
  const asked = dueNow(waiting, at).map((w) => w.text);
  // Written first: a crash in between loses one notice rather than repeating it for ever.
  keepTold(LEDGER, ledger);
  return together([...new Set([...send, ...asked])]);
};
export const tell = (text) => platform().alert(text.slice(0, 180));
