// SONDE, AS A PART OF THE PAGE OF PEER: it is drawn in a root of its own, asks for the state of the machine every two
// seconds while somebody looks, and changes on the screen only what changed. The address is Peer's: it says where one is.
import { S } from '../store.js';
import { partOf } from '../words.js';
import { patch } from './dom.js';
import { leave, settled, visit } from './explore.js';
import { searchBody } from './palette.js';
import { loading } from './parts.js';
import { placeOf } from './places.js';
import { $, drawnIn, find } from './root.js';
import { absent, heldCard, lostNote, notices, rail } from './shell.js';
import { sheetBody } from './sheet.js';
import { at, drawsWith, fresh, redraw, refresh } from './store.js';
import { lookAt } from './wire.js';

const STYLES = ['style.css', 'parts.css', 'places.css', 'explore.css']; const PARTS = [['nav', { id: 'rail', class: 'rail', 'aria-label': 'Parts of the machine' }], ['div', { id: 'place', role: 'region', tabindex: '-1', 'aria-label': 'Sonde' }]];
const DIALOGS = [['sheet', 'sheet', 'aria-labelledby', 'sheet-title'], ['find', 'find', 'aria-label', 'Search']];
const make = (tag, props = {}, ...inside) => { const node = document.createElement(tag); for (const [k, v] of Object.entries(props)) node.setAttribute(k, v); node.append(...inside); return node; };
let host = null; let turn = 0; let begins = false;

const draw = () => {
  if (!host?.isConnected) return; const { state } = at; const ready = Boolean(state);
  $('place').dataset.place = at.place; patch($('place'), ready ? [lostNote(), ...placeOf(state, at.place)] : at.lost ? absent() : loading()); patch($('rail'), ready ? rail(state) : null);
  patch($('held'), heldCard(state)); patch($('notices'), notices()); patch($('sheet'), sheetBody()); patch($('find'), searchBody()); settled();
};
drawsWith(draw);

// A row that was asked for opens what hides it, comes to the middle of the screen, and is marked for a moment.
const FOLDED = [[/^device\./, (id) => id], [/^service\./, (id) => id], [/^module\./, () => 'group.modules'], [/^parameter\./, () => 'group.parameters'], [/^group\.(modules|parameters)$/, (id) => id]];
const uncover = (row) => {
  const fold = FOLDED.find(([form]) => form.test(row))?.[1](row); if (fold) at.open.add(fold);
  const [kind] = row.split('.'); const lists = { device: ['devices', 'devices.which'], service: ['services', 'services.which'], module: ['modules'], parameter: ['parameters'] }[kind] ?? []; for (const f of lists) delete at.filters[f];
};
const aim = () => {
  const row = at.aim; if (!row || !at.state) return; at.aim = null; uncover(row); draw();
  const node = find(`#place [data-row="${CSS.escape(row)}"]`); if (!node) return;
  node.scrollIntoView({ block: row.startsWith('group.') ? 'start' : 'center', behavior: 'instant' }); node.dataset.found = ''; setTimeout(() => { delete node.dataset.found; }, 2400);
  // The control of the row takes the focus; a row that only says something takes it itself.
  const control = node.querySelector('.row-control :is(button[tabindex="0"], button:not([tabindex]), select, input), .fold-head'); if (control) control.focus({ preventScroll: true }); else { node.tabIndex = -1; node.focus({ preventScroll: true }); }
};
// The part one is at is seen in the row of parts of a narrow window.
const shown = () => { const [bar, here] = [$('rail'), find('#rail [aria-current]')]; if (bar && here && bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: here.offsetLeft - (bar.clientWidth - here.offsetWidth) / 2, behavior: 'instant' }); };
const arrive = (first) => {
  const { place, aim: row } = partOf(S.route); const moved = place !== at.place || first; if (!moved && row === at.asked) return; at.asked = row; at.place = place;
  // In Explore, what follows is not a row to show: it is the object itself.
  if (place === 'explore') { visit(row); at.aim = null; } else { leave(); at.aim = row; }
  draw(); shown(); if (place === 'explore' && !moved) return; if (at.aim) aim(); else { $('scroll').scrollTop = 0; if (moved && !first) $('title')?.focus({ preventScroll: true }); }
};

const beat = async (mine) => {
  if (mine !== turn || !host?.isConnected) return; const first = !at.state; if (!document.hidden) await refresh(); if (mine !== turn) return; if (first && at.state) shown(); if (at.aim) aim(); setTimeout(() => beat(mine), 2000);
};
setInterval(() => { if (host?.isConnected && at.state?.held && !document.hidden) patch($('held'), heldCard(at.state)); }, 500);
document.addEventListener('visibilitychange', () => { if (host?.isConnected && !document.hidden) refresh(); });

// `node`: the element of Peer's page that holds it. One machine at a time.
export const mountSonde = (node) => {
  host = make('div', { class: 'sonde' }); const root = host.attachShadow({ mode: 'open' }); const dialogs = DIALOGS.map(([id, cls, k, v]) => make('dialog', { id, class: cls, closedby: 'any', [k]: v }));
  for (const box of dialogs) {
    box.addEventListener('close', () => { if (box.id === 'sheet') at.sheet = null; redraw(); });
    // A browser without "closedby": a press beside the box closes it.
    if (!('closedBy' in HTMLDialogElement.prototype)) box.addEventListener('click', (e) => { if (e.target !== box) return; const b = box.getBoundingClientRect(); if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) box.close(); });
  }
  root.append(...STYLES.map((s) => make('link', { rel: 'stylesheet', href: `/sonde/${s}` })), make('div', { id: 'scroll', class: 'scroll' }, make('div', { class: 'shell' }, ...PARTS.map(([tag, props]) => make(tag, props)))), make('div', { class: 'floor' }, make('div', { id: 'notices', role: 'region', 'aria-label': 'Notices' }), make('div', { id: 'held' })), ...dialogs);
  node.append(host); drawnIn(root); fresh(); lookAt(S.route.instance); turn += 1; begins = true;
};
// Called each time the page of Peer was drawn: the first time, what was just made is in the page.
export const followSonde = () => { if (!host?.isConnected || S.route.view !== 'sonde') return; const first = begins; begins = false; arrive(first); if (first) beat(turn); };
