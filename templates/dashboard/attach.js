// What a person gives with their words: files of their computer, and documents that are already here. A file leaves the
// computer only when the message does, and what Peer has already is not sent twice.
import { open } from './boxes.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { presser } from './pieces.js';
import { change, GIVEN_UP, got } from './store.js';
import { GIVEN, kindByName, lookOf, shelfFound, shelfOf, sizeLine, tooMuch } from './shelf.js';
import { sentence } from './words.js';

const TAKEN = 'Word, PowerPoint, Excel, CSV, PDF, plain text, PNG, JPEG or WebP, 20 MB each at most.';
const LONG = 180_000;
// → { items: [{ key, name, kind, size, id?, file? }], error }
export const bag = (items = []) => ({ items, error: '' });
const keyOf = (f) => `${f.name}/${f.size}/${f.lastModified}`;
export const addTo = (b, files) => {
  b.error = ''; for (const f of files) { const why = tooMuch(f); if (why) { b.error = why; continue; } if (b.items.some((i) => i.key === keyOf(f))) continue; if (b.items.length >= GIVEN) { b.error = `${GIVEN} at most with a message`; break; } b.items.push({ key: keyOf(f), name: f.name, kind: kindByName(f.name), size: f.size, file: f }); }
};
// One file, as it is. → what Peer keeps of it, or GIVEN_UP
const post = (project, file) => change('send', `/files/${encodeURIComponent(project)}`, { bytes: file, name: file.name, what: `Send ${file.name}`, signal: AbortSignal.timeout(LONG) });
// → the ids of what is given, or null for whoever closed the box where the code goes. A file that went stays gone: trying again sends the others.
export const idsOf = async (b, project) => { for (const i of b.items) if (!i.id) { const made = await post(project, i.file); if (made === GIVEN_UP) return null; i.id = made.id; i.kind = made.kind; } return b.items.map((i) => i.id); };

// --- dropped and pasted --------------------------------------------------------------------------------
const holds = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
// `take(files)` for what is dropped on this part of the page, or pasted in it. Words that are pasted stay words.
export const catching = (take) => ({
  ondragover: (e) => { if (!holds(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; e.currentTarget.dataset.drop = ''; },
  ondragleave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) delete e.currentTarget.dataset.drop; },
  ondrop: (e) => { delete e.currentTarget.dataset.drop; if (!holds(e)) return; e.preventDefault(); take([...e.dataTransfer.files]); },
  onpaste: (e) => { const files = [...(e.clipboardData?.files ?? [])]; if (files.length === 0 || e.clipboardData.types.includes('text/plain')) return; e.preventDefault(); take(files); },
});
// A file that misses its place would replace the page.
for (const name of ['dragover', 'drop']) addEventListener(name, (e) => { if (holds(e)) { e.preventDefault(); if (name === 'dragover' && !e.target.closest?.('[data-drop]')) e.dataTransfer.dropEffect = 'none'; } });

// --- on the screen -------------------------------------------------------------------------------------
export const chips = (b, { redraw, busy = false } = {}) => [
  b.items.length > 0 && h('ul', { class: 'given', role: 'list', key: 'given', 'aria-label': 'What you give with it' }, b.items.map((i) => h('li', { key: i.key, class: 'gift' }, icon(lookOf(i.kind).icon), h('span', { class: 'gift-name' }, i.name), i.size && h('span', { class: 'soft small' }, sizeLine(i.size)),
    h('button', { type: 'button', class: 'quiet round', 'aria-label': `Do not give ${i.name}`, disabled: busy, onclick: () => { b.items = b.items.filter((x) => x !== i); b.error = ''; redraw(); } }, icon('close'))))),
  b.error && h('p', { class: 'wrong', role: 'alert', key: 'given wrong' }, icon('alert'), h('span', {}, sentence(b.error))),
];
const chooser = (id, take) => [h('input', { type: 'file', id, multiple: true, hidden: true, onchange: (e) => { take([...e.target.files]); e.target.value = ''; } }), h('button', { type: 'button', class: 'drop', onclick: () => document.getElementById(id).click() }, icon('clip'), h('span', {}, h('strong', {}, 'Choose files on this computer'), h('span', { class: 'soft small' }, `Or drop them here. ${TAKEN}`)))];

