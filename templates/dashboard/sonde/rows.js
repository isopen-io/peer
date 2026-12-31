// THE ROWS OF A DOMAIN: a fact, drawn by its kind, and a setting, with the control its kind calls for.
import { arrows, h } from './dom.js';
import { icon } from './icons.js';
import { bar, button, code, pill, trail } from './parts.js';
import { ask, at, redraw } from './store.js';
import { changed } from './watch.js';
import { choicesOf, controlOf, nameIn, rangeOf, spoken, upper, valueOf, wrongWith } from './words.js';

const plainText = (v) => /^[^\s]*[\d_/=.:-][^\s]*$/.test(v) || v.includes('=');
const said = (v) => (plainText(String(v)) && String(v).length > 3 ? h('span', { class: 'mono' }, v) : v);
export const factRow = (f, { name = f.name, more = null } = {}) => {
  const title = h('div', { class: 'row-name' }, h('span', {}, name), f.detail && h('small', {}, f.detail)); const props = { key: f.id, 'data-row': f.id, 'data-kind': f.kind };
  if (f.kind === 'gauge' || f.kind === 'bar') return h('li', { class: 'row metered', ...props }, title, f.kind === 'gauge' ? trail(f.id) : null, f.max ? bar(f) : h('span', { class: 'bar-none' }), h('div', { class: 'row-value' }, f.state && f.state !== 'good' ? icon(f.state, { class: 'icon', 'data-tone': f.state }) : null, spoken(f.value, f.unit)));
  if (f.kind === 'list') { const list = [f.value].flat(); return h('li', { class: 'row', ...props }, title, h('div', { class: 'row-value many' }, list.length === 0 ? h('span', { class: 'soft' }, 'none') : list.map((x, i) => h('span', { key: `${i}${x}`, class: 'mono' }, x)))); }
  const text = spoken(f.value, f.unit);
  if (f.kind === 'state') return h('li', { class: `row${text.length > 26 ? ' long' : ''}`, ...props }, title, h('div', { class: 'row-value' }, f.state ? pill(f.state, upper(text)) : upper(text)));
  return h('li', { class: `row${text.length > 38 ? ' long' : ''}`, ...props }, title, h('div', { class: 'row-value' }, said(text), more));
};

// Arrows move among the choices, and only a press chooses: a change opens a sheet, and nobody wants one at each arrow.
const segments = (s) => {
  const list = choicesOf(s); const now = Math.max(0, list.indexOf(s.value));
  return h('div', { class: 'segments', role: 'radiogroup', 'aria-label': s.name, onkeydown: (e) => arrows(e, 'button') }, list.map((v, i) => h('button', { type: 'button', role: 'radio', key: String(v), 'aria-checked': String(v === s.value), tabindex: i === now ? 0 : -1, onclick: () => v !== s.value && ask({ verb: 'set', setting: s.id, value: v }) }, spoken(v))));
};
const list = (s) => h('span', { class: 'select' }, h('select', {
  'aria-label': s.name, value: s.value ?? '', onchange: (e) => { const { value } = e.target; e.target.value = s.value ?? ''; if (value !== s.value) ask({ verb: 'set', setting: s.id, value }); },
  // An arrow on a closed list would choose at once: it opens the list instead.
  onkeydown: (e) => { if (/^Arrow/.test(e.key) && e.target.tagName === 'SELECT' && e.target.showPicker && !e.target.matches(':open')) { e.preventDefault(); try { e.target.showPicker(); } catch { /* the browser opens it its own way */ } } },
}, s.value === null && h('option', { value: '', disabled: true }, 'several values'), s.values.map((v) => h('option', { value: v, key: v }, v))), icon('down'));
const onOff = (s) => h('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': String(s.value === true), 'aria-label': s.name, onclick: () => ask({ verb: 'set', setting: s.id, value: s.value !== true }) }, h('span', { class: 'switch-word', 'aria-hidden': 'true' }, spoken(s.value)), h('i', {}));

const numberIn = (s, slides) => {
  const draft = at.drafts.get(s.id); const real = typeof s.value === 'number' ? String(s.value) : ''; const text = draft ?? real; const waits = draft !== undefined && draft !== real; const wrong = waits ? wrongWith(s, text) : null;
  const { min, max, step = 1, unit } = s.values; const put = (v) => { if (v === real) at.drafts.delete(s.id); else at.drafts.set(s.id, v); redraw(); };
  const send = () => { if (waits && !wrong) ask({ verb: 'set', setting: s.id, value: Number(text) }); }; const back = (e) => { if (e.key === 'Escape' && waits) { e.preventDefault(); put(real); } if (e.key === 'Enter') send(); };
  return h('div', { class: 'number', 'data-waits': waits },
    slides && h('input', { type: 'range', min, max, step, 'aria-label': `${s.name}, slider`, vars: { part: ((Number(text) - min) / (max - min) || 0).toFixed(4) }, value: text === '' ? min : text, oninput: (e) => put(e.target.value), onkeydown: back }),
    h('span', { class: 'typed' }, h('input', { type: 'text', inputmode: min < 0 ? 'text' : 'numeric', autocomplete: 'off', size: Math.max(4, Math.min(9, String(max).length)), 'aria-label': `${s.name}, ${rangeOf(s)}`, 'aria-invalid': wrong ? 'true' : undefined, placeholder: real === '' ? spoken(s.value) : undefined, value: text, oninput: (e) => put(e.target.value.trim()), onkeydown: back }), unit && h('span', { class: 'unit' }, unit)),
    waits && h('span', { class: 'number-act' }, wrong ? h('span', { class: 'wrong' }, wrong) : button('Change…', send, { kind: 'main' }), button('Cancel', () => put(real), { kind: 'quiet' })), !waits && h('small', { class: 'range' }, rangeOf(s)));
};
const CONTROL = { switch: onOff, segments, list, slider: (s) => numberIn(s, true), field: (s) => numberIn(s, false), text: (s) => code(valueOf(s)) };

export const settingRow = (s, { group, saved } = {}) => {
  // In a saved state nothing can be written: the sheet says so, and the control still shows what it may take.
  const stuck = !s.writable && !saved; const was = changed(s); const kind = controlOf(s);
  return h('li', { class: 'row setting', key: s.id, 'data-row': s.id, 'data-control': stuck ? 'text' : kind },
    h('div', { class: 'row-name' }, h('h3', {}, nameIn(group, s.name)), h('p', {}, s.help),
      h('p', { class: 'marks' }, was && pill('warn', `Changed since startup: was ${valueOf(s, s.boot)}`, 'undo'),
        h('span', { class: 'lasts' }, icon(s.lasts === 'kept' ? 'kept' : 'until'), s.lasts === 'kept' ? 'Kept after a restart' : 'Until restart'), h('span', { class: 'mono from', title: s.source }, s.source))),
    h('div', { class: 'row-control' }, stuck ? h('div', { class: 'stuck' }, h('strong', {}, valueOf(s)), h('span', {}, icon('lock'), h('span', {}, `Cannot be changed: ${s.why}`))) : CONTROL[kind](s)));
};
