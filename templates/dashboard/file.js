// One file that was sent, or that a session made: what it is, where it leads, and what Peer reads in it. It is not changed here:
// what is written on the page is a document (paper.js), and this is what somebody made elsewhere.
import { access, askBar, askSays } from './ask.js';
import { sure, toast, wrongLine } from './boxes.js';
import { h, out } from './dom.js';
import { icon } from './icons.js';
import { giveTo, leads } from './leads.js';
import { age, bytesIn, keepFile, loading, menu, note, presser, row, trouble } from './pieces.js';
import { call, change, GIVEN_UP, go, redraw, S, wrong } from './store.js';
import { changesInWords, lineOf, lookOf, mayChange, mayWrite, sizeLine } from './shelf.js';

let F = null; const press = presser(() => redraw());
const at = (f, more = '') => `/files/${encodeURIComponent(f.project)}/${encodeURIComponent(f.id)}${more}`; const LONG = 120_000;
const isPicture = (it) => it.size !== null && /\.(png|jpe?g|webp)$/i.test(it.title) || it.from === 'sent' && it.kind === 'image';
const isHeard = (it) => ['sound', 'voice', 'music', 'video', '3d'].includes(it.kind);
export const openFile = ({ project, id }) => { if (F?.project === project && F.id === id) return; press.error = ''; F = { project, id, words: null, picture: null, error: null, asked: false }; };
export const closeFile = () => { F?.picture?.close?.(); F = null; };

// Its picture, or its words, once it is known what it is.
const look = async (f, it) => {
  f.asked = true;
  try { if (isPicture(it)) { const picture = await createImageBitmap(bytesIn(await call(at(f, '/file'), { signal: AbortSignal.timeout(LONG) }))); if (F === f) f.picture = picture; else picture.close(); } else f.words = await call(at(f, '/words'), { signal: AbortSignal.timeout(LONG) }); } catch (e) { f.error = e?.name === 'InvalidStateError' ? 'This browser cannot draw this picture: take the file to see it.' : wrong(e); }
  redraw();
};
// Drawn, since the page loads no picture from anywhere: a large one is made smaller first.
const drawn = (picture) => (node) => { const less = Math.min(1, 1600 / Math.max(picture.width, picture.height)); node.width = Math.max(1, Math.round(picture.width * less)); node.height = Math.max(1, Math.round(picture.height * less)); node.getContext('2d').drawImage(picture, 0, 0, node.width, node.height); };
const seen = (f, it) => {
  if (it.size === null) return h('p', { class: 'soft' }, 'This machine does not hold the file any more, or it is too large for a page. ', it.url ? ['It is in ', out(it.url, 'its pull request'), '.'] : 'It is in the branch of its task.');
  if (isHeard(it)) return h('p', { class: 'soft' }, 'Take the file to see it or to listen to it: this page plays nothing.');
  if (f.error) return trouble(f.error); if (f.picture) return h('canvas', { class: 'seen', key: 'picture', role: 'img', 'aria-label': `The picture ${it.title}`, born: drawn(f.picture) });
  if (!f.words) return loading(3); return f.words.text ? h('pre', { class: 'read', key: 'read', tabindex: 0, 'aria-label': 'Its words' }, f.words.text) : h('p', { class: 'soft' }, f.words.problem);
};

const take = (f) => press.run('take', async () => { const file = await call(at(f, '/file'), { signal: AbortSignal.timeout(LONG) }); keepFile(file); toast(`${file.name} is in your downloads`); });
const remove = async (f, home) => { if (!await sure({ title: 'Remove this file?', text: 'It leaves the list. Nothing is deleted: a session that was given it still reads it, and it can be brought back from the list.', yes: 'Remove it' })) return; press.run('remove', async () => { if (await change('remove', at(f, '/remove'), { what: 'Remove the file' }) === GIVEN_UP) return; go(home); toast('Removed. It can be brought back, from the end of the list'); }); };
const recover = (f) => press.run('recover', () => change('recover', at(f, '/recover'), { what: 'Bring the file back' }));

// `it`: what the list knows of it, null when it is not there. `list`: the address of the list that it was opened from.
export const drawFile = (it, list, read) => {
  const f = F; if (!f) return loading(2); const back = h('a', { class: 'back quiet button', href: list, 'aria-label': 'Documents', key: 'back' }, icon('back'));
  if (!it) return h('article', { class: 'paper file', key: 'none' }, h('header', { class: 'paper-head', key: 'head' }, back, h('h1', { tabindex: -1 }, 'File')), read ? trouble('This file is not here.', 'It belongs to somebody else, or its project is not enabled on this machine.') : loading(2));
  if (!f.asked && it.size !== null && !isHeard(it)) look(f, it); const made = it.from === 'made';
  return h('article', { class: 'paper file', key: it.key },
    h('header', { class: 'paper-head', key: 'head' }, back, h('div', { class: 'paper-name', key: 'name' }, h('h1', { tabindex: -1 }, it.title), h('p', { class: 'soft small' }, `${lineOf({ ...it, gone: false }, S.me)}${it.size === null ? '' : ` · ${sizeLine(it.size)}`} · `, age(it.at, { after: ' ago' }))),
      h('div', { class: 'paper-does', key: 'does' }, it.size !== null && h('button', { type: 'button', class: 'quiet', key: 'take', 'aria-label': 'Take the file', title: 'Take the file', disabled: press.busy !== null, onclick: () => take(f) }, icon('down'), h('span', { class: 'wide-only' }, 'Take the file')),
        !made && !it.gone && mayWrite(S.me) && h('button', { type: 'button', class: 'main', key: 'give', onclick: () => giveTo(it) }, icon('chat'), h('span', {}, 'Start a session', h('span', { class: 'wide-only' }, ' with it'))),
        !made && !it.gone && mayChange(S.me, it) && menu('file-menu', 'dots', 'More', [row('trash', 'Remove', () => remove(f, list))]))),
    h('div', { class: 'paper-says', key: 'says' }, press.error && wrongLine(press.error), it.gone && note('calm', 'trash', h('p', {}, 'This file was removed.'), mayChange(S.me, it) && h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => recover(f) }, 'Bring it back'))),
      access(it, at(it)), askSays(it), leads(it, made ? 'Made in' : 'Given to'), it.url && h('div', { class: 'leads', key: 'pull' }, h('span', { class: 'soft small' }, 'Delivered by'), h('span', { class: 'mark-to' }, icon('pull'), out(it.url, it.url.replace(/^https:\/\/[^/]+\//, '')))),
      it.notes?.length > 0 && note('you', 'alert', h('p', {}, h('strong', {}, 'Before you open it in another program')), h('ul', {}, it.notes.map((n) => h('li', { key: n }, n))))),
    h('div', { class: 'file-body', key: 'body', tabindex: -1 },
      made && h('dl', { class: 'about', key: 'facts' }, h('dt', {}, 'What was asked'), h('dd', {}, it.words || 'Nothing is kept of it'), h('dt', {}, 'In the repository'), h('dd', {}, h('code', {}, it.path)), it.source && [h('dt', {}, 'Made from'), h('dd', {}, h('code', {}, it.source))]),
      h('section', { key: 'seen' }, h('h2', {}, isPicture(it) || isHeard(it) || it.size === null ? lookOf(it.kind).label : 'What Peer reads in it'), seen(f, it))),
    changesInWords(it) && askBar(it));
};
