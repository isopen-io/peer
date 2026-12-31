// One document that is open: its editor, when it was saved, the versions it had, and the files it leaves as. What is written
// goes to Peer by itself after a pause; where each change needs a code, a button sends it.
import { access, askBar, askReady, askSays, isReady } from './ask.js';
import { open, sure, toast, wrongLine } from './boxes.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { giveTo, leads } from './leads.js';
import { age, exact, keepFile, loading, menu, note, presser, row, trouble } from './pieces.js';
import { saver } from './saving.js';
import { announce, call, change, GIVEN_UP, go, redraw, S, wrong } from './store.js';
import { FILE_WORDS, mayChange, mayWrite, PAPER_KINDS, savedLine, writtenBy } from './shelf.js';
import { needsCode } from './words.js';
import { writeSheet } from './write-sheet.js';
import { writeSlides } from './write-slides.js';
import { writeText } from './write-text.js';

const EDITORS = { document: writeText, slides: writeSlides, sheet: writeSheet };
let P = null; const left = new Map(); // what was not saved yet when somebody went elsewhere stays here, and goes on trying
let home = '#/papers'; const press = presser(() => redraw()); const keyOf = (p) => `${p.project}/${p.id}`; const at = (p, more = '') => `/papers/${encodeURIComponent(p.project)}/${encodeURIComponent(p.id)}${more}`;
const auto = () => !needsCode(S.me, 'save');
const canWrite = (p) => Boolean(p.read) && mayChange(S.me, p.read) && !p.read.gone && !p.past;

