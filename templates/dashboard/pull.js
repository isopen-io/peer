// A task or a pull request that Peer keeps itself: what it says, the change, line by line, and what is decided about it. What is
// merged is the commit on the screen, and no other.
import { sure, toast, wrongLine } from './boxes.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { age, loading, pill, presser, title, trouble } from './pieces.js';
import { change, GIVEN_UP, got, redraw, S, troubleWith } from './store.js';
import { block } from './talk.js';
import { blocksOf, diffOf, hashOf, itemState, many } from './words.js';

const press = presser(() => redraw()); const drafts = {}; const mayDecide = (me) => me.write && me.may.includes('control');

// A change is long and never moves: it is described once, and the page passes over it at each refresh.
let drawn = { key: null, node: null };
const SHOWN = 4000;
const lines = (key, { text, cut }, number) => {
  if (drawn.key === key) return drawn.node; const { files, left } = diffOf(text, SHOWN);
  const node = h('div', { class: 'change', key: 'change' }, files.map((f) => h('details', { key: f.name, open: files.length < 12 }, h('summary', {}, h('code', {}, f.name), h('span', { class: 'soft small' }, [f.added > 0 && `${many(f.added, 'line')} added`, f.gone > 0 && `${f.gone} removed`, f.what].filter(Boolean).join(', '))),
    f.lines.length > 0 && h('pre', { tabindex: 0, 'aria-label': `The change of ${f.name}` }, f.lines.map((l, i) => h('span', { key: i, class: l.kind }, l.text, '\n'))))), (left > 0 || cut) && h('p', { class: 'soft' }, `The rest is too long for this page. On the machine: peer pull ${number} diff`));
  drawn = { key, node }; return node;
};

const act = (p, it, word, more) => press.run(word, async () => { if (await change('decide', `/projects/${encodeURIComponent(p.name)}/${it.number}/${word}`, more) === GIVEN_UP) return; if (word === 'say') { delete drafts[`${p.name}/${it.number}`]; document.getElementById('remark').value = ''; } else toast({ merge: `#${it.number} is merged`, refuse: `#${it.number} is closed`, take: 'Peer takes it when it is free', leave: 'Peer leaves it alone' }[word]); }, ['.project-pane h1']);
const merge = (p, it) => act(p, it, 'merge', { body: { sha: it.change.sha }, what: `Merge #${it.number} into ${it.base}` });
const refuse = async (p, it) => { const pull = it.kind === 'pull'; if (await sure({ title: pull ? `Refuse #${it.number}?` : `Close #${it.number}?`, text: pull ? 'Nothing of it goes in, and its task ends with it. Its branch is kept.' : 'Peer will not do it. It can be read later, under what is finished.', yes: pull ? 'Refuse it' : 'Close it' })) act(p, it, 'refuse', { what: pull ? `Refuse #${it.number}` : `Close #${it.number}` }); };
const button = (word, label, name, onclick, kind = '') => h('button', { type: 'button', key: word, class: kind, disabled: press.busy !== null, onclick }, icon(name), press.busy === word ? 'One moment' : label);
const decide = (p, it) => it.state === 'open' && mayDecide(S.me) && h('div', { class: 'row decide', key: 'decide' }, it.kind === 'pull' ? button('merge', `Merge into ${it.base}`, 'check', () => merge(p, it), 'main') : it.taken ? button('leave', 'Let it wait', 'hold', () => act(p, it, 'leave', { what: `Let #${it.number} wait` })) : button('take', 'Give it to Peer', 'play', () => act(p, it, 'take', { what: `Give #${it.number} to Peer` }), 'main'), button('refuse', it.kind === 'pull' ? 'Refuse' : 'Close', 'close', () => refuse(p, it)));

export const drawOne = (p, id) => {
  const path = `/projects/${encodeURIComponent(p.name)}/${id}`; const it = got(path); const error = troubleWith(path); const back = h('a', { class: 'back stay quiet round button', href: hashOf('projects', p.name), 'aria-label': `Back to ${p.name}` }, icon('back')); const key = `${p.name}/${id}`;
  if (!it) return h('div', { class: 'project-pane', key }, h('header', { class: 'project-head' }, back, title(`#${id}`)), error ? trouble(error.message) : loading(2));
  return h('div', { class: 'project-pane', key }, h('header', { class: 'project-head' }, back, h('div', {}, title(it.title), h('p', { class: 'soft small' }, `#${it.number} · ${it.kind === 'pull' ? `pull request, ${it.branch} into ${it.base}` : 'task'} · ${it.by}, `, age(it.at, { after: ' ago' }))), pill(itemState(it))),
    decide(p, it), press.error && wrongLine(press.error), h('section', { class: 'said', key: 'said', 'aria-label': 'What it says' }, blocksOf(it.body).map(block)),
    it.kind === 'pull' && h('section', { class: 'files', key: 'files', 'aria-labelledby': 'files-title' }, h('h2', { id: 'files-title' }, 'The change ', it.change && h('span', { class: 'count' }, many(it.change.files.length, 'file'))), it.change ? lines(`${key}/${it.change.sha}`, it.change, it.number) : trouble(it.missing ?? 'it cannot be shown')),
    h('section', { class: 'remarks', key: 'remarks', 'aria-labelledby': 'remarks-title' }, h('h2', { id: 'remarks-title' }, 'Remarks ', h('span', { class: 'count' }, it.comments.length)), h('ul', { role: 'list' }, it.comments.map((c, i) => h('li', { key: i }, h('p', { class: 'soft small' }, `${c.by}, `, age(c.at, { after: ' ago' })), blocksOf(c.body).map(block)))),
      it.state === 'open' && mayDecide(S.me) && h('form', { class: 'remark', onsubmit: (e) => { e.preventDefault(); act(p, it, 'say', { body: { words: e.target.elements.remark.value }, what: `Write on #${it.number}` }); } }, h('label', { for: 'remark' }, it.kind === 'pull' ? 'What should change, or what you think of it' : 'Something to add'), h('textarea', { id: 'remark', name: 'remark', rows: 2, maxlength: 20_000, required: true, value: drafts[key] ?? '', oninput: (e) => { drafts[key] = e.target.value; } }), h('div', { class: 'row end' }, h('button', { disabled: press.busy !== null }, icon('send'), press.busy === 'say' ? 'Writing it' : 'Write it')))));
};
