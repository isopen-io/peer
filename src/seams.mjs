// WHAT LIVES BESIDE THE LOOP, and what the check-up asks each part of Peer. A new part adds its file here, and nowhere else.

import { say } from './host.mjs';

// Each exports `keep(settings)`: called once when the loop starts, with a function that reads peer.yaml again. It looks after
// its own timers, listens to nothing and sends nothing unless its settings say so.
export const FOLLOWERS = [
  './handoff.mjs',
  './remote.mjs',
  './dashboard.mjs',
];
// Each exports `doctorLines()` → [{ ok, good, bad }], or a promise of it.
export const DOCTORS = [
  './platform.mjs',
  './tiers.mjs',
  './fleet.mjs',
  './elsewhere.mjs',
  './grants.mjs',
  './remote.mjs',
  './dashboard.mjs',
];

// One that fails is said, and the work goes on without it.
const each = async (files, work) => { for (const file of files) { try { await work(await import(file)); } catch (e) { say(`${file}: ${e.message}`); } } };
export const keepAll = (settings, files = FOLLOWERS) => each(files, (m) => m.keep(settings));
export const allDoctorLines = async (files = DOCTORS) => {
  const lines = [];
  for (const file of files) { try { lines.push(...await (await import(file)).doctorLines()); } catch (e) { lines.push({ ok: false, good: '', bad: `${file}: ${e.message}` }); } }
  return lines;
};
