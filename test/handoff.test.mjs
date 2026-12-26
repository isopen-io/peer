// A check that another machine plays: git carries the question and the verdict, and neither is believed.
import { agents, home, host, origin, put, sh } from './scene.mjs';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const { ask, forget, keep, readAsk, readVerdict, settled, slotFor, verdictFor } = await import('../src/handoff.mjs');
const { checkText, MACHINE_FILE } = await import('../src/config.mjs');
const { OS } = await import('../src/platform.mjs');
const here = (f) => fileURLToPath(new URL(f, import.meta.url));
const FLEET = (name) => `fleet: { name: ${name}, machines: { desk: { role: writer, os: macos }, box: { role: writer, os: ${OS} }, big: { role: model, os: ${OS}, model: x, url: "http://b" } } }\n`;
const fleet = (name) => checkText('machine', FLEET(name)).fleet;
const HEAD = 'a'.repeat(40);

// --- the words --------------------------------------------------------------------------------------
test('a request that is not exactly one is not played', () => {
  const good = { head: HEAD, os: OS, checks: ['suite'], asked_by: 'desk' }; const why = (change) => readAsk(JSON.stringify({ ...good, ...change }), { fleet: fleet('box'), os: OS }).problem;
  assert.deepEqual(readAsk(JSON.stringify(good), { fleet: fleet('box'), os: OS }), { head: HEAD, checks: ['suite'], by: 'desk' });
  assert.match(why({ head: 'main' }), /no commit/); assert.match(why({ head: `--upload-pack=x${HEAD}` }), /no commit/);
  for (const checks of [undefined, [], 'suite', [1], [''], ['a', 'a'], Array.from({ length: 21 }, (_, i) => `c${i}`), ['x'.repeat(201)]]) assert.match(why({ checks }), /does not name/);
  for (const by of [undefined, 'stranger', '__proto__', 'constructor', 'big', 'box']) assert.match(why({ asked_by: by }), /another writer/, String(by));
  assert.match(why({ os: 'windows' }), /it is for windows/); assert.match(why({ os: {} }), /no system/);
  for (const text of ['', 'null', '[]', '{', '3']) assert.ok(readAsk(text, { fleet: fleet('box'), os: OS }).problem);
});
test('a verdict counts for one commit, from a machine that may give it, and only when it is whole', () => {
  const asked = { head: HEAD, os: OS, checks: ['a', 'b'], fleet: fleet('desk') };
  const ok = (name) => ({ name, code: 0, passes: true, seconds: 3, signatures: [] }); const good = { head: HEAD, machine: 'box', results: [ok('a'), ok('b')] };
  const read = (change) => readVerdict(JSON.stringify({ ...good, ...change }), asked);
  assert.equal(read({}).results.length, 2);
  for (const bad of [{ head: 'b'.repeat(40) }, { machine: 'desk' }, { machine: 'big' }, { machine: 'nobody' }, { machine: '__proto__' }, { results: [ok('a')] }, { results: [ok('a'), ok('b'), { ...ok('b'), passes: false }] }, { results: 'yes' }, { results: [null, ok('a')] }]) assert.equal(read(bad), null, JSON.stringify(bad));
  const at = (verdict, now = 0) => settled({ at: 0, os: OS }, verdict, { now, minutes: 150 }).state;
  assert.equal(at(read({})), 'passed'); assert.equal(at(read({ results: [ok('a'), { ...ok('b'), passes: false, code: 1 }] })), 'failed');
  assert.equal(at(read({ results: [ok('a'), { name: 'b', refused: 'no' }] })), 'holds'); assert.equal(at(read({ results: [ok('a'), { name: 'b', passes: 'yes', code: 0 }] })), 'holds');
  assert.equal(at(null, 10 * 60_000), 'waits'); assert.equal(at(null, 151 * 60_000), 'holds', 'silence is never a pass');
  assert.equal(read({ results: [ok('a'), { ...ok('b'), signatures: ['\u001b[2Jx'] }] }).results[1].signatures[0], '\\u001b[2Jx');
});
test('apart from the tasks only where no code can reach the application they test', () => {
  assert.deepEqual([slotFor({}, true, 'macos', true), slotFor({}, false, 'linux', true), slotFor({}, true, 'linux', true), slotFor({}, false, 'linux', false)], [4, 4, 0, 0]);
});
test('without a fleet nothing leaves, and a writer asks once a round for each project', async () => {
  const projects = { demo: {} }; const calls = []; const every = 5; const wait = () => new Promise((r) => setTimeout(r, 60));
  origin('keep'); agents({});
  const play = async (...a) => { calls.push(a); await new Promise(() => {}); };
  keep(() => ({ projects }), { every, play, held: () => false }); keep(() => ({ projects, fleet: { ...fleet('box'), name: 'big' } }), { every, play, held: () => false });
  keep(() => ({ projects, fleet: fleet('box') }), { every, play, held: () => true }); await wait(); assert.deepEqual(calls, []);
  keep(() => ({ projects, fleet: fleet('box') }), { every, play, held: () => false }); await wait(); assert.deepEqual(calls, [['demo', 4]], 'one at a time');
});

