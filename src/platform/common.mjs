// What the three systems share. Nothing here reads a setting: a system's ways never depend on them.
import { spawnSync } from 'node:child_process';
import { accessSync, constants, statSync } from 'node:fs';
import { delimiter, join } from 'node:path';

// A question asked to this machine never holds the work: ten seconds, then the program is killed.
export const ask = (cmd, args = [], { input, timeout = 10_000 } = {}) => {
  const r = spawnSync(cmd, args, { input, encoding: 'utf8', timeout, killSignal: 'SIGKILL' });
  return { code: r.status ?? 1, output: `${r.stdout ?? ''}${r.stderr ?? ''}${r.error ? `\n${r.error.message}` : ''}`, text: (r.stdout ?? '').trim() };
};
const runs = (f) => { try { accessSync(f, constants.X_OK); return statSync(f).isFile(); } catch { return false; } };
export const which = (name, folders = (process.env.PATH ?? '').split(delimiter)) => (/[\\/]/.test(name) ? [name] : folders.filter(Boolean).map((d) => join(d, name))).find(runs) ?? null;
export const signalGroup = (pid, signal) => { try { process.kill(-pid, signal); } catch { /* already gone */ } };
