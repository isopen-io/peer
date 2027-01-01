// A PROJECT FROM NOTHING, FROM A FOLDER, OR FROM AN ACCOUNT: made on this machine, linked when somebody asks for it.
//
// A project needs no server. Its `origin` is then a git repository of this machine, beside its clone, and everything that
// Peer pushes, claims and merges goes there; its tasks and pull requests are kept by Peer (src/forge.mjs). Linked later, its
// history goes to GitHub or to any git server, with the account that this machine already uses. Nothing leaves before that.

import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { starterIn, workflowFor } from './ci.mjs';
import { HOME, HostFailure, isAddress, machine, setValue, Stop, stop } from './config.mjs';
import { pullUrl, storeIn } from './forge.mjs';
import { cloneGit, fetchBase, gh, must, P, policy, project, readTask, run, say, useProject } from './host.mjs';
import { which } from './platform/common.mjs';
import { networkLoss } from './rules.mjs';
import { secretIn } from './trust.mjs';

export const nameFor = (words) => String(words).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
const rootOf = (name) => join(HOME, 'projects', name);
export const homeOrigin = (name) => join(rootOf(name), 'origin.git');
const plainGit = (...args) => must('git', ['-c', 'core.hooksPath=/dev/null', ...args]);

// --- who and what is here ---------------------------------------------------------------------------
// The accounts of this machine, as its own tools hold them. Peer reads no password and keeps none.
export const accountsHere = () => {
  const said = (key) => run('git', ['config', '--global', key], { timeout: 10_000 }).text;
  const identity = { name: said('user.name'), email: said('user.email') };
  const here = which('gh') !== null; const r = here ? run('gh', ['api', 'user', '-q', '.login'], { timeout: 8000 }) : null;
  const github = !here ? { state: 'missing', login: null } : r.code === 0 && /^[\w-]+$/.test(r.text) ? { state: 'ready', login: r.text } : { state: networkLoss(r.output) ? 'unreachable' : 'signed out', login: null };
  return { git: which('git') !== null, identity: Boolean(identity.name && identity.email), github };
};
// What each one still needs, and the gesture that gives it. These are done at the machine: they open a browser, or ask who you are.
export const helpFor = ({ git, identity, github }) => [
  ...(git ? [] : [{ what: 'git', why: 'git is not installed: no project can be kept without it', run: 'peer doctor' }]),
  ...(identity ? [] : [{ what: 'identity', why: 'git does not know who you are: until then, the commits of new projects are signed "Peer"', run: 'git config --global user.name "Your name" && git config --global user.email you@example.com' }]),
  ...({ missing: [{ what: 'github', why: 'the GitHub tool is not installed: projects stay on this machine, or go to another git server', run: 'peer doctor' }],
    'signed out': [{ what: 'github', why: 'this machine is signed in to no GitHub account', run: 'gh auth login --web && gh auth setup-git' }],
    unreachable: [{ what: 'github', why: 'GitHub does not answer right now: what is on this machine goes on', run: null }] }[github.state] ?? []),
];
// Where one project is. `address`: as people read it, without who signs in.
const shownAddress = (to) => to.replace(/^(\w+:\/\/)[^/@]*@/, '$1');
export const placeOfProject = (name) => {
  const { repo, base = 'main', forge = 'github', origin: remote } = machine().projects[name] ?? stop(`unknown project "${name}"`);
  const where = forge === 'github' ? 'github' : remote ? 'git' : 'here';
  return { name, repo, base, where, address: where === 'github' ? `https://github.com/${repo}` : remote ? shownAddress(remote) : null };
};

