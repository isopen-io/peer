// WHAT HOLDS PEER BACK: each cause has a name, a question that is cheap to ask, and a remedy.
//
// Only what truly blocks the work stops the loop. The others are written down where `peer status` reads them. The loop
// and its turns are separate programs, so what each has seen is kept in one file, by cause.

import { existsSync, readFileSync, renameSync, statfsSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { HOME, Offline } from './config.mjs';
import { P, PAUSE_FILE, run, say } from './host.mjs';
import { platform } from './platform.mjs';
import { networkLoss } from './rules.mjs';
import { dayFull } from './models/spend.mjs';
import { exclusively } from './slots.mjs';

// A question asked to this machine never holds the loop: ten seconds, then the program is killed.
const probe = (cmd, args) => run(cmd, args, { cwd: HOME, timeout: 10_000, killSignal: 'SIGKILL' });

// --- what has been seen -----------------------------------------------------------------------------
const FILE = join(HOME, 'hindrances.json');
const DAY = 24 * 3_600_000;
const read = () => { try { const all = JSON.parse(readFileSync(FILE, 'utf8')); return all !== null && typeof all === 'object' ? all : {}; } catch { return {}; } };
// It only informs: failing to write it stops nothing.
const write = (all) => { try { writeFileSync(`${FILE}.${process.pid}`, JSON.stringify(all)); renameSync(`${FILE}.${process.pid}`, FILE); } catch { /* the next one will say it */ } };
// What nobody has seen for a day belongs to a project or a server that is gone.
export const noted = () => Object.fromEntries(Object.entries(read()).filter(([, h]) => Date.now() - h.last < DAY));
export const hindered = (cause, found) => exclusively('hindrances', () => { const all = noted(); const at = Date.now(); write({ ...all, [cause]: { since: at, ...all[cause], ...found, last: at } }); });
export const freed = (cause) => { if (noted()[cause]) exclusively('hindrances', () => { const { [cause]: gone, ...rest } = noted(); if (gone) write(rest); }); };

// --- this machine -----------------------------------------------------------------------------------
const LOOKED = ['disk', 'battery', 'thermal', 'spend'];
export const paused = () => (existsSync(PAUSE_FILE) ? readFileSync(PAUSE_FILE, 'utf8').trim() || true : false);
const freeBytes = () => { const { bavail, bsize } = statfsSync(homedir()); return bavail * bsize; };
// The first cause that blocks, or the ones that only slow this machine down.
export const hindrances = (limits, { power = platform().power, free = freeBytes, purge = () => {}, isPaused = paused } = {}) => {
  const why = isPaused();
  if (why) return [{ cause: 'paused', blocks: true, text: why === true ? 'paused' : `paused: ${why}`, remedy: '"peer resume" to go on' }];
  const short = () => free() < limits.free_disk_gb * 1e9;
  if (short()) {
    purge();
    if (short()) return [{ cause: 'disk', blocks: true, text: `less than ${limits.free_disk_gb} GB free`, remedy: 'free some disk space, or lower limits.free_disk_gb' }];
  }
  const { battery, hot } = power();
  if (battery && !battery.plugged && battery.percent < limits.battery_percent) return [{ cause: 'battery', blocks: true, text: `battery below ${limits.battery_percent}%, unplugged`, remedy: platform().plug }];
  // The money of the day for the models of a provider: it comes back with the next one.
  const full = limits.spend?.day ? dayFull() : null; if (full) return [{ cause: 'spend', blocks: true, text: full, remedy: 'Peer goes on tomorrow, or once you raise it: peer config set limits.spend.day <n>' }];
  // Said, never waited for.
  return hot ? [{ cause: 'thermal', blocks: false, text: `${platform().name} is hot and slows down`, remedy: 'the work goes on, more slowly' }] : [];
};
// While something blocks the loop, nobody looks at the rest: an old word about it would mislead.
export const observed = (found) => {
  const blocked = found.some((h) => h.blocks);
  Object.keys(noted()).filter((c) => !found.some((h) => h.cause === c) && (blocked || LOOKED.includes(c))).forEach(freed);
  found.filter((h) => h.cause !== 'paused').forEach(({ cause, ...h }) => hindered(cause, h));
};

// --- the network ------------------------------------------------------------------------------------
const NETWORK = { text: 'network down — GitHub steps deferred', remedy: 'Peer tries again by itself' };
// This address costs nothing of the hourly allowance. "No" is an answer: only silence, or GitHub being down, counts.
export const networkDown = () => {
  // A project that Peer follows itself needs its own git server, if it has one, and GitHub for nothing.
  const own = P?.forge === 'peer'; if (own && !P.origin) return false;
  const r = own ? probe('git', ['ls-remote', '--heads', P.origin, 'HEAD']) : probe('gh', ['api', 'rate_limit']);
  const down = r.code !== 0 && networkLoss(r.output);
  if (down) hindered('network', NETWORK); else freed('network');
  return down;
};
// What GitHub would say or receive waits, and what is on this machine goes on: undefined when nobody answered.
export const ifOnline = (work) => {
  try { const done = work(); freed('network'); return done; } catch (e) {
    if (!(e instanceof Offline)) throw e;
    if (!noted().network) say(NETWORK.text);
    hindered('network', NETWORK);
    return undefined;
  }
};

// --- the model server -------------------------------------------------------------------------------
const MINUTE = 60_000;
export const MISSES = 3;
// One restart, then a person. A model takes minutes to load, and the first time it is downloaded: hence the half hour.
export const modelRemedy = ({ since, restarted, misses = 0 }, at = Date.now()) => {
  if (!restarted) return misses >= MISSES && at - since >= MISSES * MINUTE ? 'restart' : 'wait';
  return misses >= 5 && at - restarted >= 30 * MINUTE ? 'stop' : 'wait';
};
// Counted: what goes away by itself needs nobody.
export const missed = (cause, found) => exclusively('hindrances', () => hindered(cause, { ...found, misses: (noted()[cause]?.misses ?? 0) + 1 }));
export const modelRestarted = () => hindered('model', { restarted: Date.now(), misses: 0, text: 'the model server does not answer, and was started again', remedy: '"peer logs engine" says why; after half an hour without an answer, Peer pauses' });
