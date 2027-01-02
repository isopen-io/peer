// WHERE THE TASKS AND THE PULL REQUESTS OF A PROJECT LIVE, when it is not GitHub: in files of this machine.
//
// The rest of Peer speaks to GitHub in the words of its own tool, `gh`, and one door carries them (`gh` in src/host.mjs).
// A project whose `forge` is "peer" has the same words answered here, so every step, every proof and every rule of a merge
// is the same with GitHub, with any other git server, and with no server at all. Words that are not known here are refused.
//
// An issue and a pull request share their numbers, as on GitHub: projects/<project>/forge/<number>.json.

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hostFailure, Stop } from './config.mjs';

export const pullUrl = (project, number) => `peer://${project}/pull/${number}`;
export const issueUrl = (project, number) => `peer://${project}/issues/${number}`;
export const IS_LOCAL = /^peer:\/\/([a-z0-9][a-z0-9-]*)\/(pull|issues)\/([1-9]\d*)$/;
const NAME = /^([1-9]\d*)\.json$/;

// --- the files --------------------------------------------------------------------------------------
export const storeIn = (folder) => {
  const file = (n) => join(folder, `${n}.json`);
  const numbers = () => (existsSync(folder) ? readdirSync(folder) : []).flatMap((f) => (NAME.test(f) ? [Number(NAME.exec(f)[1])] : [])).sort((a, b) => a - b);
  const read = (n) => { if (!/^[1-9]\d*$/.test(String(n)) || !existsSync(file(n))) return null; try { return JSON.parse(readFileSync(file(n), 'utf8')); } catch { return hostFailure(`${file(n)} cannot be read`); } };
  const write = (it) => { writeFileSync(`${file(it.number)}.new`, JSON.stringify(it, null, 2)); renameSync(`${file(it.number)}.new`, file(it.number)); return it; };
  // Two programs that open something in the same instant get two numbers: the file is created, or refused.
  const add = (it) => {
    mkdirSync(folder, { recursive: true });
    for (let n = (numbers().at(-1) ?? 0) + 1; ; n += 1) { const made = { number: n, state: 'open', comments: [], at: new Date().toISOString(), ...it }; try { writeFileSync(file(n), JSON.stringify(made, null, 2), { flag: 'wx' }); return made; } catch (e) { if (e.code !== 'EEXIST') throw e; } }
  };
  const all = (kind) => numbers().map(read).filter((it) => it && (!kind || it.kind === kind));
  const change = (n, kind, work) => { const it = read(n); if (it?.kind !== kind) hostFailure(`no ${kind === 'pull' ? 'pull request' : 'issue'} #${n} in this project`); return write({ ...it, ...work(it) }); };
  return { add, all, change, read };
};
const comment = (by, body) => (it) => ({ comments: [...it.comments, { id: it.comments.length + 1, by, body, at: new Date().toISOString() }] });

// --- the merge --------------------------------------------------------------------------------------
// A merge commit, made without any work tree, then pushed: git refuses it if the base moved meanwhile. `git(...)` runs in the
// clone; → its text, or throws. `sha`: the commit that was read, and no other. `before`: told the merge just before it leaves.
export const mergeInto = ({ git, base, pull, sha, before = () => {} }) => {
  const ref = (b) => `refs/remotes/origin/${b}`; const fetch = (b) => git('fetch', '-q', '--no-tags', 'origin', `+refs/heads/${b}:${ref(b)}`);
  fetch(base); fetch(pull.head); const head = git('rev-parse', ref(pull.head)); const onto = git('rev-parse', ref(base));
  if (sha && head !== sha) hostFailure(`the branch moved: it holds ${head.slice(0, 10)}, not ${sha.slice(0, 10)}`);
  let tree; try { tree = git('merge-tree', '--write-tree', onto, head).split('\n')[0]; } catch { hostFailure(`${pull.head} and ${base} changed the same lines: join ${base} to it first`); }
  const commit = git('commit-tree', tree, '-p', onto, '-p', head, '-m', `Merge pull request #${pull.number}: ${pull.title}`);
  before({ commit, head }); git('push', '-q', 'origin', `${commit}:refs/heads/${base}`); fetch(base);
  return { commit, head };
};