// Whether this machine may write where the project is. Nothing is sent: git only says what it would do.
export const reachOf = (name) => {
  useProject(name); const { where, address } = placeOfProject(name);
  if (where === 'here') { const ok = existsSync(homeOrigin(name)); return { ok, text: ok ? 'on this machine only: "peer connect" links it to GitHub or to a git server' : `${homeOrigin(name)} is missing, and it holds the project` }; }
  if (where === 'github') { const ok = gh('api', `repos/${P.repo}`, '-q', '.permissions.push') === 'true'; return { ok, text: ok ? 'GitHub: read and write' : 'GitHub: no right to push ("gh auth login")' }; }
  const r = run('git', ['-C', P.clone, '-c', 'core.hooksPath=/dev/null', 'push', '--dry-run', '-q', 'origin', `refs/remotes/origin/${policy().base}:refs/heads/peer/reach`], { timeout: 30_000 });
  return { ok: r.code === 0, text: r.code === 0 ? `${address}: read and write; its tasks and pull requests are here` : `${address}: this machine may not write there. Sign in to it with git once, in ${P.clone}: git push --dry-run` };
};

// --- its first files --------------------------------------------------------------------------------
const NODE = (name) => JSON.stringify({ name, version: '0.1.0', private: true, type: 'module', scripts: { test: 'node --test' } }, null, 2);
const readme = (title, about, more) => `# ${title}\n\n${about || 'What this project is for, in two sentences.'}\n${more}`;
const TEST_JS = (from, what) => `import assert from 'node:assert/strict';\nimport { test } from 'node:test';\nimport { ${what} } from '${from}';\n\n`;
// Each holds the least that runs and is tested, without a single dependency: what comes next is asked for.
export const STARTS = {
  web: { label: 'A web page or application', files: ({ name, title }) => ({
    'package.json': `${NODE(name)}\n`, 'src/title.js': `// What the page is called. Replace it with the first real thing your product does.\nexport const pageTitle = (name) => name.trim() || 'Untitled';\n`,
    'src/main.js': `import { pageTitle } from './title.js';\n\nconst heading = document.querySelector('h1');\nheading.textContent = pageTitle(heading.textContent);\n`, 'src/style.css': ':root { font-family: system-ui, sans-serif; line-height: 1.5; }\nbody { margin: 0 auto; max-width: 60rem; padding: 2rem 1rem; }\n',
    'index.html': `<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="utf-8">\n    <meta name="viewport" content="width=device-width, initial-scale=1">\n    <title>${title.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</title>\n    <link rel="stylesheet" href="src/style.css">\n  </head>\n  <body>\n    <h1>${title.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</h1>\n    <script type="module" src="src/main.js"></script>\n  </body>\n</html>\n`,
    'test/title.test.js': `${TEST_JS('../src/title.js', 'pageTitle')}test('a page always has a title', () => { assert.equal(pageTitle('  Shop '), 'Shop'); assert.equal(pageTitle(' '), 'Untitled'); });\n` }), more: '\n## Try it\n\n```sh\npython3 -m http.server 8000   # then open http://localhost:8000\nnpm test\n```\n' },
  node: { label: 'A program or a library in JavaScript', files: ({ name }) => ({
    'package.json': `${NODE(name)}\n`, 'src/index.js': '// Replace it with the first real thing your program does.\nexport const greet = (name) => `Hello, ${name}`;\n',
    'test/index.test.js': `${TEST_JS('../src/index.js', 'greet')}test('it greets by name', () => { assert.equal(greet('Ana'), 'Hello, Ana'); });\n` }), more: '\n## Try it\n\n```sh\nnpm test\n```\n' },
  python: { label: 'A program or a library in Python', files: () => ({
    'requirements.txt': '', 'main.py': '"""Replace it with the first real thing your program does."""\n\n\ndef greet(name: str) -> str:\n    return f"Hello, {name}"\n\n\nif __name__ == "__main__":\n    print(greet("world"))\n',
    'test_main.py': 'from main import greet\n\n\ndef test_it_greets_by_name():\n    assert greet("Ana") == "Hello, Ana"\n' }), more: '\n## Try it\n\n```sh\npython3 main.py\n```\n' },
  words: { label: 'Documents, pictures, sound or film', files: () => ({}), more: '' },
};
const IGNORED = 'node_modules/\ndist/\nbuild/\n.venv/\n__pycache__/\n.DS_Store\n.env\n.env.*\n!.env.example\n';
// Words and media have nothing to run: reviews judge them, and the pull request says that a person reads them.
const WORDS = `\n  words:\n    paths: ["**/*.md", "docs/**", "assets/**", ".gitignore"]\n`;
const ISSUES = 'issues:\n  priority_label: peer\n  require_milestone: false\n  required_sections:\n    - [Context]\n    - [Done when, Acceptance criteria]\n';
const describe = (folder) => {
  const { text } = starterIn(folder); if (!text) return `# How Peer checks this project. Add a zone, with its checks, for each kind of file that comes.\n# Reference: https://github.com/isopen-io/peer/blob/main/docs/settings/project.md\n\n${ISSUES}\nzones:${WORDS}`;
  return `${text.trimEnd().replace(/^zones:$/m, `${ISSUES}\nzones:${WORDS.trimEnd()}`)}\n`;
};

