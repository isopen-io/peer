// A document, on the page it will have: its title and who wrote it, then the text itself.
import { blocksOf, textOf } from './blocks.mjs';
import { blocksFrom, linesFrom } from './lines.mjs';
import { askLink, bar } from './bar.js';
import { h, patch } from './dom.js';
import { rich } from './rich.js';

// The colour of the file on the paper of the page, which stays white when the page is dark: it is what the file will show.
export const coloured = (node, settings) => { node.style.setProperty('--accent', /^#[0-9a-f]{6}$/i.test(settings.accent ?? '') ? settings.accent : '#1F4E79'); node.style.setProperty('--type', /^[\p{L}\p{N} -]{1,40}$/u.test(settings.font ?? '') ? `"${settings.font}", Calibri, Carlito, var(--sans)` : 'Calibri, Carlito, var(--sans)'); };
const FIELDS = [['title', 'Title', 200, 'Title'], ['subtitle', 'Subtitle', 300, 'Subtitle'], ['author', 'Author', 200, 'Who wrote it'], ['date', 'Date', 60, 'Date']];

// → what every editor of this page gives: { pieces, put, focus, end }. `settings`: the object that is changed in place.
export const writeText = (node, { open, still, changed }) => {
  let { settings } = open; let text = null; let tools = null; const head = document.createElement('div'); const body = document.createElement('div'); const buttons = document.createElement('div'); const page = document.createElement('div'); const paper = document.createElement('div');
  head.className = 'page-head'; page.className = 'page'; paper.className = 'pages'; buttons.className = 'bar'; page.append(head, body); paper.append(page); if (!still) node.append(buttons); node.append(paper);
  const headed = () => { coloured(page, settings); page.lang = typeof settings.language === 'string' ? settings.language : 'en'; page.dataset.size = settings.page === 'letter' ? 'letter' : 'a4';
    // What is empty is offered while the text is being written, and does not show in the file.
    patch(head, [FIELDS.slice(0, 2), FIELDS.slice(2)].map((some, i) => h('div', { class: i === 0 ? 'page-top' : 'page-about', key: i, 'data-empty': some.every(([k]) => !settings[k]) ? '' : undefined }, some.map(([k, label, most, hint]) => h('input', { key: k, class: `page-${k}`, type: 'text', 'aria-label': label, placeholder: still ? '' : hint, maxlength: most, value: String(settings[k] ?? ''), readonly: still, oninput: (e) => { settings[k] = e.target.value; changed({ settings: true }); }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); text.focus(); } } }))))); };
  headed(); text = rich(body, { lines: linesFrom(blocksOf(open.body)), label: 'Text of the document', still, askLink, placeholder: 'Write here. "# " makes a title, "- " a list.', changed: () => changed() });
  if (!still) tools = bar(buttons, { kinds: ['text', 'heading1', 'heading2', 'heading3', 'heading4', 'quote', 'code', 'bullets', 'numbers'] });
  return {
    pieces: () => ({ settings, body: textOf(blocksFrom(text.lines())) }), focus: () => text.focus(),
    // Somebody else's words take the place of these, and the caret stays where it can.
    put: (next) => { settings = next.settings; for (const input of head.querySelectorAll('input')) { const k = FIELDS.find(([name]) => input.classList.contains(`page-${name}`))[0]; if (input.value !== String(settings[k] ?? '')) input.value = String(settings[k] ?? ''); } headed(); if (textOf(blocksFrom(text.lines())) !== textOf(blocksOf(next.body))) text.set(linesFrom(blocksOf(next.body))); },
    end: () => tools?.end(),
  };
};
