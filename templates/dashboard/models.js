// Which model plays each role for each project of an instance, which ones leave the machine, whether their keys are there, and what was
// spent. Nothing is changed from here, and no key is ever asked for: what to type on the machine is said.
import { h } from './dom.js';
import { icon } from './icons.js';
import { openWay } from './way.js';
import { age, command, empty, loading, note, panel, pill, trouble } from './pieces.js';
import { at, got, S, troubleWith } from './store.js';
import { alike, amount, awayLine, money, noKey, placeOfModel, roleDoes, roleName, share, spentLine } from './mind-words.js';
import { many, sentence } from './words.js';

const chip = (m) => h('span', { class: 'model-name', key: m.name, 'data-away': m.away ? '' : undefined }, icon(m.away ? 'out' : 'lock'), h('span', { class: 'unseen' }, m.away ? 'Leaves this machine: ' : 'Stays with you: '), m.name);
const roles = (models) => (r) => h('li', { key: `${r.role} ${r.steps.join(' ')}` }, h('div', { class: 'role' }, h('strong', {}, roleName(r.role)), h('span', { class: 'soft small' }, roleDoes(r))),
  h('p', { class: 'role-models' }, r.models.map((n, i) => [i > 0 && h('span', { class: 'soft small' }, 'or, if it does not answer, '), chip(models.find((m) => m.name === n) ?? { name: n })])));
const use = (read) => (u) => h('section', { key: u.names.join(' '), class: 'use' }, h('h3', {}, u.names.join(', ')),
  u.trouble ? h('p', { class: 'wrong' }, icon('alert'), h('span', {}, sentence(u.trouble))) : [h('p', { class: 'soft' }, u.leads ? 'A model decides each step. ' : 'Its steps follow each other: no model chooses among them. ', awayLine(u, read.models)), h('ul', { class: 'roles', role: 'list' }, u.roles.map(roles(read.models)))]);
const model = (currency) => (m) => h('li', { key: m.name }, h('div', { class: 'row apart' }, h('strong', {}, m.name), pill(placeOfModel(m))), m.model !== m.name && h('p', m.model ? { class: 'path' } : { class: 'soft small' }, m.model || 'A program that this machine runs'),
  h('p', { class: 'soft small' }, m.price ? `${money(m.price.in, currency)} for a million tokens read, ${money(m.price.out, currency)} written` : m.away ? 'No price was given: its tokens are counted, and no money' : 'It costs nothing by use'));
const key = (k) => h('li', { key: k.provider }, h('div', { class: 'row apart' }, h('strong', {}, k.provider), pill(k.here ? { tone: 'good', icon: 'check', text: 'Its key is there' } : k.needed ? { tone: k.used ? 'bad' : 'calm', icon: 'alert', text: 'Its key is missing' } : { tone: 'calm', icon: 'check', text: 'Asks for no key' })),
  k.here && h('p', { class: 'soft small' }, sentence(k.where)), !k.used && h('p', { class: 'soft small' }, 'No model that is used asks it.'),
  !k.here && k.needed && k.run && [h('p', { class: 'soft small' }, 'On that machine. It asks for the key there, and shows it to nobody:'), command(k.run)], !k.here && k.needed && !k.run && h('p', { class: 'soft small' }, sentence(k.where)));
const bar = (n, limit, label) => { const part = share(n, limit); return part !== null && h('div', { class: 'gauge', role: 'img', 'aria-label': label, 'data-full': part >= 90 ? '' : undefined, vars: { part: `${part}%` } }); };
const spent = (name, s, may) => [
  h('p', { class: 'figure' }, h('strong', {}, s.today.money > 0 ? money(s.today.money, s.currency) : many(s.today.answers, 'answer')), h('span', { class: 'soft' }, s.day ? ` today, of ${money(s.day, s.currency)} at most` : ' today')), bar(s.today.money, s.day, 'How much of the limit of the day is used'),
  s.full && h('p', { class: 'wrong' }, icon('alert'), h('span', {}, 'The limit of the day is reached: models with a price rest until tomorrow.')), s.today.answers > 0 && h('p', { class: 'soft small' }, spentLine({ ...s.today, money: 0 }, s.currency)),
  s.roles.length > 0 && h('ul', { class: 'spent', role: 'list', 'aria-label': 'Today, by role' }, s.roles.map((r) => h('li', { key: r.role }, h('strong', {}, roleName(r.role)), h('span', { class: 'soft small' }, spentLine(r, s.currency))))),
  s.works.length > 0 && [h('h3', { key: 'by' }, s.work ? `By work, ${money(s.work, s.currency)} at most each` : 'By work'), h('ul', { class: 'spent works', role: 'list', key: 'works' }, s.works.map((w) => h('li', { key: `${w.project} ${w.number}` },
    h('button', { type: 'button', class: 'id plain', 'aria-label': `Details of ${w.project} ${w.name}`, onclick: () => openWay({ instance: name, project: w.project, number: w.number, name: w.name, may: may.includes('control') }) }, `${w.project} ${w.name}`), h('span', { class: 'grow' }, w.title, h('span', { class: 'soft small' }, age(w.last, { before: ', ', after: ' ago' }))), h('span', { class: 'sum-of' }, w.money > 0 ? money(w.money, s.currency) : `${amount(w.in + w.out)} tokens`), bar(w.money, s.work, `How much of the limit of ${w.name} is used`))))],
  s.works.length === 0 && h('p', { class: 'soft small' }, 'No work has used a model that is counted yet.'),
];

export const drawModels = (name, may) => {
  const read = got(at.models(name)); const error = troubleWith(at.models(name)); if (!read) return error ? trouble(error.code === 404 ? 'This machine does not say which models it uses' : error.message, error.code === 404 ? 'Its Peer may be older than this page.' : 'This page tries again by itself.') : loading(3);
  const { spent: s } = read; const missing = noKey(read);
  return [missing && note(missing.waits ? 'bad' : 'you', 'alert', h('p', {}, h('strong', {}, `No key for ${missing.names.join(', ')}. `), missing.waits ? 'What its models do here waits until there is one.' : 'The other model that you named decides in its place.')),
    read.uses.length === 0 ? empty('choose', 'No project yet', 'Its models are shown for each project.') : h('div', { class: 'panels' },
      h('div', { class: 'column', key: 'a' }, panel('roles', 'Who does what', null, alike(read.uses).map(use(read))), panel('models', 'The models', null, h('ul', { class: 'models', role: 'list' }, read.models.map(model(s?.currency ?? ''))), S.me.may.includes('admin') && [h('p', { class: 'soft small' }, 'Another one, of this machine or of a provider, is named in peer.yaml. To see what answers:'), command('peer models')])),
      h('div', { class: 'column', key: 'b' }, s ? panel('spent', 'Spent', null, spent(name, s, may)) : panel('spent', 'Spent', null, h('p', { class: 'soft' }, 'A link that names its repositories does not say what the whole machine spends.')), read.keys.length > 0 && panel('keys', 'Keys', null, h('ul', { class: 'models', role: 'list' }, read.keys.map(key)))))];
};
