// Where a document leads: the sessions it was given to, or the one that made it, their pull request, and a new session that
// starts from it. The other way round, a session shows its documents (talk.js).
import { prefill } from './compose.js';
import { bag } from './attach.js';
import { h, out } from './dom.js';
import { icon } from './icons.js';
import { pill } from './pieces.js';
import { got, S } from './store.js';
import { hashOf, standing } from './words.js';

// What the list of sessions knows of it: nothing for one that this caller does not see, or that is not read yet.
export const sessionAt = (project, id) => got('/sessions.json')?.sessions.find((s) => s.instance === S.me.instance.name && s.project === project && s.id === id) ?? null;
const pull = (url) => /\/pull\/(\d+)$/.exec(url ?? '')?.[1];
// Short, for a line of the list: one session by its title, several by their numbers.
const mark = (it, id, alone) => { const s = sessionAt(it.project, id); return h('a', { key: id, class: 'mark-to', href: hashOf('sessions', it.instance, it.project, id), title: s?.title, 'aria-label': `Session ${id}${s?.title ? `: ${s.title}` : ''}` }, icon('chat'), h('span', { class: 'lead-name' }, alone && s?.title ? s.title : id)); };
export const marks = (it) => (it.sessions.length > 0 || it.url) && h('div', { class: 'marks' }, it.sessions.slice(-3).map((id) => mark(it, id, it.sessions.length === 1)),
  it.sessions.length > 3 && h('span', { class: 'soft small' }, `and ${it.sessions.length - 3} more`), it.url && h('span', { class: 'mark-to pull', key: 'pull' }, icon('pull'), out(it.url, pull(it.url) ? `Pull request ${pull(it.url)}` : 'Pull request')));
// In full, with the state of each session.
export const leads = (it, words = 'Given to') => it.sessions?.length > 0 && h('div', { class: 'leads', key: 'leads' }, h('span', { class: 'soft small' }, words), it.sessions.map((id) => { const s = sessionAt(it.project, id); return h('a', { key: id, href: hashOf('sessions', it.instance, it.project, id) }, icon('chat'), h('span', { class: 'lead-name' }, s?.title || id), s && pill(standing(s, got('/fleet.json')?.instances))); }));
// The words are still to be written: the composer opens with the document in hand.
export const giveTo = (it) => prefill({ repo: it.repo, instance: S.me.instance.name, bag: bag([{ key: it.id, id: it.id, name: it.title ?? it.name, kind: it.kind }]) });
