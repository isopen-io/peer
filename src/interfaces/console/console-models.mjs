// WHICH MODEL PLAYS EACH ROLE, for who runs this instance: for each project, where each one is and what leaves for it, whether its
// key is there, and what was spent. The same as `peer models` and `peer keys`. A key is never here: only whether there is one.

import { machine, policyFor } from '../../config.mjs';
import { JUDGES } from '../../graph.mjs';
import { awayNow, usesOf } from '../../models/away.mjs';
import { keyLines, leaves } from '../../models/keys.mjs';
import { isPrivate, providerNamed } from '../../models/providers.mjs';
import { dayFull, spentToday, spentWorks } from '../../models/spend.mjs';
import { minds, textAgent } from '../../ask.mjs';
import { kindOf, nameOf } from '../../rules.mjs';
import { oneLine } from './console-rules.mjs';

const MADE = ['document', 'diagram', 'vision']; const DRAWN = ['image', 'video', 'music', 'sound', 'voice'];
const calledBy = (a) => a.entry ?? a.model;
const isHere = (url) => /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:|\/|$)/.test(url);
// Where its answers come from: this machine, another one of this network, a server elsewhere, or a provider by its name.
const placeOf = (a) => (a.provider ? { place: 'provider', at: a.provider.name } : isHere(a.url) ? { place: 'here', at: null } : { place: isPrivate(a.url) ? 'network' : 'server', at: new URL(a.url).host });
const ofAgent = (a) => ({ name: oneLine(calledBy(a), 100), kind: 'text', model: oneLine(a.model, 160), ...placeOf(a), away: leaves(a), price: a.price ? { in: a.price.in, out: a.price.out } : null });

// Which model of these settings does what, the same one for several steps being said once: [{ role, steps, models }].
const rolesOf = (all, seen) => {
  const own = textAgent(all, 'default'); const add = (a) => { const m = ofAgent(!a.entry && a.model === own.model && a.url === own.url ? { ...a, entry: 'default' } : a); const before = seen.get(m.name); seen.set(m.name, before ? { ...before, away: before.away || m.away } : m); return m.name; };
  const steps = new Map(); for (const { agent, step } of usesOf(all).filter((u) => u.step)) { const kind = kindOf(all.flow.find((s) => s.step === step)); const role = [...JUDGES, 'spec'].includes(kind) ? 'judge' : 'make'; const key = JSON.stringify([role, add(agent)]); steps.set(key, [...new Set([...steps.get(key) ?? [], step])]); }
  const named = (role) => [all.use[role] ?? []].flat().filter((n) => n !== 'none');
  const drawn = (name) => { const m = all.models[name]; if (!m) return null; if (!seen.has(name)) seen.set(name, { name, kind: m.kind, model: oneLine(m.model ?? '', 160), place: 'here', at: null, away: false, price: null }); return name; };
  const text = (name) => (name === 'default' || all.models[name]?.kind === 'text' ? add(textAgent(all, name)) : drawn(name));
  const row = (role, models) => (models.length > 0 ? [{ role, steps: [], models }] : []);
  return [
    ...row('mind', all.decide === 'model' ? [...new Set(minds(all).map(add))] : []), ...['make', 'judge'].flatMap((role) => [...steps].flatMap(([key, of]) => { const [r, name] = JSON.parse(key); return r === role ? [{ role, steps: of, models: [name] }] : []; })),
    ...row('ask', named('text').map(text).filter(Boolean)), ...MADE.flatMap((r) => row(r, named(r).map(text).filter(Boolean))), ...DRAWN.flatMap((r) => row(r, named(r).map(drawn).filter(Boolean))),
  ];
};
const counted = (u) => ({ answers: u.calls ?? 0, in: u.in ?? 0, out: u.out ?? 0, money: u.money ?? 0, guessed: Boolean(u.guessed) });
// A key is missing or not, and where: never the path of its file, and never the key.
const keysOf = (providers) => keyLines().map(({ name, here, text, used }) => {
  const p = providerNamed(name, providers); const needed = p ? p.needed : false; const kept = text.startsWith('kept in ');
  return { provider: name, here, needed, used, where: kept ? 'kept by Peer, in a file that only the owner of the machine can read' : oneLine(text), run: here || !needed || p.key.env ? null : `peer keys add ${name}` };
});

// `projects`: the ones that the caller may see; `whole`: whether that is all of this instance. What was spent, and the keys, are of
// the whole machine: a link that names its repositories learns the roles alone. `titleOf`: (project, number) → what the work is called.
export const modelsOf = ({ projects, whole, clock = Date.now, titleOf = () => '' }) => {
  const m = machine(); const refusing = new Map(awayNow(m).map((p) => [p.name, p.refused])); const seen = new Map(); const mine = new Set(projects.map((p) => p.name));
  const uses = projects.flatMap(({ name, parts }) => {
    const of = (part) => { const all = policyFor(name, part); return { project: name, part: part ?? null, leads: all.decide === 'model', refused: refusing.get(name) ?? false, roles: rolesOf(all, seen) }; };
    try { const own = of(); const same = (x) => JSON.stringify([x.leads, x.roles]) === JSON.stringify([own.leads, own.roles]); return [own, ...parts.map(of).filter((x) => !same(x))]; } catch (e) { return [{ project: name, part: null, leads: false, refused: false, roles: [], trouble: oneLine(e.message, 300) }]; }
  }).map((u) => ({ trouble: null, ...u }));
  const works = spentWorks(20).flatMap(([key, u]) => { const at = key.lastIndexOf(' '); const [project, number] = [key.slice(0, at), key.slice(at + 1)]; return whole || mine.has(project) ? [{ project, number, name: nameOf(number), title: oneLine(titleOf(project, number), 160), last: u.last ?? 0, ...counted(u) }] : []; });
  const today = spentToday(); const { day, work } = m.limits.spend;
  return {
    at: clock(), whole, uses, models: [...seen.values()], keys: whole ? keysOf(m.providers) : [],
    spent: whole ? { currency: m.currency, today: counted(today), roles: Object.entries(today.roles ?? {}).map(([role, u]) => ({ role: oneLine(role, 20), ...counted(u) })), day: day || null, work: work || null, full: dayFull(m) !== null, works } : null,
  };
};
