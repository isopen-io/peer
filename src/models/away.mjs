// WHAT LEAVES THIS MACHINE for a model, for each project, and for what. Read from the settings alone: nobody is asked.

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { agentOf, resolveAgent } from '../agents.mjs';
import { HOME, machine, policyFor, readProjectFile } from '../config.mjs';
import { cloudGranted } from '../grants.mjs';
import { kindOf } from '../rules.mjs';
import { keyMissing, leaves } from './keys.mjs';
import { dayFull } from './spend.mjs';

const ASKED = { mind: 'what it decides', text: 'its own questions', document: 'its documents', diagram: 'its diagrams', vision: 'what it looks at' };
// Which model of these settings does what: [{ agent, step or what }], for the steps and for what Peer itself asks.
export const usesOf = (all) => {
  const asks = Object.keys(ASKED).flatMap((k) => [all.use[k] ?? []].flat().filter((n) => n === 'default' || all.models[n]?.kind === 'text').map((name) => ({ agent: resolveAgent('make', { ...all, agents: { make: { model: name } } }), what: ASKED[k] })));
  return [...all.flow.filter((s) => kindOf(s) !== 'assets').map((s) => ({ agent: agentOf(all, s.agent, s.model), step: s.step })), ...asks];
};
const placeOf = ({ provider, url }) => (provider ? `the provider "${provider.name}"` : new URL(url).host);
const grouped = (uses) => [...new Map(uses.map(({ agent }) => [`${agent.entry ?? agent.model} ${placeOf(agent)}`, agent])).values()].map((agent) => {
  const mine = uses.filter((u) => u.agent.model === agent.model && placeOf(u.agent) === placeOf(agent)); const [steps, asks] = ['step', 'what'].map((k) => [...new Set(mine.map((u) => u[k]).filter(Boolean))]);
  return { agent, steps, what: [...(steps.length > 0 ? [`the step${steps.length > 1 ? 's' : ''} ${steps.join(', ')}`] : []), ...asks] };
});
const fileOf = (name) => ['project.yaml', 'repo/.peer/project.yaml'].map((f) => join(HOME, 'projects', name, f)).find((f) => existsSync(f));
// → [{ name, refused, away: [{ agent, steps, what }] }], a project whose settings cannot be read being said with itself.
export const awayNow = (m = machine()) => Object.entries(m.projects).flatMap(([name, own]) => {
  try {
    const file = fileOf(name); const parts = [undefined, ...(own.parts ?? []).map((p) => p.part)];
    return [{ name, refused: !m.grants.cloud || !cloudGranted(own.grants, file && readProjectFile(file).tools), away: grouped(parts.flatMap((part) => usesOf(policyFor(name, part))).filter(({ agent }) => leaves(agent))) }];
  } catch { return []; }
});

// Whether some work is for the model of this machine: where every one is elsewhere, its server may be missing.
export const usesEngine = (m = machine()) => { const names = Object.keys(m.projects); return names.length === 0 || names.some((name) => { try { return usesOf(policyFor(name)).some(({ agent }) => !agent.provider && new URL(agent.url).host === `127.0.0.1:${m.engine.port}`); } catch { return true; } }); };

export const doctorLines = () => {
  const m = machine(); const all = awayNow(m); const agents = [...new Map(all.flatMap((p) => p.away).filter(({ agent }) => agent.provider).map(({ agent }) => [agent.entry, agent])).values()];
  const missing = [...new Set(agents.map((a) => keyMissing(a.provider)).filter(Boolean))]; const { day, work } = m.limits.spend; const full = dayFull(m);
  return [
    ...(all.every((p) => p.away.length === 0) ? [{ ok: true, good: 'no model in use is elsewhere: no code leaves for one' }] : all.flatMap(({ name, refused, away }) => (away.length === 0 ? [{ ok: true, good: `${name}: no model elsewhere` }] : away.map(({ agent, what }) => {
      const says = `${agent.entry ?? agent.model}, at ${placeOf(agent)}, for ${what.join(', ')}`;
      return refused ? { ok: false, good: '', bad: `${name} refuses a model that is elsewhere, and is given ${says}: name another one in "use" or "agents", or take the refusal away` } : { ok: true, good: `${name}: what its work needs leaves for ${says}` };
    })))),
    ...missing.map((bad) => ({ ok: false, good: '', bad })),
    ...(day || work ? agents.filter((a) => !a.price).map((a) => ({ ok: true, good: `${a.entry} has no price (models.${a.entry}.price): limits.spend does not hold it, and its tokens alone are counted` })) : []),
    ...(full ? [{ ok: false, good: '', bad: full }] : []),
  ];
};
