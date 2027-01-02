// The commits of a neighbour, with a real git: brought in aside, examined, and refused whole when one thing is wrong.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';

const box = mkdtempSync(join(tmpdir(), 'peer-parcel-')); after(() => rmSync(box, { recursive: true, force: true })); process.env.PEER_HOME = join(box, 'home'); mkdirSync(process.env.PEER_HOME);
const { forget, givenRef, knows, MOST, readBundle, receive, receiveStart, startRef, wrap } = await import('../src/team/parcel.mjs');
const WHO = Object.fromEntries(['AUTHOR', 'COMMITTER'].flatMap((w) => [[`GIT_${w}_NAME`, 'A'], [`GIT_${w}_EMAIL`, 'a@b']]));
const git = (at, ...args) => execFileSync('git', ['-C', at, ...args], { encoding: 'utf8', env: { ...process.env, ...WHO }, stdio: ['pipe', 'pipe', 'pipe'] }).trim();
const put = (at, files) => { for (const [name, text] of Object.entries(files)) { mkdirSync(dirname(join(at, name)), { recursive: true }); writeFileSync(join(at, name), text); } };
const commit = (at, files, words = 'x') => { put(at, files); git(at, 'add', '-A', '-f'); git(at, 'commit', '-qm', words); return git(at, 'rev-parse', 'HEAD'); };

// The one that leads, and the neighbour: two clones of one project.
const [lead, other, origin] = ['lead', 'other', 'origin.git'].map((n) => join(box, n)); mkdirSync(lead); git(lead, 'init', '-qb', 'main');
const FROM = commit(lead, { 'README.md': 'shop\n', 'src/import/a.mjs': 'export const a = 1;\n', 'test/import/a.test.mjs': '// one\n', 'package.json': '{}\n' }); git(box, 'clone', '-q', '--bare', lead, origin); git(box, 'clone', '-q', lead, other); git(lead, 'remote', 'add', 'origin', origin); git(other, 'remote', 'set-url', 'origin', origin);
const AT = { clone: lead, closed: [], tests: [] }; const TERMS = { from: FROM, zones: ['src/import/**', 'test/import/**'] };
const fresh = () => { git(other, 'checkout', '-qf', '-B', 'work', FROM); git(other, 'clean', '-fdq'); };
const store = (at) => readdirSync(join(at, '.git/objects'), { recursive: true }).filter((n) => /[0-9a-f]{38}|incoming|pack-/.test(n)).sort();
// What is refused leaves nothing behind: no reference, no object, no folder.
const refused = (made, words, terms = TERMS, more = {}) => {
  const before = store(lead); const r = receive('bad', { bytes: wrap(made, { from: FROM, clone: other }), commit: made, ...more }, terms, AT);
  assert.equal(r.ok, false); assert.match(r.why.join('\n'), words); assert.equal(git(lead, 'for-each-ref', 'refs/peer'), ''); assert.deepEqual(store(lead), before, 'nothing of it stays'); assert.equal(knows(made, { clone: lead }), false);
};

