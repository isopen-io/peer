// The documents of the projects here: the list, a new one, and beside it the one that is open.
import { arrows, h } from './dom.js';
import { icon } from './icons.js';
import { closePaper, drawPaper, openPaper } from './paper.js';
import { age, empty, loading, presser, title, trouble } from './pieces.js';
import { change, GIVEN_UP, go, got, redraw, S, troubleWith } from './store.js';
import { hashOf, many, mayWrite, papersFound, PAPER_KINDS, writtenBy } from './words.js';

const view = { text: '', kind: 'all', gone: false }; const made = { kind: 'document', project: '', title: '' }; const press = presser(() => redraw());
export const papersChanged = (open) => { const { route: r } = S; if (open && r.place === 'papers' && r.id) openPaper(r); else closePaper(); };

const isOpen = (p) => S.route.id === p.id && S.route.project === p.project;
const entry = (p) => h('li', { key: `${p.project}/${p.id}` }, h('a', { href: hashOf('papers', p.project, p.id), class: 'entry paper-entry', 'data-entry': '', 'data-kind': p.kind, 'data-gone': p.gone ? '' : undefined, 'aria-current': isOpen(p) ? 'true' : undefined },
  h('span', { class: 'paper-kind' }, icon(PAPER_KINDS[p.kind].icon)), h('span', { class: 'entry-top' }, h('span', { class: 'entry-title' }, p.title), age(p.at)),
  h('span', { class: 'entry-mid soft small' }, `${PAPER_KINDS[p.kind].label} · ${p.repo} · ${writtenBy(p, S.me)}${p.gone ? ' · removed' : ''}`)));

const listPane = (papers) => {
  const shown = papersFound(papers, view); const gone = papers.filter((p) => p.gone).length; const kinds = Object.keys(PAPER_KINDS).filter((k) => papers.some((p) => p.kind === k));
  return [
    title('Documents', mayWrite(S.me) && h('a', { class: 'button main', href: hashOf('papers', 'new') }, icon('plus'), 'New document')),
    papers.length > 0 && h('div', { class: 'sieve' }, h('label', { class: 'field-in' }, icon('search'), h('span', { class: 'unseen' }, 'Find a document'), h('input', { type: 'search', placeholder: 'Find a document', autocomplete: 'off', oninput: (e) => { view.text = e.target.value; redraw(); } }))),
    kinds.length > 1 && h('div', { class: 'segments', role: 'group', 'aria-label': 'Which documents' }, ['all', ...kinds].map((k) => h('button', { type: 'button', key: k, 'aria-pressed': view.kind === k ? 'true' : 'false', onclick: () => { view.kind = k; redraw(); } }, PAPER_KINDS[k]?.many ?? 'All'))),
    shown.length > 0 ? h('ul', { role: 'list', class: 'papers-list', onkeydown: arrows }, shown.map(entry)) : papers.length > gone || view.gone ? h('p', { class: 'soft none' }, 'No document matches.') : empty('doc', 'No document yet', mayWrite(S.me) ? 'Write a text, a presentation or a workbook here, and take it away as a Word, PowerPoint or Excel file.' : 'Documents appear here as soon as somebody writes one.'),
    gone > 0 && h('button', { type: 'button', class: 'quiet more', onclick: () => { view.gone = !view.gone; redraw(); } }, view.gone ? 'Hide what was removed' : `Show ${many(gone, 'removed document')}`),
  ];
};

const create = (e) => { e.preventDefault(); press.run('make', async () => { const p = await change('compose', `/papers/${encodeURIComponent(made.project)}`, { body: { kind: made.kind, title: made.title }, what: 'Make a document' }); if (p === GIVEN_UP) return; made.title = ''; go(hashOf('papers', p.project, p.id)); }, ['.paper h1']); };
const drawNew = (asked) => {
  const all = got('/fleet.json')?.instances.find((s) => s.self)?.projects ?? null; const read = got('/papers.json'); const projects = all ?? [...new Map((read?.papers ?? []).map((p) => [p.project, { name: p.project, repo: p.repo }])).values()];
  if (!projects.some((p) => p.name === made.project)) made.project = projects[0]?.name ?? '';
  return h('form', { class: 'compose', onsubmit: create, key: 'new' }, h('a', { class: 'back quiet button', href: hashOf('papers') }, icon('back'), 'Documents'),
    h(asked ? 'h1' : 'h2', { class: 'compose-title', key: 'title', tabindex: -1 }, 'What do you want to write?'), h('p', { class: 'soft' }, 'It is written here, on the page, with every version kept, and leaves as a file that other programs open.'),
    h('fieldset', { class: 'field' }, h('legend', { class: 'unseen' }, 'Kind'), h('div', { class: 'picks' }, Object.entries(PAPER_KINDS).map(([k, w]) => h('label', { class: 'pick', key: k }, h('input', { type: 'radio', name: 'kind', value: k, checked: made.kind === k, onchange: () => { made.kind = k; redraw(); } }), icon(w.icon), h('span', {}, h('strong', {}, w.label), h('span', { class: 'soft small' }, w.hint)))))),
    h('div', { class: 'field' }, h('label', { for: 'new-title' }, 'Title'), h('input', { id: 'new-title', type: 'text', maxlength: 200, required: true, autocomplete: 'off', value: made.title, placeholder: PAPER_KINDS[made.kind].example, oninput: (e) => { made.title = e.target.value; } })),
    projects.length > 1 && h('div', { class: 'field' }, h('label', { for: 'new-project' }, 'Repository'), h('select', { id: 'new-project', onchange: (e) => { made.project = e.target.value; redraw(); } }, projects.map((p) => h('option', { key: p.name, value: p.name, selected: p.name === made.project }, p.repo)))),
    projects.length === 0 && trouble('No repository is enabled on this machine.', 'A document belongs to a project: "peer project add", on the machine.'),
    h('div', { class: 'row send-row' }, press.error && h('p', { class: 'wrong', role: 'alert' }, icon('alert'), h('span', {}, press.error)), h('button', { class: 'main big', disabled: press.busy !== null || projects.length === 0 }, icon('plus'), press.busy ? 'Making it' : 'Make it')));
};

export const drawPapers = () => {
  const all = got('/papers.json'); const error = troubleWith('/papers.json'); const { id, compose } = S.route;
  return h('div', { class: 'desk papers', 'data-view': id ? 'paper' : compose ? 'compose' : 'list' },
    h('div', { class: 'list-pane', key: 'list' }, all ? listPane(all.papers) : error ? [title('Documents'), trouble(error.message, 'This page tries again by itself.')] : [title('Documents'), loading(3)]),
    h('div', { class: 'talk-pane', key: 'pane' }, id ? drawPaper(all?.papers.find(isOpen) ?? null) : mayWrite(S.me) ? drawNew(compose) : empty('doc', 'Choose a document', all?.papers.length > 0 ? `${many(all.papers.length, 'document')} to read on the left.` : 'There is nothing to read yet.')));
};
