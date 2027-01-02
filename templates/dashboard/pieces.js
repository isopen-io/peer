// The small parts that every place uses: a state with its icon and its word, an age, the steps of a task, a figure, an
// empty place, a place not read yet.
import { toast } from './boxes.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { now, wrong } from './store.js';
import { sentence, spent, track, when } from './words.js';

export const pill = ({ tone, icon: name, text }, more = {}) => h('span', { class: 'pill', 'data-tone': tone, ...more }, icon(name), h('span', {}, text));
const DAY = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
export const exact = (at) => (when(at) === null ? '' : DAY.format(new Date(when(at))));
// "4 min", with the hour itself for who points at it.
export const age = (since, { before = '', after = '' } = {}) => (when(since) === null ? null : h('time', { datetime: new Date(when(since)).toISOString(), title: exact(since) }, before, spent(now() - when(since)), after));

// The bar for a glance, the list for a screen reader; `named` writes each step out.
export const steps = (task, { named = false } = {}) => {
  const all = track(task); if (all.length === 0) return null; const at = all.findIndex((s) => s.state === 'now');
  return h('ol', { class: named ? `steps named${all.length > 8 ? ' many' : ''}` : 'steps', 'aria-label': at < 0 ? 'Steps, all done' : `Steps: ${all[at].name}, ${at + 1} of ${all.length}` },
    all.map((s, i) => h('li', { key: s.name, 'data-state': s.state, 'data-late': i >= all.length / 2 ? '' : undefined, 'aria-current': s.state === 'now' ? 'step' : undefined, 'data-stopped': task.stopped ? '' : undefined }, h('span', { class: named ? '' : 'unseen' }, s.name))));
};
export const stepWord = (task) => { const all = track(task); const at = all.findIndex((s) => s.state === 'now'); return at < 0 ? null : `step ${at + 1} of ${all.length}`; };

export const empty = (name, title, text, ...more) => h('div', { class: 'empty' }, h('span', { class: 'empty-icon' }, icon(name)), h('h2', {}, title), h('p', {}, text), more);
export const loading = (n = 3, word = 'Reading') => h('div', { class: 'loading', role: 'status' }, h('span', { class: 'unseen' }, word), Array.from({ length: n }, (_, i) => h('div', { class: 'bone', key: i })));
export const trouble = (text, next) => h('div', { class: 'note', 'data-tone': 'bad' }, icon('alert'), h('div', {}, h('p', {}, h('strong', {}, sentence(text))), next && h('p', { class: 'soft' }, next)));
export const note = (tone, name, ...inside) => h('div', { class: 'note', 'data-tone': tone }, icon(name), h('div', {}, inside));
// A part of a place, with its heading and what stands beside it.
export const panel = (id, heading, more, ...inside) => h('section', { class: 'panel', key: id, 'data-panel': id, 'aria-labelledby': `p-${id}` }, h('header', {}, h('h2', { id: `p-${id}` }, heading), more), inside);
export const title = (text, ...more) => h('div', { class: 'title' }, h('h1', { tabindex: -1 }, text), more);

// One press, one change: the button rests until the answer, and what went wrong is said beside it. A button at rest, or gone,
// lets go of the keyboard: it comes back to the button, or to `next`, the first of these that is on the screen.
const land = (from, next) => { for (const node of [from, ...next.map((n) => document.querySelector(n))]) { if (document.activeElement && document.activeElement !== document.body) return; if (node?.isConnected && !node.disabled) node.focus({ preventScroll: true }); } };
export const presser = (redraw) => {
  const p = { busy: null, error: '', at: null };
  p.run = async (name, work, next = []) => { if (p.busy) return; const from = document.activeElement; p.busy = name; p.at = name; p.error = ''; redraw(); try { await work(); } catch (e) { p.error = wrong(e); } finally { p.busy = null; redraw(); land(from, [...next, '#content h1']); } };
  return p;
};

// A menu opens under its button, wherever the page is.
const under = (e) => { if (e.newState !== 'open') return; const r = document.querySelector(`[popovertarget="${e.target.id}"]`).getBoundingClientRect(); e.target.style.top = `${r.bottom + 6}px`; e.target.style.right = `${Math.max(8, innerWidth - r.right)}px`; };
export const menu = (id, name, label, items) => [h('button', { type: 'button', class: 'quiet', popovertarget: id, 'aria-label': label, title: label, key: `${id} button` }, icon(name), h('span', { class: 'wide-only' }, label)), h('div', { id, popover: 'auto', class: 'menu under', key: id, onbeforetoggle: under }, items)];
export const row = (name, words, onclick, more = {}) => h('button', { type: 'button', class: 'quiet', key: words, onclick: (e) => { e.currentTarget.closest('[popover]')?.hidePopover?.(); onclick(); }, ...more }, icon(name), words);
// A file that Peer answered goes to the folder where this browser puts what it is given.
export const bytesIn = (file) => new Blob([Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0))], { type: file.type });
export const keepFile = (file) => { const link = document.createElement('a'); link.href = URL.createObjectURL(bytesIn(file)); link.download = file.name; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 60_000); };
// The ways into a machine that are open: Sonde, and a terminal (waysOf, in words.js).
export const ways = (list, name) => list.some((w) => w.to) && h('p', { class: 'card-ways', key: 'ways' }, list.filter((w) => w.to).map((w) => h('a', { key: w.word, href: w.to, 'aria-label': w.word === 'Sonde' ? `Sonde, the machine of ${name}` : `Terminal of ${name}` }, icon(w.icon), w.word)));
// A command to type at the machine, with what copies it.
export const command = (text) => h('span', { class: 'command', key: text }, h('code', { tabindex: 0 }, text), h('button', { type: 'button', class: 'quiet round', 'aria-label': `Copy: ${text}`, title: 'Copy', onclick: async () => { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Select it and copy it'); } } }, icon('copy')));
