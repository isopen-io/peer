// A project made here from nothing, worked on with no GitHub at all, then linked to a git server or to GitHub.
import { agents, file, home, host, HIDDEN, LIST, put, sh, ACCEPT } from './scene.mjs';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { machine, MACHINE_FILE, policyFor, setValue, isAddress } = await import('../src/config.mjs'); const { forgeOf } = await import('../src/forge.mjs');
const p = await import('../src/projects.mjs'); const { turn } = await import('../src/loop.mjs'); const { readTask, useProject, gh } = host;
// No tool of GitHub may be called here: one that is would say so, and fail. `answers`: a script for the tests that need one.
const withGh = async (script, work) => { put(home, 'bin/gh', `#!/bin/sh\nprintf '%s\\n' "$*" >> ${home}/gh-calls\n${script}\n`); chmodSync(join(home, 'bin/gh'), 0o755); writeFileSync(join(home, 'gh-calls'), ''); const path = process.env.PATH; process.env.PATH = `${home}/bin:${path}`; try { return await work(() => readFileSync(join(home, 'gh-calls'), 'utf8')); } finally { process.env.PATH = path; } };
const show = (name, ref) => sh(p.homeOrigin(name), 'show', ref); const begin = (more = '') => agents({ test: file('test/double.test.js', "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\nimport { double } from '../src/double.js';\ntest('doubles', () => { assert.equal(double(2), 4); });"), code: file('src/double.js', 'export const double = (x) => x * 2;'), examiner: file('test/examiner.test.mjs', HIDDEN.replace('double.mjs', 'double.js')) + file('.peer-task/hidden.json', LIST), review: ACCEPT, specialist: ACCEPT }, { extra: more });
const only = (name) => { const { projects } = machine(); Object.keys(projects).filter((n) => n !== name).forEach((n) => setValue(`projects.${n}.enabled`, 'false')); };

