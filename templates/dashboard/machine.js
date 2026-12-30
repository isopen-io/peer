// THE MACHINE OF AN INSTANCE, object by object: the atlas of examples/sonde, asked of the machine that one is looking at.
import { atlasView } from './atlas-view.js';
import { walker } from './atlas-walk.js';
import { measured } from './atlas-words.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { Failed } from './key.js';
import { empty, loading } from './pieces.js';
import { announce, call, go, redraw, S } from './store.js';
import { hashOf, whyClosed } from './words.js';

const enc = encodeURIComponent; const all = new Map();
export const machineHash = (name, key) => (key && key !== 'machine' ? hashOf('fleet', name, 'machine', key) : hashOf('fleet', name, 'machine'));
const here = (name) => S.me && !S.locked && S.route.place === 'instance' && S.route.view === 'machine' && S.route.instance === name;
// Each instance keeps its own way: one comes back to a machine where one had left it.
const of = (name) => {
  if (all.has(name)) return all.get(name);
  const read = async (key) => { try { return await call(`/instances/${enc(name)}/machine?key=${enc(key)}`, { signal: AbortSignal.timeout(30_000) }); } catch (e) { throw Object.assign(e, { told: e instanceof Failed }); } };
  const arrived = (o, over) => { if (!here(name)) return; if (!over) { document.getElementById('content').scrollTop = 0; return; } document.getElementById('title')?.focus({ preventScroll: true }); announce(`${o.name}. ${o.what}`); };
  const w = walker({ read, draw: redraw, looked: () => (!here(name) ? false : document.querySelector('dialog[open]') ? null : true), arrived, silent: `${name} does not answer` });
  const it = { ...w, view: atlasView({ h, redraw, measured, href: (key) => machineHash(name, key), go: (key) => go(machineHash(name, key)) }, w.state) }; all.set(name, it); return it;
};
// The address asks for an object: it is read once, then again only while it moves.
export const machineChanged = () => {
  for (const [name, m] of all) if (!here(name)) m.leave();
  const { instance, view, key } = S.route; if (view === 'machine' && here(instance)) of(instance).visit(key);
};
export const machineSettled = () => { if (here(S.route.instance)) of(S.route.instance).view.settled(); };
export const forgetMachines = () => { for (const m of all.values()) m.leave(); all.clear(); };

// `open(at)`: opens a terminal in a folder, for whoever may.
export const drawMachine = (name, about, { open } = {}) => {
  const { state, view, visit } = of(name); const o = state.object; const why = whyClosed('machine', about, S.me);
  if (!o) return state.refused ? empty('machine', why ? 'It is not open to this page' : 'It could not be read', why ?? `${state.refused}.`, h('button', { type: 'button', onclick: () => visit(state.key) }, icon('retry'), 'Try again')) : loading(4);
  const folder = open && o.kind === 'folder' && o.key.startsWith('path:') ? o.key.slice(5) : null;
  return [view.draw(), folder && h('p', { key: 'here' }, h('button', { type: 'button', onclick: () => open(folder) }, icon('terminal'), 'Open a terminal in this folder'))];
};
