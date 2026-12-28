// THE 60 SECONDS OF "KEEP IT?": how they are counted, and who counts them when nobody else is left.
//
// They belong to a small process of its own, started with the change: it outlives the server, the terminal and the
// session a person came through. A server and the command line follow the same rule, and whoever is first puts it back.
// The time is that of the machine since it started, which nobody sets: the clock on the wall may jump.

import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { uptime } from 'node:os';
import { fileURLToPath } from 'node:url';
import { signedIn } from './journal.mjs';
import { machineAt } from './root.mjs';

export const HOLD = 60_000;
export const upNow = () => Math.round(uptime() * 1000);

// What is left of the time to answer, in milliseconds; null when the machine restarted since: that hold is over.
export const leftOf = (a, { up, now, boot }) => {
  // Undefined is a machine that was asked and gave no answer: the time it is up still tells.
  if (a.boot && boot !== undefined && a.boot !== boot) return null;
  if (typeof a.up === 'number') return up < a.up ? null : Math.max(0, HOLD - (up - a.up));
  // A line that does not say it only has the clock on the wall.
  const left = Date.parse(a.until) - now; return left > 0 ? Math.min(HOLD, left) : 0;
};

// Starts that process. It throws when it cannot: a change nobody would put back is not made.
// `outside` is how a system starts a program that does not end with the session: its number, or null when it cannot.
export const starter = ({ root, action, outside }, start = spawn) => {
  const words = [fileURLToPath(new URL('../bin/minute.mjs', import.meta.url)), root, action]; const pid = outside?.(process.execPath, words); if (pid) return pid;
  const p = start(process.execPath, words, { detached: true, stdio: 'ignore', cwd: '/', env: {}, windowsHide: true });
  p.on('error', () => { /* said below: it has no number */ }); p.unref();
  if (!p.pid) throw Object.assign(new Error('the process that would put it back cannot start'), { own: true });
  return p.pid;
};

// A number is not a guard: its program may be gone, or end at once. It signs the action in the actions file once it has
// read it there, and this waits for that, ten seconds at most, before anything is written.
const SIGNS = 10_000;
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
// Linux says it at once; elsewhere the time runs out.
const ended = (pid) => { try { return /\) Z /.test(readFileSync(`/proc/${pid}/stat`, 'utf8')); } catch { return false; } };
export const signed = ({ root, action, journal }, pid, most = SIGNS) => {
  const m = { ...machineAt(root), ...(journal ? { journal } : {}) }; const end = performance.now() + most;
  for (;;) {
    // Looked at first: what it wrote before it ended is then read too, and does not count.
    const over = ended(pid); if (!over && signedIn(m, action)) return;
    if (over || performance.now() > end) throw Object.assign(new Error('the process that would put it back does not say that it holds this change'), { own: true });
    sleep(20);
  }
};
export const guard = (given) => signed(given, starter(given));
