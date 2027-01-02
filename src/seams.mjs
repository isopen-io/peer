// WHAT LIVES BESIDE THE LOOP, and what the check-up asks each part of Peer. A new part adds its file here, and nowhere else.
// It is also the only place of the backend that names an interface (docs/engine/architecture.md): without that file, the work goes on.

import { say } from './host.mjs';

// Each exports `keep(settings)`: called once when the loop starts, with a function that reads peer.yaml again. It looks after
// its own timers, listens to nothing and sends nothing unless its settings say so.
export const FOLLOWERS = [
  './handoff.mjs',
  './interfaces/api.mjs',
  './interfaces/remote/remote.mjs',
  './interfaces/console/dashboard.mjs',
];
// Each exports `doctorLines()` → [{ ok, good, bad }], or a promise of it.
export const DOCTORS = [
  './platform.mjs',
  './tiers.mjs',
  './fleet.mjs',
  './elsewhere.mjs',
  './grants.mjs',
  './models/away.mjs',
  './interfaces/remote/remote.mjs',
  './interfaces/console/dashboard.mjs',
  './interfaces/team/team.mjs',
];
// Each brings neighbours to the team (src/team/neighbours.mjs): `teammates()` → [{ name, circle, may, projects, card, talk }], and
// `selfName()`, the name that others know this Peer by.
export const CARRIERS = ['./interfaces/links/links.mjs'];

// One that fails is said, and the work goes on without it.
const each = async (files, work) => { for (const file of files) { try { await work(await import(file)); } catch (e) { say(`${file}: ${e.message}`); } } };
export const keepAll = (settings, files = FOLLOWERS) => each(files, (m) => m.keep(settings));
export const allDoctorLines = async (files = DOCTORS) => {
  const lines = [];
  for (const file of files) { try { lines.push(...await (await import(file)).doctorLines()); } catch (e) { lines.push({ ok: false, good: '', bad: `${file}: ${e.message}` }); } }
  return lines;
};
export const carried = async (files = CARRIERS) => { const all = { names: [], mates: [] }; await each(files, async (m) => { all.names.push(m.selfName()); all.mates.push(...await m.teammates()); }); return all; };
