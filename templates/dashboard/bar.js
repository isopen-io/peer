// The buttons above a text: they act on the surface where the caret is, or was last. One stop for the Tab key, then the
// arrows go from one button to the next.
import { address } from './blocks.mjs';
import { open, wrongLine } from './boxes.js';
import { h, patch } from './dom.js';
import { icon } from './icons.js';
import { onSurface, surface } from './rich.js';

const MAC = /Mac|iPhone|iPad/.test(navigator.platform ?? ''); const keys = (k, shift) => (MAC ? `⌘${shift ? '⇧' : ''}${k}` : `Ctrl+${shift ? 'Shift+' : ''}${k}`);
// "example.org" is an address too, and "ana@example.org" is one to write to.
export const addressMeant = (words) => { const t = words.trim(); if (t === '') return ''; return address(t) ?? address(/^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(t) ? `mailto:${t}` : /^[\w-]+(\.[\w-]+)+([/?#:]\S*)?$/.test(t) ? `https:${'//'}${t}` : ''); };
export const askLink = (now) => { let error = ''; return open((box) => h('form', { onsubmit: (e) => { e.preventDefault(); const to = addressMeant(e.target.elements.to.value); if (to === null) { error = 'this is not an address of the web, nor one to write to'; box.redraw(); return; } box.close(to); } },
  h('label', { for: 'link-to' }, 'Address'), h('input', { id: 'link-to', name: 'to', type: 'text', inputmode: 'url', autofocus: true, autocomplete: 'off', spellcheck: 'false', value: now, placeholder: 'example.org/page', 'aria-describedby': 'link-wrong' }), wrongLine(error, 'link-wrong'),
  h('div', { class: 'row end' }, now && h('button', { type: 'button', onclick: () => box.close('') }, 'Remove the link'), h('button', { type: 'button', onclick: () => box.close() }, 'Cancel'), h('button', { class: 'main' }, 'Set the link'))), { title: 'Link' }); };

export const KINDS = { text: 'Text', heading1: 'Title 1', heading2: 'Title 2', heading3: 'Title 3', heading4: 'Title 4', bullets: 'List', numbers: 'Numbered list', quote: 'Quote', code: 'Code' };
const TABLE = [['row', 'plus', 'Add a line below', 'Line'], ['column', 'plus', 'Add a column after', 'Column'], ['no-row', 'close', 'Remove this line', 'Line'], ['no-column', 'close', 'Remove this column', 'Column'], ['left', 'left', 'Align the column left'], ['center', 'center', 'Centre the column'], ['right', 'right', 'Align the column right'], ['no-table', 'trash', 'Remove the table']];

// The arrows inside a set of buttons, which is one stop for the Tab key.
export const roving = (e) => {
  const step = { ArrowRight: 1, ArrowLeft: -1, Home: -Infinity, End: Infinity }[e.key]; if (step === undefined || e.ctrlKey || e.metaKey || e.altKey) return; const all = [...e.currentTarget.querySelectorAll('button, select')].filter((b) => !b.disabled); const i = all.indexOf(document.activeElement); if (i < 0) return;
  e.preventDefault(); all[Number.isFinite(step) ? (i + step + all.length) % all.length : step > 0 ? all.length - 1 : 0].focus();
};
// → { redraw, end }. `kinds`: those that this text may hold; `more()`: what comes after, for who opens the bar.
export const bar = (node, { kinds = Object.keys(KINDS), rule = true, table = true, more = () => [] } = {}) => {
  let first = 0;
  const redraw = () => {
    if (!node.isConnected) return; const s = surface(); const now = s?.state() ?? { can: false }; const act = (what, value) => () => surface()?.act(what, value); let n = -1;
    const one = (name, label, on, { pressed, off, words } = {}) => { n += 1; return h('button', { type: 'button', key: label, class: words ? 'quiet worded' : 'quiet', tabindex: n === first ? 0 : -1, title: label, 'aria-label': label, 'aria-pressed': pressed === undefined ? undefined : pressed ? 'true' : 'false', disabled: Boolean(off), onclick: on }, icon(name), words); };
    const inCode = now.kind === 'code'; const look = now.look ?? {}; const words = kinds.filter((k) => !['bullets', 'numbers'].includes(k)); n += 1; const at = n;
    patch(node, [
      h('div', { class: 'tools', role: 'toolbar', 'aria-label': 'Writing', key: 'tools', onkeydown: roving, onfocusin: (e) => { const i = [...e.currentTarget.querySelectorAll('button, select')].indexOf(e.target); if (i >= 0 && i !== first) { first = i; redraw(); } },
        // The words that are chosen stay chosen while a button is pressed.
        onpointerdown: (e) => { if (e.target.closest('button')) e.preventDefault(); } },
      h('select', { 'aria-label': 'Kind of line', title: 'Kind of line', tabindex: at === first ? 0 : -1, disabled: !now.can || now.table, onchange: (e) => surface()?.act('kind', e.target.value) }, [...words, ...(now.kind && !words.includes(now.kind) ? [now.kind] : [])].map((k) => h('option', { key: k, value: k, selected: (now.kind ?? 'text') === k }, KINDS[k] ?? { table: 'Table', picture: 'Picture', rule: 'New page' }[k] ?? k))),
      h('span', { class: 'tool-set', key: 'look' }, one('bold', `Bold, ${keys('B')}`, act('bold'), { pressed: look.bold, off: inCode }), one('italic', `Italic, ${keys('I')}`, act('italic'), { pressed: look.italic, off: inCode }), one('strike', `Struck out, ${keys('X', true)}`, act('strike'), { pressed: look.strike, off: inCode }), one('code', `Code, ${keys('E')}`, act('code'), { pressed: look.code, off: inCode }), one('link', `Link, ${keys('K')}`, act('link'), { pressed: Boolean(look.link), off: inCode })),
      h('span', { class: 'tool-set', key: 'list' }, one('bullets', 'List', act('kind', 'bullets'), { pressed: now.kind === 'bullets', off: now.table }), one('numbers', 'Numbered list', act('kind', 'numbers'), { pressed: now.kind === 'numbers', off: now.table }), one('higher', 'Out by one step, Shift+Tab', act('out'), { off: !['bullets', 'numbers'].includes(now.kind) }), one('deeper', 'In by one step, Tab', act('in'), { off: !['bullets', 'numbers'].includes(now.kind) })),
      (table || rule) && h('span', { class: 'tool-set', key: 'put' }, table && one('table', 'Put a table', act('table'), { off: now.table }), rule && one('newpage', 'New page', act('rule'), { off: now.table })),
      h('span', { class: 'tool-set', key: 'back' }, one('undo', `Undo, ${keys('Z')}`, act('undo'), { off: !now.undo }), one('redo', `Do again, ${keys('Z', true)}`, act('redo'), { off: !now.redo })), more(one)),
      now.table && h('div', { class: 'tools in-table', role: 'toolbar', 'aria-label': 'This table', key: 'table', onkeydown: roving, onpointerdown: (e) => { if (e.target.closest('button')) e.preventDefault(); } }, TABLE.map(([what, name, label, text]) => h('button', { type: 'button', key: what, class: text ? 'quiet worded' : 'quiet', title: label, 'aria-label': label, 'aria-pressed': ['left', 'center', 'right'].includes(what) ? String(now.align === what) : undefined, onclick: act('table', what) }, icon(name), text))),
    ]);
  };
  const end = onSurface(redraw); redraw(); return { redraw, end };
};
