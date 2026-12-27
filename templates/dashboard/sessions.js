// The user's space: every session by whose turn it is, and beside it the one that is open, or the place to ask.
import { drawCompose } from './compose.js';
import { arrows, h } from './dom.js';
import { icon } from './icons.js';
import { age, empty, loading, note, pill, steps, title, trouble } from './pieces.js';
import { got, redraw, S, troubleWith } from './store.js';
import { closeTalk, drawTalk, openTalk } from './talk.js';
import { groups, hashOf, keyOf, kindWord, many, sieve, standing, whoOpened } from './words.js';

const view = { whose: 'all', text: '', over: false };
export const routeChanged = () => { const { route: r } = S; if (r.place === 'sessions' && r.id) openTalk(r); else closeTalk(); };

const open = (s) => S.route.id === s.id && S.route.instance === s.instance && S.route.project === s.project;
const entry = (s) => h('li', { key: keyOf(s) }, h('a', { href: hashOf('sessions', s.instance, s.project, s.id), class: 'entry', 'data-entry': '', 'data-turn': s.turn, 'aria-current': open(s) ? 'true' : undefined },
  h('span', { class: 'entry-top' }, h('span', { class: 'entry-title' }, s.title || 'No title yet'), age(s.at)),
  h('span', { class: 'entry-mid soft small' }, s.repo, s.kind !== 'software' && `, a ${kindWord(s.kind)}`, ' · ', S.me.links > 0 && `${s.instance} · `, whoOpened(s, S.me) === 'you' ? s.id : `${s.id} by ${whoOpened(s, S.me)}`),
  h('span', { class: 'entry-state' }, pill(standing(s, got('/fleet.json')?.instances)), s.turn === 'work' && s.task?.stage && s.task.stages.length > 0 && steps(s.task))));
const group = (g) => {
  const folded = g.turn === 'over' && !view.over && g.sessions.length > 2;
  return h('section', { key: g.turn, class: 'turn', 'data-turn': g.turn, 'aria-labelledby': `turn-${g.turn}` }, h('h2', { id: `turn-${g.turn}` }, g.title, ' ', h('span', { class: 'count' }, g.sessions.length)),
    h('ul', { role: 'list' }, (folded ? g.sessions.slice(0, 2) : g.sessions).map(entry)), folded && h('button', { type: 'button', class: 'quiet more', onclick: () => { view.over = true; redraw(); } }, `Show ${g.sessions.length - 2} more`));
};
const canAsk = () => S.me.write && S.me.may.includes('talk');

const listPane = (all) => {
  const everybody = S.me.may.includes('read'); const shown = sieve(all.sessions, { ...view, me: S.me }); const made = groups(shown, got('/fleet.json')?.instances);
  return [
    title('Sessions', canAsk() && h('a', { class: 'button main', href: hashOf('sessions', 'new') }, icon('plus'), 'New session')),
    all.sessions.length > 0 && h('div', { class: 'sieve' },
      h('label', { class: 'field-in' }, icon('search'), h('span', { class: 'unseen' }, 'Find a session'), h('input', { type: 'search', placeholder: 'Find a session', autocomplete: 'off', oninput: (e) => { view.text = e.target.value; redraw(); } })),
      everybody && h('div', { class: 'segments', role: 'group', 'aria-label': 'Whose sessions' }, [['all', 'Everyone'], ['mine', 'Mine']].map(([id, word]) => h('button', { type: 'button', key: id, 'aria-pressed': view.whose === id ? 'true' : 'false', onclick: () => { view.whose = id; redraw(); } }, word)))),
    all.missing.length > 0 && note('calm', 'silent', h('p', {}, `${all.missing.join(', ')} ${all.missing.length === 1 ? 'does' : 'do'} not answer: ${all.missing.length === 1 ? 'its' : 'their'} sessions are not in this list.`)),
    made.length > 0 ? h('div', { class: 'turns', onkeydown: arrows }, made.map(group))
      : all.sessions.length > 0 ? h('p', { class: 'soft none' }, 'No session matches. Change the words, or show everyone’s.')
        : empty('chat', 'No session yet', canAsk() ? 'Say what you want in your own words. Peer asks what only you can say, then shows what it will do.' : 'Sessions appear here as soon as somebody opens one.'),
  ];
};

export const drawSessions = () => {
  const all = got('/sessions.json'); const error = troubleWith('/sessions.json'); const { id, compose } = S.route; const showing = id ? 'talk' : compose ? 'compose' : 'list';
  return h('div', { class: 'desk', 'data-view': showing },
    h('div', { class: 'list-pane', key: 'list' }, all ? listPane(all) : error ? [title('Sessions'), trouble(error.message, 'This page tries again by itself.')] : [title('Sessions'), loading(4)]),
    h('div', { class: 'talk-pane', key: 'pane' }, id ? drawTalk(all?.sessions.find(open) ?? null) : canAsk() ? drawCompose(compose) : empty('chat', 'Choose a session', all?.sessions.length > 0 ? `${many(all.sessions.length, 'session')} to read on the left.` : 'There is nothing to read yet.')));
};
