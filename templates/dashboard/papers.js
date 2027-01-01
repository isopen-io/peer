// The documents of the projects here: those written on this page, the files that were sent and what the sessions made, in one
// list. Beside it, the one that is open, or a new one.
import { catching, sendBox } from './attach.js';
import { toast } from './boxes.js';
import { arrows, h } from './dom.js';
import { closeFile, drawFile, openFile } from './file.js';
import { icon } from './icons.js';
import { marks, sessionAt } from './leads.js';
import { closePaper, drawPaper, openPaper } from './paper.js';
import { age, empty, loading, presser, title, trouble } from './pieces.js';
import { change, GIVEN_UP, go, got, redraw, S, troubleWith } from './store.js';
import { FROM, isOwn, lineOf, lookOf, mayWrite, PAPER_KINDS, shelfFound, shelfOf, wheres } from './shelf.js';
import { hashOf, many, runsIt } from './words.js';

const view = { text: '', what: 'all', whose: 'all', gone: false, project: undefined, session: undefined }; const made = { kind: 'document', project: '', title: '', words: '' }; const press = presser(() => redraw());
const isPaper = (id) => /^d\d/.test(id);
export const papersChanged = (open) => {
  const { route: r } = S; const on = open && r.place === 'papers'; const id = on ? r.id : undefined;
  // The address says which project or session is listed; an open document leaves that as it was.
  if (on && !r.id && !r.compose) { view.project = r.project; view.session = r.session; }
  if (id && isPaper(id)) openPaper(r); else closePaper(); if (id && !isPaper(id)) openFile(r); else closeFile();
};
const listAt = () => hashOf('papers', ...[view.project, view.session].filter(Boolean));
// The projects of this machine that a document may go to. → [{ project, repo }]
const projectsHere = () => { const at = (got('/repos.json')?.repos ?? []).flatMap((r) => r.instances.filter((i) => i.name === S.me.instance.name).map((i) => ({ project: i.project, repo: r.repo }))); return at.length > 0 ? at : [...new Map(shelfOf(got('/papers.json')).map((it) => [it.project, { project: it.project, repo: it.repo }])).values()]; };

const isOpen = (it) => S.route.id === it.id && S.route.project === it.project;
const entry = (it) => h('li', { key: it.key, class: 'paper-item' }, h('a', { href: it.to, class: 'entry paper-entry', 'data-entry': '', 'data-kind': it.kind, 'data-from': it.from, 'data-gone': it.gone ? '' : undefined, 'aria-current': isOpen(it) ? 'true' : undefined },
  h('span', { class: 'paper-kind' }, icon(lookOf(it.kind).icon)), h('span', { class: 'entry-top' }, h('span', { class: 'entry-title' }, it.title), age(it.at)), h('span', { class: 'entry-mid soft small' }, lineOf(it, S.me))), marks(it));

