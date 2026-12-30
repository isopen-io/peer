// THE CONSOLE'S JOURNAL: each change made through the page or through a link, kept on this machine.
//
// When, who, through which hub, what, on which instance. Never the words of a request or of a message: those are in the
// conversation itself, and this file may be read by whoever administers.

import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { HOME } from '../../config.mjs';

const FILE = join(HOME, 'console/journal.jsonl');
const text = (v, most = 120) => (typeof v === 'string' ? v.replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ').slice(0, most) : null);

// `what` is a few plain words: "opened r3 in acme/shop", "paused", "followed tower".
export const note = ({ who, hub = null, what, instance = null }, { file = FILE, at = Date.now() } = {}) => {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  appendFileSync(file, `${JSON.stringify({ at, who: text(who, 64) ?? 'owner', hub: text(hub, 64), what: text(what) ?? '', instance: text(instance, 64) })}\n`, { mode: 0o600 });
};

// → the last lines, newest first, as the shape `journal` says.
export const journal = (most = 200, { file = FILE, bytes = 65_536 } = {}) => {
  if (!existsSync(file)) return { lines: [] };
  const { size } = statSync(file); const length = Math.min(size, bytes); const read = Buffer.alloc(length); const fd = openSync(file, 'r');
  try { readSync(fd, read, 0, length, size - length); } finally { closeSync(fd); }
  const lines = read.toString('utf8').split('\n').flatMap((l) => { try { const e = JSON.parse(l); return typeof e?.at === 'number' && typeof e.what === 'string' ? [e] : []; } catch { return []; } });
  return { lines: lines.slice(-most).reverse() };
};
