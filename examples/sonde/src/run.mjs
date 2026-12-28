// COMMANDS: the one place where Sonde runs a program. A list of words, never a shell.
//
// A command speaks of the machine Sonde runs on, whatever tree it reads: so none runs unless that tree is "/", and
// none in the demo. Elsewhere this answers why, or a made-up one takes its place.

import { execFile, spawnSync } from 'node:child_process';
import { accessSync, constants, statfsSync } from 'node:fs';

const PLACES = ['/usr/bin', '/bin', '/usr/sbin', '/sbin', '/run/current-system/sw/bin'];
const find = (name) => PLACES.map((p) => `${p}/${name}`).find((f) => { try { accessSync(f, constants.X_OK); return true; } catch { return false; } });
// The programs a system lets Sonde run: the words that always come first, and `at`, where each one is.
const LINUX = { first: { systemctl: ['--no-pager', '--no-ask-password'], ip: [] }, at: find, env: {} };

const MOST = 16 * 1024 ** 2;
const no = (why) => ({ code: null, out: '', why });
const plainWhy = (text) => (text ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 300);
const ended = (program, code, out, err) => ({ code, out: out ?? '', why: code === 0 ? null : plainWhy(err) || `${program} ended with ${code}` });
const late = (program, seconds, out) => ({ ...no(`${program} gave no answer in ${seconds} seconds: what was asked may still happen`), pending: true, out: out ?? '' });

// → ([program, ...words]) => { code, out, why }: code is null when nothing ran, or, with `pending`, when it did not end.
// `apart` says that no command will ever run for this tree: there is nothing to try again. `later` is the same without
// waiting for it: a promise.
export const runner = ({ root = '/', demo = false, spawn = spawnSync, where, programs = LINUX, start = execFile, seconds = 20 } = {}) => {
  const ready = ([program, ...words]) => {
    if (demo || root !== '/') return { wrong: { ...no('commands run on the machine itself only, not on a copy or in the demo'), apart: true } };
    if (!Object.hasOwn(programs.first, program)) return { wrong: no(`${program} is not a command Sonde runs`) };
    if (!words.every((w) => typeof w === 'string' && !w.includes('\0'))) return { wrong: no('a word of the command cannot be used') };
    const file = (where ?? programs.at)(program); if (!file) return { wrong: no(`${program} is not installed here`) };
    return { file, words: [...programs.first[program], ...words], options: { env: programs.env, cwd: '/', shell: false, killSignal: 'SIGKILL', maxBuffer: MOST, encoding: 'utf8', windowsHide: true } };
  };
  const run = (asked) => {
    const { wrong, file, words, options } = ready(asked); if (wrong) return wrong; const [program] = asked;
    const r = spawn(file, words, { ...options, timeout: seconds * 1000, stdio: ['ignore', 'pipe', 'pipe'] });
    if (r.error?.code === 'ETIMEDOUT') return late(program, seconds, r.stdout);
    return r.error ? no(`${program} cannot run: ${r.error.message}`) : ended(program, r.status, r.stdout, r.stderr);
  };
  const later = (asked, most = 60) => new Promise((done) => {
    const { wrong, file, words, options } = ready(asked); if (wrong) { done(wrong); return; } const [program] = asked;
    try {
      start(file, words, { ...options, timeout: most * 1000 }, (e, out, err) => done(!e ? ended(program, 0, out, err) : e.killed ? late(program, most, out) : typeof e.code === 'number' ? ended(program, e.code, out, err) : no(`${program} cannot run: ${e.message}`))).stdin?.end();
    } catch (e) { done(no(`${program} cannot run: ${e.message}`)); }
  });
  return Object.assign(run, { later });
};

// The words a person reads in a plan: what really runs, with the options that are always there.
export const wordsOf = ([program, ...words], programs = LINUX) => [program, ...(programs.first[program] ?? []), ...words];

// How full a mounted folder is. The answer of a copy would be that of this machine's own disk: it gives none.
export const roomAt = ({ root = '/', demo = false } = {}) => (place) => {
  if (demo || root !== '/') return null;
  try { const s = statfsSync(place); return s.blocks > 0 ? { total: s.blocks * s.bsize, free: s.bavail * s.bsize, used: (s.blocks - s.bfree) * s.bsize } : null; } catch { return null; }
};
