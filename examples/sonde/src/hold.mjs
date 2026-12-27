// THE 60 SECONDS OF "KEEP IT?": how they are counted, and who counts them when nobody else is left.
//
// They belong to a small process of its own, started with the change: it outlives the server, the terminal and the
// session a person came through. A server and the command line follow the same rule, and whoever is first puts it back.
// The time is that of the machine since it started, which nobody sets: the clock on the wall may jump.

import { spawn } from 'node:child_process';
import { uptime } from 'node:os';
import { fileURLToPath } from 'node:url';

export const HOLD = 60_000;
export const upNow = () => Math.round(uptime() * 1000);

// What is left of the time to answer, in milliseconds; null when the machine restarted since: that hold is over.
export const leftOf = (a, { up, now, boot }) => {
  if (a.boot && a.boot !== boot) return null;
  if (typeof a.up === 'number') return up < a.up ? null : Math.max(0, HOLD - (up - a.up));
  // A line that does not say it only has the clock on the wall.
  const left = Date.parse(a.until) - now; return left > 0 ? Math.min(HOLD, left) : 0;
};

// Starts that process. It throws when it cannot: a change nobody would put back is not made.
export const starter = ({ root, action }, start = spawn) => {
  const p = start(process.execPath, [fileURLToPath(new URL('../bin/minute.mjs', import.meta.url)), root, action], { detached: true, stdio: 'ignore', cwd: '/', env: {} });
  p.on('error', () => { /* said below: it has no number */ }); p.unref();
  if (!p.pid) throw Object.assign(new Error('the process that would put it back cannot start'), { own: true });
};