const chooseWhere = (e) => { const [project, session] = JSON.parse(e.target.value); go(hashOf('papers', ...[project, session].filter(Boolean))); };
const filters = (all) => {
  const places = wheres(all, view, (project, id) => sessionAt(project, id)?.title); const kinds = [...new Set(all.map((it) => it.kind))]; const froms = Object.keys(FROM).filter((k) => all.some((it) => it.from === k)); const at = JSON.stringify([view.project, view.session]);
  const where = (project, session, label) => { const value = JSON.stringify([project, session]); return h('option', { key: value, value, selected: value === at }, label); }; const what = (k, label) => h('option', { key: k, value: k, selected: view.what === k }, label);
  return h('div', { class: 'filters' },
    h('label', {}, h('span', { class: 'unseen' }, 'Which project or session'), h('select', { onchange: chooseWhere }, where(undefined, undefined, 'All projects'), places.map((p) => h('optgroup', { key: p.project, label: p.repo }, where(p.project, undefined, `All of ${p.project}`), p.sessions.map((s) => where(p.project, s.id, `${s.id}${s.title ? `  ${s.title}` : ''}`)))))),
    h('label', {}, h('span', { class: 'unseen' }, 'Which documents'), h('select', { onchange: (e) => { view.what = e.target.value; redraw(); } }, what('all', 'Everything'), froms.length > 1 && h('optgroup', { key: 'from', label: 'Where from' }, froms.map((k) => what(k, FROM[k]))), kinds.length > 1 && h('optgroup', { key: 'kinds', label: 'What it is' }, kinds.map((k) => what(k, lookOf(k).many))))));
};
const sendFiles = async (files = []) => { const sent = await sendBox({ projects: projectsHere(), project: view.project ?? made.project, files, me: S.me }); redraw(); if (sent.length === 0) return; toast(`Sent: ${sent.map((f) => f.name).join(', ')}`); go(sent.length === 1 ? hashOf('papers', sent[0].project, sent[0].id) : hashOf('papers')); };
const listPane = (all) => {
  const shown = shelfFound(all, view, S.me); const gone = shelfFound(all, { ...view, gone: true }, S.me).filter((it) => it.gone).length; const everybody = all.some((it) => !isOwn(it.owner, S.me)); const filtered = view.project || view.text || view.what !== 'all' || view.whose !== 'all';
  return [
    title('Documents', mayWrite(S.me) && h('div', { class: 'title-does' }, h('button', { type: 'button', onclick: () => sendFiles() }, icon('clip'), 'Send a file'), h('a', { class: 'button main', href: hashOf('papers', 'new') }, icon('plus'), 'New'))),
    all.length > 0 && h('div', { class: 'sieve' }, h('label', { class: 'field-in' }, icon('search'), h('span', { class: 'unseen' }, 'Find a document'), h('input', { type: 'search', placeholder: 'Find a document', autocomplete: 'off', oninput: (e) => { view.text = e.target.value; redraw(); } })),
      everybody && h('div', { class: 'segments', role: 'group', 'aria-label': 'Whose documents' }, [['all', 'Everyone'], ['mine', 'Mine']].map(([id, word]) => h('button', { type: 'button', key: id, 'aria-pressed': view.whose === id ? 'true' : 'false', onclick: () => { view.whose = id; redraw(); } }, word)))),
    (all.length > 0 || view.project) && filters(all),
    view.session && h('a', { class: 'mark-to', href: hashOf('sessions', S.me.instance.name, view.project, view.session) }, icon('chat'), h('span', { class: 'lead-name' }, sessionAt(view.project, view.session)?.title ?? `Session ${view.session}`)),
    shown.length > 0 ? h('ul', { role: 'list', class: 'papers-list', onkeydown: arrows }, shown.map(entry)) : filtered || gone > 0 ? h('p', { class: 'soft none' }, 'No document matches.')
      : empty('doc', 'No document yet', mayWrite(S.me) ? 'Write a text, a presentation or a workbook here, or send a file that Peer can start from. What the sessions make comes here too.' : 'Documents appear here as soon as somebody writes or sends one, or a session makes one.'),
    gone > 0 && h('button', { type: 'button', class: 'quiet more', onclick: () => { view.gone = !view.gone; redraw(); } }, view.gone ? 'Hide what was removed' : `Show ${many(gone, 'removed document')}`),
  ];
};

