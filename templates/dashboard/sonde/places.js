// THE PLACES: the overview, a domain drawn from its groups, and history. Devices and services have a file of their own.
import { h } from './dom.js';
import { devicesPlace } from './devices.js';
import { explorePlace } from './explore.js';
import { icon } from './icons.js';
import { button, code, dial, empty, field, folds, looks, note, pill, tile } from './parts.js';
import { factRow, settingRow } from './rows.js';
import { servicesPlace } from './services.js';
import { ask, at, hrefOf, redraw } from './store.js';
import { holds } from './find.js';
import { allowing, pace, pressing } from './watch.js';
import { inside, TELLS } from './wire.js';
import { actionOf, byWhom, canUndo, clock, dayName, lasting, memory, size, tongue } from './words.js';

const FEW = 6;
export const heading = (domain, { title = domain.name, sub = domain.summary, chips = null } = {}) => h('header', { class: 'head' }, tile(domain.id), h('div', {}, h('h1', { id: 'title', tabindex: -1 }, title), h('p', {}, sub)), chips && h('div', { class: 'chips' }, chips));

const overview = (state, domain) => {
  const m = state.machine; const live = domain.groups.find((g) => g.id === 'live')?.facts ?? []; const lines = domain.attention; const all = at.open.has('looks'); const urgent = lines.filter((l) => pressing(state, l)).length;
  // What cannot wait comes first; the rest keeps the order of the machine.
  const ranked = [...lines].sort((a, b) => Number(pressing(state, b)) - Number(pressing(state, a)));
  const about = [m.model, m.processor && `${m.processor}${m.cores ? `, ${m.cores} threads` : ''}`, m.memory && `${memory(m.memory.total)} of memory`, m.kernel && `${tongue(state).system} ${m.kernel}`, m.up !== null && `up ${lasting(m.up)}`].filter(Boolean);
  const may = state.domains.some((d) => d.may);
  return [
    h('header', { class: 'head machine' }, h('div', {}, h('h1', { id: 'title', tabindex: -1 }, inside ? domain.name : m.name ?? 'This machine'), h('p', { class: 'about' }, about.map((x) => h('span', { key: x }, x)))),
      h('div', { class: 'chips' }, state.demo && pill('calm', 'Made-up machine', 'note'), state.saved ? pill('calm', `Saved ${state.at ? dayName(state.at).toLowerCase() : 'earlier'}`, 'file') : pill(may ? 'main' : 'calm', may ? (state.domains.some((d) => !d.may && d.groups.some((g) => g.settings.length > 0)) ? 'Some parts can be changed' : 'Can be changed') : 'Read-only', may ? 'open' : 'lock'))),
    h('div', { class: 'over' },
      h('section', { 'aria-labelledby': 'look-title' }, h('div', { class: 'title' }, h('h2', { id: 'look-title' }, 'To look at'), lines.length > 0 && h('span', { class: 'count' }, urgent > 0 ? `${lines.length}, ${urgent} now` : lines.length)),
        lines.length === 0 ? h('div', { class: 'card' }, empty('good', 'Nothing to look at', 'Every device that needs a driver has one, nothing runs hot, and no service failed.')) : h('div', { class: 'card' }, looks(state, all ? ranked : ranked.slice(0, FEW)),
          lines.length > FEW && button(all ? 'Show less' : `Show ${lines.length - FEW} more`, () => { if (all) at.open.delete('looks'); else at.open.add('looks'); redraw(); }, { kind: 'quiet more', 'aria-expanded': String(all) }))),
      h('section', { 'aria-labelledby': 'now-title' }, h('div', { class: 'title' }, h('h2', { id: 'now-title' }, 'Now'), !state.saved && h('span', { class: 'count' }, 'live')),
        h('ul', { class: 'dials', role: 'list' }, live.map((f) => h('li', { class: 'card', key: f.id, 'data-row': f.id }, dial(f), h('h3', {}, f.name), f.detail && h('p', {}, f.detail)))))),
  ];
};

const closedNote = (state, domain) => (domain.may || !domain.groups.some((g) => g.settings.length > 0) && !(tongue(state).binds && ['devices', 'services'].includes(domain.id)) ? null
  : state.saved ? note('calm', 'file', h('p', {}, 'This is a saved state. Each control still says what it would take, and changes nothing.'))
    : note('calm', 'lock', h('p', {}, 'Read-only: each control still shows what it would write. To change things here, ', TELLS.allow(allowing(state, domain.id))[0], code(TELLS.allow(allowing(state, domain.id))[1]))));

