// DEVICES AND DRIVERS: what each device is, the driver that holds it, and taking it away or giving it back.
import { h } from './dom.js';
import { icon } from './icons.js';
import { button, code, field, folds, note, picks, pill } from './parts.js';
import { ask, at, redraw } from './store.js';
import { holds } from './find.js';
import { busOf } from './plan.js';
import { busName, size, tongue } from './words.js';

const wanted = (state, d) => (!d.driver || !tongue(state).binds) && state.findings.some((f) => f.device === `${d.bus} ${d.id}`);
const sayable = (t) => t?.replace(' PCIe', '');
const factsOf = (state, d) => [
  ['Maker', d.maker], ['Kind', d.what], ['Place', code(busOf(d, state))], ['Numbers', d.numbers && code(d.numbers)], ['Driver', d.driver ? code(d.driver) : tongue(state).binds ? 'none' : null], ['More', d.about], ['Module', d.module && d.module !== d.driver && code(d.module)],
  ['Could be held by', !d.driver && tongue(state).binds && (d.takers.length > 0 ? d.takers.join(', ') : 'no module of this kernel')], ['Power', { suspended: 'asleep', active: 'awake' }[d.power]],
  ['PCI Express', d.link && `${d.link.width} of ${d.link.widest} lanes${d.link.speed ? `, ${sayable(d.link.speed)}` : ''}${d.link.fastest && d.link.fastest !== d.link.speed ? ` (up to ${sayable(d.link.fastest)})` : ''}`],
].filter(([, v]) => v);

const actsOf = (state, d) => {
  if (!tongue(state).binds) return null;
  const here = state.drivers.filter((x) => x.bus === d.bus);
  if (d.driver) return here.some((x) => x.name === d.driver && !x.free) ? h('p', { class: 'soft' }, `The driver ${d.driver} lets nobody take a device from it by hand.`) : h('div', { class: 'acts' }, button(`Take it from ${d.driver}…`, () => ask({ verb: 'unbind', bus: d.bus, device: d.id })), h('p', { class: 'soft small' }, 'It stops working at once, and programs that use it lose it.'));
  const could = here.filter((x) => x.could.includes(d.id)).map((x) => x.name);
  if (could.length > 0) return h('div', { class: 'acts' }, could.map((driver) => button(`Give it to ${driver}…`, () => ask({ verb: 'bind', bus: d.bus, device: d.id, driver }), { kind: 'main', key: driver })));
  return d.takers.length > 0 ? note('main', 'command', h('p', {}, 'Its driver is not in memory, and Sonde never loads a module. As root, in a terminal: ', code(`modprobe ${d.takers[0]}`))) : null;
};
const deviceRow = (state, d) => {
  const found = state.findings.filter((f) => f.device === `${d.bus} ${d.id}`);
  return folds(`device.${d.bus}.${d.id}`, [h('span', { class: 'fold-name' }, h('strong', {}, d.name), h('small', {}, [d.maker, tongue(state).binds ? d.id : d.about].filter(Boolean).join(' · '))),
    h('span', { class: 'fold-state' }, d.keeps.length > 0 && h('span', { class: 'soft in-use' }, icon('leans'), 'In use'), wanted(state, d) && !tongue(state).binds && pill('warn', 'To look at'), d.driver ? h('span', { class: 'mono' }, d.driver) : wanted(state, d) && tongue(state).binds ? pill('warn', 'No driver') : h('span', { class: 'soft' }, tongue(state).driverless))],
  () => [found.map((f) => note(f.level === 'note' ? 'main' : 'warn', f.level === 'note' ? 'note' : 'warn', h('p', {}, `${f.says}.`), h('p', { class: 'soft' }, f.try))),
    d.keeps.length > 0 && note('calm', 'leans', h('p', {}, 'The machine leans on it:'), d.keeps.map((k) => h('p', {}, k))),
    h('dl', { class: 'facts' }, factsOf(state, d).flatMap(([k, v]) => [h('dt', { key: k }, k), h('dd', { key: `${k} is` }, v)])), actsOf(state, d)], { 'data-bus': d.bus });
};