// --- two machines, one bare repository --------------------------------------------------------------
const second = realpathSync(mkdtempSync(join(homedir(), '.peer-test-')));
after(() => rmSync(second, { recursive: true, force: true }));
const serve = () => new Promise((done) => {
  const p = spawn(process.execPath, ['--import', here('open-sandbox.mjs'), here('../src/cli.mjs'), 'serve-checks', 'demo'], { env: { ...process.env, PEER_HOME: second, PEER_SLOT: '4' } });
  let text = ''; [p.stdout, p.stderr].forEach((s) => s.on('data', (b) => { text += b; })); p.on('close', (code) => done({ code, text }));
});
const CHECKS = `checks:
  - { name: good, run: "grep -q 1 src/new.mjs" }
  - { name: bad, run: "test ! -f src/new.mjs || { echo 'FAIL old.test.ts'; exit 1; }" }
  - { name: red, run: "echo 'FAIL ever.test.ts'; exit 1" }
  - { name: worse, run: "echo 'FAIL ever.test.ts'; test ! -f src/new.mjs || echo 'FAIL mine.test.ts'; exit 1" }
  - { name: native, run: "touch ${second}/escaped", host: true }
  - { name: short, run: "echo begin; test -f src/new.mjs || echo the end", ends: "the end" }
  - { name: docs only, run: "true", files: ["docs/**"] }
`;
let bare; let clone;
const world = (name) => {
  const from = origin(name); bare = join(home, `${name}.git`); sh(home, 'clone', '-q', '--bare', from, bare);
  clone = host.P.clone; sh(clone, 'remote', 'set-url', 'origin', bare);
  put(clone, '.peer/project.yaml', readFileSync(join(clone, '.peer/project.yaml'), 'utf8') + CHECKS); put(clone, 'build.sh', 'x\n');
  sh(clone, 'add', '-A'); sh(clone, 'commit', '-qm', 'checks'); sh(clone, 'push', '-q', 'origin', 'HEAD:main'); sh(clone, 'fetch', '-q');
  agents({}, { extra: FLEET('desk') });
  rmSync(join(second, 'projects'), { recursive: true, force: true }); mkdirSync(join(second, 'projects/demo/state'), { recursive: true });
  writeFileSync(join(second, 'peer.yaml'), readFileSync(MACHINE_FILE, 'utf8').replace('name: desk', 'name: box'));
  sh(second, 'clone', '-q', bare, join(second, 'projects/demo/repo'));
};
const branch = (n, change) => {
  const name = `peer/${n}-x`; sh(clone, 'switch', '-q', '-C', name, 'origin/main'); change(clone); sh(clone, 'add', '-A'); sh(clone, 'commit', '-qm', 'work'); sh(clone, 'push', '-q', '-f', 'origin', name);
  const head = sh(clone, 'rev-parse', 'HEAD'); sh(clone, 'switch', '-q', 'main'); return { name, head };
};
const refs = () => sh(bare, 'for-each-ref', '--format=%(refname)', 'refs/peer').split('\n').filter(Boolean);

