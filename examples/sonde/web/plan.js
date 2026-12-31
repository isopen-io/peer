// WHAT THE SHEET SAYS, from the plan the server answers, or from what the page knows when it may only read. No page here.
import { busName, commandOf, DOES, tongue, upper, valueOf } from './words.js';
import { allowing, mayChange } from './watch.js';

export const domainAsked = (asked, state) => (asked.verb === 'set' ? state.settings[asked.setting]?.domain : asked.verb === 'service' ? 'services' : asked.verb === 'undo' ? state.actions.find((a) => a.id === asked.action)?.domain : 'devices') ?? null;
const deviceOf = (asked, state) => state.devices.find((d) => d.bus === asked.bus && d.id === asked.device);
const nameOf = (asked, state) => {
  if (asked.verb === 'set') return state.settings[asked.setting]?.name ?? asked.setting;
  if (asked.verb === 'service') return state.services.find((u) => u.unit === asked.unit)?.description || asked.unit;
  if (asked.verb === 'undo') { const a = state.actions.find((x) => x.id === asked.action); return a?.about ?? a?.unit ?? a?.device ?? 'The last change'; }
  return deviceOf(asked, state)?.name ?? asked.device;
};
// The same in a terminal, where a person can always look without changing anything.
export const wordsTyped = (asked) => (asked.verb === 'set' ? ['set', asked.setting, String({ true: 'on', false: 'off' }[asked.value] ?? asked.value), asked.keep && '--keep'] : asked.verb === 'service' ? ['service', asked.do, asked.unit] : asked.verb === 'undo' ? ['undo', asked.action] : [asked.verb, asked.bus, asked.device, asked.driver]).concat(asked.knows && ['--i-know', asked.knows]).flat().filter(Boolean);
export const typed = (asked) => ['sonde', ...wordsTyped({ ...asked, keep: false, knows: null })].join(' ');

// The same text in twelve files is said once, with its twelve files.
export const together = (writes = []) => { const by = new Map(); for (const w of writes) { if (!by.has(w.text)) by.set(w.text, []); by.get(w.text).push(w.file); } return [...by].map(([text, files]) => ({ text, files })); };
const heading = (asked, state) => {
  if (asked.verb === 'service') return { what: upper(DOES[asked.do].toLowerCase()) };
  if (asked.verb === 'bind') return { what: `Give it to the driver ${asked.driver ?? 'that can take it'}` };
  if (asked.verb === 'unbind') return { what: `Take it from the driver ${asked.driver ?? deviceOf(asked, state)?.driver ?? ''}`.trim() };
  return {};
};

// The settings of these two that ask for their name lower a protection; every other one that asks could cut the way here.
const PROTECTS = (asked, state) => ['kernel', 'identity'].includes(domainAsked(asked, state));
export const sheetOf = (asked, plan, state) => {
  const s = state.settings[plan.setting ?? asked.setting]; const head = { name: plan.name ?? nameOf(asked, state), undo: asked.verb === 'undo', ...heading(asked, state) };
  if (plan.refused) return { ...head, refused: plan.refused, confirm: plan.confirm ?? null, risky: Boolean(plan.confirm), loses: PROTECTS(asked, state) ? 'Until the machine restarts, or until you undo it, it is easier for other people and programs here to attack it. If you know it is right:' : 'You may lose this page, your files or your screen, and have to restart. If you know it is right:' };
  const change = plan.verb === 'set' && plan.was !== undefined ? { from: valueOf(s ?? {}, plan.was), to: valueOf(s ?? {}, plan.value) } : {};
  const keep = plan.verb === 'set' && asked.verb === 'set' && plan.keep ? { ...plan.keep, on: plan.keep.asked } : null;
  return {
    ...head, ...change, ...(asked.verb === 'undo' && plan.verb === 'service' ? { what: DOES[plan.do] } : {}), ...(asked.verb === 'undo' && ['bind', 'unbind'].includes(plan.verb) ? heading({ ...plan, device: plan.device?.id, bus: plan.device?.bus }, state) : {}),
    writes: together(plan.writes), command: plan.command, leans: plan.leans ?? [], leansTitle: PROTECTS(asked, state) ? 'Be careful' : 'The machine leans on it', under: plan.root ?? null, keep, holds: plan.holds ?? null, root: plan.needs === 'root',
    undoable: plan.undoable !== false, undoWhy: plan.undoWhy ?? null, lasts: plan.lasts ?? 'until restart', refused: null,
  };
};