// --- reading and saving -----------------------------------------------------------------------------------
const send = (p) => async (revision, apart) => {
  const pieces = p.view === 'text' ? { text: p.words } : p.editor ? p.editor.pieces() : p.open;
  const made = await change('save', at(p), { body: { revision, ...pieces, ...(apart ? { apart: true } : {}) }, what: 'Save the document' }); if (made === GIVEN_UP) return null; p.read = made; if (p.versions) versions(p); return made.revision;
};
// A new editor is made for what was read: `turn` is its name on the page.
const shows = (p, read) => { p.read = read; p.open = read.open; if (read.open.problem) p.view = 'text'; p.words = read.text; p.editor?.end?.(); p.editor = null; p.turn += 1; };
const load = async (p) => {
  try { const read = await call(at(p)); p.error = null; if (!p.saver) p.saver = saver({ revision: read.revision, send: send(p), told: () => redraw(), auto: auto() }); else p.saver.now(read.revision); shows(p, read); } catch (e) { p.error = wrong(e); } redraw();
};
const leave = (p) => { p.editor?.commit?.(); if (!p.saver?.dirty()) { p.saver?.stop(); return; } left.set(keyOf(p), p); if (auto()) p.saver.flush().then((state) => { if (state === 'saved' && P !== p) left.delete(keyOf(p)); }); };
export const openPaper = ({ project, id }) => {
  if (P && keyOf(P) === keyOf({ project, id })) return; if (P) leave(P); press.error = ''; const was = left.get(keyOf({ project, id }));
  if (was) { left.delete(keyOf(was)); if (was.editor && was.view === 'edit') was.open = structuredClone(was.editor.pieces()); was.editor = null; was.turn += 1; P = was; if (!was.saver.dirty()) load(was); return; }
  P = { project, id, read: null, open: null, view: 'edit', words: '', editor: null, saver: null, error: null, versions: null, past: null, turn: 0 }; load(P);
};
export const closePaper = () => { if (P) leave(P); P = null; };
addEventListener('beforeunload', (e) => { if (P?.editor?.busy?.()) P.editor.commit(); if (P?.saver?.dirty() || [...left.values()].some((p) => p.saver.dirty())) { P?.saver?.flush(); e.preventDefault(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden && auto()) P?.saver?.flush(); });
// Somebody else wrote: what is on the screen follows, unless something here waits to be saved.
const taken = (p) => p.saver.dirty() || p.saver.state === 'saving' || Boolean(p.editor?.busy?.());
const follow = async (p, brief) => {
  if (!p.saver || p.asks || !brief || brief.revision <= p.saver.revision && brief.gone === p.read.gone || taken(p)) return; p.asks = true;
  try { const read = await call(at(p)); if (taken(p) || read.revision < p.saver.revision) return; const by = read.revision > p.saver.revision; const kept = p.editor && p.view === 'edit' && !read.open.problem && read.gone === p.read.gone; p.saver.now(read.revision); if (kept) { p.read = read; p.open = read.open; p.words = read.text; p.editor.put(structuredClone(read.open)); } else shows(p, read); if (by) announce(`${writtenBy(read, S.me)} changed this document`); } catch { /* the next reading tries again */ } finally { p.asks = false; redraw(); }
};

// --- two people at once --------------------------------------------------------------------------------------
const conflict = (p) => note('you', 'alert', h('p', {}, h('strong', {}, 'Somebody else changed this document while you were writing.'), ' Both are kept: the one you do not choose stays among the versions.'),
  h('div', { class: 'row' }, h('button', { type: 'button', class: 'main', disabled: press.busy !== null, onclick: () => press.run('mine', async () => { const read = await call(at(p)); await p.saver.over(read.revision); }) }, 'Keep mine'),
    h('button', { type: 'button', disabled: press.busy !== null, onclick: () => press.run('theirs', async () => { const theirs = await call(at(p)); if (await p.saver.over(theirs.revision) !== 'saved') return; const back = await change('rewind', at(p, '/back'), { body: { to: theirs.revision, revision: p.saver.revision }, what: 'Take the other version' }); if (back === GIVEN_UP) return; p.saver.now(back.revision); shows(p, back); }) }, 'Take theirs')));

// --- the versions -----------------------------------------------------------------------------------------------
const versions = async (p) => { p.versions ??= { list: null, error: null }; redraw(); try { p.versions = { list: (await call(at(p, '/versions'))).versions }; } catch (e) { p.versions = { list: null, error: wrong(e) }; } redraw(); };
const look = (p, revision) => press.run(`v${revision}`, async () => { p.editor?.commit?.(); if (auto()) await p.saver.flush(); if (revision === p.saver.revision) { p.past = null; p.turn += 1; keep(p); return; } const read = await call(at(p, `?revision=${revision}`)); keep(p); p.past = read; p.turn += 1; });
// What is being written stays in hand while an old version is on the screen.
const keep = (p) => { if (p.editor && !p.past && p.view === 'edit') p.open = structuredClone(p.editor.pieces()); p.editor?.end?.(); p.editor = null; };
const now = (p) => { keep(p); p.past = null; p.turn += 1; redraw(); };
const bring = (p) => press.run('back', async () => { const made = await change('rewind', at(p, '/back'), { body: { to: p.past.revision, revision: p.saver.revision }, what: 'Bring this version back' }); if (made === GIVEN_UP) return; p.past = null; p.saver.now(made.revision); p.view = 'edit'; shows(p, made); toast(`Version ${made.revision - 1} stays among the versions`); versions(p); }, ['.paper h1']);
const versionsPane = (p) => h('aside', { class: 'versions', key: 'versions', 'aria-label': 'Versions' }, h('header', {}, h('h2', {}, 'Versions'), h('button', { type: 'button', class: 'quiet round', 'aria-label': 'Close the versions', onclick: () => { p.versions = null; if (p.past) now(p); else redraw(); } }, icon('close'))),
  p.versions.error ? trouble(p.versions.error) : !p.versions.list ? loading(3) : h('ol', { role: 'list' }, p.versions.list.map((v, i) => h('li', { key: v.revision }, h('button', { type: 'button', class: 'quiet version', 'aria-current': (p.past?.revision ?? p.saver.revision) === v.revision ? 'true' : undefined, title: exact(v.at), onclick: () => (i === 0 && p.past ? now(p) : i > 0 && look(p, v.revision)) },
    h('strong', {}, i === 0 ? 'Now' : age(v.at, { after: ' ago' })), h('span', { class: 'soft small' }, `${v.why === 'written' ? 'written' : v.why}${/model/.test(v.why) ? '' : `, ${writtenBy({ ...v, ai: false }, S.me)}`}`))))));

// --- the files -----------------------------------------------------------------------------------------------------
const take = (p, as) => press.run('file', async () => {
  p.editor?.commit?.();
  document.getElementById('files-menu')?.hidePopover?.(); if (!p.past && p.saver.dirty() && await p.saver.flush() !== 'saved') return; const file = await call(at(p, `/file?as=${as}${as === 'csv' ? `&sheet=${p.shown?.sheet?.() ?? 1}` : ''}${p.past ? `&revision=${p.past.revision}` : ''}`), { signal: AbortSignal.timeout(120_000) });
  keepFile(file); toast(`${file.name} is made`);
});

// --- what is said of the whole document ---------------------------------------------------------------------------------
const SETTINGS = {
  author: ['Author', { maxlength: 200 }], date: ['Date', { maxlength: 60 }], footer: ['At the bottom of each page', { maxlength: 200 }], contents: ['Title of its contents, or nothing for none', { maxlength: 60, placeholder: 'Contents' }], language: ['Language, as a code', { maxlength: 6, placeholder: 'en', pattern: '[a-z]{2,3}(-[A-Z]{2})?' }],
  font: ['Font', { maxlength: 40, placeholder: 'Calibri' }], accent: ['Colour of its titles', { type: 'color' }], page: ['Page', [['a4', 'A4'], ['letter', 'Letter']]], separator: ['Between two values, in a CSV file', [[',', 'A comma'], [';', 'A semicolon'], ['\t', 'A tab']]],
};
const OF = { document: ['footer', 'contents', 'page', 'language', 'font', 'accent'], slides: ['author', 'date', 'language', 'font', 'accent'], sheet: ['author', 'language', 'font', 'accent', 'separator'] };
const settings = async (p) => {
  p.editor.commit?.();
  const pieces = p.editor.pieces(); const from = pieces.book ?? pieces.settings; const has = OF[p.read.kind];
  const to = await open((box) => h('form', { onsubmit: (e) => { e.preventDefault(); box.close(Object.fromEntries(has.map((k) => [k, e.target.elements[k].value]))); } }, has.map((k) => { const [label, more] = SETTINGS[k]; const value = String(from[k] ?? { accent: '#1F4E79', page: 'a4', separator: ',' }[k] ?? '');
    return h('div', { class: 'field', key: k }, h('label', { for: `set-${k}` }, label), Array.isArray(more) ? h('select', { id: `set-${k}`, name: k }, more.map(([v, w]) => h('option', { key: v, value: v, selected: v === value }, w))) : h('input', { id: `set-${k}`, name: k, type: 'text', ...more, value: k === 'accent' ? value.toLowerCase() : value })); }),
  h('div', { class: 'row end stays' }, h('button', { type: 'button', onclick: () => box.close() }, 'Cancel'), h('button', { class: 'main' }, 'Use them'))), { title: 'Settings of this document', firm: true });
  if (!to || P !== p || !p.editor) return; const next = { ...from }; const usual = { accent: '#1f4e79', page: 'a4', separator: ',' }; for (const [k, v] of Object.entries(to)) { if (v === '' || (from[k] === undefined && v === usual[k])) delete next[k]; else if (String(from[k] ?? '').toLowerCase() !== v.toLowerCase()) next[k] = v; }
  p.editor.put(structuredClone(pieces.book ? { book: { ...next } } : { ...pieces, settings: next }), { mine: true }); p.saver.touched();
};

// The text itself, for who prefers it, and for one that nothing else here can read.
const toText = (p) => press.run('text', async () => { p.editor?.commit?.(); if (await p.saver.flush() !== 'saved') return; keep(p); p.view = 'text'; p.words = p.read.text; p.turn += 1; });
const toEdit = (p) => press.run('text', async () => { if (await p.saver.flush() !== 'saved') return; if (p.read.open.problem) { p.error = null; toast('It cannot be read as a document yet: see what is wrong above'); return; } p.view = 'edit'; shows(p, p.read); });
const remove = async (p) => { if (!await sure({ title: 'Remove this document?', text: 'It leaves the list with all its versions. Nothing is deleted: it can be brought back from the list, whenever you want.', yes: 'Remove it' })) return; press.run('remove', async () => { if (auto()) await p.saver.flush(); const made = await change('remove', at(p, '/remove'), { what: 'Remove the document' }); if (made === GIVEN_UP) return; p.read = made; p.saver.now(p.saver.revision); go(home); toast('Removed. It can be brought back, from the end of the list'); }); };
// What a session is given is what is saved: what is being written is saved first.
const give = (p) => press.run('give', async () => { p.editor?.commit?.(); if (p.saver.dirty() && await p.saver.flush() !== 'saved') return; giveTo({ ...p.read, key: keyOf(p) }); });
const recover = (p) => press.run('recover', async () => { const made = await change('recover', at(p, '/recover'), { what: 'Bring the document back' }); if (made === GIVEN_UP) return; p.saver.now(made.revision); shows(p, made); });

// What is being written is saved before the model reads it, or takes its place. → the version it then is, or false
const settled = (p) => async () => { p.editor?.commit?.(); if (p.saver.dirty() && await p.saver.flush() !== 'saved') return false; return p.saver.revision; };
const taking = (p) => (made) => { p.view = 'edit'; p.saver.now(made.revision); shows(p, made); };

// --- on the screen ---------------------------------------------------------------------------------------------------------
const born = (p) => (node) => {
  const still = !canWrite(p); const from = structuredClone(p.past ? p.past.open : p.open); let made = null;
  // The node takes its size once it is on the page.
  queueMicrotask(() => { if (!node.isConnected) return; made = EDITORS[p.read.kind](node, { open: from, still, changed: () => { p.saver.touched(); }, title: p.read.title }); p.shown = made; if (p.past) return; p.editor = made; redraw(); });
};
const problems = (p) => { const all = (p.past ?? p.read).problems; const bad = p.view === 'text' && p.read.open.problem; if (all.length === 0) return null;
  return h('details', { class: 'to-fix', key: 'fix', open: Boolean(bad) }, h('summary', {}, icon('alert'), all.length === 1 ? 'One thing keeps it from being a file' : `${all.length === 20 ? '20 things or more' : `${all.length} things`} keep it from being a file`), h('ul', {}, all.map((x, i) => h('li', { key: i }, x)))); };
// `list`: the address of the list that it was opened from.
export const drawPaper = (brief, list) => {
  home = list; const p = P; if (!p) return loading(2); if (p.read && brief) follow(p, brief); const back = h('a', { class: 'back quiet button', href: home, 'aria-label': 'Documents', key: 'back' }, icon('back'));
  if (!p.read) return h('article', { class: 'paper', key: 'none' }, h('header', { class: 'paper-head', key: 'head' }, back, h('h1', { tabindex: -1 }, brief?.title ?? 'Document')), p.error ? trouble(p.error, 'It may have been removed for good, or its project is not enabled here.') : loading(2));
  const shown = p.past ?? p.read; const writes = canWrite(p); const gives = mayWrite(S.me) && !p.read.gone; const saved = savedLine(p.saver, { auto: auto() }); const text = p.view === 'text' && !p.past; const named = !text && !shown.open.problem && p.read.kind !== 'document' && writes;
  const setTitle = (e) => { if (!p.editor) return; const pieces = p.editor.pieces(); (pieces.book ?? pieces.settings).title = e.target.value; p.saver.touched(); };
  return h('article', { class: 'paper', key: keyOf(p), 'data-kind': p.read.kind },
    h('header', { class: 'paper-head', key: 'head' }, back, h('div', { class: 'paper-name', key: 'name' }, h('h1', { tabindex: -1, class: named ? 'unseen' : '' }, shown.title), named && h('input', { type: 'text', class: 'paper-title', key: `title ${p.turn}`, 'aria-label': 'Title of the document', maxlength: 200, value: String((p.open.book ?? p.open.settings)?.title ?? shown.title), oninput: setTitle, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); p.editor?.focus(); } } }),
        h('p', { class: 'soft small' }, h('span', { class: writes ? 'wide-only' : '' }, `${PAPER_KINDS[p.read.kind].label} · ${p.read.repo}${writes ? ' ·' : ''}`), writes && [h('span', { class: 'saved', 'data-tone': saved.tone }, icon(saved.icon), saved.text)])),
      h('div', { class: 'paper-does', key: 'does' }, writes && !auto() && h('button', { type: 'button', class: 'main', key: 'save', disabled: !p.saver.dirty() || press.busy !== null, onclick: () => p.saver.flush() }, 'Save'),
        !p.read.gone && menu('files-menu', 'down', 'Take a file', [h('p', { class: 'soft small' }, p.past ? 'This version, as' : 'The document, as'), p.read.files.map((f) => row('doc', FILE_WORDS[f] ?? `.${f}`, () => take(p, f), { disabled: press.busy !== null })), !p.read.files.includes('pdf') && h('p', { class: 'soft small', key: 'no pdf' }, 'A PDF needs LibreOffice on the machine of Peer')]),
        h('button', { type: 'button', class: 'quiet', key: 'versions', 'aria-pressed': p.versions ? 'true' : 'false', 'aria-label': 'Versions', title: 'Versions', onclick: () => { if (p.versions) { p.versions = null; if (p.past) now(p); else redraw(); } else versions(p); } }, icon('clock'), h('span', { class: 'wide-only' }, 'Versions')),
        gives && menu('paper-menu', 'dots', 'More', [row('chat', 'Start a session with it', () => give(p)), writes && [!text && row('admin', 'Settings', () => settings(p)), text ? !p.read.open.problem && row('doc', 'Back to the page', () => toEdit(p)) : row('code', 'Its text', () => toText(p)), row('trash', 'Remove', () => remove(p))]]))),
    h('div', { class: 'paper-says', key: 'says' }, press.error && wrongLine(press.error), p.saver.state === 'conflict' && conflict(p), p.read.gone && note('calm', 'trash', h('p', {}, 'This document was removed. '), mayChange(S.me, p.read) && h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => recover(p) }, 'Bring it back'))),
      access(brief ?? p.read, at(p)), !p.past && askSays(p.read), leads(brief ?? p.read), p.past && note('think', 'clock', h('p', {}, h('strong', {}, `As it was `, age(p.past.at, { after: ' ago' })), `, ${writtenBy(p.past, S.me)}`), h('div', { class: 'row' }, mayChange(S.me, p.read) && !p.read.gone && h('button', { type: 'button', class: 'main', disabled: press.busy !== null || p.saver.dirty(), onclick: () => bring(p) }, 'Bring this version back'), h('button', { type: 'button', onclick: () => now(p) }, 'Back to now'))), problems(p)),
    !p.past && isReady(p.read) ? askReady(p.read, { now: { text: p.read.text, revision: p.saver.revision }, settle: settled(p), kept: taking(p) }) : h('div', { class: 'paper-body', key: 'body' }, text || shown.open.problem ? h('div', { class: 'write as-text', key: `text ${p.turn}` }, h('label', { class: 'unseen', for: 'paper-text' }, 'Text of the document'), h('textarea', { id: 'paper-text', spellcheck: 'false', readonly: !writes, value: p.past ? shown.text : p.words, oninput: (e) => { p.words = e.target.value; p.saver.touched(); } }))
      : h('div', { class: 'write', key: `edit ${p.turn} ${writes}`, born: born(p) }), p.versions && versionsPane(p)), !p.past && askBar(p.read, settled(p)));
};