const driverList = (state) => folds('drivers', [h('span', { class: 'fold-name' }, h('strong', {}, 'Every driver'), h('small', {}, tongue(state).binds ? 'Its module, what it holds, what it could take' : 'What runs, and what it holds')), h('span', { class: 'count' }, state.drivers.length)], () => h('ul', { class: 'rows long-list', role: 'list' }, state.drivers.map((d) => h('li', { class: 'row', key: `${d.bus} ${d.name}` }, h('div', { class: 'row-name' }, h('span', { class: 'mono' }, d.name), h('small', {}, `${busName(state, d.bus)}, ${d.about ?? (d.module ? `module ${d.module}` : 'in the kernel')}${d.could.length > 0 ? `, could take ${d.could.join(', ')}` : ''}`)), h('div', { class: 'row-value many' }, d.holds.length === 0 ? h('span', { class: 'soft' }, 'holds nothing') : d.holds.map((x) => h('span', { class: 'mono', key: x }, x)))))));
const moduleList = (state) => folds('modules', [h('span', { class: 'fold-name' }, h('strong', {}, 'Loaded modules'), h('small', {}, 'Their size, and who uses them')), h('span', { class: 'count' }, state.modules.length)], () => h('ul', { class: 'rows long-list', role: 'list' }, state.modules.map((m) => h('li', { class: 'row', key: m.name }, h('div', { class: 'row-name' }, h('span', { class: 'mono' }, m.name), h('small', {}, [m.by.length > 0 ? `used by ${m.by.join(', ')}` : m.uses > 0 ? `used ${m.uses} times` : 'not used just now', m.outside && 'from outside the kernel', m.closed && 'closed licence'].filter(Boolean).join(', '))), h('div', { class: 'row-value' }, size(m.bytes))))));

export const devicesPlace = (state, domain, look) => {
  const titles = tongue(state).buses; const { binds } = tongue(state);
  const text = at.filters.devices ?? ''; const which = at.filters['devices.which'] ?? 'all';
  const list = state.devices.filter((d) => (which === 'all' || (which === 'free' ? (binds ? !d.driver : wanted(state, d)) : d.bus === which)) && holds(text, d.name, d.maker, d.what, d.id, d.driver, d.module, d.about, d.numbers, busName(state, d.bus)));
  const buses = Object.keys(titles).filter((b) => state.devices.some((d) => d.bus === b));
  return h('div', { class: 'column' }, look,
    h('div', { class: 'sieve' }, field('devices', 'Find a device', 'A name, a maker, a driver or a number'), picks('devices.which', 'Which devices', [['all', 'All'], ...buses.map((b) => [b, busName(state, b)]), ...(binds ? [['free', 'No driver']] : state.findings.some((f) => f.device) ? [['free', 'To look at']] : [])])),
    h('p', { class: 'count', role: 'status' }, list.length === state.devices.length ? `${list.length} devices` : `${list.length} of ${state.devices.length} devices`),
    list.length === 0 && h('div', { class: 'card none' }, h('p', {}, 'No device matches.'), button('Show them all', () => { Object.assign(at.filters, { devices: '', 'devices.which': 'all' }); redraw(); })),
    buses.map((b) => [b, list.filter((d) => d.bus === b)]).filter(([, l]) => l.length > 0).map(([b, l]) => h('section', { key: b, class: 'group', 'data-row': `group.bus.${b}`, 'aria-labelledby': `bus-${b}` }, h('h2', { id: `bus-${b}` }, titles[b]), h('ul', { class: 'card', role: 'list' }, l.map((d) => deviceRow(state, d))))),
    state.drivers.length + state.modules.length > 0 && h('section', { key: 'more', class: 'group' }, h('h2', {}, 'Behind them'), h('ul', { class: 'card', role: 'list' }, state.drivers.length > 0 && driverList(state), state.modules.length > 0 && moduleList(state))));
};