// Without the right to change, the server answers no plan: the page says what it knows, and where to read the rest.
export const closedOf = (asked, state) => {
  const domain = domainAsked(asked, state); const s = state.settings[asked.setting]; const u = state.services.find((x) => x.unit === asked.unit); const d = deviceOf(asked, state);
  const base = { name: nameOf(asked, state), undo: asked.verb === 'undo', ...heading(asked, state), leans: [], leansTitle: 'The machine leans on it', keep: null, holds: null, undoable: true, undoWhy: null, refused: null, lasts: 'until restart', writes: [], command: null };
  const closed = {
    domain, saved: Boolean(state.saved), command: typed(asked), allow: state.saved || !domain ? null : allowing(state, domain),
    why: state.saved ? 'This is a saved state: it can only be read. Change it on the machine itself.' : state.domains.some((x) => x.may) ? 'This page was not given the right to change this part.' : 'This page only reads.',
  };
  if (asked.verb === 'set' && s) return { ...base, closed, from: valueOf(s), to: valueOf(s, asked.value), ...(s.runs ? { by: s.source } : { into: s.source }), holds: s.holds ? 60 : null, leans: s.risk ? ['It could cut the way to this machine'] : [] };
  if (asked.verb === 'service') return { ...base, closed, command: commandOf(asked.do, asked.unit), leans: u?.leans ? [u.leans] : [], holds: asked.do === 'restart' ? null : 60, undoable: asked.do !== 'restart', undoWhy: asked.do === 'restart' ? 'a restart has no way back' : null, lasts: ['enable', 'disable'].includes(asked.do) ? 'kept' : 'until restart' };
  if (asked.verb === 'undo') { const a = state.actions.find((x) => x.id === asked.action); const of = state.settings[a?.setting]; return { ...base, closed, ...(a?.verb === 'set' ? { from: valueOf(of ?? {}, a.now), to: valueOf(of ?? {}, a.was), ...(of?.runs ? { by: of.source } : { into: of?.source ?? null }) } : {}) }; }
  return { ...base, closed, writes: [{ text: asked.device, files: [`/sys/bus/${asked.bus}/drivers/${asked.driver ?? d?.driver}/${asked.verb}`] }], leans: d?.keeps ?? [] };
};
export const isClosed = (asked, state) => !mayChange(state, domainAsked(asked, state));

// What is true once it was done, from what the machine answered.
export const doneOf = (asked, r, state) => {
  const s = state.settings[r.setting]; const name = r.name ?? nameOf(asked, state);
  if (r.device) return r.now ? `${name}: the driver ${r.now} holds it` : `${name}: no driver holds it any more`;
  if (r.state === 'unknown') return `${name}: ${tongue(state).manager} has not finished, and Sonde did not see how it ended`;
  if (r.verb === 'service') return r.do === 'restart' ? `${name} was restarted` : `${name}: ${({ active: 'running', inactive: 'stopped', enabled: 'starts with the machine', disabled: 'no longer starts with the machine' })[r.now] ?? r.now}`;
  const other = r.value !== undefined && r.now !== r.value ? `. You asked for ${valueOf(s ?? {}, r.value)}, and this is what ${tongue(state).taker} took` : '';
  const kept = r.kept === true ? ', and kept after a restart' : r.keptWhy ? `. It is not kept: ${r.keptWhy}` : '';
  return `${name} is ${valueOf(s ?? {}, r.now)} now${other}${kept}`;
};
export const busOf = (d, state) => `${busName(state, d.bus)} ${d.id}`;
