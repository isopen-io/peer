// Asking for a change in words, under a document: the line where it is said, what the model is doing with it, and what it
// wrote, beside what is there. Nothing takes the place of a text before the person has said so.
import { wrongLine, toast } from './boxes.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { loading, note, presser, trouble } from './pieces.js';
import { call, change, GIVEN_UP, got, redraw, S, wrong } from './store.js';
import { changesIn, inWords, isOwn, mayWrite, ownsIt, WAITS } from './shelf.js';
import { hashOf, many } from './words.js';

const words = new Map(); const read = new Map(); const press = presser(() => redraw());
const keyOf = (it) => `${it.project}/${it.id}`; const at = (a, more = '') => `/asks/${encodeURIComponent(a.project)}/${encodeURIComponent(a.id)}${more}`;
const askFor = (it) => (got('/papers.json')?.asks ?? []).filter((a) => a.project === it.project && a.of === it.id).at(-1) ?? null;
// The new text is asked for once it is there: the list holds none.
const textOf = (a) => {
  const key = keyOf(a); if (read.has(key)) return read.get(key); const one = { text: null, error: null }; read.set(key, one);
  call(at(a)).then((x) => { one.text = x.text; }, (e) => { one.error = wrong(e); setTimeout(() => read.delete(key), 5000); }).finally(() => redraw()); return one;
};

const send = (it, before) => press.run('ask', async () => {
  const said = (words.get(keyOf(it)) ?? '').trim(); if (said === '') return; if (before && await before() === false) return;
  if (await change('ask', `/asks/${encodeURIComponent(it.project)}`, { body: { of: it.id, words: said }, what: 'Ask for this change' }) === GIVEN_UP) return; words.delete(keyOf(it));
});
const close = (a, again) => press.run('close', async () => { if (await change('ask', at(a, '/close'), { what: 'Leave this change' }) === GIVEN_UP) return; if (again) words.set(`${a.project}/${a.of}`, a.words); });
const quoted = (a) => h('q', { class: 'asked' }, a.words);
const button = (label, onclick, main = false) => h('button', { type: 'button', key: label, class: main ? 'main' : '', disabled: press.busy !== null, onclick }, label);