// --- the words of `gh` ------------------------------------------------------------------------------
const SWITCHES = ['--draft', '--merge', '--undo', '--log-failed', '--force'];
export const wordsOf = (args) => {
  const named = {}; const plain = [];
  for (let i = 0; i < args.length; i += 1) { const a = args[i]; if (!/^-/.test(a)) plain.push(a); else if (SWITCHES.includes(a)) named[a] = true; else { i += 1; named[a] = args[i]; } }
  return { plain, named };
};
const textOf = (o) => (o['--body-file'] ? readFileSync(o['--body-file'], 'utf8') : o['--body'] ?? '');
const PER = 100;
// `project`: its name; `folder`: where its files are; `base`: its branch; `who`: the name that what is written here carries.
// → (args) => what `gh` would have printed.
export const forgeOf = ({ project, folder, base, git, who = 'owner' }) => {
  const store = storeIn(folder);
  const headNow = (pull) => { if (pull.state !== 'open') return pull.sha ?? null; try { return git('ls-remote', '--heads', 'origin', `refs/heads/${pull.head}`).split('\t')[0] || (pull.sha ?? null); } catch (e) { if (e instanceof Stop) throw e; return pull.sha ?? null; } };
  // A merge that was cut: the base says whether it was done.
  const merged = ({ commit, head }) => ({ state: 'merged', draft: false, commit, sha: head, merging: undefined, merged: new Date().toISOString() });
  const settled = (n) => {
    const p = store.read(n); if (p?.state !== 'open' || !p.merging) return p; const ref = `refs/remotes/origin/${p.base}`; git('fetch', '-q', '--no-tags', 'origin', `+refs/heads/${p.base}:${ref}`);
    let done = true; try { git('merge-base', '--is-ancestor', p.merging.commit, ref); } catch { done = false; } return store.change(n, 'pull', () => (done ? merged(p.merging) : { merging: undefined }));
  };
  const numberOf = (word) => { const m = IS_LOCAL.exec(word ?? '') ?? (/^[1-9]\d*$/.test(word ?? '') ? [null, project, null, word] : null); return m && m[1] === project ? Number(m[3]) : hostFailure(`"${word}" is not in this project, whose tasks and pull requests Peer keeps itself`); };
  const issue = (i) => ({ number: i.number, title: i.title, body: i.body, state: i.state === 'open' ? 'open' : 'closed', author_association: 'OWNER', user: { login: i.by ?? who, type: 'User' }, labels: (i.labels ?? []).map((name) => ({ name })), milestone: i.milestone ? { title: i.milestone, due_on: null } : null, html_url: issueUrl(project, i.number), ...(i.kind === 'pull' ? { pull_request: {} } : {}) });
  const pull = (p) => ({
    number: p.number, title: p.title, body: p.body, url: pullUrl(project, p.number), state: p.state.toUpperCase(), isDraft: p.draft, headRefName: p.head, headRefOid: headNow(p), baseRefName: p.base, isCrossRepository: false,
    mergeable: 'UNKNOWN', reviewDecision: p.asksChanges ? 'CHANGES_REQUESTED' : '', statusCheckRollup: [], mergeCommit: p.commit ? { oid: p.commit } : null, changedFiles: 0,
  });
  const api = (path, o) => {
    const [head, query = ''] = path.split('?'); const q = new URLSearchParams(query); const rest = head.replace(/^repos\/[^/]+\/[^/]+\/?/, '').split('/');
    if (head === 'rate_limit') return {};
    if (head === 'user') return { login: who };
    if (rest[0] === '') return o['-q'] === '.permissions.push' ? true : { permissions: { push: true } };
    if (rest[0] === 'collaborators') return { permission: 'write' };
    if (rest[0] === 'commits') return git('show', '-s', '--format=%cI', rest[1]);
    if (rest[0] === 'pulls') return [];
    if (rest[0] === 'issues' && rest[1] === undefined) { const page = Number(q.get('page') ?? 1); const wanted = q.get('state') ?? 'open'; return store.all().filter((i) => wanted === 'all' || (i.state === 'open') === (wanted === 'open')).reverse().slice((page - 1) * PER, page * PER).map(issue); }
    if (rest[0] === 'issues' && rest[2] === undefined) return issue(store.read(rest[1]) ?? hostFailure(`no issue #${rest[1]} in this project`));
    if (rest[0] === 'issues' && rest[2] === 'comments') return Number(q.get('page') ?? 1) > 1 ? [] : (store.read(rest[1])?.comments ?? []).map((c) => ({ id: c.id, body: c.body, created_at: c.at, author_association: 'OWNER', user: { login: c.by, type: 'User' } }));
    return undefined;
  };
  const list = (o) => store.all('pull').filter((p) => (o['--state'] ?? 'open') === 'all' || p.state === 'open').filter((p) => !o['--head'] || p.head === o['--head'])
    .filter((p) => !o['--search'] || p.body.includes(o['--search'].split(' ')[0])).map(pull);
  const ISSUE = {
    view: (n) => ({ ...issue(store.read(n) ?? hostFailure(`no issue #${n}`)), closedByPullRequestsReferences: [] }),
    create: (_, o) => issueUrl(project, store.add({ kind: 'issue', title: o['--title'], body: textOf(o), labels: [], milestone: o['--milestone'] ?? null, by: who }).number),
    edit: (n, o) => { store.change(n, 'issue', (i) => ({ ...(o['--title'] ? { title: o['--title'] } : {}), ...(o['--body-file'] || o['--body'] !== undefined ? { body: textOf(o) } : {}), labels: [...new Set([...(i.labels ?? []), ...(o['--add-label'] ? [o['--add-label']] : [])])].filter((l) => l !== o['--remove-label']) })); return ''; },
    comment: (n, o) => { store.change(n, 'issue', comment(who, textOf(o))); return ''; },
    close: (n, o) => { store.change(n, 'issue', (i) => ({ ...(o['--comment'] ? comment(who, o['--comment'])(i) : {}), state: 'closed' })); return ''; },
  };
  const stillOpen = (p) => { if (p.state !== 'open') hostFailure(`pull request #${p.number} is ${p.state}`); return p; };
  const PULL = {
    view: (n) => pull(store.read(n) ?? hostFailure(`no pull request #${n}`)),
    create: (_, o) => pullUrl(project, store.add({ kind: 'pull', title: o['--title'], body: textOf(o), draft: Boolean(o['--draft']), head: o['--head'], base: o['--base'] ?? base, by: who }).number),
    edit: (n, o) => { store.change(n, 'pull', () => ({ body: textOf(o) })); return ''; },
    comment: (n, o) => { store.change(n, 'pull', comment(who, textOf(o))); return ''; },
    ready: (n, o) => { store.change(n, 'pull', (p) => { stillOpen(p); return { draft: Boolean(o['--undo']) }; }); return ''; },
    close: (n, o) => { store.change(n, 'pull', (p) => { stillOpen(p); return { ...(o['--comment'] ? comment(who, o['--comment'])(p) : {}), state: 'closed', sha: headNow(p) }; }); return ''; },
    merge: (n, o) => { const p = stillOpen(store.read(n) ?? hostFailure(`no pull request #${n}`)); const done = mergeInto({ git, base: p.base, pull: p, sha: o['--match-head-commit'], before: (merging) => store.change(n, 'pull', () => ({ merging })) }); store.change(n, 'pull', () => merged(done)); return ''; },
  };
  return (args) => {
    const { plain: [what, verb, name], named: o } = wordsOf(args);
    if (what === 'pr') (verb === 'list' ? store.all('pull').map((p) => p.number) : name ? [numberOf(name)] : []).forEach(settled);
    const said = what === 'api' ? api(verb, o) : what === 'run' ? (verb === 'list' ? [] : { jobs: [] }) : what === 'label' ? '' : what === 'issue' ? ISSUE[verb]?.(name && numberOf(name), o) : what === 'pr' ? (verb === 'list' ? list(o) : PULL[verb]?.(name && numberOf(name), o)) : undefined;
    if (said === undefined) hostFailure(`"gh ${args.slice(0, 2).join(' ')}" has no answer in a project whose tasks Peer keeps itself`);
    return typeof said === 'string' ? said : JSON.stringify(said);
  };
};