// --- made -------------------------------------------------------------------------------------------
// What a folder should not give away, even to a history that stays here: it may be linked one day.
const PRIVATE = /(^|\/)(\.env(\.(?!example$)[^/]*)?|[^/]*\.(pem|key|p12|pfx|keystore|jks)|id_(rsa|ed25519|ecdsa|dsa)|\.npmrc|\.netrc|credentials\.json)$/i;
const identityFor = (folder) => (run('git', ['-C', folder, 'config', 'user.email']).text && run('git', ['-C', folder, 'config', 'user.name']).text ? [] : ['-c', 'user.name=Peer', '-c', 'user.email=peer@localhost']);
const put = (root, path, text) => { const f = join(root, path); if (lstatSync(f, { throwIfNoEntry: false })) return; mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text); };
const free = (name) => {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) stop('give the project a name with at least one letter or digit');
  if (Object.hasOwn(machine().projects, name)) stop(`there is already a project "${name}" here`);
  if (existsSync(rootOf(name))) stop(`${rootOf(name)} holds what is left of a former project "${name}": look at it, or choose another name`);
};
// The history of a folder, as it is; or its files as a first commit. The folder itself is not touched.
const takeFolder = (from, origin, base) => {
  if (!lstatSync(from, { throwIfNoEntry: false })?.isDirectory()) stop(`${from} is not a folder`);
  if (from === homedir() || from === '/' || HOME.startsWith(from)) stop(`${from} holds more than a project: name the folder of the project`);
  if (existsSync(join(from, '.git'))) {
    const g = (...a) => run('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', '-C', from, ...a]);
    if (g('rev-parse', '--verify', '-q', 'HEAD').code !== 0) stop(`${from} has no commit yet: make the first one, then ask again`);
    const other = g('remote', 'get-url', 'origin').text; const github = /github\.com[/:]([\w.-]+\/[\w.-]+?)(\.git)?$/.exec(other)?.[1];
    if (github) stop(`${from} already comes from GitHub: peer init ${github}`);
    if (g('push', '-q', origin, `HEAD:refs/heads/${base}`).code !== 0) stop(`the history of ${from} cannot be read`);
    if (g('status', '--porcelain').text !== '') say('what is not committed in that folder stays there: only its history was taken');
    return;
  }
  const inside = mkdtempSync(join(tmpdir(), 'peer-new-'));
  try {
    const g = (...a) => must('git', ['-c', 'core.hooksPath=/dev/null', `--git-dir=${join(inside, '.git')}`, `--work-tree=${from}`, ...identityFor(inside), ...a], { cwd: from });
    must('git', ['init', '-q', '-b', base, inside]); g('add', '-A');
    const named = run('git', [`--git-dir=${join(inside, '.git')}`, 'ls-files', '-z'], { cwd: from }).raw.split('\0').filter(Boolean);
    const small = (f) => { const s = lstatSync(join(from, f), { throwIfNoEntry: false }); return s?.isFile() && s.size < 1_000_000 ? readFileSync(join(from, f), 'utf8') : ''; };
    const kept = named.filter((f) => PRIVATE.test(f) || /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(small(f)) || (secretIn(small(f), { test: true }) !== null));
    for (let i = 0; i < kept.length; i += 200) g('rm', '-q', '--cached', '--', ...kept.slice(i, i + 200).map((f) => `:(literal)${f}`));
    if (kept.length > 0) say(`left out, since they look private: ${kept.slice(0, 10).join(', ')}${kept.length > 10 ? `, and ${kept.length - 10} more` : ''}`);
    if (named.length === kept.length) stop(`${from} holds nothing that can be kept`);
    g('commit', '-q', '-m', 'The project as it was given to Peer'); g('push', '-q', origin, `HEAD:refs/heads/${base}`);
  } finally { rmSync(inside, { recursive: true, force: true }); }
};
// What is missing for Peer to work on it, as a commit on top: its description, how it is checked, what git leaves out.
const complete = (origin, base, { name, title, about, kind }) => {
  const inside = mkdtempSync(join(tmpdir(), 'peer-new-'));
  try {
    plainGit('clone', '-q', origin, inside); const first = run('git', ['-C', inside, 'rev-parse', '--verify', '-q', 'HEAD']).code !== 0;
    if (first) plainGit('-C', inside, 'symbolic-ref', 'HEAD', `refs/heads/${base}`); else plainGit('-C', inside, 'checkout', '-q', base);
    const start = STARTS[first ? kind : 'words'];
    Object.entries(start.files({ name, title })).forEach(([path, text]) => put(inside, path, text));
    put(inside, 'README.md', readme(title, about, start.more)); put(inside, '.gitignore', IGNORED); plainGit('-C', inside, 'add', '-A');
    put(inside, '.peer/project.yaml', describe(inside)); if (starterIn(inside).text) put(inside, '.github/workflows/peer-ci.yml', workflowFor(base)); plainGit('-C', inside, 'add', '-A');
    if (run('git', ['-C', inside, 'diff', '--cached', '--quiet']).code === 0) return;
    plainGit('-C', inside, ...identityFor(inside), 'commit', '-q', '-m', first ? `Start ${title}` : 'Describe the project for Peer'); plainGit('-C', inside, 'push', '-q', 'origin', `HEAD:refs/heads/${base}`);
  } finally { rmSync(inside, { recursive: true, force: true }); }
};
// → the name it has here. Anything that fails leaves neither a folder nor a setting.
export const createProject = (title, { about = '', kind = 'web', from, base = 'main' } = {}) => {
  const name = nameFor(title); free(name); if (!Object.hasOwn(STARTS, kind)) stop(`kind: ${Object.keys(STARTS).join(', ')}`);
  const origin = homeOrigin(name);
  try {
    mkdirSync(rootOf(name), { recursive: true }); plainGit('init', '-q', '--bare', '-b', base, origin);
    if (from) takeFolder(resolve(from), origin, base);
    complete(origin, base, { name, title: title.trim(), about: about.trim(), kind });
    setValue(`projects.${name}`, JSON.stringify({ repo: `here/${name}`, base, forge: 'peer' }));
    cloneProject(name);
  } catch (e) { if (!Object.hasOwn(machine().projects, name) || !existsSync(join(rootOf(name), 'repo'))) { rmSync(rootOf(name), { recursive: true, force: true }); } throw e; }
  say(`${name}: made on this machine, and nowhere else`); return name;
};
// Where its clone comes from: GitHub, its own server, or this machine.
export const cloneProject = (name) => {
  useProject(name); const { repo, base, forge, origin: remote } = policy(); const own = forge === 'peer'; const from = !own ? `https://github.com/${repo}.git` : remote ?? homeOrigin(name);
  if (!existsSync(P.clone)) { if (!own || remote) say(`${name}: cloning ${own ? shownAddress(remote) : repo}`); must('git', ['clone', '-q', '--no-tags', '--branch', base, '--', from, P.clone], { timeout: 3_600_000, remote: !own || Boolean(remote) }); }
  if (own) identityFor(P.clone).filter((x) => x !== '-c').forEach((x) => { const [key, value] = x.split('='); cloneGit('config', key, value); });
};
// A project that already lives on a git server other than GitHub.
export const addRemote = (address, base) => {
  if (!isAddress(address)) stop(`"${address}" is not the address of a git repository`);
  const parts = address.replace(/\.git\/?$/, '').split(/[/:]/).filter(Boolean).map((p) => p.replace(/[^\w.-]/g, '-')); const name = nameFor(parts.at(-1)); free(name);
  const head = base ?? /^ref: refs\/heads\/(\S+)\tHEAD/m.exec(must('git', ['ls-remote', '--symref', '--', address, 'HEAD'], { remote: true, timeout: 60_000 }))?.[1] ?? stop(`${shownAddress(address)} is empty or does not say its branch: peer init ${address} <branch>`);
  setValue(`projects.${name}`, JSON.stringify({ repo: `${parts.at(-2) ?? 'git'}/${parts.at(-1)}`, base: head, forge: 'peer', origin: address })); return name;
};