const speed = (id) => { const n = at.nets.get(id); if (!n?.before) return null; const s = (n.now.at - n.before.at) / 1000; const [i, o] = ['received', 'sent'].map((k) => pace(n.before[k], n.now[k], s)); return i === null || o === null ? null : `Now ${size(i)}/s in, ${size(o)}/s out`; };
const deep = (g) => g.facts.length > 0 && g.settings.length === 0 && ['modules', 'parameters'].includes(g.id);
const searched = (g) => { const text = at.filters[g.id] ?? ''; const list = g.facts.filter((f) => holds(text, f.name, String(f.value), f.detail)); return h('div', { class: 'deep' }, field(g.id, `Find in ${g.name.toLowerCase()}`, 'A name or a value'), h('p', { class: 'count', role: 'status' }, `${list.length} of ${g.facts.length}, shown only: Sonde never writes them`), list.length === 0 ? h('p', { class: 'none' }, 'Nothing has this name. Clear the search to see them all.') : h('ul', { class: 'rows long-list', role: 'list' }, list.map((f) => factRow(f)))); };
const groupCard = (state, g) => {
  if (deep(g)) return h('section', { key: g.id, class: 'group' }, h('ul', { class: 'card', role: 'list' }, folds(`group.${g.id}`, [h('span', { class: 'fold-name' }, h('strong', {}, g.name), h('small', {}, tongue(state)[g.id])), h('span', { class: 'count' }, g.facts.length)], () => searched(g))));
  return h('section', { key: g.id, class: 'group', 'data-row': `group.${g.id}`, 'aria-labelledby': `g-${g.id}` }, h('h2', { id: `g-${g.id}` }, g.name),
    h('ul', { class: 'card rows', role: 'list' }, g.facts.map((f) => factRow(f, { more: /^interface\..+\.traffic$/.test(f.id) && speed(g.name) ? h('small', {}, speed(g.name)) : null })), g.settings.map((id) => state.settings[id]).filter(Boolean).map((s) => settingRow(s, { group: g.name, saved: state.saved }))));
};
const aside = (domain, more) => h('nav', { class: 'on-page', 'aria-label': 'On this page' }, h('h2', {}, 'On this page'), h('ul', { role: 'list' }, domain.groups.map((g) => h('li', { key: g.id }, h('a', { href: hrefOf(domain.id, `group.${g.id}`) }, g.name)))), more);
export const lookCard = (state, domain) => domain.attention.length > 0 && h('section', { class: 'group', 'aria-labelledby': 'look-title' }, h('h2', { id: 'look-title' }, 'To look at'), h('div', { class: 'card' }, looks(state, domain.attention, domain.id)));

const plain = (state, domain) => [heading(domain, { chips: domain.may ? pill('main', 'Can be changed', 'open') : null }), closedNote(state, domain), h('div', { class: 'split' }, h('div', { class: 'column' }, lookCard(state, domain), domain.groups.map((g) => groupCard(state, g))), domain.groups.length > 2 && aside(domain))];

// --- history: a line of time ---
const STATES = { done: null, failed: ['bad', 'Failed'], interrupted: ['warn', 'Cut before its end'], unknown: ['warn', 'End not seen'] };
const step = (state, a) => {
  const x = actionOf(a, state); const waits = state.held?.action === a.id; const mark = STATES[a.state];
  return h('li', { key: a.id, 'data-row': `action.${a.id}`, class: 'step', 'data-gone': a.undone }, tile(a.domain), h('div', { class: 'step-what' },
    h('h3', {}, a.undoes ? `Undone: ${x.name}` : x.name), x.does ? h('p', {}, x.does) : h('p', { class: 'from-to' }, h('span', {}, x.from), icon('next'), h('strong', {}, x.to)),
    h('p', { class: 'mono from' }, x.where), a.kept && !a.keptWhy && h('p', { class: 'small' }, icon('kept'), h('span', {}, 'Kept after a restart, in ', code(a.kept === true ? 'the file of Sonde' : `/${String(a.kept).replace(/^\//, '')}`))), a.keptWhy && h('p', { class: 'small' }, `Not kept: ${a.keptWhy}`), a.why && h('p', { class: 'small' }, a.why),
    h('p', { class: 'step-when' }, h('time', { datetime: a.at }, clock(a.at)), byWhom(a) && h('span', {}, byWhom(a)), mark && pill(mark[0], mark[1]), a.undone && pill('calm', 'Undone since', 'undo'), waits && pill('warn', 'Waits for “Keep it?”', 'clock'))),
  !waits && canUndo(a) && button('Undo…', () => ask({ verb: 'undo', action: a.id }), { drawing: 'undo', 'aria-label': `Undo: ${x.name}` }));
};
const history = (state, domain) => {
  const days = new Map(); for (const a of state.actions) { const d = dayName(a.at); if (!days.has(d)) days.set(d, []); days.get(d).push(a); }
  return [heading(domain), h('div', { class: 'column narrow' }, lookCard(state, domain), state.actions.length === 0 ? h('div', { class: 'card' }, empty('history', 'Nothing was changed yet', 'What you change with Sonde, here or in a terminal, is noted on this page with the way back.'))
    : [...days].map(([day, list]) => h('section', { key: day, class: 'group' }, h('h2', {}, day), h('ol', { class: 'time', role: 'list' }, list.map((a) => step(state, a))))))];
};

export const placeOf = (state, id) => {
  const domain = state.domains.find((d) => d.id === id);
  if (!domain) return [h('div', { class: 'card' }, empty('search', 'There is no such place', 'The address speaks of a part this Sonde does not have.', h('a', { class: 'button', href: '#/overview' }, 'Go to the overview')))];
  if (id === 'overview') return overview(state, domain);
  if (id === 'history') return history(state, domain);
  if (id === 'explore') return explorePlace(state, domain);
  const own = { devices: devicesPlace, services: servicesPlace }[id];
  return own ? [heading(domain, { chips: domain.may ? pill('main', 'Can be changed', 'open') : null }), closedNote(state, domain), own(state, domain, lookCard(state, domain))] : plain(state, domain);
};
