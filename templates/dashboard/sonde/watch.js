// WHAT WANTS LOOKING AT, and where each line leads. No page here.

export const domainOf = (state, id) => state.domains.find((d) => d.id === id);
export const wants = (state, id) => domainOf(state, id)?.attention.length ?? 0;
// A group is as well as the worst of what it holds.
const worst = (facts) => ['bad', 'warn'].find((s) => facts.some((f) => f.state === s));
const rowsOf = (state, id) => (domainOf(state, id)?.groups ?? []).flatMap((g) => [...g.facts.map((f) => ({ row: f.id, name: f.name, state: f.state })), { row: `group.${g.id}`, name: g.name, state: worst(g.facts) }]);

// A line speaks of a setting, of a service, or of what its first words name.
const about = (state, line, id) => rowsOf(state, id).filter((r) => r.name && line.text.startsWith(r.name)).sort((a, b) => b.name.length - a.name.length)[0] ?? null;
export const targetOf = (state, line, id = line.domain) => {
  const unit = line.setting?.match(/^service\.(.+)\.(?:runs|starts)$/)?.[1];
  if (unit) return { domain: 'services', row: `service.${unit}` };
  if (line.setting) { const s = state.settings[line.setting]; return { domain: s?.domain ?? id, row: s ? line.setting : null }; }
  return { domain: id, row: about(state, line, id)?.row ?? null };
};
// What can stop the machine or lose something, what is on its way there, and what is only good to know.
export const levelOf = (state, line, id = line.domain) => {
  if (id === 'services') return state.services.some((u) => u.runs === 'failed' && line.setting?.startsWith(`service.${u.unit}.`)) ? 'bad' : 'main';
  const seen = about(state, line, id)?.state; return seen === 'bad' || seen === 'warn' ? seen : 'main';
};
export const pressing = (state, line, id) => levelOf(state, line, id) === 'bad';

export const changed = (s) => s.boot !== null && s.boot !== undefined && s.value !== s.boot;
export const mayChange = (state, id) => Boolean(domainOf(state, id)?.may);
// Those the token holds already, and one more.
export const allowing = (state, id) => [...new Set([...state.domains.filter((d) => d.may).map((d) => d.id), id])].join(',');

// --- the change that waits for "Keep it?" ---
// The clock that decides is the server's: `ahead` is how far it is from this browser's.
export const aheadOf = (state, now = Date.now()) => (state.at ? Date.parse(state.at) - now : 0);
export const HOLD = 60;
export const heldNow = (state, ahead = 0, now = Date.now()) => {
  const { held } = state; if (!held) return null;
  const left = Math.max(0, Math.ceil((Date.parse(held.until) - now - ahead) / 1000)); const a = state.actions.find((x) => x.id === held.action) ?? null;
  return { ...held, entry: a, left, part: Math.min(1, left / HOLD) };
};
// It is no longer there: whether a person answered, or the minute did.
export const heldEnded = (before, now) => { if (!before.held || now.held?.action === before.held.action) return null; const back = now.actions.find((a) => a.undoes === before.held.action && a.by === 'clock'); return back ? { entry: back } : null; };

// Bytes in a second, from two looks at the same interface.
export const pace = (before, now, seconds) => (before === null || before === undefined || !(seconds > 0.5) || now < before ? null : (now - before) / seconds);
