// The boxes that open over the page: a code, a question before something ends, a form. Built with <dialog>: the browser
// keeps the focus inside, closes on Escape, and gives the focus back.
import { h, patch } from './dom.js';
import { icon } from './icons.js';
import { codesFrom } from './store.js';
import { sentence } from './words.js';

let count = 0;
// `inside(box)` describes the content, `box.redraw()` describes it again. → what `box.close(value)` is given, null on Escape.
export const open = (inside, { title, wide = false, bare = false, firm = false } = {}) => new Promise((done) => {
  const node = document.createElement('dialog'); const id = `box-${count += 1}`; let value = null;
  node.className = bare ? 'box bare' : wide ? `box wide ${wide === true ? '' : wide}`.trim() : 'box'; node.setAttribute('closedby', firm ? 'closerequest' : 'any'); node.setAttribute(bare ? 'aria-label' : 'aria-labelledby', bare ? title : id);
  const box = { node, close: (v = null) => { value = v; node.close(); }, redraw: () => patch(node, bare ? inside(box) : [
    h('header', { class: 'box-head' }, h('h1', { id }, title), h('button', { type: 'button', class: 'quiet round', 'aria-label': 'Close', onclick: () => box.close() }, icon('close'))), inside(box)]) };
  node.addEventListener('close', () => { node.remove(); done(value); });
  // A form is not lost to a click beside it. Safari closes only on Escape without this.
  if (!firm && !('closedBy' in HTMLDialogElement.prototype)) { let outside = false; const out = (e) => { const r = node.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; }; node.addEventListener('pointerdown', (e) => { outside = out(e); }); node.addEventListener('pointerup', (e) => { if (outside && out(e)) box.close(); }); }
  document.body.append(node); box.redraw(); node.showModal();
});
export const closeAll = () => document.querySelectorAll('dialog[open]').forEach((d) => d.close());

export const digits = (more = {}) => h('input', { class: 'digits', type: 'text', name: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9]{6}', maxlength: 6, required: true, ...more });
export const wrongLine = (text, id) => h('p', { class: 'wrong', id, role: 'alert' }, text && [icon('alert'), h('span', {}, sentence(text))]);

// Closed: too many wrong codes. The words say what to do, and nothing is asked.
const noCode = ({ what, error }) => open((box) => [what && h('p', { class: 'soft' }, `${what}: not done.`), wrongLine(error, 'code-wrong'), h('div', { class: 'row end' }, h('button', { type: 'button', class: 'main', autofocus: true, onclick: () => box.close() }, 'Close'))], { title: 'No code is taken now' });
const askCode = ({ what, error, closed }) => closed ? noCode({ what, error }) : open((box) => h('form', { onsubmit: (e) => { e.preventDefault(); box.close(e.target.elements.code.value); } },
  h('p', { class: 'soft', id: 'code-what' }, what ? [h('strong', {}, `${what}.`), ' '] : '', 'Type the 6 digits your authenticator app shows now. Each code serves once.'),
  h('label', { for: 'code', class: 'unseen' }, 'Your code'), digits({ id: 'code', autofocus: true, 'aria-describedby': 'code-what code-wrong', 'aria-invalid': error ? 'true' : undefined, oninput: (e) => { if (/^\d{6}$/.test(e.target.value)) e.target.form.requestSubmit(); } }),
  wrongLine(error, 'code-wrong'),
  h('div', { class: 'row end' }, h('button', { type: 'button', onclick: () => box.close() }, 'Cancel'), h('button', { class: 'main' }, 'Confirm'))), { title: 'Your code' });
codesFrom(askCode);

// Something that ends does not start with the focus on the button that ends it.
export const sure = ({ title, text, yes }) => open((box) => [
  h('p', { class: 'soft' }, text),
  h('div', { class: 'row end' }, h('button', { type: 'button', autofocus: true, onclick: () => box.close(false) }, 'Keep it'), h('button', { type: 'button', class: 'ends', onclick: () => box.close(true) }, yes)),
], { title });

let gone;
export const toast = (text) => { const node = document.getElementById('toast'); clearTimeout(gone); node.textContent = text; node.dataset.on = ''; gone = setTimeout(() => { delete node.dataset.on; }, 4000); document.getElementById('announce').textContent = text; };