// --- linked -----------------------------------------------------------------------------------------
// What is under way would lose its branch or its number on the way: it ends first.
const underWay = () => {
  const names = existsSync(P.state) ? readdirSync(P.state).filter((n) => /^(r?[1-9]\d*)$/.test(n)) : [];
  const live = names.filter((n) => { try { const t = readTask(n); return t.branch && !['closed', 'studio'].includes(t.stage); } catch { return true; } });
  return [...live.map((n) => (/^r/.test(n) ? n : `#${n}`)), ...storeIn(join(P.root, 'forge')).all('pull').filter((p) => p.state === 'open').map((p) => `pull request #${p.number}`)];
};
const pushTo = (address, base) => {
  const heads = must('git', ['ls-remote', '--heads', '--', address], { remote: true, timeout: 60_000 }).split('\n').filter(Boolean).map((l) => l.split('\t')); fetchBase();
  const theirs = heads.find(([, ref]) => ref === `refs/heads/${base}`)?.[0]; const ours = cloneGit('rev-parse', `refs/remotes/origin/${base}`);
  if (!theirs && heads.length > 0) stop(`${shownAddress(address)} already holds other work, and no branch ${base}: choose an empty repository`);
  if (theirs && theirs !== ours) {
    if (run('git', ['-C', P.clone, 'merge-base', '--is-ancestor', theirs, ours]).code !== 0) stop(`${shownAddress(address)} already holds other work on ${base}: choose an empty repository`);
  }
  const r = run('git', ['-c', 'core.hooksPath=/dev/null', '-C', P.clone, 'push', '-q', address, `${ours}:refs/heads/${base}`]);
  if (r.code !== 0) stop(`the project could not be sent to ${shownAddress(address)}, and nothing changed here: ${r.output.trim().split('\n').at(-1).slice(0, 300)}${/workflow/.test(r.output) ? '\nIts account may not write workflows: gh auth refresh -s workflow' : /could not read|Authentication|Permission denied|403/i.test(r.output) ? '\nThis machine may not write there: "gh auth setup-git" for GitHub, or sign in to that server with git once' : ''}`);
};
// Its open tasks follow it, in their order. Cut in the middle, it goes on from the one that was missing.
const sendIssues = (repo) => {
  const record = join(P.root, 'forge', 'sent.json'); const sent = existsSync(record) ? JSON.parse(readFileSync(record, 'utf8')) : { repo, issues: {} }; if (sent.repo !== repo) Object.assign(sent, { repo, issues: {} });
  for (const i of storeIn(join(P.root, 'forge')).all('issue').filter((x) => x.state === 'open' && !sent.issues[x.number])) {
    const file = join(P.root, 'forge', 'issue.body'); writeFileSync(file, i.body.replace(/(^|[^\w&/])#(\d+)\b/g, (all, before, n) => (sent.issues[n] ? `${before}#${sent.issues[n]}` : all)));
    const url = must('gh', ['issue', 'create', '-R', repo, '--title', i.title, '--body-file', file], { remote: true }); sent.issues[i.number] = Number(/\/(\d+)$/.exec(url)?.[1] ?? stop(`GitHub gave no issue number: ${url}`)); writeFileSync(record, JSON.stringify(sent));
  }
  return Object.keys(sent.issues).length;
};
// `to`: "github", an owner/name there, or the address of a git repository. A repository that does not exist at GitHub is made,
// private unless `open` is asked for.
export const linkProject = (name, to = 'github', { open = false } = {}) => {
  useProject(name); const { base, forge, origin: remote } = policy(); if (forge !== 'peer') stop(`${name} is already at GitHub: ${P.repo}`); if (remote) stop(`${name} is already linked to ${shownAddress(remote)}`);
  const busy = underWay(); if (busy.length > 0) stop(`${busy.slice(0, 5).join(', ')} ${busy.length === 1 ? 'is' : 'are'} under way: merge, refuse or stop ${busy.length === 1 ? 'it' : 'them'} first`);
  if (isAddress(to) && !/github\.com[/:]/.test(to)) {
    pushTo(to, base); cloneGit('remote', 'set-url', 'origin', to); const parts = to.replace(/\.git\/?$/, '').split(/[/:]/).filter(Boolean).map((p) => p.replace(/[^\w.-]/g, '-'));
    setValue(`projects.${name}`, JSON.stringify({ ...machine().projects[name], repo: `${parts.at(-2) ?? 'git'}/${parts.at(-1)}`, origin: to })); fetchBase(); say(`${name}: linked to ${shownAddress(to)}; its tasks and pull requests stay in Peer`); return placeOfProject(name);
  }
  const { github } = accountsHere(); if (github.state !== 'ready') stop(helpFor({ git: true, identity: true, github }).map((h) => `${h.why}${h.run ? `: ${h.run}` : ''}`).join('\n'));
  const asked = /github\.com[/:]([\w.-]+\/[\w.-]+?)(\.git)?$/.exec(to)?.[1] ?? (to === 'github' ? `${github.login}/${name}` : /^[\w.-]+\/[\w.-]+$/.test(to) ? to : stop('link it to "github", to owner/name there, or to the address of a git repository'));
  const there = run('gh', ['repo', 'view', asked, '--json', 'name', '-q', '.name'], { timeout: 30_000 }); if (there.code !== 0 && networkLoss(there.output)) stop('GitHub does not answer right now: nothing changed');
  if (there.code !== 0) { must('gh', ['repo', 'create', asked, open ? '--public' : '--private'], { remote: true }); say(`${asked}: made at GitHub, ${open ? 'public' : 'private'}`); }
  const address = `https://github.com/${asked}.git`; pushTo(address, base); const tasks = sendIssues(asked);
  // The numbers of GitHub begin again: what was done here under the same ones must not be taken for theirs.
  const done = join(P.root, 'before-github'); mkdirSync(done, { recursive: true }); readdirSync(P.state).filter((n) => /^[1-9]\d*$/.test(n)).forEach((n) => renameSync(join(P.state, n), join(done, n)));
  cloneGit('remote', 'set-url', 'origin', address); const { forge: _, ...own } = machine().projects[name]; setValue(`projects.${name}`, JSON.stringify({ ...own, repo: asked })); useProject(name); fetchBase();
  run('gh', ['label', 'create', 'peer', '-R', asked, '--color', '5319E7', '--description', 'Peer takes it first']);
  say(`${name}: linked to GitHub, ${asked}${tasks > 0 ? `, with its ${tasks} open task(s)` : ''}`); return placeOfProject(name);
};

// --- its tasks and its pull requests, for a person --------------------------------------------------
const store = () => storeIn(join(P.root, 'forge'));
const keptHere = () => { if (P.forge !== 'peer') stop(`the tasks and the pull requests of ${P.name} are at GitHub: https://github.com/${P.repo}`); };
export const workOf = (name) => { useProject(name); return P.forge === 'peer' ? store().all() : []; };
export const oneOf = (number) => { keptHere(); return store().read(number) ?? stop(`nothing has the number ${number} in ${P.name}`); };
// It carries the label that makes the loop take it, as on GitHub; `later`: it waits until somebody gives it.
const label = () => project().issues.priority_label;
export const addTask = ({ title = '', body = '', by = 'owner', later = false }) => {
  keptHere(); if (typeof title !== 'string' || title.trim() === '' || title.length > 200 || /[\r\n]/.test(title)) stop('give the task a title, on one line'); if (typeof body !== 'string' || body.length > 60_000) stop('its text is too long');
  return store().add({ kind: 'issue', title: title.trim(), body: body.trim(), labels: later ? [] : [label()], milestone: null, by });
};
export const remark = (number, words, { by = 'owner', asksChanges } = {}) => {
  keptHere(); const it = oneOf(number); if (typeof words !== 'string' || words.trim() === '' || words.length > 20_000) stop('say it in words');
  return store().change(number, it.kind, (x) => ({ comments: [...x.comments, { id: x.comments.length + 1, by, body: words.trim(), at: new Date().toISOString() }], ...(asksChanges === undefined ? {} : { asksChanges }) }));
};
const MOST = 400_000;
export const changeIn = (number) => {
  const p = oneOf(number); if (p.kind !== 'pull') stop(`#${number} is a task, not a pull request`);
  const ref = `refs/remotes/origin/${p.head}`; if (p.state === 'open') cloneGit('fetch', '-q', '--no-tags', 'origin', `+refs/heads/${p.head}:${ref}`); fetchBase();
  const [from, to] = p.commit ? [`${p.commit}^1`, p.commit] : [`refs/remotes/origin/${p.base}`, p.state === 'open' ? ref : p.sha]; const range = p.commit ? [from, to] : [`${from}...${to}`];
  const text = cloneGit('diff', '--no-color', '--no-ext-diff', '--no-textconv', ...range); const sha = cloneGit('rev-parse', p.commit ? p.sha : to);
  return { sha, text: text.slice(0, MOST), cut: text.length > MOST, files: cloneGit('diff', '--no-ext-diff', '--no-textconv', '--name-only', ...range).split('\n').filter(Boolean) };
};
export const takeUp = (number, yes = true) => { keptHere(); oneOf(number); gh('issue', 'edit', String(number), yes ? '--add-label' : '--remove-label', label()); return oneOf(number); };
// A person merges what they read: `sha` is the commit that was on their screen.
export const mergeByHand = (number, { sha } = {}) => { keptHere(); const p = oneOf(number); if (p.kind !== 'pull') stop(`#${number} is a task, not a pull request`); gh('pr', 'merge', pullUrl(P.name, number), '--merge', ...(sha ? ['--match-head-commit', sha] : [])); return oneOf(number); };
export const closeByHand = (number) => { keptHere(); const it = oneOf(number); if (it.state !== 'open') stop(`#${number} is ${it.state}`); gh(it.kind === 'pull' ? 'pr' : 'issue', 'close', it.kind === 'pull' ? pullUrl(P.name, number) : String(number)); return oneOf(number); };

// --- for a program that waits apart -----------------------------------------------------------------
// The console starts one of these for each thing that may take time. What it says last, on one line, is the answer.
const WORK = {
  accounts: () => accountsHere(), create: (title, more) => createProject(title, more), link: (name, to, more) => linkProject(name, to, more),
  ...Object.fromEntries(Object.entries({
    reach: () => reachOf(P.name), task: (task) => addTask(task), change: (n) => changeIn(n), merge: (n, more) => mergeByHand(n, more), refuse: (n) => closeByHand(n), say: (n, { words, by }) => remark(n, words, { by }), take: (n) => takeUp(n), leave: (n) => takeUp(n, false),
  }).map(([word, work]) => [word, (name, ...args) => { useProject(name); return work(...args); }])),
};
export const projectWork = (given) => {
  const [word, ...args] = JSON.parse(given); let said; try { said = { done: Object.hasOwn(WORK, word) ? WORK[word](...args) ?? null : stop(`unknown: ${word}`) }; } catch (e) { if (!(e instanceof Stop) && !(e instanceof HostFailure)) throw e; said = { refused: e.message }; }
  process.stdout.write(`${JSON.stringify(said)}\n`);
};