test('a delivery is brought in aside, examined, and kept under its own name: no file is laid down', () => {
  fresh(); commit(other, { 'src/import/b.mjs': 'export const b = 2;\n' }, 'Import b'); const made = commit(other, { 'test/import/a.test.mjs': '// two\n', 'test/import/b.test.mjs': '// b\n' }, 'Test b');
  const bytes = wrap(made, { from: FROM, clone: other }); const read = readBundle(bytes); assert.equal(read.commit, made); assert.deepEqual(read.needs, [FROM]); assert.equal(git(other, 'for-each-ref', 'refs/peer'), '', 'the name it was wrapped under is taken away');
  const r = receive('o-1-1', { bytes, commit: made }, TERMS, AT); assert.deepEqual({ ...r, commits: r.commits.length }, { ok: true, ref: 'refs/peer/given/o-1-1', commit: made, files: ['src/import/b.mjs', 'test/import/a.test.mjs', 'test/import/b.test.mjs'], commits: 2, touched: ['test/import/a.test.mjs'] });
  assert.equal(git(lead, 'rev-parse', givenRef('o-1-1')), made); git(lead, 'fsck', '--strict'); assert.equal(git(lead, 'status', '--porcelain'), ''); assert.equal(existsSync(join(lead, 'src/import/b.mjs')), false); assert.ok(!store(lead).some((n) => n.includes('incoming')));
  assert.equal(receive('o-1-1', { bytes, commit: made }, TERMS, AT).ok, true, 'the same one twice is the same one'); forget('o-1-1', { clone: lead }); assert.equal(git(lead, 'for-each-ref', 'refs/peer'), ''); git(lead, 'gc', '-q', '--prune=now'); assert.equal(knows(made, { clone: lead }), false);
});
test('a file outside its zones, a protected one, what builds, a link, a submodule or a secret refuses it whole', () => {
  const made = (files, words) => { fresh(); return commit(other, { 'src/import/b.mjs': '1\n', ...files }, words); };
  refused(made({ 'src/pay/c.mjs': '1\n' }), /outside the zones that were agreed: src\/pay\/c\.mjs/); const all = { ...TERMS, zones: ['**'] };
  for (const f of ['package.json', '.github/workflows/ci.yml', '.husky/pre-commit', '.githooks/post-checkout', '.peer/project.yaml', 'CLAUDE.md', '.gitattributes', 'src/Package.JSON']) refused(made({ [f]: 'x\n' }), new RegExp(`only a person changes these here: ${f.replaceAll('.', '\\.')}`), all);
  refused(made({ 'CMakeLists.txt': 'x\n' }), /builds or judges, and the offer did not open it: CMakeLists\.txt/, all); const cmake = made({ 'CMakeLists.txt': 'x\n' }); const r = receive('build', { bytes: wrap(cmake, { from: FROM, clone: other }), commit: cmake }, { ...all, build: true }, AT); assert.equal(r.ok, true); forget('build', { clone: lead }); git(lead, 'gc', '-q', '--prune=now');
  fresh(); symlinkSync('/etc/passwd', join(other, 'src/import/link')); refused(commit(other, {}), /it brings links: src\/import\/link/);
  fresh(); git(other, 'update-index', '--add', '--cacheinfo', `160000,${FROM},src/import/lib`); git(other, 'commit', '-qm', 'x'); refused(git(other, 'rev-parse', 'HEAD'), /it brings submodules: src\/import\/lib/);
  const key = `ghp_${'a1B2'.repeat(10)}`; refused(made({ 'src/import/key.mjs': `const k = '${key}';\n` }), /what looks like a secret: src\/import\/key\.mjs:1/); refused(made({}, `Import\n\n${key}`), /the words of a commit hold what looks like a GitHub token/);
  // Added then taken away: it is still in the history.
  fresh(); commit(other, { 'src/import/key.mjs': `const k = '${key}';\n` }); rmSync(join(other, 'src/import/key.mjs')); refused(commit(other, { 'src/import/b.mjs': '1\n' }), /what looks like a secret/); fresh(); commit(other, { 'src/pay/c.mjs': '1\n' }); rmSync(join(other, 'src/pay/c.mjs')); refused(commit(other, { 'src/import/b.mjs': '1\n' }), /outside the zones/);
  refused(made({ 'src/import/.gitattributes': '* binary\n', 'src/import/key.txt': `${key}\n` }), /secret: src\/import\/key\.txt/); const odd = 'src/import/a\u202eb.mjs'; refused(made({ [odd]: '1\n' }), /names of files that are refused/); refused(made({ 'src/import/-rf': '1\n' }), /names of files that are refused/);
});
test('a tree that would write in .git, another history, a merge or nothing at all is refused', () => {
  // Made by hand: no git program would write it. It is a hook, if somebody laid it down.
  const blob = execFileSync('git', ['-C', other, 'hash-object', '-w', '--stdin'], { input: '#!/bin/sh\n', encoding: 'utf8' }).trim(); const tree = (input) => execFileSync('git', ['-C', other, 'mktree'], { input, encoding: 'utf8' }).trim();
  const hooks = tree(`100755 blob ${blob}\tpost-checkout\n`); const root = tree(`040000 tree ${tree(`040000 tree ${hooks}\thooks\n`)}\t.git\n`); const evil = git(other, 'commit-tree', root, '-p', FROM, '-m', 'x');
  refused(evil, /git refuses what it holds: .*(hasDotgit|contains '\.git')/, { ...TERMS, zones: ['**'] });
  const apart = git(other, 'commit-tree', `${FROM}^{tree}`, '-m', 'x'); assert.throws(() => wrap(apart, { from: FROM, clone: other }), /does not come after/); const alone = receive('bad', { bytes: wrap(apart, { clone: other }), commit: apart }, TERMS, AT); assert.match(alone.why[0], /does not come after .* the commit that was agreed/);
  fresh(); const one = commit(other, { 'src/import/b.mjs': '1\n' }); fresh(); commit(other, { 'src/import/c.mjs': '1\n' }); git(other, 'merge', '-q', '--no-edit', one); refused(git(other, 'rev-parse', 'HEAD'), /it holds a merge/);
  fresh(); git(other, 'commit', '-q', '--allow-empty', '-m', 'x'); refused(git(other, 'rev-parse', 'HEAD'), /it changes nothing/);
});
test('a bundle that lies, is cut, is too heavy or needs what is not here is refused, and nothing is written', () => {
  fresh(); const made = commit(other, { 'src/import/b.mjs': '1\n' }); const bytes = wrap(made, { from: FROM, clone: other }); const no = (b, words, c = made) => { const before = store(lead); const r = receive('bad', { bytes: b, commit: c }, TERMS, AT); assert.equal(r.ok, false); assert.match(r.why[0], words); assert.deepEqual(store(lead), before); };
  no(bytes, /another commit than the one it names/, FROM); no(bytes.subarray(0, bytes.length - 30), /git refuses what it holds/); no(Buffer.from('hello'), /not a bundle/); no(Buffer.concat([Buffer.from('# v2 git bundle\n--upload-pack=touch /tmp/x HEAD\n\n'), bytes]), /cannot be read/); no(Buffer.alloc(MOST.bytes + 1), /weighs more/); no('text', /weighs more/); no(bytes, /names no commit/, '--all');
  const next = commit(other, { 'src/import/c.mjs': '1\n' }); no(wrap(next, { from: made, clone: other }), /starts from .*, which is not here/, next); assert.equal(receive('bad', { bytes, commit: made }, { ...TERMS, from: 'f'.repeat(40) }, AT).why[0], `the commit that was agreed, ${'f'.repeat(10)}, is not here any more`);
  assert.throws(() => receive('../x', { bytes, commit: made }, TERMS, AT), /not the name of a parcel/); assert.throws(() => wrap('f'.repeat(40), { clone: other }), /is not here/);
});
test('the commits may be on a remote that both share: the clone asks its own one, for the commit that was named', () => {
  fresh(); const made = commit(other, { 'src/import/b.mjs': '2\n' }); const ref = 'refs/heads/peer/given-1'; git(other, 'push', '-q', 'origin', `HEAD:${ref}`);
  const r = receive('shared', { ref, commit: made }, TERMS, AT); assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(git(lead, 'rev-parse', givenRef('shared')), made); assert.equal(git(lead, 'for-each-ref', 'refs/remotes'), '', 'no branch of the clone moved'); forget('shared', { clone: lead });
  const next = commit(other, { 'src/import/b.mjs': '3\n' }); assert.match(receive('shared', { ref, commit: next }, TERMS, AT).why[0], /holds .*, not the commit it names/); assert.match(receive('shared', { ref: 'refs/heads/peer/none', commit: next }, TERMS, AT).why[0], /has no refs\/heads\/peer\/none/);
});
test('the commit a work starts from comes with it when the neighbour does not have it', () => {
  const start = commit(lead, { 'src/import/new.mjs': '1\n' }, 'not pushed'); assert.equal(knows(start, { clone: other }), false); const r = receiveStart('o-9', { bytes: wrap(start, { from: FROM, clone: lead }), commit: start }, { clone: other });
  assert.deepEqual(r, { ref: startRef('o-9') }); assert.equal(git(other, 'rev-parse', startRef('o-9')), start); assert.match(receiveStart('o-9', { bytes: Buffer.from('x'), commit: start.replace(/./g, 'e') }, { clone: other }).why[0], /not a bundle/); git(lead, 'reset', '-q', '--hard', FROM);
});
