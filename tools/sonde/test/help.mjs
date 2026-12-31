// What the tests of the settings share: the made-up laptop with every domain, a clock and commands the test owns.
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { kernel, laptop, madeUp, tree } from '../src/demo.mjs';
import { settled } from '../src/demo-settings.mjs';
import { JOURNAL } from '../src/journal.mjs';
import { machineAt } from '../src/root.mjs';
import { contextOf } from '../src/settings.mjs';

const STARTED = Date.parse('2026-12-27T08:00:00Z');
export const without = (...keys) => (l) => ({ ...l, files: Object.fromEntries(Object.entries(l.files).filter(([k]) => !keys.includes(k))) });
export const withFiles = (files) => (l) => ({ ...l, files: { ...l.files, ...files } });

// A fresh one: nothing was done yet and nothing is kept.
export const world = (t, { change = (x) => x, units, past = false } = {}) => {
  const fresh = past ? (x) => x : without(JOURNAL, 'etc/sysctl.d/90-sonde.conf', 'etc/sysctl.d/99-editor.conf');
  const root = tree(change(fresh(settled(laptop())))); t.after(() => rmSync(root, { recursive: true, force: true }));
  if (!past) mkdirSync(join(root, 'etc/sysctl.d'), { recursive: true });
  const m = machineAt(root); const clock = { at: Date.parse('2026-12-27T10:00:00Z'), wrong: 0 }; const heard = []; const guarded = [];
  // `at` is the time that passes; `wrong` is how far the clock on the wall jumped. No process is ever started: `guard` is made up.
  const clocks = { now: () => clock.at + clock.wrong, up: () => clock.at - STARTED, guard: (g) => { guarded.push(g); } };
  const ctx = contextOf(m, { ...madeUp({ units, heard }), played: kernel(m.base), ...clocks });
  return {
    root, m, ctx, heard, clock, clocks, guarded, base: m.base,
    file: (path) => readFileSync(join(root, path), 'utf8').trim(),
    // A file of the tree may be one that nobody writes: it is taken away first, as only root could write over it.
    put: (path, text, mode = 0o644) => { const f = join(root, path); mkdirSync(dirname(f), { recursive: true }); rmSync(f, { force: true }); writeFileSync(f, text); chmodSync(f, mode); },
    there: (path) => existsSync(join(root, path)), journal: () => (existsSync(join(root, JOURNAL)) ? readFileSync(join(root, JOURNAL), 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []),
  };
};
