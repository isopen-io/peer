// The page: its shell, where it is, and what is drawn again at each refresh. Everything it shows was written by a project,
// a model or a person: it only ever becomes text.
import { closeAll } from './boxes.js';
import { h, keptBy, patch } from './dom.js';
import { gate } from './gate.js';
import { mark, icon } from './icons.js';
import { openPalette } from './palette.js';
import { drawInstance } from './instance.js';
import { drawFleet } from './fleet.js';
import { drawAdmin } from './admin.js';
import { drawSessions, routeChanged } from './sessions.js';
import { closeTalk } from './talk.js';
import { drawProjects } from './projects.js';
import { drawPapers, papersChanged } from './papers.js';
import { forgetTerminals, restoreTerminals, terminalAsked } from './terminal.js';
import { followSonde } from './sonde/view.js';
import { drawnBy, got, refresh, S, signOut, steer, take } from './store.js';
import { hashOf, placeName, placesFor, runsIt, sameRoute, spent } from './words.js';

const $ = (id) => document.getElementById(id);

// --- the shell --------------------------------------------------------------------------------------
const here = (id) => S.route.place === id || (id === 'fleet' && S.route.place === 'instance');
const rail = () => {
  const yours = (got('/sessions.json')?.sessions ?? []).filter((s) => s.turn === 'yours').length;
  return [
    h('a', { class: 'brand', href: hashOf(placesFor(S.me)[0]?.id ?? ''), 'aria-label': 'Peer' }, mark(), h('span', {}, 'Peer')),
    h('ul', { role: 'list' }, placesFor(S.me).map((p) => h('li', { key: p.id }, h('a', { href: hashOf(p.id), class: 'place', 'aria-current': here(p.id) ? 'page' : undefined },
      h('span', { class: 'place-icon' }, icon(p.icon), p.id === 'sessions' && yours > 0 && h('span', { class: 'badge', 'aria-hidden': 'true' }, yours)), h('span', { class: 'place-name' }, p.short ? [p.label.slice(0, p.short), h('span', { class: 'rest' }, p.label.slice(p.short))] : p.label), p.id === 'sessions' && yours > 0 && h('span', { class: 'unseen' }, `, ${yours} waiting for you`))))),
  ];
};
const MAC = /Mac|iPhone|iPad/.test(navigator.platform ?? '');
const RIGHTS = { read: 'see every instance, session and document', talk: 'ask and answer', control: 'pause, resume and retry', admin: 'administer links', machine: 'see the machines that allow it, in Sonde', terminal: 'open a terminal on those that allow it' };
const whoMenu = () => { const { me } = S; return [
  h('button', { type: 'button', class: 'quiet who', popovertarget: 'who-menu', 'aria-label': `You are ${me.as.person ?? 'the owner'}` }, h('span', { class: 'face', 'aria-hidden': 'true' }, me.as.person?.[0].toUpperCase() ?? icon('person')), h('span', { class: 'who-name' }, me.as.person ?? 'Owner')),
  h('div', { id: 'who-menu', popover: 'auto', class: 'menu' },
    h('p', {}, h('strong', {}, me.as.person ?? 'The owner of this machine')), h('p', { class: 'soft' }, me.from === 'here' ? 'On the machine itself' : 'Through a tunnel', me.code ? ', with a code for what starts, stops or ends work' : ''),
    h('ul', { role: 'list', class: 'rights' }, me.may.map((r) => h('li', { key: r }, icon('check'), h('span', {}, `You may ${RIGHTS[r]}`)))),
    !me.write && h('p', { class: 'soft' }, 'This page is read-only.'),
    h('button', { type: 'button', onclick: async () => { closeAll(); await forgetTerminals({ there: true }); signOut(); } }, icon('out'), 'Forget me on this page')),
]; };
const top = () => {
  const read = S.got['/sessions.json']?.read ?? S.got['/me']?.read;
  return [
    h('p', { class: 'where' }, h('span', { class: 'live', 'data-lost': S.lost ? '' : undefined, 'aria-hidden': 'true' }), h('strong', {}, placeName(S.me.instance.name, S.me)), h('span', { class: 'fresh' }, S.lost ? 'not connected' : read ? ['read ', spent(Date.now() - read), ' ago'] : 'reading')),
    h('button', { type: 'button', class: 'find', onclick: openPalette, 'aria-keyshortcuts': MAC ? 'Meta+K' : 'Control+K' }, icon('search'), h('span', {}, 'Search or jump to'), h('kbd', { 'aria-hidden': 'true' }, MAC ? '⌘ K' : 'Ctrl K')),
    whoMenu(),
  ];
};
const banners = () => [
  S.lost && h('div', { class: 'banner', 'data-tone': 'bad', key: 'lost' }, icon('silent'), h('p', {}, S.lost.why ? `Peer answers, with a problem: ${S.lost.why}` : ['Peer has not answered for ', spent(Date.now() - S.lost.since), '. What you see is from before.'], ' This page tries again by itself.')),
  !S.me.write && h('div', { class: 'banner', 'data-tone': 'calm', key: 'write' }, icon('lock'), h('p', {}, 'This page is read-only. To ask, answer and pause from here, on the machine: ', h('code', {}, 'peer config set dashboard.write true'))),
];

