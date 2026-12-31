// ONE SEARCH: domains, settings, devices, services, and every parameter of the kernel. No page here.
import { busName, runsWord, tongue, valueOf } from './words.js';

export const KINDS = [['domain', 'Go to'], ['setting', 'Settings'], ['device', 'Devices'], ['service', 'Services'], ['fact', 'What the machine says'], ['parameter', 'Kernel parameters and modules']];
const deep = (f) => /^(parameter|module)\./.test(f.id);
const factText = (f) => (Array.isArray(f.value) ? f.value.join(', ') : `${f.value}${f.unit ? ` ${f.unit}` : ''}`);

export const entriesOf = (state) => [
  ...state.domains.map((d) => ({ kind: 'domain', domain: d.id, row: null, label: d.name, sub: d.summary, more: '' })),
  ...Object.values(state.settings).map((s) => ({ kind: 'setting', domain: s.domain, row: s.id, label: s.name, sub: valueOf(s), more: `${s.id} ${s.help} ${s.source}` })),
  ...state.devices.map((d) => ({ kind: 'device', domain: 'devices', row: `device.${d.bus}.${d.id}`, label: d.name, sub: d.driver ?? (tongue(state).binds ? 'no driver' : d.what), more: [d.id, d.maker, d.what, d.module, d.about, d.numbers, busName(state, d.bus)].filter(Boolean).join(' ') })),
  ...state.services.map((u) => ({ kind: 'service', domain: 'services', row: `service.${u.unit}`, label: u.description || u.unit, sub: runsWord[u.runs]?.[0] ?? u.runs, more: u.unit })),
  ...state.domains.filter((d) => !['overview', 'devices', 'services', 'history'].includes(d.id)).flatMap((d) => d.groups.flatMap((g) => g.facts.map((f) => ({ kind: deep(f) ? 'parameter' : 'fact', domain: d.id, row: f.id, label: f.name, sub: factText(f), more: `${g.name} ${f.detail ?? ''}` })))),
];

// Every word must be there. A name that starts with it comes before one that holds it, and that before the rest.
const weigh = (e, words) => {
  const label = e.label.toLowerCase(); const rest = `${e.sub} ${e.more}`.toLowerCase(); let total = 0;
  for (const w of words) { const at = label.indexOf(w); const one = at === 0 ? 4 : at > 0 && /[^a-z0-9]/.test(label[at - 1]) ? 3 : at > 0 ? 2 : rest.includes(w) ? 1 : 0; if (one === 0) return 0; total += one; }
  return total / words.length;
};
export const search = (entries, text, { each = 6 } = {}) => {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean); if (words.length === 0) return entries.filter((e) => e.kind === 'domain');
  const found = entries.map((e) => ({ e, n: weigh(e, words) })).filter((x) => x.n > 0); const best = (kind) => Math.max(0, ...found.filter((x) => x.e.kind === kind).map((x) => x.n));
  // The kind that answers best comes first; among equals, the order of KINDS.
  return KINDS.map(([k], i) => ({ k, i, n: best(k) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || a.i - b.i)
    .flatMap(({ k }) => found.filter((x) => x.e.kind === k).sort((a, b) => b.n - a.n || a.e.label.length - b.e.label.length).slice(0, each).map((x) => x.e));
};
export const holds = (text, ...parts) => { const hay = parts.filter(Boolean).join(' ').toLowerCase(); return text.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w)); };
