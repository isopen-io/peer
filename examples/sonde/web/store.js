// WHAT THE PAGE KNOWS: the state of the machine, where the person is, what they are asking for. Everything is drawn from
// here, and nothing else is remembered.
import { closedOf, doneOf, isClosed, sheetOf } from './plan.js';
import { aheadOf, heldEnded } from './watch.js';
import { actionOf } from './words.js';

// A browser may keep no storage: what is kept then lasts as long as the page.
const kept = (where) => ({ get: (k) => { try { return where().getItem(k); } catch { return null; } }, set: (k, v) => { try { if (v === null) where().removeItem(k); else where().setItem(k, v); } catch { /* in memory only */ } } });
const session = kept(() => sessionStorage); const local = kept(() => localStorage);

export const at = {
  state: null, heard: null, lost: false, door: false, ahead: 0, place: 'overview', aim: null,
  drafts: new Map(), open: new Set(), filters: {}, past: new Map(), nets: new Map(), sheet: null, notices: [], theme: local.get('sonde-theme') ?? 'system',
};
let draws = () => {}; export const redraw = () => draws(); export const drawsWith = (f) => { draws = f; };
export const say = (text) => { const box = document.getElementById('say'); box.textContent = ''; setTimeout(() => { box.textContent = text; }, 60); };

export const showTheme = () => { document.querySelector('meta[name="color-scheme"]').content = at.theme === 'system' ? 'light dark' : at.theme; };
export const chooseTheme = (theme) => { at.theme = theme; local.set('sonde-theme', theme === 'system' ? null : theme); showTheme(); redraw(); };