// What is said above the document of a change that was asked. `keep`: what to do with the text once it is chosen.
export const askSays = (it) => {
  const a = askFor(it); if (!a) return press.error ? wrongLine(press.error) : null; const loop = got('/papers.json')?.loop; const wrongs = press.error && wrongLine(press.error);
  if (a.state === 'waits') return note('think', loop === 'running' ? 'dots' : 'clock', h('p', { role: 'status' }, h('strong', {}, WAITS[loop] ?? WAITS.off), ' ', quoted(a)), wrongs, h('div', { class: 'row' }, button('Give it up', () => close(a))));
  if (a.state === 'failed') return note('bad', 'alert', h('p', {}, h('strong', {}, 'Nothing was changed.'), ' ', a.problem), h('p', { class: 'soft small' }, quoted(a)), wrongs, h('div', { class: 'row' }, button('Say it another way', () => close(a, true)), button('Leave it', () => close(a))));
  if (a.state !== 'done') return wrongs; const same = a.made === a.of;
  return note('good', 'check', h('p', {}, h('strong', {}, same ? 'Its first text is written.' : 'It is written, and it is in your documents.'), ' ', quoted(a)), a.note && h('p', { class: 'soft small' }, a.note), wrongs, h('div', { class: 'row' }, !same && h('a', { class: 'button main', href: hashOf('papers', a.project, a.made) }, 'Open it'), button(same ? 'Thank you' : 'Close', () => close(a))));
};
// Whether a new text is there to be looked at: it then stands in place of the document.
export const isReady = (it) => askFor(it)?.state === 'ready';
const line = (l, i) => h('div', { key: i, class: 'line', 'data-was': l.was }, h('span', { class: 'unseen' }, { gone: 'Removed: ', new: 'Added: ', same: '' }[l.was]), h('span', { class: 'sign', 'aria-hidden': 'true' }, { gone: '−', new: '+', same: '' }[l.was]), h('span', {}, l.text || ' '));
// `now`: { text, revision }; `settle()` → false when what is being written could not be saved first; `kept(paper)`.
export const askReady = (it, { now, settle, kept }) => {
  const a = askFor(it); const one = textOf(a); if (one.error) return trouble(one.error); if (one.text === null) return loading(3);
  const lines = changesIn(now.text, one.text); const [added, gone] = ['new', 'gone'].map((w) => lines.filter((l) => l.was === w).length);
  const keep = () => press.run('keep', async () => {
    const seen = now.revision; const at2 = await settle(); if (at2 === false) return; if (at2 !== seen) { toast('What you were writing is saved. Look at the difference again'); return; }
    const p = await change('save', at(a, '/keep'), { body: { revision: seen }, what: 'Keep this text' }); if (p === GIVEN_UP) return; read.delete(keyOf(a)); kept(p); toast('Kept. The text before it stays among the versions');
  });
  return h('section', { class: 'proposed', key: 'proposed', 'aria-label': 'What the model wrote' },
    h('header', {}, h('h2', { tabindex: -1 }, 'What the model wrote'), h('p', { class: 'soft small' }, quoted(a), ` · ${many(added, 'line')} added, ${many(gone, 'line')} removed`), now.revision !== a.revision && note('you', 'alert', h('p', {}, 'The document changed since you asked. The difference is with what it says now; what you replace stays among the versions.')), press.error && wrongLine(press.error),
      h('div', { class: 'row' }, button('Keep it', keep, true), button('Leave it', () => close(a)))),
    h('div', { class: 'difference', tabindex: 0, role: 'group', 'aria-label': 'The difference' }, inWords(lines).map((l, i) => (l.skipped ? h('p', { key: i, class: 'soft small skipped' }, `${many(l.skipped, 'line')} that did not change`) : line(l, i)))));
};
// The line where a change is asked. `before()` → false when what is being written could not be saved first.
export const askBar = (it, before) => {
  if (!mayWrite(S.me) || it.gone || ['waits', 'ready'].includes(askFor(it)?.state)) return null; const mine = ownsIt(S.me, it); const id = 'ask-change';
  return h('form', { class: 'ask-bar', key: 'ask-bar', onsubmit: (e) => { e.preventDefault(); send(it, before); } }, h('label', { class: 'unseen', for: id }, 'Ask for a change in words'),
    h('textarea', { id, rows: 1, maxlength: 4000, value: words.get(keyOf(it)) ?? '', placeholder: it.from === undefined || it.from === 'written' ? mine ? 'Ask for a change: shorter, add the delivery…' : 'Ask for a version of your own: shorter, for the press…' : 'Ask for a changed copy: ten instead of twelve…', oninput: (e) => { words.set(keyOf(it), e.target.value); }, onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.currentTarget.form.requestSubmit(); } } }),
    h('button', { class: 'main', disabled: press.busy !== null }, icon('send'), h('span', { class: 'wide-only' }, 'Ask')));
};

// Private or open, in one gesture. `where`: the address of the document.
export const access = (it, where) => {
  const own = ownsIt(S.me, it) && S.me.write && S.me.may.includes('talk') && !(it.from === 'made' && !it.session); const open = it.shared;
  const turn = () => press.run('access', async () => { const done = await change(open ? 'unshare' : 'share', `${where}/${open ? 'unshare' : 'share'}`, { what: open ? 'Make it private' : 'Open it to everyone' }); if (done !== GIVEN_UP) { it.shared = done.shared; toast(done.shared ? 'Open: everyone on this Peer can read it' : 'Private again'); } });
  return h('div', { class: 'access', key: 'access' }, icon(open ? 'person' : 'lock'), h('span', { class: 'soft small' }, open ? 'Everyone on this Peer can read it' : isOwn(it.owner, S.me) ? 'Private: you and who runs this Peer' : 'Private: its owner and who runs this Peer'),
    own && h('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': open ? 'true' : 'false', disabled: press.busy !== null, onclick: turn }, h('span', { class: 'knob', 'aria-hidden': 'true' }), 'Open to everyone'));
};
