// WHO PAUSED THIS MACHINE, when it was a hub: a link lifts the pause it set and no other.
//
// A pause is the file `~/.peer/paused`, which a terminal, the loop, a phone and the page all write. What a hub wrote is
// remembered beside, with the mark of that very file: written again by anybody else, it is no longer the hub's.

import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { HOME } from '../../config.mjs';
import { PAUSE_FILE } from '../../host.mjs';

const FILE = join(HOME, 'console/pause.json');
const markOf = () => { const { mtimeMs, ctimeMs, size } = statSync(PAUSE_FILE); return [mtimeMs, ctimeMs, size]; };

// → { hub }, or null: not paused, or paused by somebody else than a hub.
export const pausedThrough = () => {
  if (!existsSync(PAUSE_FILE) || !existsSync(FILE)) return null;
  // What cannot be read belongs to nobody: the owner lifts it.
  try { const { hub, mark } = JSON.parse(readFileSync(FILE, 'utf8')); return typeof hub === 'string' && JSON.stringify(mark) === JSON.stringify(markOf()) ? { hub } : null; } catch { return null; }
};
// Called just after the pause is written.
export const notePause = (hub) => {
  const folder = dirname(FILE); mkdirSync(folder, { recursive: true, mode: 0o700 }); if (process.platform !== 'win32') chmodSync(folder, 0o700);
  writeFileSync(`${FILE}.new`, JSON.stringify({ hub, mark: markOf() }), { mode: 0o600 }); renameSync(`${FILE}.new`, FILE);
};
// → why this hub may not pause or resume now, null when it may.
export const pauseProblem = (hub, what) => {
  if (!existsSync(PAUSE_FILE) || pausedThrough()?.hub === hub) return null;
  return { code: 409, words: what === 'pause' ? 'it is already paused, and not through this link' : 'this pause was not set through this link: lift it on that machine, or at its own page' };
};
