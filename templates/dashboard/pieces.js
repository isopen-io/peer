// The small parts that every place uses: a state with its icon and its word, an age, the steps of a task, a figure, an
// empty place, a place not read yet.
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
  return h('ol', { class: named ? 'steps named' : 'steps', 'aria-label': at < 0 ? 'Steps, all done' : `Steps: ${all[at].name}, ${at + 1} of ${all.length}` },
    all.map((s) => h('li', { key: s.name, 'data-state': s.state, 'aria-current': s.state === 'now' ? 'step' : undefined, 'data-stopped': task.stopped ? '' : undefined }, h('span', { class: named ? '' : 'unseen' }, s.name))));
};
export const stepWord = (task) => { const all = track(task); const at = all.findIndex((s) => s.state === 'now'); return at < 0 ? null : `step ${at + 1} of ${all.length}`; };

export const empty = (name, title, text, ...more) => h('div', { class: 'empty' }, h('span', { class: 'empty-icon' }, icon(name)), h('h2', {}, title), h('p', {}, text), more);
export const loading = (n = 3, word = 'Reading') => h('div', { class: 'loading', role: 'status' }, h('span', { class: 'unseen' }, word), Array.from({ length: n }, (_, i) => h('div', { class: 'bone', key: i })));
export const trouble = (text, next) => h('div', { class: 'note', 'data-tone': 'bad' }, icon('alert'), h('div', {}, h('p', {}, h('strong', {}, sentence(text))), next && h('p', { class: 'soft' }, next)));
export const note = (tone, name, ...inside) => h('div', { class: 'note', 'data-tone': tone }, icon(name), h('div', {}, inside));
export const title = (text, ...more) => h('div', { class: 'title' }, h('h1', { tabindex: -1 }, text), more);

// One press, one change: the button rests until the answer, and what went wrong is said beside it.
export const presser = (redraw) => {
  const p = { busy: null, error: '', at: null };
  p.run = async (name, work) => { if (p.busy) return; p.busy = name; p.at = name; p.error = ''; redraw(); try { await work(); } catch (e) { p.error = wrong(e); } finally { p.busy = null; redraw(); } };
  return p;
};
