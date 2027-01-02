// The projects of this machine, for who runs it: started here from nothing, linked to an account when somebody asks for it, and
// what this machine still lacks for that. For one that is not at GitHub, its tasks and its pull requests (pull.js).
import { open, toast, wrongLine } from './boxes.js';
import { arrows, h, out } from './dom.js';
import { icon } from './icons.js';
import { age, empty, loading, note, pill, presser, title, trouble } from './pieces.js';
import { drawOne } from './pull.js';
import { call, change, GIVEN_UP, go, got, redraw, refresh, S, troubleWith, wrong } from './store.js';
import { hashOf, itemState, many, sentence, WHERE } from './words.js';

const press = presser(() => redraw()); const enc = encodeURIComponent; const ask = { title: '', kind: 'web', about: '' }; let over = false;
const LONG = () => AbortSignal.timeout(10 * 60_000); // a whole history may have to leave
const mayMake = (me) => me.write && me.may.includes('admin'); const mayWriteTask = (me) => me.write && me.may.includes('talk');
const all = () => got('/projects.json')?.projects ?? []; const named = (name) => all().find((p) => p.name === name) ?? null;

// A command to type at the machine, with what copies it.
const command = (text) => h('span', { class: 'command', key: text }, h('code', { tabindex: 0 }, text), h('button', { type: 'button', class: 'quiet round', 'aria-label': `Copy: ${text}`, title: 'Copy', onclick: async () => { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Select it and copy it'); } } }, icon('copy')));

// --- what this machine has ----------------------------------------------------------------------------
const again = () => press.run('again', async () => { await call('/projects.json?again=1'); await refresh({ all: true }); });
const ready = ({ git, identity, github }) => [git && 'git is installed', identity && 'git knows who signs the commits', github.state === 'ready' && `signed in to GitHub as ${github.login}`].filter(Boolean);
const accounts = ({ accounts: has, help }) => h('section', { class: 'accounts', key: 'accounts', 'aria-labelledby': 'accounts-title' }, h('h2', { id: 'accounts-title' }, 'This machine'),
  h('ul', { role: 'list' }, ready(has).map((t) => h('li', { key: t, 'data-tone': 'good' }, icon('check'), h('span', {}, sentence(t)))), help.map((x) => h('li', { key: x.what, 'data-tone': 'you' }, icon('alert'), h('div', {}, h('p', {}, sentence(x.why)), x.run && [h('p', { class: 'soft small' }, 'In a terminal of this machine:'), command(x.run)])))),
  h('button', { type: 'button', class: 'quiet', disabled: press.busy !== null, onclick: again }, icon('retry'), press.busy === 'again' ? 'Checking' : 'Check again'), press.at === 'again' && press.error && wrongLine(press.error));

// --- the list -----------------------------------------------------------------------------------------
const counts = (p) => (p.where === 'github' ? '' : [p.pulls > 0 && `${p.pulls} to read`, p.tasks > 0 && many(p.tasks, 'task')].filter(Boolean).join(', ') || 'nothing open');
const entry = (p) => h('li', { key: p.name }, h('a', { href: hashOf('projects', p.name), class: 'entry paper-entry', 'data-entry': '', 'aria-current': S.route.project === p.name ? 'true' : undefined }, h('span', { class: 'paper-kind' }, icon(WHERE[p.where].icon)),
  h('span', { class: 'entry-top' }, h('span', { class: 'entry-title' }, p.name), p.pulls > 0 && h('span', { class: 'badge-in' }, p.pulls)), h('span', { class: 'entry-mid soft small' }, [p.where === 'here' ? WHERE.here.text : p.address.replace(/^https:\/\//, ''), counts(p), !p.enabled && 'disabled'].filter(Boolean).join(' · '))));
const listPane = (read) => [title('Projects', mayMake(S.me) && h('div', { class: 'title-does' }, h('a', { class: 'button main', href: hashOf('projects', 'new') }, icon('plus'), 'New'))),
  read.projects.length > 0 ? h('ul', { role: 'list', class: 'papers-list', onkeydown: arrows }, read.projects.map(entry)) : empty('pull', 'No project yet', mayMake(S.me) ? 'Start one from nothing: it needs no account, and stays on this machine.' : S.me.may.includes('admin') ? 'This page only reads. On the machine: peer init "<name>".' : 'Whoever administers this instance starts one.'), accounts(read)];

// --- a new one ----------------------------------------------------------------------------------------
const create = (e) => { e.preventDefault(); press.run('make', async () => { const made = await change('project', '/projects', { body: ask, what: `Start ${ask.title}`, signal: LONG() }); if (made === GIVEN_UP) return; Object.assign(ask, { title: '', about: '' }); toast(`${made.name} is ready`); go(hashOf('projects', made.name)); }, ['.project-pane h1']); };
const PICTURE = { web: 'machine', node: 'code', python: 'terminal', words: 'doc' }; const MORE = { web: 'opens without a build, with a first test', node: 'with a first test', python: 'with a first test', words: 'no code' };
const drawNew = (kinds, asked) => h('form', { class: 'compose', onsubmit: create, key: 'new' }, h('a', { class: 'back quiet button', href: hashOf('projects') }, icon('back'), 'Projects'),
  h(asked ? 'h1' : 'h2', { class: 'compose-title', key: 'title', tabindex: -1 }, 'What do you want to start?'), h('p', { class: 'soft' }, 'Its repository, its first files, its checks and its history are made on this machine. No account is needed and nothing leaves it: you link it when you want to.'),
  h('div', { class: 'field' }, h('label', { for: 'new-title' }, 'Name'), h('input', { id: 'new-title', type: 'text', maxlength: 80, required: true, autocomplete: 'off', value: ask.title, placeholder: 'Market stall', oninput: (e) => { ask.title = e.target.value; } })),
  h('fieldset', { class: 'field' }, h('legend', {}, 'What it is'), h('div', { class: 'picks' }, kinds.map((k) => h('label', { class: 'pick', key: k.id }, h('input', { type: 'radio', name: 'kind', value: k.id, checked: ask.kind === k.id, onchange: () => { ask.kind = k.id; redraw(); } }), icon(PICTURE[k.id] ?? 'box'), h('span', {}, h('strong', {}, k.label), MORE[k.id] && h('span', { class: 'soft small' }, MORE[k.id])))))),
  h('div', { class: 'field' }, h('label', { for: 'new-about' }, 'What it is for ', h('span', { class: 'soft' }, 'goes in its README')), h('textarea', { id: 'new-about', rows: 3, maxlength: 2000, value: ask.about, placeholder: 'People who sell at a market add up a basket and say how much change to give back.', oninput: (e) => { ask.about = e.target.value; } })),
  h('div', { class: 'row send-row' }, press.at === 'make' && press.error && wrongLine(press.error), h('button', { class: 'main big', disabled: press.busy !== null }, icon('plus'), press.busy === 'make' ? 'Making it' : 'Start it')));

// --- linked to an account -----------------------------------------------------------------------------
const link = (p) => {
  let where = got('/projects.json')?.accounts.github.state === 'ready' ? 'github' : 'git'; let everyone = false; let busy = false; let error = ''; const { github } = got('/projects.json').accounts; const help = got('/projects.json').help.find((x) => x.what === 'github');
  return open((box) => { const set = (work) => () => { work(); error = ''; box.redraw(); }; const pick = (id, word, text, name) => h('label', { class: 'pick', key: id }, h('input', { type: 'radio', name: 'where', checked: where === id, onchange: set(() => { where = id; }) }), icon(name), h('span', {}, h('strong', {}, word), h('span', { class: 'soft small' }, text)));
    return h('form', { onsubmit: async (e) => { e.preventDefault(); if (busy) return; const to = e.target.elements.to.value.trim(); busy = true; error = ''; box.redraw(); try { const r = await change('project', `/projects/${enc(p.name)}/link`, { body: { to: to || 'github', open: where === 'github' && everyone }, what: `Link ${p.name}`, signal: LONG() }); if (r !== GIVEN_UP) { box.close(); toast(`${p.name} is linked`); return; } } catch (x) { error = wrong(x); } busy = false; box.redraw(); } },
      h('fieldset', { class: 'field' }, h('legend', { class: 'unseen' }, 'Where'), h('div', { class: 'picks' }, pick('github', 'GitHub', github.state === 'ready' ? `with the account ${github.login}` : 'no account is signed in here', 'pull'), pick('git', 'Another git server', 'GitLab, Gitea, your own', 'link'))),
      where === 'github' ? [github.state !== 'ready' && help && note('you', 'alert', h('p', {}, sentence(help.why)), help.run && command(help.run)),
        h('label', { for: 'link-to', key: 'l1' }, 'Repository ', h('span', { class: 'soft' }, 'made if it does not exist')), h('input', { id: 'link-to', key: 'github', name: 'to', type: 'text', autocomplete: 'off', spellcheck: 'false', placeholder: `${github.login ?? 'owner'}/${p.name}` }),
        h('label', { class: 'tick', key: 'open' }, h('input', { type: 'checkbox', checked: everyone, onchange: set(() => { everyone = !everyone; }) }), h('span', {}, h('strong', {}, 'Open to everyone'), h('span', { class: 'soft small' }, 'a new repository is private otherwise'))),
        h('p', { class: 'soft small', key: 't1' }, `Its history goes there${p.tasks > 0 ? `, and its ${many(p.tasks, 'open task')} become issues` : ''}. From then on, pull requests are read and merged at GitHub.`)]
        : [h('label', { for: 'link-to', key: 'l2' }, 'Address of an empty repository'), h('input', { id: 'link-to', key: 'git', name: 'to', type: 'text', required: true, autocomplete: 'off', spellcheck: 'false', placeholder: 'git@git.example.com:team/shop.git' }), h('p', { class: 'soft small', key: 't2' }, 'Its history goes there, with the keys git has on this machine. Its tasks and pull requests stay here, in Peer. Never put a password in the address.')],
      wrongLine(error), h('div', { class: 'row end stays' }, h('button', { type: 'button', onclick: () => box.close() }, 'Cancel'), h('button', { class: 'main', disabled: busy || (where === 'github' && github.state !== 'ready') }, icon('link'), busy ? 'Linking it' : 'Link it')));
  }, { title: `Link ${p.name}`, wide: true });
};

// --- a task -------------------------------------------------------------------------------------------
const addTask = (p) => { let busy = false; let error = ''; const typed = {}; const field = (id, label, hint, rows) => [h('label', { for: id, key: `${id} l` }, label), h('textarea', { id, key: id, name: id, rows, maxlength: 20_000, required: true, value: typed[id] ?? '', placeholder: hint })];
  return open((box) => h('form', { onsubmit: async (e) => { e.preventDefault(); if (busy) return; const data = new FormData(e.target); const get = (k) => String(data.get(k) ?? '').trim(); busy = true; error = ''; box.redraw();
    try { const r = await change('task', `/projects/${enc(p.name)}/tasks`, { body: { title: get('title'), body: `## Context\n${get('context')}\n\n## Done when\n${get('done').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => (/^[-*] /.test(l) ? l : `- ${l}`)).join('\n')}`, later: data.get('now') === null }, what: 'Write a task' }); if (r !== GIVEN_UP) { box.close(); toast(`Task #${r.number} is written`); return; } } catch (x) { error = wrong(x); } busy = false; box.redraw(); } },
    h('label', { for: 'title' }, 'Title'), h('input', { id: 'title', name: 'title', type: 'text', required: true, maxlength: 200, autofocus: true, autocomplete: 'off', placeholder: 'Print a receipt' }), field('context', 'Context', 'Some people ask for one.', 2), field('done', 'Done when, one line for each thing to check', 'a receipt fits on a 58 mm roll', 3),
    h('label', { class: 'tick' }, h('input', { type: 'checkbox', name: 'now', checked: true }), h('span', {}, h('strong', {}, 'Peer may take it'), h('span', { class: 'soft small' }, 'it waits otherwise, until you give it'))), wrongLine(error), h('div', { class: 'row end stays' }, h('button', { type: 'button', onclick: () => box.close() }, 'Cancel'), h('button', { class: 'main', disabled: busy }, 'Write it'))), { title: 'New task', wide: true }); };

// --- one project --------------------------------------------------------------------------------------
const line = (p) => (i) => h('li', { key: i.number }, h('a', { class: 'entry item', href: hashOf('projects', p.name, String(i.number)) }, h('span', { class: 'id' }, `#${i.number}`), h('span', { class: 'entry-title' }, i.title), pill(itemState(i)), h('span', { class: 'soft small' }, age(i.at), i.remarks > 0 && ` · ${many(i.remarks, 'remark')}`)));
const group = (p, name, items, none) => h('section', { key: name, class: 'items', 'aria-labelledby': `g-${name.replace(/\W/g, '')}` }, h('h2', { id: `g-${name.replace(/\W/g, '')}` }, name, ' ', h('span', { class: 'count' }, items.length)), items.length > 0 ? h('ul', { role: 'list' }, items.map(line(p))) : none && h('p', { class: 'soft' }, none));
const drawHome = (p) => {
  const path = `/projects/${enc(p.name)}`; const read = got(path); const error = troubleWith(path); const items = read?.items ?? []; const live = items.filter((i) => i.state === 'open'); const done = items.filter((i) => i.state !== 'open'); const { reach } = read ?? {};
  return h('div', { class: 'project-pane', key: p.name }, h('header', { class: 'project-head' }, h('a', { class: 'back quiet round button', href: hashOf('projects'), 'aria-label': 'Back to the projects' }, icon('back')), h('div', {}, title(p.name), h('p', { class: 'soft small' }, p.where === 'here' ? WHERE.here.text : out(/^https:/.test(p.address) ? p.address : null, p.address), ` · branch ${p.base}`)),
    h('div', { class: 'title-does' }, p.where === 'here' && mayMake(S.me) && h('button', { type: 'button', onclick: () => link(p) }, icon('link'), 'Link it'), p.where !== 'github' && mayWriteTask(S.me) && h('button', { type: 'button', class: 'main', onclick: () => addTask(p) }, icon('plus'), 'New task'))),
    reach && !reach.ok && note('bad', 'alert', h('p', {}, sentence(reach.text))),
    p.where === 'here' && note('calm', 'machine', h('p', {}, 'It is as safe as this disk: nothing of it is anywhere else. Work goes the same way as with an account: a branch for each task, its proofs, a pull request that you read here.')),
    p.where === 'github' ? note('calm', 'pull', h('p', {}, 'Its tasks and its pull requests are at GitHub: ', out(`${p.address}/issues`, 'issues'), ', ', out(`${p.address}/pulls`, 'pull requests'), '.'), h('p', { class: 'soft' }, 'Peer follows them there, with the account of this machine.'))
      : !read ? (error ? trouble(error.message, 'This page tries again by itself.') : loading(3)) : [group(p, 'To read', live.filter((i) => i.kind === 'pull'), 'No pull request is open.'), group(p, 'Tasks', live.filter((i) => i.kind === 'task'), 'No task is open. Write one, or ask for something in a session.'),
        done.length > 0 && h('button', { type: 'button', class: 'quiet more', key: 'more', 'aria-expanded': over ? 'true' : 'false', onclick: () => { over = !over; redraw(); } }, over ? 'Hide what is finished' : `Show what is finished (${done.length})`), over && group(p, 'Finished', done)]);
};

export const drawProjects = () => {
  const read = got('/projects.json'); const error = troubleWith('/projects.json'); const { project, id, compose } = S.route; const p = project ? named(project) : null;
  return h('div', { class: 'desk papers', 'data-view': project ? 'paper' : compose ? 'compose' : 'list' },
    h('div', { class: 'list-pane', key: 'list' }, read ? listPane(read) : error ? [title('Projects'), trouble(error.message, 'This page tries again by itself.')] : [title('Projects'), loading(3)]),
    h('div', { class: 'talk-pane', key: 'pane' }, !read ? loading(2) : p && id ? drawOne(p, id) : p ? drawHome(p) : project ? trouble(`no project is called "${project}" here`) : mayMake(S.me) ? drawNew(read.kinds, Boolean(compose)) : h('div', { class: 'project-pane', key: 'none' }, empty('pull', read.projects.length > 0 ? 'Choose a project' : 'Nothing to show', 'Tasks and pull requests open here.'))));
};
// In each session of a project that is on this machine alone, for who may link it.
export const placeNote = (s) => {
  if (!s || s.instance !== S.me.instance.name || !mayMake(S.me)) return null; const p = named(s.project); if (p?.where !== 'here') return null; const { github } = got('/projects.json').accounts;
  return h('p', { class: 'mark-line place-note', key: 'place' }, icon('machine'), h('span', {}, `${p.name} is on this machine only. `, h('a', { href: hashOf('projects', p.name) }, github.state === 'ready' ? `Link it to ${github.login} at GitHub, or to another server` : 'Link it to an account')));
};