// The box where they are chosen: files of the computer, or documents of this project.
export const choose = async (b, project) => {
  let text = ''; const here = shelfOf(got('/papers.json')).filter((it) => it.project === project && it.from !== 'made' && !it.gone); const picked = new Set(b.items.flatMap((i) => (i.id ? [i.id] : [])));
  await open((box) => {
    const take = (files) => { addTo(b, files); box.close(); }; const found = shelfFound(here, { text }, {}); const used = b.items.filter((i) => !i.id).length;
    return h('form', { class: 'giving', ...catching(take), onsubmit: (e) => { e.preventDefault(); b.error = ''; b.items = [...b.items.filter((i) => !i.id || !here.some((it) => it.id === i.id)), ...here.filter((it) => picked.has(it.id)).map((it) => ({ key: it.id, id: it.id, name: it.title, kind: it.kind }))]; box.close(); } },
      h('div', { class: 'chooser' }, chooser('give-files', take)),
      here.length > 0 && h('fieldset', {}, h('legend', {}, 'Or documents that are here already'), here.length > 6 && h('label', { class: 'field-in' }, icon('search'), h('span', { class: 'unseen' }, 'Find a document'), h('input', { type: 'search', placeholder: 'Find a document', autocomplete: 'off', oninput: (e) => { text = e.target.value; box.redraw(); } })),
        h('div', { class: 'giving-list' }, found.map((it) => h('label', { class: 'tick', key: it.id }, h('input', { type: 'checkbox', checked: picked.has(it.id), disabled: !picked.has(it.id) && picked.size + used >= GIVEN, onchange: (e) => { if (e.target.checked) picked.add(it.id); else picked.delete(it.id); box.redraw(); } }), icon(lookOf(it.kind).icon), h('span', {}, h('strong', {}, it.title), h('span', { class: 'soft small' }, lookOf(it.kind).label)))), found.length === 0 && h('p', { class: 'soft' }, 'No document matches.'))),
      h('p', { class: 'soft small' }, 'Peer reads the words in them, or looks at the picture, and starts nothing that is inside.'),
      here.length > 0 && h('div', { class: 'row end stays' }, h('button', { type: 'button', onclick: () => box.close() }, 'Cancel'), h('button', { class: 'main' }, 'Give these')));
  }, { title: 'Give documents with your words', firm: true });
};

// The box that sends files to a project, without a session. → the files that Peer now has
export const sendBox = async ({ projects, project, files = [], me }) => {
  const b = bag(); addTo(b, files); let to = projects.some((p) => p.project === project) ? project : projects[0]?.project; const done = [];
  await open((box) => {
    const press = box.press ??= presser(() => box.redraw()); const take = (more) => { addTo(b, more); box.redraw(); }; const busy = press.busy !== null;
    const send = (e) => { e.preventDefault(); press.run('send', async () => { while (b.items.length > 0) { const made = await post(to, b.items[0].file); if (made === GIVEN_UP) return; done.push(made); b.items.shift(); box.redraw(); } box.close(); }); };
    return h('form', { class: 'giving', ...catching(take), onsubmit: send }, projects.length > 1 && h('div', { class: 'field' }, h('label', { for: 'send-to' }, 'Repository'), h('select', { id: 'send-to', disabled: busy, onchange: (e) => { to = e.target.value; } }, projects.map((p) => h('option', { key: p.project, value: p.project, selected: p.project === to }, p.repo)))),
      h('div', { class: 'chooser' }, chooser('send-files', take)), chips(b, { redraw: () => box.redraw(), busy }), done.length > 0 && h('p', { class: 'soft small', role: 'status' }, `Sent: ${done.map((f) => f.name).join(', ')}`), press.error && h('p', { class: 'wrong', role: 'alert' }, icon('alert'), h('span', {}, press.error)),
      h('p', { class: 'soft small' }, me.may.includes('read') ? 'Whoever reads the sessions of this machine sees them.' : 'You see them, and whoever reads the sessions of this machine.', ' To have Peer start from one, give it with your words in a session.'),
      h('div', { class: 'row end stays' }, h('button', { type: 'button', onclick: () => box.close() }, done.length > 0 ? 'Close' : 'Cancel'), h('button', { class: 'main', disabled: busy || b.items.length === 0 }, icon('send'), busy ? 'Sending' : b.items.length > 1 ? `Send ${b.items.length} files` : 'Send')));
  }, { title: 'Send a file', firm: true });
  return done;
};
