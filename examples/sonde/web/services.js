// SERVICES: what runs, what starts with the machine, what Sonde keeps and why, and only the actions the server offers.
import { h } from './dom.js';
import { icon } from './icons.js';
import { button, field, folds, note, picks, pill } from './parts.js';
import { ask, at, redraw } from './store.js';
import { holds } from './find.js';
import { DOES, runsWord, startsWord, tongue } from './words.js';

const pillOf = (u) => { const [word, tone] = runsWord[u.runs] ?? [u.runs, 'calm']; return pill(tone, word, tone === 'good' ? 'start' : tone === 'calm' ? 'stop' : undefined); };
const DRAWN = { start: 'start', stop: 'stop', restart: 'restart', enable: 'power', disable: 'power' };
const body = (u, state) => {
  const never = u.leans && u.may.length === 0;
  return [
    u.runs === 'failed' && note('bad', 'bad', h('p', {}, 'It failed. In a terminal, this says why: ', h('code', {}, tongue(state).failed.replace('{unit}', () => u.unit)))),
    u.leans && note('calm', 'leans', h('p', {}, never && !state.saved ? `Sonde leaves it as it is: ${u.leans}.` : `The machine leans on it: ${u.leans}. To stop it, you type its name first.`)),
    h('dl', { class: 'facts' }, h('dt', { key: 'u' }, 'Unit'), h('dd', { key: 'uu' }, h('code', {}, u.unit)), h('dt', { key: 's' }, 'With the machine'), h('dd', { key: 'ss' }, startsWord(u.starts, tongue(state).starts))),
    u.may.length > 0 ? h('div', { class: 'acts' }, u.may.map((x) => button(`${DOES[x]}…`, () => ask({ verb: 'service', unit: u.unit, do: x }), { drawing: DRAWN[x], key: x, kind: x === 'start' && u.runs === 'failed' ? 'main' : '' }))) : !u.leans && h('p', { class: 'soft' }, state.saved ? 'A saved state: nothing can be asked of it.' : tongue(state).binds ? 'Nothing can be asked of it.' : `On ${tongue(state).system}, Sonde only reads what runs.`),
  ];
};
const row = (u, state) => folds(`service.${u.unit}`, [h('span', { class: 'fold-name' }, h('strong', {}, u.description || u.unit), u.description && h('small', { class: 'mono' }, u.unit)),
  h('span', { class: 'fold-state' }, u.leans && h('span', { class: 'soft in-use' }, icon('leans'), 'Leaned on'), h('span', { class: 'soft with' }, u.starts === 'enabled' && icon('power'), { enabled: 'At startup', masked: 'Never', static: 'When needed' }[u.starts] ?? 'By hand'), pillOf(u))], () => body(u, state));

const WHICH = { all: () => true, active: (u) => u.runs === 'active', enabled: (u) => u.starts === 'enabled', failed: (u) => u.runs === 'failed' };
export const servicesPlace = (state, domain, look) => {
  const text = at.filters.services ?? ''; const which = at.filters['services.which'] ?? 'all'; const n = (k) => state.services.filter(WHICH[k]).length;
  const list = state.services.filter((u) => WHICH[which](u) && holds(text, u.unit, u.description, u.leans)).sort((a, b) => Number(b.runs === 'failed') - Number(a.runs === 'failed') || (a.description || a.unit).localeCompare(b.description || b.unit));
  const silent = state.services.length === 0; const why = domain.groups.flatMap((g) => g.facts).find((f) => f.id === 'systemd')?.detail;
  if (silent) return h('div', { class: 'column' }, note('calm', 'services', h('p', {}, `${tongue(state).manager} gives no service here${why ? `: ${why}` : '.'}`)));
  return h('div', { class: 'column' }, look, h('div', { class: 'sieve' }, field('services', 'Find a service', 'A name or a unit'), picks('services.which', 'Which services', [['all', 'All'], ['active', 'Running'], ['enabled', 'At startup'], ['failed', `Failed ${n('failed')}`]])),
    h('p', { class: 'count', role: 'status' }, list.length === state.services.length ? `${list.length} services, ${n('active')} running, ${n('enabled')} at startup` : `${list.length} of ${state.services.length} services`),
    list.length === 0 ? h('div', { class: 'card none' }, h('p', {}, which === 'failed' && !text ? 'No service failed.' : 'No service matches.'), button('Show them all', () => { Object.assign(at.filters, { services: '', 'services.which': 'all' }); redraw(); })) : h('ul', { class: 'card long-list', role: 'list' }, list.map((u) => row(u, state))));
};