const PLACES = { sessions: drawSessions, fleet: drawFleet, instance: drawInstance, admin: drawAdmin, papers: drawPapers, projects: drawProjects, none: () => h('p', {}, 'Your address gives no right here. Its owner can change that: remote.people in peer.yaml.') };
const NAMES = { sessions: 'Sessions', fleet: 'Fleet', instance: 'Instance', admin: 'Administration', papers: 'Documents', projects: 'Projects', none: 'Nothing' };
// Whoever comes in, by a key or by a code, finds the conversation of the address open; whoever is out follows none.
let inside = false;
const render = () => {
  const open = Boolean(S.me) && !S.locked;
  if (open !== inside) { inside = open; if (open) { routeChanged(); restoreTerminals(); queueMicrotask(terminalAsked); } else { closeTalk(); if (S.locked) forgetTerminals(); } papersChanged(open); }
  $('shell').hidden = !open; $('gate').hidden = open;
  if (!open) { closeAll(); patch($('gate'), gate()); document.title = 'Peer'; return; }
  patch($('gate'), []); patch($('rail'), rail()); patch($('top'), top());
  $('content').dataset.place = S.route.place; $('content').dataset.look = S.route.view ?? '';
  patch($('content'), [h('div', { class: 'banners', key: 'banners' }, banners()), h('div', { class: `place-body in-${S.route.place}`, key: S.route.place === 'instance' ? `instance ${S.route.instance}` : S.route.place }, PLACES[S.route.place]())]);
  const yours = (got('/sessions.json')?.sessions ?? []).filter((s) => s.turn === 'yours').length;
  document.title = `${yours > 0 ? `(${yours}) ` : ''}${S.route.place === 'instance' ? `${S.route.view === 'sonde' ? 'Sonde of ' : ''}${S.route.instance}` : NAMES[S.route.place]} · Peer`; followSonde();
};
keptBy((project, number) => (S.me && runsIt(S.me) ? hashOf('projects', project, number) : null));
drawnBy(render, (text) => { $('announce').textContent = text; });

// --- going from one place to another ------------------------------------------------------------------
const still = matchMedia('(prefers-reduced-motion: reduce)');
const moved = async () => {
  if (location.hash.length > 1 && !location.hash.startsWith('#/')) { if (take(location.hash)) S.locked = null; history.replaceState(null, '', location.pathname); S.me = null; await refresh(); return; }
  if (!S.me) return;
  const before = S.route; steer(); if (sameRoute(before, S.route)) return;
  const other = before.place !== S.route.place || before.instance !== S.route.instance && S.route.place === 'instance';
  const turn = () => { routeChanged(); papersChanged(true); render(); if (other) $('content').scrollTop = 0; if (S.route.view === 'terminal') terminalAsked(); };
  if (other && document.startViewTransition && !still.matches && !document.hidden) await document.startViewTransition(turn).updateCallbackDone; else turn();
  // Whoever moves with the keyboard or a screen reader starts at the title of the place they asked for.
  const wide = matchMedia('(min-width: 60rem)').matches;
  if (other || (!wide && S.route.place !== 'instance') || S.route.compose) $('content').querySelector(S.route.compose ? '#ask-text, #new-title' : S.route.place === 'projects' && S.route.project ? '.project-pane h1' : S.route.id ? '.talk h1, .paper h1' : 'h1')?.focus({ preventScroll: true });
  refresh();
};
addEventListener('popstate', moved); addEventListener('hashchange', moved); addEventListener('peer-route', moved);
addEventListener('keydown', (e) => {
  if (!S.me || S.locked) return;
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); }
});

// Ages go on between two refreshes.
setInterval(() => { if (S.me && !S.locked && !document.hidden) render(); }, 1000);
if (location.hash.length > 1 && !location.hash.startsWith('#/')) { take(location.hash); history.replaceState(null, '', location.pathname); }
refresh();
