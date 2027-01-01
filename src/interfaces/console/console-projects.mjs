// THE PROJECTS ON THE PAGE: made from nothing, linked to an account, and, for those that are not at GitHub, their tasks and their
// pull requests. They are those of this instance, for who runs it, and none of it goes through a link.
//
//   GET  /projects.json?again=1                     { accounts, help, kinds, projects }; "again": the accounts are asked now
//   POST /projects                                  { title, kind, about } → a new one, on this machine alone
//   GET  /projects/<project>                        { project, reach, items }: whether this machine may write there, tasks and pulls
//   POST /projects/<project>/link                   { to, open } → GitHub, or any git server
//   POST /projects/<project>/tasks                  { title, body, later }
//   GET  /projects/<project>/<number>               one of them, with its remarks, and the change of a pull request
//   POST /projects/<project>/<number>/merge         { sha }: the commit that was read, and no other
//   POST /projects/<project>/<number>/refuse|say|take|leave
//
// What talks to git or to another machine works in a program of its own: the page never waits behind it, nor does the loop.

import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { HOME, machine, Stop } from '../../config.mjs';
import { storeIn } from '../../forge.mjs';
import { APP } from '../../host.mjs';
import { helpFor, placeOfProject, STARTS } from '../../projects.mjs';
import { shown } from '../../rules.mjs';
import { bodyOf, refuse, Refused } from '../api.mjs';
import { refusal, runsIt } from './console-rules.mjs';

const MINUTE = 60_000;
// → what src/projects.mjs answers to these words, or its refusal.
const apart = (word, ...args) => new Promise((done, fail) => {
  execFile(process.execPath, [join(APP, 'src/cli.mjs'), 'project-work', JSON.stringify([word, ...args])], { encoding: 'utf8', timeout: 15 * MINUTE, maxBuffer: 16 * 1024 ** 2, windowsHide: true }, (e, out, err) => {
    let said; try { said = JSON.parse(out.trim().split('\n').at(-1)); } catch { said = null; }
    if (said && Object.hasOwn(said, 'done')) done(said.done); else fail(Object.assign(new Error(said?.refused ?? (err.trim().split('\n').at(-1) || e?.message || 'no answer').slice(0, 300)), { refused: Boolean(said?.refused) }));
  });
});
// Kept for a while: the page asks every few seconds, and each look goes out on the network.
const keeping = (work, ms) => { const all = new Map(); return (key, { again = false, wait = true } = {}) => { const k = all.get(key); if (k && !again && Date.now() - k.at < ms) return wait ? k.value : k.now ?? null; const one = { at: Date.now(), now: k?.now }; one.value = work(key).then((v) => { one.now = v; return v; }, (e) => { all.delete(key); throw e; }); one.value.catch(() => {}); all.set(key, one); return wait ? one.value : one.now ?? null; }; };
export const projectsHere = () => {
  const accounts = keeping(() => apart('accounts'), 5 * MINUTE); const reach = keeping((name) => apart('reach', name), 10 * MINUTE);
  const store = (name) => storeIn(join(HOME, 'projects', name, 'forge'));
  return {
    names: () => Object.keys(machine().projects), place: placeOfProject, enabled: (name) => machine().projects[name].enabled !== false, items: (name) => store(name).all(), one: (name, n) => store(name).read(n),
    accounts: (again) => accounts('', { again }), reach: (name) => reach(name, { wait: false }), change: (name, n) => apart('change', name, n),
    // What was known of it is asked again after it changed.
    act: async (word, ...args) => { const r = await apart(word, ...args); if (['link', 'create'].includes(word)) reach(args[0], { again: true, wait: false }); return r; },
  };
};

