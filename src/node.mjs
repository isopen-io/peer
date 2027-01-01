// ONE NODE of the backend: what the services start, on this machine as on any other of the fleet. It needs no interface:
// a person may command it from another machine, by git, by a link or by nothing at all. See docs/engine/architecture.md.

import { stop } from './config.mjs';
import { serveChecks } from './handoff.mjs';
import { reapOrphans, useProject } from './host.mjs';
import { loop, turn } from './loop.mjs';
import { platform } from './platform.mjs';
import { projectWork } from './projects.mjs';
import { engine, updated } from './services.mjs';

const WORK = {
  engine: () => engine(),
  // An open interface would keep this process alive, and the new version would never start.
  loop: async () => { await loop(); process.exit(); },
  turn: async (name) => { useProject(name); process.exitCode = await turn(); },
  'serve-checks': async (name) => { useProject(name); await serveChecks(); },
  'project-work': (given) => projectWork(given),
  reap: () => reapOrphans(),
  updated: () => updated(),
};
export const NODE = Object.keys(WORK);
// Where nothing of a project may run, what would run it says so at once.
export const node = (word, ...args) => { if (platform().refuses && ['engine', 'loop', 'turn'].includes(word)) stop(platform().refuses); return WORK[word](...args); };