// --- the token, taken out of the address so that it is not shown nor copied with it ---
let token = session.get('token') ?? '';
export const takeToken = () => { if (!/^#[\w-]{20,}$/.test(location.hash)) return false; token = location.hash.slice(1); session.set('token', token); history.replaceState(null, '', `${location.pathname}#/overview`); return true; };
export const headers = () => (token ? { authorization: `Bearer ${token}` } : {});
const post = async (body) => {
  try { const r = await fetch('/api/action', { method: 'POST', headers: { 'content-type': 'application/json', ...headers() }, body: JSON.stringify(body), signal: AbortSignal.timeout(40_000) }); return await r.json(); } catch { return { refused: ['Sonde does not answer: is it still running?'] }; }
};

// --- the beat ---
const SAMPLES = 60;
const remember = (state) => {
  for (const d of state.domains) for (const g of d.groups) for (const f of g.facts) if (f.kind === 'gauge' && typeof f.value === 'number') { const list = at.past.get(f.id) ?? []; list.push(f.value); if (list.length > SAMPLES) list.shift(); at.past.set(f.id, list); }
  const now = performance.now(); at.nets = new Map(state.networks.map((n) => [n.id, { now: { ...n, at: now }, before: at.nets.get(n.id)?.now ?? null }]));
};
export const refresh = async () => {
  try {
    const r = await fetch('/api/state', { headers: headers(), signal: AbortSignal.timeout(8000) });
    if (r.status === 401) { at.door = true; at.state = null; redraw(); return; }
    if (!r.ok) throw new Error(String(r.status));
    const state = await r.json(); const ended = at.state && heldEnded(at.state, state); if (at.lost) say('Sonde answers again');
    Object.assign(at, { state, heard: new Date(), lost: false, door: false, ahead: aheadOf(state) }); remember(state);
    if (ended) { const a = actionOf(ended.entry, state); notify(ended.entry.state === 'failed' ? `${a.name} could not be put back: ${ended.entry.why ?? 'look at History'}` : `Nobody answered: ${a.name} is as it was`, null); }
  } catch { if (!at.lost) say('Sonde does not answer'); at.lost = true; }
  redraw();
};

// --- where the person is ---
export const hrefOf = (domain, row = null) => `#/${domain}${row ? `/${encodeURIComponent(row)}` : ''}`;
export const readPlace = () => { const [, place, row] = location.hash.match(/^#\/([a-z]+)(?:\/(.+))?$/) ?? []; let aim = null; try { aim = row ? decodeURIComponent(row) : null; } catch { /* an address cut in two */ } return { place: place ?? 'overview', aim }; };
export const go = (domain, row = null) => { const to = hrefOf(domain, row); if (location.hash === to) dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = to; };

// --- what was done, said once, with the way back ---
let count = 0;
export const notify = (text, undo, tone = 'good') => {
  const id = `n${count += 1}`; at.notices = [...at.notices.slice(-2), { id, text, undo, tone }]; say(undo ? `${text}. It can be undone.` : text); redraw();
  const leave = () => { const box = document.querySelector(`[data-notice="${id}"]`); if (box?.matches(':hover, :focus-within')) setTimeout(leave, 4000); else drop(id); };
  setTimeout(leave, undo ? 14_000 : 9000);
};
export const drop = (id) => { at.notices = at.notices.filter((n) => n.id !== id); redraw(); };

// --- a change: first the plan, then, asked again, the write ---
const sheet = () => document.getElementById('sheet');
export const ask = async (asked) => {
  const closed = isClosed(asked, at.state); const mine = { asked, model: closed ? closedOf(asked, at.state) : null, name: '', busy: false, failed: null }; at.sheet = mine; redraw();
  if (!sheet().open) sheet().showModal();
  document.getElementById('sheet-title')?.focus();
  if (!closed) await plan(mine);
};
const plan = async (mine) => { const r = await post({ ...mine.asked, apply: false }); if (at.sheet !== mine) return; mine.model = sheetOf(mine.asked, r, at.state); mine.busy = false; redraw(); };
export const keepIt = (keep) => { const mine = at.sheet; mine.asked = { ...mine.asked, keep }; if (mine.model.keep) mine.model = { ...mine.model, keep: { ...mine.model.keep, on: keep } }; redraw(); };
export const goOn = async () => { const mine = at.sheet; const knows = mine.name.trim(); if (knows !== mine.model.confirm) return; mine.asked = { ...mine.asked, knows }; mine.busy = true; redraw(); await plan(mine); document.getElementById('sheet-title')?.focus(); };
export const shut = () => { if (sheet().open) sheet().close(); at.sheet = null; redraw(); };
export const applyIt = async () => {
  const mine = at.sheet; if (mine.busy) return; mine.busy = true; redraw(); const { asked } = mine; at.notices = [];
  const r = await post({ ...asked, apply: true }); if (asked.verb === 'set') at.drafts.delete(asked.setting);
  if (r.refused) { if (at.sheet === mine) Object.assign(mine, { busy: false, failed: r.refused }); else notify(`Not done: ${r.refused[0]}`, null, 'bad'); await refresh(); return; }
  if (at.sheet === mine) shut();
  const text = doneOf(asked, r, at.state); await refresh();
  if (at.state?.held) { say(`${text}. Keep it? Without an answer in a minute, what was there comes back.`); document.getElementById('keep')?.focus(); return; }
  notify(text, asked.verb === 'undo' || r.undoable === false ? null : r.action);
};
// The answer to "Keep it?" is one press: the question was the sheet.
export const answer = async (yes) => {
  const { held } = at.state; if (!held || at.answering) return; at.answering = true; redraw(); const a = actionOf(at.state.actions.find((x) => x.id === held.action) ?? {}, at.state);
  const r = await post({ verb: yes ? 'keep' : 'undo', action: held.action, apply: true }); at.answering = false; await refresh();
  notify(r.refused ? `Not done: ${r.refused[0]}` : yes ? `${a.name}: it stays${r.kept ? ', and is kept after a restart' : r.keptWhy ? `, and is not kept after a restart: ${r.keptWhy}` : ''}` : `${a.name} is as it was`, yes && !r.refused ? held.action : null, r.refused ? 'bad' : 'good');
};
