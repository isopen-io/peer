// What the three systems share. Nothing here reads a setting: a system's ways never depend on them.
import { spawnSync } from 'node:child_process';
import { accessSync, chmodSync, constants, lstatSync, readdirSync, readlinkSync, rmSync, statSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';

// A question asked to this machine never holds the work: ten seconds, then the program is killed.
export const ask = (cmd, args = [], { input, timeout = 10_000 } = {}) => {
  const r = spawnSync(cmd, args, { input, encoding: 'utf8', timeout, killSignal: 'SIGKILL' });
  return { code: r.status ?? 1, output: `${r.stdout ?? ''}${r.stderr ?? ''}${r.error ? `\n${r.error.message}` : ''}`, text: (r.stdout ?? '').trim() };
};
const runs = (f) => { try { accessSync(f, constants.X_OK); return statSync(f).isFile(); } catch { return false; } };
export const which = (name, folders = (process.env.PATH ?? '').split(delimiter)) => (/[\\/]/.test(name) ? [name] : folders.filter(Boolean).map((d) => join(d, name))).find(runs) ?? null;
export const signalGroup = (pid, signal) => { try { process.kill(-pid, signal); } catch { /* already gone */ } };

// --- the libraries of a work tree -------------------------------------------------------------------
// What tools keep in a `node_modules` for themselves may change under a final judgement: every folder there that starts
// with a dot, but these.
const HELD = ['.bin', '.bun', '.pnpm'];
// A folder may be closed to hide what it holds: a name in it could still be loaded. It is opened, never passed over.
const open = (folder) => chmodSync(folder, statSync(folder).mode | 0o700);
const inside = (folder) => {
  const look = () => readdirSync(folder, { withFileTypes: true });
  try { return look(); } catch (e) {
    if (['ENOENT', 'ENAMETOOLONG'].includes(e.code)) return [];
    if (e.code !== 'EACCES') throw e;
    open(folder); return look();
  }
};
export const soft = (libraries) => inside(libraries).filter((f) => f.isDirectory() && f.name.startsWith('.') && !HELD.includes(f.name)).map((f) => join(libraries, f.name));
// Folders and links called `node_modules`, each before those that its own soft folders hold.
const named = (folder, top = true) => inside(folder).filter((f) => !(top && f.name === '.git')).flatMap((f) => {
  const at = join(folder, f.name);
  if (f.name === 'node_modules' && (f.isDirectory() || f.isSymbolicLink())) return [at, ...(f.isDirectory() ? soft(at).flatMap((d) => named(d, false)) : [])];
  return f.isDirectory() ? named(at, false) : [];
});
export const libraries = (work) => named(work).filter((f) => lstatSync(f).isDirectory());
// The folder itself, not only its name: another one may be put in its place.
const identity = (f) => { const s = lstatSync(f, { throwIfNoEntry: false }); return s && `${s.dev}:${s.ino}:${s.isSymbolicLink() ? readlinkSync(f) : ''}`; };
export const librariesNow = (work) => new Map(named(work).map((f) => [f, identity(f)]));
const openUp = (folder) => inside(folder).filter((f) => f.isDirectory()).forEach((f) => { open(join(folder, f.name)); openUp(join(folder, f.name)); });
// No library that judged code made survives its call: git ignores them, and the next check would load them. → their names.
export const removeNewLibraries = (work, known) => {
  const made = named(work).filter((f) => known.get(f) !== identity(f));
  made.forEach((f) => {
    const s = lstatSync(f, { throwIfNoEntry: false }); if (!s) return;
    open(dirname(f));
    if (s.isDirectory()) { open(f); openUp(f); }
    rmSync(f, { recursive: true, force: true });
  });
  return made;
};