test('a check asked of the other machine comes back as its verdict, for that commit only', { timeout: 120_000 }, async () => {
  world('verdict'); const { name, head } = branch(1, (d) => put(d, 'src/new.mjs', 'export const n = 1;\n'));
  ask(head, ['good', 'bad', 'short', 'native', 'nothing; rm -rf ~', 'docs only'], { os: OS, branch: name });
  const sent = sh(bare, 'rev-parse', `refs/peer/ask/${name}`); ask(head, ['bad', 'docs only', 'good', 'native', 'nothing; rm -rf ~', 'short'], { os: OS, branch: name });
  assert.equal(sh(bare, 'rev-parse', `refs/peer/ask/${name}`), sent, 'the same question is sent once');
  assert.equal(sh(bare, 'show', '-s', '--format=%an %ae %cn %ce', sent), 'Peer peer@localhost Peer peer@localhost', 'nobody is named');
  assert.equal(verdictFor(head, { branch: name }).state, 'waits');
  const { code, text } = await serve(); assert.equal(code, 0, text);
  const v = verdictFor(head, { branch: name }); const of = (n) => v.results.find((r) => r.name === n);
  assert.equal(v.state, 'holds'); assert.equal(v.machine, 'box');
  assert.equal(of('good').passes, true); assert.equal(of('bad').passes, false); assert.ok(of('bad').signatures.some((s) => /old\.test/.test(s)));
  assert.equal(of('short').passes, false, 'it stops before its end');
  assert.match(of('native').refused, /outside the sandbox/); assert.ok(!existsSync(join(second, 'escaped')));
  assert.match(of('nothing; rm -rf ~').refused, /no check of that name/); assert.match(of('docs only').refused, /nothing it looks at/);
  assert.ok(readdirSync(join(second, 'projects/demo/state')).includes('asked-code-4-locked.json'), 'in the sandbox of its own slot');
  assert.doesNotMatch((await serve()).text, /asks for/, 'once each');
  // The branch moves: what was said of the old commit says nothing of the new one.
  const later = branch(1, (d) => put(d, 'src/new.mjs', 'export const n = 11;\n'));
  assert.deepEqual(verdictFor(later.head, { branch: name }), { state: 'holds', why: 'nobody was asked about this commit' });
  ask(later.head, ['good'], { os: OS, branch: name }); assert.equal(verdictFor(later.head, { branch: name }).state, 'waits', 'the old verdict is still there');
  await serve(); assert.equal(verdictFor(later.head, { branch: name }).state, 'passed');
  assert.equal(refs().length, 2); forget(name); assert.deepEqual(refs(), []); forget('main'); forget(undefined);
});
test('a check that is red on the base too does not blame the task, over there either', { timeout: 120_000 }, async () => {
  world('red'); const { name, head } = branch(8, (d) => put(d, 'src/new.mjs', 'export const n = 1;\n'));
  ask(head, ['red', 'worse', 'good'], { os: OS, branch: name }); const { code, text } = await serve(); assert.equal(code, 0, text);
  const v = verdictFor(head, { branch: name }); const of = (n) => v.results.find((r) => r.name === n);
  assert.equal(v.state, 'holds'); assert.match(of('red').refused, /fails on the base too/); assert.equal(of('good').passes, true, 'the tree is that of the task again');
  assert.equal(of('worse').passes, false); assert.deepEqual(of('worse').signatures, ['FAIL mine.test.ts'], 'only what the task adds');
});
test('a branch cannot change what judges it over there, and an old commit is not played', { timeout: 120_000 }, async () => {
  world('hostile');
  const own = branch(2, (d) => { put(d, 'src/new.mjs', '1'); put(d, '.peer/project.yaml', `zones: { a: { paths: ["**"] } }\nchecks: [{ name: good, run: "touch ${second}/escaped" }]\n`); });
  ask(own.head, ['good'], { os: OS, branch: own.name });
  const link = branch(3, (d) => { spawnSync('ln', ['-s', join(second, 'peer.yaml'), join(d, 'src/new.mjs')]); }); ask(link.head, ['good'], { os: OS, branch: link.name });
  const old = branch(4, (d) => put(d, 'src/new.mjs', '1')); ask(old.head, ['good'], { os: OS, branch: old.name }); branch(4, (d) => put(d, 'src/new.mjs', '2'));
  const { text } = await serve();
  assert.match(verdictFor(own.head, { branch: own.name }).why, /only a human changes here: \.peer\/project\.yaml/); assert.ok(!existsSync(join(second, 'escaped')));
  assert.match(verdictFor(link.head, { branch: link.name }).why, /symbolic links/);
  assert.match(text, /peer\/4-x: not played, it is no longer at/); assert.equal(verdictFor(old.head, { branch: old.name }).state, 'waits');
});
test('a ref written by somebody else is read as data: no link, no crowd of files, no size, no other place', { timeout: 120_000 }, async () => {
  world('forged'); const { name, head } = branch(5, (d) => put(d, 'src/new.mjs', '1'));
  const good = JSON.stringify({ head, os: OS, checks: ['good'], asked_by: 'desk' });
  const git = (input, ...args) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-C', clone, ...args], { input, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  const forge = (ref, entries) => git('', 'push', '-q', 'origin', `+${git('', 'commit-tree', '-m', 'x', git(entries.map(([mode, text], i) => `${mode} blob ${git(text, 'hash-object', '-w', '--stdin')}\tf${i}\n`).join(''), 'mktree'))}:${ref}`);
  forge(`refs/peer/ask/${name}`, [['120000', `${second}/peer.yaml`]]); assert.match((await serve()).text, /it names no commit/);
  forge(`refs/peer/ask/${name}`, [['100644', good], ['100644', good]]); assert.match((await serve()).text, /it names no commit/);
  forge(`refs/peer/ask/${name}`, [['100644', good.replace('}', `,"x":"${'y'.repeat(70_000)}"}`)]]); assert.match((await serve()).text, /it names no commit/);
  forge('refs/peer/ask/main', [['100644', good]]); forge('refs/peer/ask/peer/../../x'.replace('../../', 'a/b/'), [['100644', good]]); assert.equal((await serve()).text, '', 'only branches of Peer');
  // A verdict that nobody was asked for, then one from a machine that cannot give it.
  const verdict = (by) => JSON.stringify({ head, machine: by, results: [{ name: 'good', code: 0, passes: true, seconds: 1 }] });
  forge(`refs/peer/verdict/${name}`, [['100644', verdict('box')]]); assert.equal(verdictFor(head, { branch: name }).state, 'holds');
  forge(`refs/peer/verdict/${name}`, [['100644', verdict('big')]]); ask(head, ['good'], { os: OS, branch: name }); assert.equal(verdictFor(head, { branch: name }).state, 'waits');
  assert.throws(() => ask(head, ['good'], { os: 'windows', branch: name }), /no windows writer/); assert.throws(() => ask(head, ['good'], { os: OS, branch: 'main' }), /not a branch of Peer/);
});
test('a broken question does not keep the others from being answered', { timeout: 120_000 }, async () => {
  world('broken'); const { name, head } = branch(9, (d) => put(d, 'src/new.mjs', '1')); const gone = branch(7, (d) => put(d, 'src/new.mjs', '1'));
  ask(gone.head, ['good'], { os: OS, branch: gone.name }); sh(clone, 'push', '-q', 'origin', `:refs/heads/${gone.name}`);
  const blob = spawnSync('git', ['-C', bare, 'hash-object', '-w', '--stdin'], { input: 'x', encoding: 'utf8' }).stdout.trim(); sh(bare, 'update-ref', 'refs/peer/ask/peer/6-x', blob);
  ask(head, ['good'], { os: OS, branch: name }); const { text } = await serve();
  assert.equal(verdictFor(head, { branch: name }).state, 'passed', text); assert.doesNotMatch((await serve()).text, /not played/, 'said once');
  sh(bare, 'update-ref', `refs/peer/verdict/${name}`, blob); assert.equal(verdictFor(head, { branch: name }).state, 'waits');
});
const onBase = (path, text) => { put(clone, path, text); sh(clone, 'add', '-A'); sh(clone, 'commit', '-qm', 'base'); sh(clone, 'push', '-q', 'origin', 'HEAD:main'); };
test('a check is played as the base describes it today, whatever the clone over there still holds', { timeout: 120_000 }, async () => {
  world('late'); const { name, head } = branch(10, (d) => put(d, 'src/new.mjs', '1'));
  onBase('.peer/project.yaml', readFileSync(join(clone, '.peer/project.yaml'), 'utf8').replace('grep -q 1 src/new.mjs', "[ ! -e src/new.mjs ] || { echo 'FAIL new.test.ts'; exit 1; }").replace('name: short', 'name: other'));
  ask(head, ['good', 'short'], { os: OS, branch: name }); const { text } = await serve();
  const v = verdictFor(head, { branch: name }); assert.equal(v.results?.find((r) => r.name === 'good').passes, false, text); assert.match(v.why, /no check of that name/);
  assert.match(readFileSync(join(second, 'projects/demo/repo/.peer/project.yaml'), 'utf8'), /grep -q 1/, 'the clone has not moved');
});
test('a machine that fails for a reason of its own plays it again, says so after three times, and can be asked again', { timeout: 120_000 }, async () => {
  world('passing'); onBase('.peer/project.yaml', `${readFileSync(join(clone, '.peer/project.yaml'), 'utf8')}prepare: { run: "test -e ${second}/net || { echo private; exit 1; }" }\n`); sh(clone, 'fetch', '-q');
  const { name, head } = branch(11, (d) => put(d, 'src/new.mjs', '1')); const at = Date.now(); const again = (hours) => ask(head, ['good'], { os: OS, branch: name, now: at + hours * 3_600_000 });
  again(0); for (let i = 0; i < 2; i += 1) { assert.match((await serve()).text, /played again at the next round/); assert.equal(verdictFor(head, { branch: name }).state, 'waits'); }
  await serve(); const v = verdictFor(head, { branch: name }); assert.equal(v.state, 'holds'); assert.match(v.why, /failed 3 times/); assert.doesNotMatch(JSON.stringify(v), /private/); assert.doesNotMatch((await serve()).text, /asks for/);
  again(0.5); assert.equal(verdictFor(head, { branch: name }).state, 'holds', 'not at once');
  await new Promise((r) => setTimeout(r, 1100)); again(1.1); assert.equal(verdictFor(head, { branch: name }).state, 'waits', 'the old refusal does not answer the new question');
  put(second, 'net', ''); try { const { text } = await serve(); assert.equal(verdictFor(head, { branch: name }).state, 'passed', text); } finally { rmSync(join(second, 'net')); }
});
test('it is asked three times in all, and another refusal is never asked again', () => {
  const asked = { head: HEAD, os: OS, checks: ['a', 'b'], fleet: fleet('desk') };
  const again = (...results) => settled({ at: 0, os: OS }, readVerdict(JSON.stringify({ head: HEAD, machine: 'box', results: results.map((r, i) => ({ name: 'ab'[i], ...r })) }), asked), { minutes: 1 }).again;
  assert.equal(again({ refused: 'lock', again: true }, { passes: true, code: 0 }), true); assert.equal(again({ refused: 'lock', again: true }, { refused: 'no such check' }), false); assert.equal(again({ refused: 'x', again: 'yes' }, { passes: true, code: 0 }), false);
  world('thrice'); const { name, head } = branch(12, (d) => put(d, 'src/new.mjs', '1')); const file = join(host.P.state, '12/handed-over.json'); const refused = () => writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), again: true }));
  const times = [1, 2, 3, 4].map((n) => { const t = ask(head, ['good'], { os: OS, branch: name, now: n * 4_000_000 }).times; refused(); return t; }); assert.deepEqual(times, [1, 2, 3, 3]);
});
