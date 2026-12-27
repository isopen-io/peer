// COMMANDS: the one place where Sonde runs a program. A list of words, never a shell.
//
// A command speaks of the machine Sonde runs on, whatever tree it reads: so none runs unless that tree is "/", and
// none in the demo. Elsewhere this answers why, or a made-up one takes its place.

import { spawnSync } from 'node:child_process';
import { accessSync, constants, statfsSync } from 'node:fs';

const PROGRAMS = { systemctl: ['--no-pager', '--no-ask-password'], ip: [] };
const PLACES = ['/usr/bin', '/bin', '/usr/sbin', '/sbin', '/run/current-system/sw/bin'];
const find = (name) => PLACES.map((p) => `${p}/${name}`).find((f) => { try { accessSync(f, constants.X_OK); return true; } catch { return false; } });

// → ([program, ...words]) => { code, out, why }: code is null when nothing ran, or, with `pending`, when it did not end.
// `apart` says that no command will ever run for this tree: there is nothing to try again.
export const runner = ({ root = '/', demo = false, spawn = spawnSync, where = find } = {}) => ([program, ...words]) => {
  const no = (why) => ({ code: null, out: '', why });
  if (demo || root !== '/') return { ...no('commands run on the machine itself only, not on a copy or in the demo'), apart: true };
  if (!Object.hasOwn(PROGRAMS, program)) return no(`${program} is not a command Sonde runs`);
  if (!words.every((w) => typeof w === 'string' && !w.includes('\0'))) return no('a word of the command cannot be used');
  const file = where(program); if (!file) return no(`${program} is not installed here`);
  const r = spawn(file, [...PROGRAMS[program], ...words], { env: {}, cwd: '/', shell: false, timeout: 20_000, killSignal: 'SIGKILL', maxBuffer: 16 * 1024 ** 2, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (r.error?.code === 'ETIMEDOUT') return { ...no(`${program} gave no answer in 20 seconds: what was asked may still happen`), pending: true, out: r.stdout ?? '' };
  if (r.error) return no(`${program} cannot run: ${r.error.message}`);
  return { code: r.status, out: r.stdout ?? '', why: r.status === 0 ? null : (r.stderr ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 300) || `${program} ended with ${r.status}` };
};

// The words a person reads in a plan: what really runs, with the options that are always there.
export const wordsOf = ([program, ...words]) => [program, ...(PROGRAMS[program] ?? []), ...words];

// How full a mounted folder is. The answer of a copy would be that of this machine's own disk: it gives none.
export const roomAt = ({ root = '/', demo = false } = {}) => (place) => {
  if (demo || root !== '/') return null;
  try { const s = statfsSync(place); return s.blocks > 0 ? { total: s.blocks * s.bsize, free: s.bavail * s.bsize, used: (s.blocks - s.bfree) * s.bsize } : null; } catch { return null; }
};
