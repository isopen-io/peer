// The neighbours of an instance: who is there, free or not, what each may be given; and the works that went there and came from there.
import { h } from './dom.js';
import { icon } from './icons.js';
import { openWay } from './way.js';
import { age, command, empty, loading, note, panel, pill, trouble } from './pieces.js';
import { at, got, troubleWith } from './store.js';
import { CIRCLE, mateLine, mateState, workState } from './mind-words.js';
import { many, sentence } from './words.js';

const SYSTEM = { macos: 'macOS', linux: 'Linux', windows: 'Windows' };
const mate = (m) => h('li', { key: m.name }, h('div', { class: 'row apart' }, h('strong', {}, m.name), pill(mateState(m))), h('p', { class: 'soft small' }, [CIRCLE[m.circle], SYSTEM[m.os] ?? m.os, m.memory && `${m.memory} GB`].filter(Boolean).join(' · ')),
  h('p', {}, mateLine(m)), m.models.length > 0 && h('p', { class: 'soft small' }, 'Works with ', m.models.map((x, i) => [i > 0 && ', ', h('span', { class: 'path' }, x.name), x.away && ', which leaves that machine'])), m.trouble && h('p', { class: 'wrong small' }, h('span', {}, `${sentence(m.trouble)}.`)));
const name = (x, open) => (x.number && open ? h('button', { type: 'button', class: 'id plain', 'aria-label': `Details of ${x.project} ${x.name ?? x.number}`, onclick: () => open(x) }, `${x.project} ${x.name ?? x.number}`) : h('span', { class: 'id' }, `${x.project}${x.number ? ` ${x.number}` : ''}`));
const work = (side, { open, words, when }) => (x) => h('li', { key: x.id }, h('div', { class: 'row apart' }, name(x, open), pill(workState(side, x.state))), h('p', {}, x.title ?? x.words), h('p', { class: 'soft small' }, words(x), age(when(x), { after: ' ago' })),
  x.why && h('p', { class: 'small' }, `${sentence(x.why)}.`), x.news && h('p', { class: 'soft small' }, sentence(x.news)),
  (x.asks ?? []).map((q) => h('div', { class: 'note', 'data-tone': 'you', key: `q ${q.number}` }, icon('question'), h('div', {}, h('p', {}, q.words), h('p', { class: 'soft small' }, 'To answer, on this machine:'), command(q.run)))));
const list = (id, title, all, one, none) => panel(id, title, all.length > 0 && h('span', { class: 'count' }, all.length), all.length === 0 ? h('p', { class: 'soft' }, none) : h('ul', { class: 'models', role: 'list' }, all.map(one)));

export const drawTeam = (instance, may) => {
  const read = got(at.team(instance)); const error = troubleWith(at.team(instance)); if (!read) return error ? trouble(error.code === 404 ? 'This machine does not say who its neighbours are' : error.message, error.code === 404 ? 'Its Peer may be older than this page.' : 'This page tries again by itself.') : loading(3);
  const open = (x) => openWay({ instance, project: x.project, number: x.number, name: x.name ?? x.number, may: may.includes('control') }); const free = read.mates.filter((m) => m.state === 'free').length;
  return [!read.take && note('calm', 'lock', h('p', {}, `${read.name} takes no work from the others. To let it, on that machine:`), command('peer config set team.take linked')), read.take && read.paused && note('you', 'pause', h('p', {}, `${read.name} is paused: it takes nothing until it is resumed.`)),
    h('div', { class: 'panels' },
      h('div', { class: 'column', key: 'a' }, list('given', 'Given', read.given, work('given', { open, words: (x) => (x.to ? `To ${x.to}, ` : 'Offered '), when: (x) => x.at }), 'Nothing was given to another Peer yet.'), list('taken', 'Taken', read.taken, work('taken', { open, words: (x) => `For ${x.by}, `, when: (x) => x.last }), 'Nothing was taken from another Peer yet.'),
        read.asked.length > 0 && list('asked', 'Asked to this one', read.asked, work('asked', { words: (x) => `By ${x.by}, `, when: (x) => x.at }), '')),
      h('div', { class: 'column', key: 'b' }, !read.whole ? panel('mates', 'Neighbours', null, h('p', { class: 'soft' }, 'A link that names its repositories does not say which other machines there are.'))
        : panel('mates', 'Neighbours', read.mates.length > 0 && h('span', { class: 'soft small' }, `${free} free, of ${many(read.mates.length, 'neighbour')}`), read.mates.length === 0 ? empty('team', 'Nobody yet', 'Another Peer that this one follows, on this machine or another, may be given work and asked questions. On that machine:') : h('ul', { class: 'models', role: 'list' }, read.mates.map(mate)), read.mates.length === 0 && command(`peer link invite ${instance} --may read,work --projects all`))))];
};
