// THE DOMAINS: one file each under domains/, mac/domains/ or windows/domains/, found by being there (systems.mjs). It
// gives { id, order, name, summary, read }, `sets` when it changes something and, when it has actions of its own,
// { acts, backwards }. Adding one touches nothing else.

import { spoken, textsOf, valueOf } from './facts.mjs';
import { actionsOf } from './journal.mjs';
import { keptFor, others, planKeep, plainPath, running } from './keep.mjs';
import { changedOf, LINUX } from './systems.mjs';

// Those of a Linux machine, and those of them that change something.
export const DOMAINS = LINUX.domains;
export const CHANGED = changedOf(LINUX);

// One look at the machine: each file read once, each command run once.
export const glance = (ctx) => {
  const m = ctx.m.still(); let seen; const said = new Map();
  const run = (words) => { const key = words.join('\0'); if (!said.has(key)) said.set(key, ctx.run(words)); return said.get(key); };
  const g = { ...ctx, m, run, scanned: () => (seen ??= ctx.system.scan(g)) }; return g;
};
const readOne = (ctx, domain, before) => {
  try { return { id: domain.id, services: [], ...domain.read(ctx, before) }; } catch (e) { return { id: domain.id, services: [], groups: [], attention: [{ text: `This part cannot be read: ${e.message}`, setting: null }] }; }
};

// What changes each time the machine starts.
const bootOf = (m) => m.boot();
// The first value Sonde noted since the machine started, for each setting it changed.
const startsOf = (m) => { const boot = bootOf(m); const first = new Map(); if (boot) for (const a of actionsOf(m)) if (a.verb === 'set' && a.boot === boot && !first.has(a.setting)) first.set(a.setting, a.was); return first; };

const whyStuck = (m, def) => def.stuck ?? (def.values?.length === 0 ? `${m.who} offers no value for it` : def.files.every((f) => m.takes(f)) ? null : `${m.who} lets nobody write it`);
// → { setting, def, texts } as the plan writes it, or null when this machine has not got it.
export const describe = ({ m, first }, domain, group, def, starts) => {
  const texts = textsOf(m, def); if (texts.length === 0 || texts.includes(null)) return null;
  const value = valueOf(def, texts); const why = whyStuck(m, def); const risk = def.risk ?? null; const how = def.keep ?? { never: 'this one does not last by itself' };
  if (!first.has(def.id)) first.set(def.id, value);
  const boot = starts.has(def.id) ? starts.get(def.id) : first.get(def.id);
  const keepable = !risk && !how.never && !def.lowers?.(value, boot) && !planKeep(m, how, texts, def.setBy).why; const kept = how.never ? null : keptFor(m, how); const held = Boolean(kept) && kept.every((t, i) => t === texts[i]);
  const setting = {
    id: def.id, domain, group, name: def.name, help: def.help, kind: def.kind, value, values: def.values, boot, writable: why === null, why,
    lasts: how.itself || (held && !(def.setBy ?? []).some((u) => running(m, u)) && others(m, how).length === 0) ? 'kept' : 'until restart', keepable, risk, holds: Boolean(def.holds), runs: Boolean(def.run), source: def.source ?? `/${def.files[0]}`,
  };
  return { setting, def, texts, kept, how };
};

// What a value of Sonde wants looked at, whatever its domain.
const notices = (m, { setting: s, def, kept, texts, how }, starts, over = kept ? others(m, how) : []) => [
  ...(starts.has(s.id) && starts.get(s.id) !== s.value && s.lasts !== 'kept' ? [`${s.name} is ${spoken(s.value)}, and was ${spoken(starts.get(s.id))} at startup: it goes back when the machine restarts`] : []),
  ...over.map((f) => `${s.name}: Sonde keeps ${kept[0]}, but ${f} has the last word when the machine starts`),
  ...(kept && over.length === 0 && kept.some((t, i) => t !== texts[i]) ? [`${s.name}: Sonde keeps ${kept[0]} for the next start, and it is ${spoken(s.value)} now`] : []),
].map((text) => ({ text, setting: def.id }));

// Every domain, or the one asked for; a made-up machine has nothing to explore → { domains, settings, services, defs }.
export const survey = (ctx, { only, may = () => false } = {}) => {
  const g = ctx.scanned ? ctx : glance(ctx); const starts = startsOf(g.m); const settings = {}; const defs = new Map(); const done = [];
  for (const domain of g.system.domains.filter((d) => (!only || d.id === only) && !(g.demo && d.id === 'explore')).toSorted((a, b) => Number(Boolean(a.after)) - Number(Boolean(b.after)))) {
    const said = readOne(g, domain, done); const more = [];
    const groups = said.groups.map(({ settings: given, ...rest }) => ({ ...rest, settings: given.map((def) => {
      // A setting's name starts with its domain: the page's token is judged on that word.
      if (!def.id.startsWith(`${domain.id}.`) || !def.files.every(plainPath)) return null;
      const found = describe(g, domain.id, rest.id, def, starts); if (!found) return null;
      settings[def.id] = found.setting; defs.set(def.id, found); more.push(...notices(g.m, found, starts)); return def.id;
    }).filter(Boolean) })).filter((x) => x.facts.length > 0 || x.settings.length > 0);
    done.push({ ...said, name: domain.name, summary: domain.summary, order: domain.order, groups, attention: [...said.attention, ...more] });
  }
  done.sort((a, b) => a.order - b.order);
  return { domains: done.map(({ id, name, summary, attention, groups }) => ({ id, name, summary, attention, may: may(id), groups })), settings, services: done.flatMap((d) => d.services), defs };
};
export { bootOf };
