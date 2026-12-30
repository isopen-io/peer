// THE PAGE STARTS HERE: it asks for the state every two seconds, and changes on the screen only what changed.
import { leave, visit } from './atlas.js';
import { patch } from './dom.js';
import { settled } from './explore.js';
import { loading } from './parts.js';
import { openSearch, searchBody } from './palette.js';
import { placeOf } from './places.js';
import { absent, bar, browseBody, door, heldCard, lostNote, notices, rail } from './shell.js';
import { sheetBody } from './sheet.js';
import { at, drawsWith, readPlace, redraw, refresh, showTheme, takeToken } from './store.js';

const $ = (id) => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)');

const draw = () => {
  const { state } = at; const ready = Boolean(state);
  document.body.dataset.ready = String(ready); $('place').dataset.place = at.place;
  patch($('place'), ready ? [lostNote(), ...placeOf(state, at.place)] : at.door ? door() : at.lost ? absent() : loading());
  patch($('rail'), ready ? rail(state) : null); patch($('bar'), ready ? bar(state) : null); patch($('browse'), ready ? browseBody(state) : null);
  patch($('held'), heldCard(state)); patch($('notices'), notices()); patch($('sheet'), sheetBody()); patch($('find'), searchBody()); settled();
  const name = state?.domains.find((d) => d.id === at.place)?.name; const title = [name, state?.machine.name ?? 'Sonde'].filter(Boolean).join(', '); if (document.title !== title) document.title = title;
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
  const node = document.querySelector(`#place [data-row="${CSS.escape(row)}"]`); if (!node) return;
  node.scrollIntoView({ block: row.startsWith('group.') ? 'start' : 'center', behavior: 'instant' }); node.dataset.found = ''; setTimeout(() => { delete node.dataset.found; }, 2400);
  // The control of the row takes the focus; a row that only says something takes it itself.
  const control = node.querySelector('.row-control :is(button[tabindex="0"], button:not([tabindex]), select, input), .fold-head'); if (control) control.focus({ preventScroll: true }); else { node.tabIndex = -1; node.focus({ preventScroll: true }); }
};

const arrive = async () => {
  if (takeToken()) { at.state = null; at.place = 'overview'; draw(); await refresh(); }
  const { place, aim } = readPlace(); const moved = place !== at.place;
  // In Explore, what follows is not a row to show: it is the object itself.
  if (place === 'explore' && !moved) { await visit(aim); return; } if (place === 'explore') visit(aim); else leave();
  const row = place === 'explore' ? null : aim; at.aim = row;
  const change = () => { at.place = place; draw(); if (!row) scrollTo({ top: 0, behavior: 'instant' }); };
  if (moved && at.state && document.startViewTransition && !still.matches) await document.startViewTransition(change).updateCallbackDone.catch(() => {}); else change();
  if (row) aim(); else if (moved) $('title')?.focus({ preventScroll: true });
};

// --- the dialogs, the keys, the beat ---
for (const box of document.querySelectorAll('dialog')) {
  box.addEventListener('close', () => { if (box.id === 'sheet') at.sheet = null; redraw(); });
  // A browser without "closedby": a press beside the box closes it.
  if (!('closedBy' in HTMLDialogElement.prototype)) box.addEventListener('click', (e) => { if (e.target !== box) return; const b = box.getBoundingClientRect(); if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) box.close(); });
}
addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k' && at.state && !$('sheet').open) { e.preventDefault(); if (!$('find').open) openSearch(); } });
addEventListener('hashchange', arrive);
$('skip').addEventListener('click', (e) => { e.preventDefault(); $('place').focus(); });
setInterval(() => { if (at.state?.held && !document.hidden) patch($('held'), heldCard(at.state)); }, 500);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

showTheme(); takeToken(); const first = readPlace(); at.place = first.place; if (first.place === 'explore') visit(first.aim); else at.aim = first.aim; draw();
const beat = async () => { if (!document.hidden) await refresh(); if (at.aim) aim(); setTimeout(beat, 2000); };
beat();
