// Asking for work: the words first, then where. The fleet chooses unless a person names a machine.
import { addTo, bag, catching, chips, choose, idsOf } from './attach.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { loading, presser, trouble } from './pieces.js';
import { announce, change, GIVEN_UP, go, got, redraw, S, troubleWith } from './store.js';
import { choices, hashOf, placeHint, placeName, whyLine } from './words.js';

const ask = { text: '', repo: '', instance: '', kind: 'software', part: '', effort: '', bag: bag() }; const press = presser(() => redraw());
export const placed = { key: null }; // where the last one went, said at the top of its conversation
const KINDS = { software: ['code', 'Software or documents', 'Code, a study, slides: anything kept in a repository'], film: ['film', 'A film', 'A plan first, then pictures and shots'], music: ['music', 'Music', 'A plan first, then takes to listen to'] };
// How far Peer goes for it, as src/orders.mjs names it (docs/efforts/README.md). Left alone, the machine decides.
const EFFORTS = { low: 'Low: one quick pass', medium: 'Medium: the whole process once', high: 'High: each trade reads on its own', max: 'Max: the state of the art at each step, until it is solved', sama: 'Sama: by itself, in pieces, until your goal is reached' };
// Documents are given on the machine that has them, to one of its own projects: → that project, or undefined.
const projectHere = (repo) => repo?.instances.find((p) => p.name === S.me.instance.name)?.project;
const set = (k, v) => { ask[k] = v; press.error = ''; redraw(); };

// Words that come from elsewhere on the page: the person reads them, changes them, and sends them.
export const prefill = (from) => { Object.assign(ask, { part: '', kind: 'software', instance: '', effort: '', bag: bag() }, from); press.error = ''; go(hashOf('sessions', 'new')); const box = document.getElementById('ask-text'); if (box) box.value = ask.text; };

const send = (e) => {
  e.preventDefault();
  press.run('send', async () => {
    const { repo, text, instance, part, kind, effort } = ask; const b = ask.bag; const here = projectHere(got('/repos.json')?.repos.find((r) => r.repo === repo)); const given = here ? await idsOf(b, here) : []; if (given === null) return;
    const made = await change('open', '/sessions', { body: { repo, text, ...(kind === 'software' ? {} : { kind }), ...(part ? { part } : {}), ...(effort ? { effort } : {}), ...(given.length > 0 ? { given, instance: S.me.instance.name } : instance ? { instance } : {}) }, what: 'Open a session' });
    if (made === GIVEN_UP) return;
    Object.assign(placed, { key: `${made.instance}/${made.project}/${made.session.id}`, instance: made.instance, why: given.length > 0 ? 'the documents you gave are there' : made.why, chosen: !instance && given.length === 0 });
    ask.text = ''; ask.effort = ''; ask.bag = bag(); const box = document.getElementById('ask-text'); if (box) box.value = '';
    announce(['Sent to', placeName(made.instance, S.me), S.me.may.includes('read') && whyLine(placed)].filter(Boolean).join(' ')); go(hashOf('sessions', made.instance, made.project, made.session.id));
  }, ['.talk h1']);
};
const radio = (name, value, now, label, hint, picture) => h('label', { class: 'pick', key: value || 'fleet' }, h('input', { type: 'radio', name, value, checked: value === now, onchange: () => set(name, value) }), picture && icon(picture), h('span', {}, h('strong', {}, label), hint && h('span', { class: 'soft small' }, hint)));

