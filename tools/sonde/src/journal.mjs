// THE ACTIONS FILE: one line before a write, one after. What is not noted is not done.
//
// A line opens an action ({ id, verb, … }), ends it ({ end, state, … }) or answers its "Keep it?" ({ answer, stays });
// with `unanswered`, nobody did, and it could not go back. The process that guards a change signs it ({ guard, pid }).
// The lines of the first Sonde, which only knew bind and unbind, read the same way.

import { randomUUID } from 'node:crypto';
import { closeSync, constants, fstatSync, fsyncSync, mkdirSync, openSync, readSync, writeSync } from 'node:fs';
import { dirname, join } from 'node:path';

// Where it is on a Linux machine: elsewhere the machine says so itself (`m.journal`).
export const JOURNAL = 'var/lib/sonde/actions.jsonl';
const KINDS = ['bind', 'unbind', 'set', 'service'];
const ROOT = process.platform === 'win32' ? 'only an administrator may do this' : 'only root may do this: sudo';
const WHY = { ENODEV: 'the driver does not take this device', EACCES: ROOT, EPERM: ROOT, EBUSY: 'the device is busy', EROFS: 'this system is read-only', EINVAL: 'it does not take this value', ENOENT: 'it is not there any more', ELOOP: 'it is a link, and Sonde writes through none', ENOSPC: 'the disk is full' };
export const whyOf = (e) => WHY[e.code] ?? e.message;

const readAt = (f, from, length) => { const b = Buffer.alloc(length); return b.subarray(0, readSync(f, b, 0, length, from)).toString('utf8'); };
// On the disk, whole, on a line of its own; or it throws. A line cut by a power failure does not swallow this one.
export const note = (m, entry, now = Date.now) => {
  dirname(m.journal).split('/').reduce((above, part) => { const at = above ? `${above}/${part}` : part; if (m.points(at) !== null) throw new Error(`/${at} is a link, and leads elsewhere`); return at; }, '');
  const file = join(m.base, m.journal); mkdirSync(dirname(file), { recursive: true });
  const f = openSync(file, constants.O_RDWR | constants.O_APPEND | constants.O_CREAT | constants.O_NOFOLLOW, 0o644);
  try {
    const { size } = fstatSync(f); const line = `${JSON.stringify({ at: new Date(now()).toISOString(), ...entry })}\n`;
    writeSync(f, `${size > 0 && readAt(f, size - 1, 1) !== '\n' ? '\n' : ''}${line}`); fsyncSync(f);
    if (!readAt(f, size, fstatSync(f).size - size).includes(line)) throw new Error('the line does not read back');
  } finally { closeSync(f); }
};

export const actionsOf = (m) => {
  const all = new Map();
  for (const line of m.lines(m.journal)) {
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

// The changes that say they wait for an answer, from the oldest.
export const waitingIn = (m) => actionsOf(m).filter((a) => a.until && !a.answered && !a.undone && a.state !== 'failed');
// What became of an action: { is, entry, back }. "lost" is a look that failed, never an answer: the file does not say.
export const fateOf = (m, id) => {
  const all = actionsOf(m); const entry = all.find((a) => a.id === id); if (!entry) return { is: 'lost' };
  if (entry.undone) return { is: 'undone', entry, back: all.findLast((a) => a.undoes === id && a.state !== 'failed' && !a.undone) };
  return { is: entry.state === 'failed' ? 'failed' : entry.answered ? (entry.unanswered ? 'over' : 'answered') : entry.until ? 'waits' : 'over', entry };
};
export const signedIn = (m, id) => m.lines(m.journal).some((l) => { try { return JSON.parse(l)?.guard === id; } catch { return false; } });

// The kernel's own file, or nothing: neither created nor followed.
export const writeIn = (file, text) => { const f = openSync(file, constants.O_WRONLY | constants.O_NOFOLLOW | constants.O_TRUNC); try { writeSync(f, text); } finally { closeSync(f); } };

// The last action that still stands. An undo is not undone: ask for the action itself again.
export const lastAction = (m, verbs = KINDS) => actionsOf(m).findLast((a) => verbs.includes(a.verb) && a.state !== 'failed' && !a.undoes && !a.undone) ?? null;

// Notes, does, notes how it ended. What `act` returns goes in the last line, with a `state` when it is not simply done;
// what it throws is why it failed. `anyway` is for the way back alone: the first line of the change already announced it.
export const carry = (m, entry, act, now = Date.now, { anyway = false } = {}) => {
  const id = randomUUID(); let unnoted;
  try { note(m, { id, ...entry }, now); } catch (e) { unnoted = whyOf(e); if (!anyway) return { refused: [`the action cannot be noted, so nothing is done: ${unnoted}`] }; }
  let failed; let own = null; let more = {};
  try { more = act(id) ?? {}; } catch (e) { failed = whyOf(e); own = e.own ?? null; }
  // Done, and the end cannot be noted: it stays "interrupted" in the list, and can still be undone.
  if (!unnoted) try { note(m, { end: id, state: failed ? 'failed' : 'done', ...(failed ? { why: failed } : more) }, now); } catch { /* the first line is there */ }
  return failed ? { refused: [own === 'said' ? failed : own ? `${failed}, so nothing is done` : `${entry.verb === 'service' ? 'systemd' : m.who} refused: ${failed}`] } : { action: id, ...more, ...(unnoted ? { unnoted } : {}) };
};
