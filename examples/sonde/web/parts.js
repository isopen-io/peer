// THE SMALL PIECES every place uses: a mark of state, a meter, a dial, a line of the last minutes, a disclosure.
import { h } from './dom.js';
import { icon } from './icons.js';
import { at, go, hrefOf, redraw } from './store.js';
import { levelOf, targetOf } from './watch.js';
import { spoken } from './words.js';

const TONE = { good: 'good', warn: 'warn', bad: 'bad', calm: 'wait', main: 'note' };
export const pill = (tone, text, drawing = TONE[tone]) => h('span', { class: 'pill', 'data-tone': tone }, icon(drawing), text);
export const note = (tone, drawing, ...children) => h('div', { class: 'note', 'data-tone': tone }, icon(drawing), h('div', {}, ...children));
export const code = (text) => h('code', {}, text);
// A long path breaks after a slash, never in the middle of a name when there is another way.
export const path = (text, more = {}) => h('span', { class: 'mono', ...more }, String(text).split(/(?<=\/)/).flatMap((p, i) => (i === 0 ? [p] : [h('wbr', { key: `w${i}` }), p])));
export const tile = (domain) => h('span', { class: 'tile', 'data-domain': domain }, icon(domain));
export const button = (text, onclick, { drawing, kind = '', ...more } = {}) => h('button', { type: 'button', class: kind, onclick, ...more }, drawing && icon(drawing), text);

const partOf = (value, max) => (max > 0 ? Math.max(0, Math.min(1, value / max)) : 0);
const meterProps = (f) => ({ role: 'meter', 'aria-label': f.name, 'aria-valuemin': 0, 'aria-valuemax': f.max, 'aria-valuenow': Math.min(f.value, f.max), 'aria-valuetext': `${spoken(f.value, f.unit)}${f.state === 'bad' ? ', too high or too low' : f.state === 'warn' ? ', worth a look' : ''}` });
export const bar = (f) => h('div', { class: 'bar', 'data-tone': f.state ?? 'main', vars: { part: partOf(f.value, f.max).toFixed(4) }, ...meterProps(f) }, h('i', {}));

// The dial of an instrument: an arc of 240 degrees with its marks. The needle's place moves, the drawing stays.
const ARC = 'M15.36 76a40 40 0 1 1 69.28 0';
export const dial = (f) => {
  const [value, unit] = [typeof f.value === 'number' ? f.value.toLocaleString('en', { maximumFractionDigits: f.value < 10 ? 2 : 0 }) : f.value, f.unit];
  return h('div', { class: 'dial', 'data-tone': f.state ?? 'main', ...(f.max ? meterProps(f) : {}), vars: { part: partOf(f.value, f.max).toFixed(4) } },
    h('svg', { viewBox: '0 0 100 84', 'aria-hidden': 'true' }, h('path', { class: 'marks', d: 'M7.57 80.5a49 49 0 1 1 84.86 0', pathLength: 100 }), h('path', { class: 'ground', d: ARC, pathLength: 100 }), h('path', { class: 'now', d: ARC, pathLength: 100 })),
    h('p', { class: 'dial-value' }, h('strong', {}, value), unit && h('span', {}, unit)));
};

// The last two minutes, drawn small. Too flat a line is not made to look like a mountain.
export const trail = (id) => {
  const list = at.past.get(id) ?? []; if (list.length < 2) return h('span', { class: 'trail' });
  const [low, high] = [Math.min(...list), Math.max(...list)]; const middle = (low + high) / 2; const half = Math.max(middle * 0.04, (high - low) / 2, 0.5); const wide = Math.max(list.length - 1, 14);
  const points = list.map((v, i) => `${(100 - ((list.length - 1 - i) / wide) * 100).toFixed(1)},${(13 - ((v - middle) / half) * 10).toFixed(1)}`).join(' ');
  return h('span', { class: 'trail' }, h('svg', { viewBox: '0 0 100 26', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, h('polyline', { points })));
};

// A line that opens: the whole head is the button, and what it holds is only made when it is open.
export const toggled = (id) => { if (at.open.has(id)) at.open.delete(id); else at.open.add(id); redraw(); };
export const folds = (id, head, body, more = {}) => {
  const open = at.open.has(id); const inside = `in-${id}`;
  return h('li', { key: id, 'data-row': id, class: 'fold', ...more }, h('button', { type: 'button', class: 'fold-head', 'aria-expanded': String(open), 'aria-controls': open ? inside : undefined, onclick: () => toggled(id) }, ...head, icon('down', { class: 'icon turn' })), open && h('div', { class: 'fold-body', id: inside }, body()));
};

export const field = (id, label, placeholder, changed = redraw) => h('label', { class: 'field-in' }, h('span', { class: 'unseen' }, label), icon('search'), h('input', { type: 'search', placeholder, autocomplete: 'off', spellcheck: 'false', value: at.filters[id] ?? '', oninput: (e) => { at.filters[id] = e.target.value; changed(); } }));
export const picks = (id, label, options, chosen = at.filters[id] ?? options[0][0]) => h('div', { class: 'segments', role: 'group', 'aria-label': label }, options.map(([value, text]) => h('button', { type: 'button', key: value, 'aria-pressed': String(value === chosen), onclick: () => { at.filters[id] = value; redraw(); } }, text)));
export const empty = (drawing, title, text, more) => h('div', { class: 'empty' }, h('span', { class: 'empty-icon' }, icon(drawing)), h('h2', {}, title), h('p', {}, text), more);
export const loading = () => h('div', { class: 'loading', 'aria-busy': 'true' }, h('p', { class: 'unseen' }, 'Reading the machine'), ...[0, 1, 2, 3].map((i) => h('div', { class: 'bone', key: `b${i}` })));

// What wants looking at: each line leads to what it speaks of.
export const looks = (state, lines, own) => h('ul', { class: 'looks', role: 'list' }, lines.map((l) => {
  const domain = own ?? l.domain; const to = targetOf(state, l, domain); const level = levelOf(state, l, domain);
  return h('li', { key: `${domain} ${l.text}` }, h('a', { href: hrefOf(to.domain, to.row), onclick: (e) => { e.preventDefault(); go(to.domain, to.row); } }, own ? icon(TONE[level], { class: 'icon', 'data-tone': level }) : tile(domain),
    h('span', { class: 'look-text' }, l.text, (!own || level === 'bad') && h('span', { class: 'look-sub' }, !own && h('small', {}, state.domains.find((d) => d.id === domain)?.name), level === 'bad' && pill('bad', 'Look now'))), icon('next')));
}));