export const drawCompose = (asked) => {
  const read = got('/repos.json'); const error = troubleWith('/repos.json'); const repos = read?.repos ?? [];
  // What was chosen is only corrected once the list is here.
  if (read && !repos.some((r) => r.repo === ask.repo)) { ask.repo = repos[0]?.repo ?? ''; ask.instance = ''; }
  const repo = repos.find((r) => r.repo === ask.repo); const { places } = choices(repo); if (read && !places.some((p) => p.name === ask.instance)) ask.instance = '';
  const here = projectHere(repo); const gives = Boolean(here) && ask.bag.items.length > 0; const busy = press.busy !== null;
  const { kinds, parts } = choices(repo, gives ? S.me.instance.name : ask.instance); if (read && !kinds.includes(ask.kind)) ask.kind = kinds[0] ?? 'software'; if (read && !parts.includes(ask.part)) ask.part = '';
  const alone = places.length < 2 && S.me.links === 0;
  return h('form', { class: 'compose', onsubmit: send, key: 'compose', ...(here ? catching((files) => { addTo(ask.bag, files); redraw(); }) : {}) },
    h('a', { class: 'back quiet button', href: hashOf('sessions') }, icon('back'), 'Sessions'),
    h(asked ? 'h1' : 'h2', { class: 'compose-title', key: 'title', tabindex: -1 }, S.me.links > 0 && S.me.may.includes('read') ? 'What should the fleet do?' : 'What should Peer do?'),
    h('p', { class: 'soft', id: 'ask-hint' }, ask.effort === 'sama' ? 'Your own words, even vague. Peer asks only if they can be read in two ways, then cuts your goal into pieces, makes them and merges them by itself. "Stop for now" stops it at any time.' : 'Your own words, even vague. Peer reads the repository, asks what only you can say, then shows what it will do. Nothing starts before you accept, except with the effort "sama".'),
    h('label', { for: 'ask-text', class: 'unseen' }, 'What you want'),
    h('textarea', { id: 'ask-text', class: 'ask-text', rows: 4, maxlength: 20000, required: true, value: ask.text, 'aria-describedby': 'ask-hint', placeholder: 'Let people export their cart as a file they can send', oninput: (e) => { ask.text = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) e.target.form.requestSubmit(); } }),
    here ? h('div', { class: 'gives', key: 'gives' }, chips(ask.bag, { redraw, busy }), h('button', { type: 'button', class: 'quiet', key: 'give', disabled: busy, onclick: async () => { await choose(ask.bag, here); redraw(); } }, icon('clip'), gives ? 'Give another' : 'Give documents to start from'))
      : repo && ask.bag.items.length > 0 && h('p', { class: 'soft small', key: 'elsewhere' }, S.me.may.includes('read') ? `What you give is on ${S.me.instance.name}, which does not have this repository: it is not sent.` : 'What you give cannot go with this repository: it is not sent.'),
    !read ? (error ? trouble(error.message, 'Without the list of repositories nothing can be sent.') : loading(1)) : repos.length === 0 ? trouble(...(S.me.may.includes('read') ? ['No instance takes requests from here right now.', 'One must answer, have a repository enabled, and let the page change things: peer config set dashboard.write true.'] : ['Peer takes no request right now.', 'Tell whoever runs it.'])) : null, read && repos.length === 0 && S.me.write && S.me.may.includes('admin') && h('a', { class: 'button', key: 'start', href: hashOf('projects', 'new') }, icon('plus'), 'Start a project'), repos.length > 0 && [
      h('div', { class: 'field' }, h('label', { for: 'ask-repo' }, 'Repository'), h('select', { id: 'ask-repo', value: ask.repo, onchange: (e) => { ask.repo = e.target.value; ask.instance = ''; set('part', ''); } }, repos.map((r) => h('option', { key: r.repo, value: r.repo, selected: r.repo === ask.repo }, r.repo)))),
      parts.length > 0 && h('div', { class: 'field' }, h('label', { for: 'ask-part' }, 'Part'), h('select', { id: 'ask-part', onchange: (e) => set('part', e.target.value) }, h('option', { value: '', selected: ask.part === '' }, 'Let Peer find it'), parts.map((p) => h('option', { key: p, value: p, selected: p === ask.part }, p)))),
      !alone && S.me.may.includes('read') && (gives ? h('div', { class: 'field', key: 'where here' }, h('p', {}, h('strong', {}, 'Where')), h('p', { class: 'soft at-home' }, icon('machine'), `On ${S.me.instance.name}, where the documents you give are.`)) : h('fieldset', { class: 'field', key: 'where' }, h('legend', {}, 'Where'), h('div', { class: 'picks' }, radio('instance', '', ask.instance, 'Let the fleet choose', 'The first that is free and may do it', 'choose'), places.map((p) => radio('instance', p.name, ask.instance, p.name, placeHint(p, got('/fleet.json')?.instances.find((s) => s.name === p.name), S.me), 'machine'))))),
      kinds.length > 1 && h('fieldset', { class: 'field' }, h('legend', {}, 'What'), h('div', { class: 'picks' }, kinds.map((k) => radio('kind', k, ask.kind, KINDS[k]?.[1] ?? k, KINDS[k]?.[2], KINDS[k]?.[0] ?? 'bolt')))),
      h('div', { class: 'field', key: 'effort' }, h('label', { for: 'ask-effort' }, 'Effort'), h('select', { id: 'ask-effort', onchange: (e) => set('effort', e.target.value) }, h('option', { value: '', selected: ask.effort === '' }, 'As set on the machine'), Object.entries(EFFORTS).map(([k, label]) => h('option', { key: k, value: k, selected: k === ask.effort }, label)))),
      h('div', { class: 'row send-row' }, press.error && h('p', { class: 'wrong', role: 'alert' }, icon('alert'), h('span', {}, press.error)), h('button', { class: 'main big', disabled: press.busy !== null }, icon('send'), press.busy ? 'Sending' : 'Send')),
    ]);
};