const create = (e) => { e.preventDefault(); press.run('make', async () => { const p = await change('compose', `/papers/${encodeURIComponent(made.project)}`, { body: { kind: made.kind, title: made.title, ...(made.words.trim() ? { words: made.words } : {}) }, what: 'Make a document' }); if (p === GIVEN_UP) return; made.title = ''; made.words = ''; go(hashOf('papers', p.project, p.id)); }, ['.paper h1']); };
let asked = false;
const drawNew = (compose) => {
  const projects = projectsHere(); const read = got('/repos.json') !== null;
  // A new one goes to the project that is listed, until somebody chooses another.
  if (compose !== asked) { asked = compose; if (compose && view.project) made.project = view.project; } if (!projects.some((p) => p.project === made.project)) made.project = projects[0]?.project ?? '';
  return h('form', { class: 'compose', onsubmit: create, key: 'new' }, h('a', { class: 'back quiet button', href: listAt() }, icon('back'), 'Documents'),
    h(compose ? 'h1' : 'h2', { class: 'compose-title', key: 'title', tabindex: -1 }, 'What do you want to write?'), h('p', { class: 'soft' }, 'It is written here, on the page, with every version kept, and leaves as a file that other programs open. It is private until you open it to everyone.'),
    h('fieldset', { class: 'field' }, h('legend', { class: 'unseen' }, 'Kind'), h('div', { class: 'picks' }, Object.entries(PAPER_KINDS).map(([k, w]) => h('label', { class: 'pick', key: k }, h('input', { type: 'radio', name: 'kind', value: k, checked: made.kind === k, onchange: () => { made.kind = k; redraw(); } }), icon(w.icon), h('span', {}, h('strong', {}, w.label), h('span', { class: 'soft small' }, w.hint)))))),
    h('div', { class: 'field' }, h('label', { for: 'new-title' }, 'Title'), h('input', { id: 'new-title', type: 'text', maxlength: 200, required: true, autocomplete: 'off', value: made.title, placeholder: PAPER_KINDS[made.kind].example, oninput: (e) => { made.title = e.target.value; } })),
    h('div', { class: 'field' }, h('label', { for: 'new-words' }, 'What should it say? ', h('span', { class: 'soft' }, 'The model writes a first text; without it, you start from an empty page')), h('textarea', { id: 'new-words', rows: 3, maxlength: 4000, value: made.words, placeholder: 'An offer for a bookshop: a new site in twelve days, three pages', oninput: (e) => { made.words = e.target.value; } })),
    projects.length > 1 && h('div', { class: 'field' }, h('label', { for: 'new-project' }, 'Repository'), h('select', { id: 'new-project', onchange: (e) => { made.project = e.target.value; redraw(); } }, projects.map((p) => h('option', { key: p.project, value: p.project, selected: p.project === made.project }, p.repo)))),
    projects.length === 0 && read && trouble('No project is on this machine yet.', runsIt(S.me) ? 'A document belongs to one.' : 'A document belongs to one: tell whoever runs Peer.'), projects.length === 0 && read && S.me.write && S.me.may.includes('admin') && h('a', { class: 'button', key: 'start', href: hashOf('projects', 'new') }, icon('plus'), 'Start a project'),
    h('div', { class: 'row send-row' }, press.error && h('p', { class: 'wrong', role: 'alert' }, icon('alert'), h('span', {}, press.error)), h('button', { class: 'main big', disabled: press.busy !== null || projects.length === 0 }, icon('plus'), press.busy ? 'Making it' : 'Make it')));
};

export const drawPapers = () => {
  const read = got('/papers.json'); const all = shelfOf(read); const error = troubleWith('/papers.json'); const { id, compose } = S.route; const it = all.find(isOpen) ?? null;
  return h('div', { class: 'desk papers', 'data-view': id ? 'paper' : compose ? 'compose' : 'list' },
    h('div', { class: 'list-pane', key: 'list', ...(mayWrite(S.me) ? catching((files) => sendFiles(files)) : {}) }, read ? listPane(all) : error ? [title('Documents'), trouble(error.message, 'This page tries again by itself.')] : [title('Documents'), loading(3)]),
    h('div', { class: 'talk-pane', key: 'pane' }, id ? (isPaper(id) ? drawPaper(it, listAt()) : drawFile(it, listAt(), read)) : mayWrite(S.me) ? drawNew(Boolean(compose)) : empty('doc', 'Choose a document', all.length > 0 ? `${many(all.length, 'document')} to read on the left.` : 'There is nothing to read yet.')));
};