const lined = ({ number, kind, title, state, draft = false, by, at, labels, comments }, label) => ({ number, kind: kind === 'pull' ? 'pull' : 'task', title, state, draft, by, at: Date.parse(at), taken: kind === 'pull' || (labels ?? []).includes(label), remarks: comments.length });
const WORDS = { link: 'linked', merge: 'merged', refuse: 'closed', say: 'wrote on', take: 'gave Peer', leave: 'took back' };
// `here`: what `projectsHere` gives. `permit` and `write` as for the documents.
export const projectsRoute = async (request, url, caller, { here, write, permit, instance, label = () => 'peer' }) => {
  const [head, ...rest] = url.pathname.split('/').slice(1).map((s) => { try { return decodeURIComponent(s); } catch { return refuse(400, 'unreadable address'); } });
  if (caller.kind === 'link' || !(head === 'projects.json' && rest.length === 0) && !(head === 'projects' && rest.length < 4)) return null;
  if (!runsIt(caller)) refuse(403, 'the projects of this instance are for who runs it');
  const by = (wanted) => (request.method === wanted ? undefined : refuse(405, wanted)); const allow = (what) => { const r = refusal(caller, what, { write }); if (r) refuse(r.code, r.words); };
  const telling = async (work) => { try { return await work(); } catch (e) { if (e instanceof Refused) throw e; return refuse(e.refused || e instanceof Stop ? 409 : 500, e.message); } };
  const open = (name, kind) => here.items(name).filter((i) => i.kind === kind && i.state === 'open').length;
  const said = (name) => { const { repo, base, where, address } = here.place(name); return { name, repo, base, where, address, enabled: here.enabled(name), tasks: where === 'github' ? 0 : open(name, 'issue'), pulls: where === 'github' ? 0 : open(name, 'pull') }; };
  if (head === 'projects.json') {
    by('GET'); const accounts = await telling(() => here.accounts(url.searchParams.has('again')));
    return [200, shown({ accounts, help: helpFor(accounts), kinds: Object.entries(STARTS).map(([id, { label: words }]) => ({ id, label: words })), projects: here.names().map(said) })];
  }
  const [name, number, action] = rest;
  if (name === undefined) {
    by('POST'); allow('project'); const { title, kind = 'web', about = '' } = await bodyOf(request);
    if (typeof title !== 'string' || title.trim() === '' || title.length > 80 || /\p{C}/u.test(title)) refuse(400, 'give the project a name, in 80 letters at most'); if (!Object.hasOwn(STARTS, kind)) refuse(400, `kind: ${Object.keys(STARTS).join(', ')}`); if (typeof about !== 'string' || about.length > 2000) refuse(400, 'say what it is for in 2000 letters at most');
    const noted = permit(caller, 'project'); const made = await telling(() => here.act('create', title, { kind, about })); noted(instance, `made the project ${made}`); return [201, shown(said(made))];
  }
  if (!here.names().includes(name)) refuse(404, `no project "${name}" here for you`); const place = here.place(name);
  if (number === undefined) { by('GET'); return [200, shown({ project: said(name), reach: here.reach(name), items: place.where === 'github' ? [] : here.items(name).map((i) => lined(i, label(name))).reverse() })]; }
  if (number === 'link' && action === undefined) {
    by('POST'); allow('project'); const { to = 'github', open: everyone = false } = await bodyOf(request); if (typeof to !== 'string' || to.length > 300 || typeof everyone !== 'boolean') refuse(400, 'say where: "github", owner/name, or the address of a git repository');
    const noted = permit(caller, 'project'); await telling(() => here.act('link', name, to.trim() || 'github', { open: everyone })); noted(instance, `linked ${name} to ${here.place(name).address}`); return [200, shown(said(name))];
  }
  if (place.where === 'github') refuse(409, `the tasks and the pull requests of ${name} are at ${place.address}`);
  if (number === 'tasks' && action === undefined) {
    by('POST'); allow('task'); const { title, body = '', later = false } = await bodyOf(request); const noted = permit(caller, 'task'); const made = await telling(() => here.act('task', name, { title, body, later: later === true, by: caller.person ?? 'owner' })); noted(instance, `wrote task #${made.number} of ${name}`); return [201, shown(lined(made, label(name)))];
  }
  const it = /^[1-9]\d{0,8}$/.test(number) ? here.one(name, Number(number)) : null; if (!it) refuse(404, `nothing has the number ${number} in ${name}`);
  if (action === undefined) {
    by('GET'); let change = null; let missing = null; if (it.kind === 'pull') { try { change = await here.change(name, it.number); } catch (e) { missing = e.message; } }
    return [200, { ...shown({ ...lined(it, label(name)), project: name, body: it.body, comments: it.comments.map(({ by: who, body, at }) => ({ by: who, body, at: Date.parse(at) })), branch: it.head ?? null, base: it.base ?? null, missing }), change: change && { ...shown({ ...change, text: '' }), text: shown(change.text.replaceAll('\t', '    ')) } }];
  }
  if (!Object.hasOwn(WORDS, action) || action === 'link') return null; by('POST'); allow('decide'); const { sha, words } = await bodyOf(request);
  if (action === 'merge' && !/^[0-9a-f]{40,64}$/.test(sha ?? '')) refuse(400, 'give the "sha" of the change you have read');
  const noted = permit(caller, 'decide'); await telling(() => here.act(action, name, it.number, action === 'merge' ? { sha } : action === 'say' ? { words, by: caller.person ?? 'owner' } : {})); noted(instance, `${WORDS[action]} #${it.number} of ${name}`); return [200, { done: true }];
};