test('a project starts from a name, in each kind: its files, its checks, its history, and nothing when it fails', () => {
  begin(); for (const [title, kind, holds] of [['Ma Boutique d’été', 'web', 'index.html'], ['Tool', 'node', 'src/index.js'], ['Snake', 'python', 'main.py'], ['White paper', 'words', 'README.md']]) {
    const name = p.createProject(title, { kind, about: 'Sells <things>' }); assert.equal(name, p.nameFor(title)); assert.match(show(name, 'main:README.md'), /Sells <things>/); assert.ok(show(name, `main:${holds}`)); assert.match(show(name, 'main:.peer/project.yaml'), /words:/); useProject(name); assert.ok(Object.keys(host.project().zones).length > 0);
    assert.deepEqual(p.placeOfProject(name), { name, repo: `here/${name}`, base: 'main', where: 'here', address: null });
  }
  assert.equal(p.nameFor('Ma Boutique d’été'), 'ma-boutique-d-ete'); assert.throws(() => p.createProject('Tool'), /already a project/); assert.throws(() => p.createProject('!!!'), /at least one letter/); assert.throws(() => p.createProject('New', { kind: 'film' }), /kind: web/);
  assert.throws(() => p.createProject('Gone', { from: join(home, 'nowhere') }), /is not a folder/); assert.ok(!existsSync(join(home, 'projects/gone'))); assert.equal(machine().projects.gone, undefined);
});
test('a folder gives its files, never its secrets; a repository gives its history; neither is touched', () => {
  begin(); const at = join(home, 'given'); put(at, 'notes.md', '# Notes\n'); put(at, '.env', 'TOKEN=x\n'); put(at, 'deploy/id_rsa', 'x'); put(at, 'src/key.js', `export const k = '-----BEGIN ${'RSA'} PRIVATE KEY-----';\n`); put(at, 'src/a.js', 'export const a = 1;\n');
  const name = p.createProject('Given', { from: at }); const held = sh(p.homeOrigin(name), 'log', '--all', '--name-only', '--format='); for (const f of ['.env', 'id_rsa', 'key.js']) assert.ok(!held.includes(f), f); assert.match(held, /notes\.md/); assert.match(held, /\.peer\/project\.yaml/); assert.ok(!existsSync(join(at, '.git'))); assert.ok(!existsSync(join(at, '.peer')));
  const repo = join(home, 'mine'); mkdirSync(repo); sh(repo, 'init', '-q', '-b', 'trunk'); assert.throws(() => p.createProject('Mine', { from: repo }), /no commit yet/); put(repo, 'README.md', '# Mine\n'); sh(repo, 'add', '-A'); sh(repo, 'commit', '-qm', 'first'); const head = sh(repo, 'rev-parse', 'HEAD');
  assert.equal(p.createProject('Mine', { from: repo }), 'mine'); assert.equal(show('mine', 'main:README.md'), '# Mine'); assert.equal(sh(p.homeOrigin('mine'), 'merge-base', 'main', head), head); assert.equal(sh(repo, 'rev-parse', 'HEAD'), head); assert.equal(sh(repo, 'status', '--porcelain'), '');
  sh(repo, 'remote', 'add', 'origin', 'git@github.com:acme/mine.git'); assert.throws(() => p.createProject('Mine too', { from: repo }), /peer init acme\/mine/); assert.throws(() => p.createProject('All', { from: '/' }), /more than a project/);
});
test('a task goes from its words to its merge and its end, and GitHub is never called', async () => withGh('echo "GitHub was called" >&2; exit 1', async (calls) => {
  begin(); const name = p.createProject('Maths', { kind: 'node' }); only(name); useProject(name); const t = p.addTask({ title: 'Double', body: '## Context\nnone\n\n## Done when\n- double(x) is twice x', by: 'ana' }); assert.equal(t.number, 1);
  for (let i = 0; i < 4 && readTask(1).stage !== 'open'; i += 1) { await turn(); assert.equal(readTask(1).stopped, undefined, JSON.stringify(readTask(1).stopped)); }
  const task = readTask(1); assert.equal(task.stage, 'open'); assert.equal(task.url, 'peer://maths/pull/2'); const open = p.oneOf(2); assert.deepEqual([open.state, open.draft, open.head, open.title], ['open', true, task.branch, 'Double (#1)']); assert.match(open.body, /## Proof/);
  const change = p.changeIn(2); assert.equal(change.sha, task.head); assert.deepEqual(change.files.sort(), ['src/double.js', 'test/double.test.js']); assert.match(change.text, /\+export const double/); assert.throws(() => show(name, 'main:src/double.js'));
  assert.throws(() => p.mergeByHand(2, { sha: '0'.repeat(40) }), /the branch moved/); assert.equal(p.oneOf(2).state, 'open'); const merged = p.mergeByHand(2, { sha: change.sha }); assert.equal(merged.state, 'merged'); assert.match(show(name, 'main:src/double.js'), /x \* 2/); assert.throws(() => p.mergeByHand(2), /is merged/); assert.match(p.changeIn(2).text, /\+export const double/, 'it is still read after');
  await turn(); assert.equal(readTask(1).stage, 'closed'); const over = p.oneOf(1); assert.equal(over.state, 'closed'); assert.match(over.comments.at(-1).body, /Delivered by #2/); assert.equal(calls(), '');
}));
test('it merges by itself when this machine says so, and a refusal ends the task', async () => withGh('exit 1', async (calls) => {
  begin('merge: auto\n'); const stub = join(home, 'stub'); put(stub, 'src/double.js', 'export const double = (x) => x;\n'); put(stub, 'src/triple.js', 'export const double = (x) => x;\n'); put(stub, 'package.json', '{"type":"module","scripts":{"test":"node --test"}}\n'); put(stub, 'test/a.test.js', "import { test } from 'node:test';\ntest('a', () => {});\n"); const name = p.createProject('Alone', { from: stub }); only(name); useProject(name); const body = '## Context\nnone\n\n## Done when\n- double(x) is twice x'; p.addTask({ title: 'Double', body }); for (let i = 0; i < 6 && readTask(1).stage !== 'closed'; i += 1) await turn();
  assert.equal(readTask(1).stage, 'closed', JSON.stringify(readTask(1).merging)); assert.equal(p.oneOf(2).state, 'merged'); assert.equal(calls(), '');
  setValue('merge', 'draft'); const two = p.addTask({ title: 'Again', body }); put(home, 'fake/agent.sh', readFileSync(join(home, 'fake/agent.sh'), 'utf8').replaceAll('double.js', 'triple.js').replaceAll('double.test.js', 'triple.test.js')); for (let i = 0; i < 4 && readTask(two.number).stage !== 'open'; i += 1) await turn();
  const pull = Number(readTask(two.number).url.split('/').at(-1)); p.closeByHand(pull); await turn(); assert.deepEqual([readTask(two.number).stage, readTask(two.number).refused], ['closed', true]); assert.doesNotMatch(show(name, 'main:src/triple.js'), /x \* 2/);
}));
test('linked to a git server, its history goes there and comes back; what is there already is never written over', () => {
  begin(); const name = p.createProject('Moves', { kind: 'node' }); const server = join(home, 'server.git'); sh(home, 'init', '-q', '--bare', '-b', 'main', server); const taken = join(home, 'taken.git'); sh(home, 'clone', '-q', '--bare', p.homeOrigin('tool'), taken);
  useProject(name); p.addTask({ title: 'One', body: 'x' }); assert.throws(() => p.linkProject(name, taken), /already holds other work/); assert.equal(policyFor(name).origin, undefined); assert.equal(p.linkProject(name, server).where, 'git'); assert.equal(sh(server, 'rev-parse', 'main'), sh(p.homeOrigin(name), 'rev-parse', 'main')); useProject(name); assert.equal(p.workOf(name).length, 1, 'its tasks stay in Peer');
  sh(server, 'update-ref', 'refs/heads/peer/2-x', 'main'); gh('pr', 'create', '--base', 'main', '--head', 'peer/2-x', '--title', 'Two', '--body', 'x'); assert.throws(() => p.linkProject(name, 'github'), /already linked/); assert.equal(p.mergeByHand(2).state, 'merged'); assert.equal(sh(server, 'log', '-1', '--format=%s', 'main'), 'Merge pull request #2: Two');
  assert.equal(p.addRemote(server), 'server'); p.cloneProject('server'); assert.match(readFileSync(join(home, 'projects/server/repo/package.json'), 'utf8'), /moves/);
  for (const bad of ['ext::sh -c x', '--upload-pack=x', 'https://a:b@c.example/x/y.git', 'git@host:-x', 'file:///x']) assert.ok(!isAddress(bad), bad); for (const good of ['https://git.example.com/team/shop.git', 'git@git.example.com:team/shop.git', 'ssh://git@git.example.com:22/team/shop.git']) assert.ok(isAddress(good), good);
  assert.throws(() => setValue('projects.tool.origin', 'ext::sh'), /projects\.tool\.origin/);
});
test('linked to GitHub: a private repository, its history, its open tasks in order, and what is under way goes first', async () => {
  const hub = join(home, 'hub.git'); sh(home, 'init', '-q', '--bare', '-b', 'main', hub); put(home, 'gitconfig', `[url "${hub}"]\n\tinsteadOf = https://github.com/ana/linked.git\n[user]\n\tname = Ana\n\temail = ana@example.com\n`);
  const before = process.env.GIT_CONFIG_GLOBAL; process.env.GIT_CONFIG_GLOBAL = join(home, 'gitconfig');
  try {
    await withGh(`case "$*" in "api user"*) echo ana;; "repo view"*) echo "Could not resolve to a Repository" >&2; exit 1;; "issue create"*) n=$(cat ${home}/n 2>/dev/null || echo 10); n=$((n+1)); echo $n > ${home}/n; cp "$8" ${home}/body-$n; echo https://github.com/ana/linked/issues/$n;; esac`, async (calls) => {
      begin(); const name = p.createProject('Linked', { kind: 'node' }); useProject(name); p.addTask({ title: 'One', body: 'first' }); p.addTask({ title: 'Two', body: 'Depends on #1' }); sh(p.homeOrigin(name), 'update-ref', 'refs/heads/peer/1-x', 'main'); gh('pr', 'create', '--base', 'main', '--head', 'peer/1-x', '--title', 'P', '--body', 'x'); host.writeTask(1, { stage: 'closed', branch: 'peer/1-x' });
      assert.throws(() => p.linkProject(name), /pull request #3 is under way/); assert.doesNotMatch(calls(), /repo create/); p.closeByHand(3); const at = p.linkProject(name); assert.deepEqual([at.where, at.repo, at.address], ['github', 'ana/linked', 'https://github.com/ana/linked']); assert.match(calls(), /repo create ana\/linked --private/);
      assert.equal(readFileSync(join(home, 'body-12'), 'utf8'), 'Depends on #11'); assert.equal(sh(hub, 'rev-parse', 'main'), sh(p.homeOrigin(name), 'rev-parse', 'main')); useProject(name); assert.deepEqual(readTask(1), { stage: 'ready' }); assert.ok(existsSync(join(host.P.root, 'before-github/1'))); assert.throws(() => p.addTask({ title: 'x' }), /are at GitHub/);
    });
    await withGh('echo "not logged in" >&2; exit 4', async () => { const a = p.accountsHere(); assert.deepEqual([a.identity, a.github.state], [true, 'signed out']); assert.match(p.helpFor(a)[0].run, /gh auth login/); const name = p.createProject('Later'); assert.throws(() => p.linkProject(name), /gh auth login/); assert.equal(p.placeOfProject(name).where, 'here'); });
  } finally { if (before === undefined) delete process.env.GIT_CONFIG_GLOBAL; else process.env.GIT_CONFIG_GLOBAL = before; }
});
test('the words of gh that nobody answers are refused, and two openings never share a number', () => {
  const at = forgeOf({ project: 'x', folder: join(home, 'store'), base: 'main', git: () => '' }); assert.throws(() => at(['release', 'list']), /no answer/); assert.throws(() => at(['pr', 'view', 'peer://y/pull/1', '--json', 'state']), /not in this project/); const urls = [1, 2, 3].map(() => at(['issue', 'create', '--title', 't', '--body', 'b'])); assert.deepEqual(urls, [1, 2, 3].map((n) => `peer://x/issues/${n}`));
  at(['issue', 'edit', '2', '--add-label', 'peer']); const open = JSON.parse(at(['api', 'repos/a/x/issues?state=open&per_page=100&page=1'])); assert.deepEqual(open.map((i) => [i.number, i.labels.length]), [[3, 0], [2, 1], [1, 0]]); assert.equal(at(['api', 'repos/a/x/issues?state=open&per_page=100&page=2']), '[]'); at(['issue', 'close', '2', '--comment', 'done']); assert.equal(JSON.parse(at(['api', 'repos/a/x/issues/2'])).state, 'closed');
});
