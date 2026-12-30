// Every instance this one follows, itself first: what each does, what holds it back, what waits there for a person.
import { h, arrows } from './dom.js';
import { icon } from './icons.js';
import { age, empty, loading, pill, steps, stepWord, title, trouble } from './pieces.js';
import { got, redraw, S, troubleWith } from './store.js';
import { answers, counted, figuresOf, FILTERS, fleetLine, hashOf, inOrder, LINK_HELP, many, restLine, sentence, sondeOf, stateOf, underName } from './words.js';

let filter = 'all';
const figure = (n, word, tone) => h('li', { 'data-tone': n > 0 ? tone : undefined }, h('strong', {}, n), h('span', {}, word));

const doing = (s) => {
  const [t] = s.now;
  return h('div', { class: 'doing' }, h('p', { class: 'doing-title' }, h('span', { class: 'id' }, [t.project, t.name].filter(Boolean).join(' ')), ' ', t.title || 'A command is using the model'), t.stage && steps(t),
    t.stage && h('p', { class: 'soft small' }, h('strong', {}, t.stage), stepWord(t) && `, ${stepWord(t)}`, t.stageSince && [', for ', age(t.stageSince)]), s.now.length > 1 && h('p', { class: 'soft small' }, `and ${s.now.length - 1} more at the same time`));
};
const held = (s) => {
  const why = typeof s.paused === 'string' && s.paused ? s.paused : null; const [first] = s.held; if (!why && !first) return null;
  return h('div', { class: 'holds' }, why && h('p', {}, h('strong', {}, 'Paused: '), why), first && [h('p', {}, first.text, first.since && h('span', { class: 'soft' }, ', for ', age(first.since))), first.remedy && h('p', { class: 'soft small' }, first.remedy)], s.held.length > 1 && h('p', { class: 'soft small' }, `and ${s.held.length - 1} more`));
};
const health = (s) => {
  if (s.self) return h('span', { class: 'health-in' }, icon('machine'), 'This instance');
  const l = s.link; if (l.state === 'ok') return h('span', { class: 'health-in' }, icon('link'), l.ms === null ? 'Linked' : `Answers in ${Math.round(l.ms)} ms`);
  return h('span', { class: 'health-in' }, icon('link'), h('span', {}, l.seen ? ['Last seen ', age(l.seen), ' ago'] : 'Never seen'));
};
const quiet = (s) => h('div', { class: 'holds' }, h('p', {}, s.link.error && s.link.state !== 'none' ? `${sentence(s.link.error)}.` : ''), h('p', { class: 'soft small' }, LINK_HELP[s.link.state]));
const card = (s) => {
  const there = answers(s); const linked = s.self || s.link.state !== 'none';
  return h('li', { key: s.name }, h('article', { class: 'card', 'data-state': stateOf(s).key },
    h('header', {}, h('h2', {}, linked ? h('a', { href: hashOf('fleet', s.name), class: 'card-link', 'data-entry': '' }, s.name) : s.name), pill(stateOf(s)), underName(s) && h('p', { class: 'soft small' }, underName(s))),
    h('div', { class: 'card-body' }, !there ? quiet(s) : [s.now.length > 0 && doing(s), held(s), s.now.length === 0 && !held(s) && h('p', { class: 'soft' }, restLine(s))]),
    h('footer', {}, there && h('ul', { class: 'figures', role: 'list', 'aria-label': 'What waits' }, figuresOf(s).map((f) => figure(...f))), there && s.may.some((r) => ['machine', 'terminal'].includes(r)) && h('p', { class: 'card-ways' }, s.may.includes('machine') && h('a', { key: 'machine', href: sondeOf(s.name), 'aria-label': `Sonde, the machine of ${s.name}` }, icon('machine'), 'Sonde'), s.may.includes('terminal') && h('a', { key: 'terminal', href: hashOf('fleet', s.name, 'terminal'), 'aria-label': `Terminal of ${s.name}` }, icon('terminal'), 'Terminal')), h('p', { class: 'health soft small' }, health(s)))));
};

export const drawFleet = () => {
  const fleet = got('/fleet.json'); const error = troubleWith('/fleet.json');
  if (!fleet) return [title('Fleet'), error ? trouble(error.message, 'This page tries again by itself.') : loading(3)];
  const line = fleetLine(fleet.instances); const all = counted(fleet.instances); if (!all.some((f) => f.id === filter)) filter = 'all';
  const shown = inOrder(fleet.instances).filter(FILTERS.find((f) => f.id === filter).test);
  return [
    title(line.count, h('p', { class: 'sum' }, h('span', { 'data-tone': line.calm ? 'calm' : 'you' }, line.need), line.lost && h('span', { 'data-tone': 'bad' }, line.lost))),
    all.length > 1 && h('div', { class: 'chips', role: 'group', 'aria-label': 'Show' }, all.map((f) => h('button', { type: 'button', key: f.id, class: 'chip', 'aria-pressed': filter === f.id ? 'true' : 'false', onclick: () => { filter = f.id; redraw(); } }, f.label, ' ', h('span', { class: 'count' }, f.count)))),
    fleet.instances.length === 0 ? empty('fleet', 'No instance yet', 'Follow another machine from Administration.') : h('ul', { class: 'cards', role: 'list', onkeydown: arrows }, shown.map(card)),
    S.me.may.includes('admin') && fleet.instances.length < 2 && h('p', { class: 'soft' }, h('a', { href: hashOf('admin') }, `Follow another machine: ${many(fleet.instances.length, 'instance')} so far`)),
  ];
};
