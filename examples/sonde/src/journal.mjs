// THE ACTIONS FILE: one line before a write, one after. What is not noted is not done.
//
// A line opens an action ({ id, verb, … }), ends it ({ end, state, … }) or answers its "Keep it?" ({ answer, stays }).
// The lines of the first Sonde, which only knew bind and unbind, read the same way.

import { randomUUID } from 'node:crypto';
import { appendFileSync, closeSync, constants, mkdirSync, openSync, writeSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const JOURNAL = 'var/lib/sonde/actions.jsonl';
const KINDS = ['bind', 'unbind', 'set', 'service'];
const WHY = { ENODEV: 'the driver does not take this device', EACCES: 'only root may do this: sudo', EPERM: 'only root may do this: sudo', EBUSY: 'the device is busy', EROFS: 'this system is read-only', EINVAL: 'it does not take this value', ENOENT: 'it is not there any more' };
export const whyOf = (e) => WHY[e.code] ?? e.message;

export const note = (m, entry, now = Date.now) => { const file = join(m.base, JOURNAL); mkdirSync(dirname(file), { recursive: true }); appendFileSync(file, `${JSON.stringify({ at: new Date(now()).toISOString(), ...entry })}\n`, { mode: 0o644 }); };

export const actionsOf = (m) => {
  const all = new Map();
  for (const line of m.lines(JOURNAL)) {
    let e; try { e = JSON.parse(line); } catch { continue; }
    if (e === null || typeof e !== 'object') continue;
    if (e.end) { const { end, at, ...more } = e; const a = all.get(end); if (a) Object.assign(a, more); }
    else if (e.answer) { const { answer, at, ...more } = e; const a = all.get(answer); if (a) Object.assign(a, more, { answered: at }); }
    else if (KINDS.includes(e.verb)) all.set(e.id, { domain: 'devices', ...e, state: 'interrupted' });
  }
  // From the last to the first: an action is undone by one that still stands itself.
  const undone = new Set(); const list = [...all.values()];
  for (const a of list.toReversed()) if (a.undoes && a.state !== 'failed' && !undone.has(a.id)) undone.add(a.undoes);
  return list.map((a) => ({ ...a, undone: undone.has(a.id) }));
};

// The kernel's own file, or nothing: neither created nor followed.
export const writeIn = (file, text) => { const f = openSync(file, constants.O_WRONLY | constants.O_NOFOLLOW | constants.O_TRUNC); try { writeSync(f, text); } finally { closeSync(f); } };

// The last action that still stands. An undo is not undone: ask for the action itself again.
export const lastAction = (m, verbs = KINDS) => actionsOf(m).findLast((a) => verbs.includes(a.verb) && a.state !== 'failed' && !a.undoes && !a.undone) ?? null;

// Notes, does, notes how it ended. What `act` returns goes in the last line; what it throws is why it failed.
export const carry = (m, entry, act, now = Date.now) => {
  const id = randomUUID();
  try { note(m, { id, ...entry }, now); } catch (e) { return { refused: [`the action cannot be noted, so nothing is done: ${whyOf(e)}`] }; }
  let failed; let more = {};
  try { more = act(id) ?? {}; } catch (e) { failed = whyOf(e); }
  // Done, and the end cannot be noted: it stays "interrupted" in the list, and can still be undone.
  try { note(m, { end: id, state: failed ? 'failed' : 'done', ...(failed ? { why: failed } : more) }, now); } catch { /* the first line is there */ }
  return failed ? { refused: [`${entry.verb === 'service' ? 'systemd' : 'the kernel'} refused: ${failed}`] } : { action: id, ...more };
};
