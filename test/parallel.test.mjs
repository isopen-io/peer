// Several tasks at the same minute on one machine: what they may never share, and who waits for whom.
import { ACCEPT, agents, file, home, host, origin, put, sh } from './scene.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const { announced, clash, HANDS, mayStart, nameIn, portsIn, taken, WRITERS } = await import('../src/slots.mjs');
const { footprint, lanes, records, reserve, runHere, Waits, writersNow } = await import('../src/lanes.mjs');
const { platform, use } = await import('../src/platform.mjs');
const { statusText } = await import('../src/interfaces/cli/status.mjs');
const { checkText, MACHINE_FILE } = await import('../src/config.mjs');
const { PORTS } = host;
const here = (f) => fileURLToPath(new URL(f, import.meta.url));

// --- what is never shared ---------------------------------------------------------------------------
const programs = new Set();
after(() => programs.forEach((p) => { try { process.kill(-p.pid, 'SIGKILL'); } catch { /* ended */ } }));
const node = (args, env = {}) => new Promise((done) => {
  const p = spawn(process.execPath, args, { env: { ...process.env, PEER_HOME: home, ...env }, detached: true }); programs.add(p);
  let text = ''; p.stdout.on('data', (b) => { text += b; }); p.stderr.on('data', (b) => { text += b; });
  p.on('close', (code) => { programs.delete(p); done({ code, text }); });
});
test('no slot shares a lock, a sandbox, a tree or a port with another one', async () => {
  const slots = [...WRITERS, HANDS]; const looks = `const h = await import(${JSON.stringify(here('../src/host.mjs'))}); h.useProject('demo'); console.log(JSON.stringify([h.AGENT_BOX, h.CODE_BOX, h.P.work, h.P.native, h.P.derived, ...Object.values(h.PORTS)]))`;
  agents({});
  const all = await Promise.all(slots.map(async (s) => JSON.parse((await node(['--input-type=module', '-e', looks], { PEER_SLOT: String(s) })).text)));
  const places = all.map((a) => a.slice(0, 5)).flat(); const ports = all.map((a) => a.slice(5)).flat();
  assert.equal(new Set(places).size, places.length);
  // A driver takes the ten ports from its own.
  const spans = ports.flatMap((p) => Array.from({ length: 10 }, (_, i) => p + i)); assert.equal(new Set(spans).size, spans.length);
  assert.deepEqual(all[0].map((p) => String(p).replace(home, '')), ['/box/agent', '/box/code', '/projects/demo/work', '/projects/demo/native', '/projects/demo/derived', '8130', '8140', '8150', '8160', '8170', '8180'], 'the main one is where it always was');
  assert.deepEqual(['busy.pid', 'now.json', 'box/agent'].map((n) => nameIn(n, 2)), ['busy-2.pid', 'now-2.json', 'box/agent-2']);
  assert.deepEqual(portsIn({ browser: 8140 }, 1), { browser: 8240 }); assert.equal(PORTS.browser, 8140);
  assert.match((await node(['--input-type=module', '-e', looks], { PEER_SLOT: '7' })).text, /"7" is not a slot/, 'never taken for slot 0');
});
test('the sandbox of a slot shuts the ports where the others test an application, and alone it shuts none', async () => {
  const rules = `await import(${JSON.stringify(here('./open-sandbox.mjs'))}); const h = await import(${JSON.stringify(here('../src/host.mjs'))}); const { mkdirSync, readFileSync, rmSync, writeFileSync } = await import('node:fs'); const { basename, join } = await import('node:path'); h.useProject('demo'); mkdirSync(h.P.work, { recursive: true }); const own = join(h.P.root, 'project.yaml'); writeFileSync(own, 'zones: {}'); await h.check('true'); rmSync(own); rmSync(h.P.work, { recursive: true }); console.log('SHUT ' + readFileSync(join(h.P.state, 'asked-' + basename(h.CODE_BOX) + '.json'), 'utf8'))`;
  const shut = async (writers, slot) => { agents({}); crowd(writers); const { text } = await node(['--input-type=module', '-e', rules], { PEER_SLOT: slot }); assert.match(text, /SHUT /, text); const { closed } = JSON.parse(text.split('SHUT ')[1]); return [8140, 8240, 8342].filter((p) => closed.includes(p)); };
  assert.deepEqual(await shut(1, '0'), []); assert.deepEqual(await shut(2, '0'), [8240, 8342]); assert.deepEqual(await shut(2, '1'), [8140, 8342]);
});
const crowd = (writers) => writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace('limits: { ', `limits: { writers: ${writers}, `));
test('programs that write the same file lose nothing, even after one that died holding the lock', { timeout: 60_000 }, async () => {
  agents({}); crowd(2);
  const dead = await new Promise((done) => { const p = spawn(process.execPath, ['-e', '']); p.on('close', () => done(p.pid)); });
  writeFileSync(join(home, 'hindrances.lock'), String(dead)); rmSync(join(home, 'hindrances.json'), { force: true });
  const count = `const { missed, hindered } = await import(${JSON.stringify(here('../src/hindrance.mjs'))}); for (let i = 0; i < 40; i += 1) { missed('model', { text: 'x', remedy: 'y' }); hindered('own-' + process.pid + '-' + i, { text: 'x', remedy: 'y' }); }`;
  const said = await Promise.all([1, 2, 3, 4].map((s) => node(['--input-type=module', '-e', count], { PEER_SLOT: String(s % 4) })));
  assert.deepEqual(said.map((r) => r.code), [0, 0, 0, 0], said.map((r) => r.text).join('\n'));
  const all = JSON.parse(readFileSync(join(home, 'hindrances.json'), 'utf8'));
  assert.equal(all.model.misses, 160); assert.equal(Object.keys(all).length, 161);
  rmSync(join(home, 'hindrances.json')); assert.ok(!existsSync(join(home, 'hindrances.lock')));
});

// --- which tasks go together ------------------------------------------------------------------------
const PROJECT = {
  zones: { web: { paths: ['web/**'], affects: ['e2e'] }, api: { paths: ['api/**'] }, e2e: { paths: ['e2e/**'] }, ios: { paths: ['ios/**'], checks: [{ name: 'x', run: 'x', host: true }] }, mac: { paths: ['mac/**'] } },
  checks: [], acceptance: { targets: { app: { driver: 'simulator', when: ['mac/**'] } } },
};
const task = (number, paths, more) => ({ project: 'shop', number, models: ['default'], screen: false, ...(paths ? { writes: taken(paths, PROJECT) } : {}), ...more });
test('two tasks go together when they share neither a zone, a file, a model nor a device', () => {
  const may = (a, b, o) => mayStart(a, [b], { closes: true, ...o });
  assert.equal(may(task(1, ['web/a.js']), task(2, ['api/b.js'])), true);
  assert.equal(may(task(1, ['web/a.js']), task(2, ['web/z.js'])), 'waits for #2: both touch web');
  assert.match(may(task(1, ['web/a.js']), task(2, ['e2e/z.js'])), /both touch e2e/, 'what a zone affects is taken too');
  assert.match(may(task(1, ['README.md', 'api/a']), task(2, ['README.md', 'web/a'])), /both touch README.md/);
  assert.match(may(task(1, []), task(2, ['web/z.js'])), /the plan of #1 names no file/);
  assert.equal(may(task(1), task(2, [])), true, 'reading and planning takes nothing');
  assert.match(may(task(1, ['ios/a']), task(2, ['mac/a'], { project: 'other' })), /both use the simulator/);
  assert.equal(may(task(1, ['web/a']), task(2, ['web/a'], { project: 'other' })), true);
  assert.match(may(task(1), task(2, undefined, { models: ['qwen4-35b'] })), /two different models/);
  assert.equal(may(task(1, undefined, { models: [] }), task(2, undefined, { models: ['qwen4-35b'] })), true, 'one that uses another machine\'s model needs none here');
  assert.match(clash(task(1), { slot: 0, unknown: true }, { closes: true }), /does not say/);
});
test('where a sandbox cannot shut one port, a project with an application to test goes alone', () => {
  const [a, b] = [task(1, ['web/a'], { screen: true }), task(2, ['api/a'], { project: 'other' })];
  assert.match(mayStart(a, [b], { closes: false }), /the application the other is testing/); assert.match(mayStart(b, [a], {}), /the application/);
  assert.equal(mayStart(a, [b], { closes: true }), true);
});
test('the files of a plan, those to create included, and nothing that leaves the repository', () => {
  const paths = announced('Change `price.mjs`, then add ./web/new/cart.tsx and ../../etc/passwd.txt. See api/.', ['web/price.mjs', 'api/x.mjs'], ['api/x.mjs']);
  assert.deepEqual(paths.sort(), ['api/x.mjs', 'web/new/cart.tsx', 'web/price.mjs']);
});
test('one writer unless you ask, and never more than the machine holds', async () => {
  assert.equal(checkText('machine', '').limits.writers, 1);
  assert.throws(() => checkText('machine', 'limits: { writers: 4 }'), /limits\.writers: 4 is not 1, 2 or 3/); assert.throws(() => checkText('machine', 'limits: { writers: 0 }'), /not 1, 2 or 3/);
  const tiers = (gb) => async () => ({ memoryHere: () => gb, tierOf: (n) => n, writersFor: (tier, limit) => Math.min(limit, { 24: 1, 48: 1, 96: 2, 128: 3 }[tier]) });
  const now = (writers, gb) => writersNow({ limits: { writers } }, tiers(gb));
  assert.deepEqual(await Promise.all([now(1, 128), now(3, 24), now(3, 48), now(3, 96), now(2, 128), now(3, 128)]), [1, 1, 1, 2, 2, 3]);
  assert.equal(await writersNow({ limits: { writers: 3 } }, async () => { throw new Error('no such file'); }), 1);
  const before = use({ sandbox: { ...platform().sandbox, closes: () => false } });
  try { assert.equal(await now(3, 128), 1, 'nothing would keep one task away from the application of another'); } finally { use(before); }
});

// --- the programs of the other slots ----------------------------------------------------------------
test('the other slots are filled as they empty, and nothing starts while this machine is held back', async () => {
  let most = 1; let hot = false; let clock = 0; const started = []; const open = [];
  const l = lanes({ most: () => most, names: () => ['a', 'b'], held: () => hot, busy: (s) => s === 3, at: () => clock,
    start: (name, slot) => { started.push([name, slot]); let done; const p = new Promise((r) => { done = r; }); open.push(done); return { done: p, end: () => done(130) }; } });
  l.look(); assert.deepEqual(started, [], 'one writer: nothing else starts');
  hot = true; most = 4; l.look(); assert.deepEqual(started, []);
  hot = false; l.look(); l.look(); assert.deepEqual(started, [['a', 1], ['b', 2]], 'slot 3 is somebody\'s');
  open[0](0); await null; await null; l.look(); assert.deepEqual(started.at(-1), ['a', 1], 'after a task, the next one');
  open[1](10); await null; await null; l.look(); assert.equal(started.length, 3, 'nothing to do: not asked again at once');
  clock = 6 * 60_000; l.look(); assert.deepEqual(started.at(-1), ['b', 2]);
  await l.end(); assert.equal(l.size(), 0); clock *= 9; l.look(); assert.equal(started.length, 4);
});
test('status says where each task works, what it takes, and what another one waits for', () => {
  const mine = (n, more) => ({ number: n, stage: 'code', branch: `peer/${n}`, ...more });
  const picture = { engine: 'running', loop: 'running', paused: false, now: null, slots: [{ slot: 0, project: 'shop', number: 1, stage: 'code', writes: { zones: ['web'], files: ['README.md'] }, doing: 'unit' }, { slot: 1, project: 'shop', number: 2, stage: 'plan' }],
    projects: [{ name: 'shop', repo: 'x', base: 'main', enabled: true, settings: '', tasks: [mine(1), mine(2), mine(3, { waits: '#3 waits for #1: both touch web' })] }] };
  const text = statusText(picture);
  assert.match(text, /slot 0 {2}shop #1 {2}at code, takes web, README\.md {2}▸ unit\n {2}slot 1 {2}shop #2 {2}at plan, reads and plans/);
  assert.match(text, /WAITING FOR ITS TURN\n {2}shop #3 {2}at code {2}peer\/3\n {4}#3 waits for #1: both touch web/);
  assert.doesNotMatch(statusText({ ...picture, slots: [] }), /AT THE SAME TIME/);
});

// --- two real turns, in two real processes ----------------------------------------------------------
const cli = ['--import', here('open-sandbox.mjs'), here('../src/cli.mjs')];
const turnIn = (slot) => node([...cli, 'turn', 'demo'], { PEER_SLOT: String(slot) });
const issue = (number, title) => ({ number, title, body: '## Context\nx\n\n## Done when\n- [ ] y', state: 'open', author_association: 'OWNER', labels: [{ name: 'peer' }], milestone: null });
const gh = (list) => {
  list.forEach((i) => put(home, `fake/issue-${i.number}.json`, JSON.stringify(i))); put(home, 'fake/issues.json', JSON.stringify(list));
  put(home, 'fake/bin/gh', `#!/bin/sh
case "$1 $2" in "pr list") echo '[]';; "pr create") echo https://x/pull/1;; "api rate_limit") echo '{}';; "api repos/me/demo/issues?state=open"*) cat ${home}/fake/issues.json;; "api repos/me/demo/issues/"*) cat ${home}/fake/issue-$(basename "$2").json;; *) exit 1;; esac
`); chmodSync(join(home, 'fake/bin/gh'), 0o755);
  if (!process.env.PATH.startsWith(home)) process.env.PATH = `${home}/fake/bin:${process.env.PATH}`;
};
// The two that share a zone: the first writer holds its turn until the other one asks for it.
// Task n works in zone "one" or "two", and says when its code begins and ends.
const zoneOf = (which) => `n=1; echo "$1" | grep -q '^# Issue #2' && n=2; z=${which};`;
const world = (name, which) => {
  gh([issue(1, 'First'), issue(2, 'Second')]);
  const from = origin(name);
  sh(from, 'config', 'receive.denyCurrentBranch', 'ignore');
  const zone = (z) => `  ${z}:\n    paths: ["${z}/**"]\n    tests: { run: "node --test {files}", files: ["${z}/**"] }\n    checks: [{ name: ${z} suite, run: "node --test ${z}/*.test.mjs" }]\n`;
  put(from, '.peer/project.yaml', `zones:\n${zone('one')}${zone('two')}`); ['one', 'two'].forEach((z) => { put(from, `${z}/v.mjs`, 'export const v = 0;\n'); put(from, `${z}/old.test.mjs`, "import { test } from 'node:test';\nimport './v.mjs';\ntest('loads', () => {});\n"); });
  sh(from, 'add', '-A'); sh(from, 'commit', '-qm', 'zones'); sh(host.P.clone, 'pull', '-q');
  writeFileSync(join(home, 'log'), '');
  const inZone = (text) => `${zoneOf(which)}\n${text}`;
  agents({
    plan: inZone('mkdir -p .peer-task; echo "Change $z/v.mjs" > .peer-task/plan.md'),
    test: inZone(`cat > $z/t$n.test.mjs <<X\nimport assert from 'node:assert/strict';\nimport { test } from 'node:test';\nimport * as m from './v.mjs';\ntest('t$n', () => { assert.ok(String(m['v$n']) === '1'); });\nX`),
    code: inZone(`echo "begin $n" >> ${home}/log; ${name === 'together' ? `for i in $(seq 100); do [ $(grep -c begin ${home}/log) = 2 ] && break; sleep 0.2; done;` : name === 'shared' ? `for i in $(seq 100); do grep -q '"stage": *"code"' ${host.P.state}/$((3 - n))/task.json 2>/dev/null && break; [ $(grep -c begin ${home}/log) = 2 ] && break; sleep 0.2; done; sleep 2;` : 'sleep 3;'} echo "export const v$n = 1;" >> $z/v.mjs; echo "end $n" >> ${home}/log`),
    review: ACCEPT,
  });
  writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace(/ {2}- \{ step: hidden.*\n/, '')); crowd(2);
  return from;
};
const log = () => readFileSync(join(home, 'log'), 'utf8').trim().split('\n');
const done = (from, n) => { const { stage, branch, stopped } = host.readTask(n); assert.equal(stage, 'open', stopped?.reason); return sh(from, 'diff', '--name-only', `main...${branch}`).split('\n'); };

test('two tasks of different zones are coded at the same minute, each in its own tree', { timeout: 180_000 }, async () => {
  const from = world('together', "$([ $n = 1 ] && echo one || echo two)");
  const both = await Promise.all([turnIn(0), turnIn(1)]);
  assert.deepEqual(both.map((r) => r.code), [0, 0], both.map((r) => r.text).join('\n---\n'));
  assert.deepEqual(log().map((l) => l.split(' ')[0]), ['begin', 'begin', 'end', 'end'], 'each began before the other ended');
  assert.deepEqual([done(from, 1), done(from, 2)], [['one/t1.test.mjs', 'one/v.mjs'], ['two/t2.test.mjs', 'two/v.mjs']]);
  assert.deepEqual(records(), []);
});
test('two tasks of the same zone are never written at the same minute, and the second one ends too', { timeout: 240_000 }, async () => {
  const from = world('shared', 'one'); let said = '';
  // Read after the wait: "said += await …" reads it before, and each slot would erase what the other said meanwhile.
  const turn = async (slot) => { const { text } = await turnIn(slot); said += text; };
  // Slot 1 comes back as its lane would.
  let over = false;
  const main = (async () => { for (let i = 0; i < 6 && [1, 2].some((n) => host.readTask(n).stage !== 'open'); i += 1) await turn(0); over = true; })();
  while (!over) { await turn(1); await new Promise((r) => setTimeout(r, 300)); }
  await main;
  assert.deepEqual([done(from, 1), done(from, 2)], [['one/t1.test.mjs', 'one/v.mjs'], ['one/t2.test.mjs', 'one/v.mjs']], said);
  const [a, b, c, d] = log(); assert.equal(log().length, 4, log().join()); assert.deepEqual([b, d], [a.replace('begin', 'end'), c.replace('begin', 'end')]);
  assert.match(said, /waits for #[12]: both touch one/);
  assert.equal(host.readTask(1).retries ?? 0, 0); assert.equal(host.readTask(2).retries ?? 0, 0);
});
test('what a slot left when it was cut is taken back by the main one, with its unfinished work', { timeout: 120_000 }, async () => {
  world('cut', 'one'); const { work, clone } = host.P;
  sh(clone, 'branch', 'peer/1-first', 'origin/main'); sh(clone, 'worktree', 'add', '-q', `${work}-1`, 'peer/1-first');
  const tree = `${work}-1`; put(tree, 'one/t1.test.mjs', "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\nimport * as m from './v.mjs';\ntest('t1', () => { assert.equal(m.v1, 1); });\n");
  sh(tree, 'add', '-A'); sh(tree, 'commit', '-qm', 'test'); sh(tree, 'push', '-q', 'origin', 'peer/1-first');
  put(tree, 'one/v.mjs', 'export const v = 0;\nexport const v1 = 1;\n');
  host.writeTask(1, { stage: 'code', branch: 'peer/1-first', base: sh(clone, 'rev-parse', 'origin/main'), tests: ['one/t1.test.mjs'], red: 'proven', provenAt: sh(tree, 'rev-parse', 'HEAD') });
  writeFileSync(join(host.taskFolder(1), 'plan.md'), 'Change one/v.mjs, and create two/more.mjs');
  assert.deepEqual(footprint(1).writes.zones, ['one', 'two']);
  // Back to one writer: nobody else will take it up.
  writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace('writers: 2', 'writers: 1'));
  await runHere(1);
  assert.equal(host.readTask(1).stage, 'open'); assert.deepEqual(log(), [''], 'the work found is judged, not written again');
});

test('a task whose tree is in a slot that is only busy waits for it, and is not stopped', { timeout: 60_000 }, async () => {
  world('busy', 'one'); const { work, clone } = host.P; const lock = join(home, 'busy-1.pid');
  sh(clone, 'branch', 'peer/1-first', 'origin/main'); sh(clone, 'worktree', 'add', '-q', `${work}-1`, 'peer/1-first');
  host.writeTask(1, { stage: 'code', branch: 'peer/1-first', base: sh(clone, 'rev-parse', 'origin/main') });
  // Alive, and at work for another project: its record does not name this task.
  const other = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 50_000)', '--', 'src/cli.mjs'], { detached: true }); programs.add(other); writeFileSync(lock, String(other.pid)); writeFileSync(join(home, 'slot-1.json'), JSON.stringify({ pid: other.pid, project: 'other', number: 5, models: ['default'], screen: false }));
  try {
    assert.match(String(reserve(1)), /waits for slot 1, which holds its tree/); assert.deepEqual(records().map((r) => r.slot), [1], 'nothing is taken meanwhile');
    await assert.rejects(runHere(1), (e) => e instanceof Waits && /waits for slot 1/.test(e.message)); assert.equal(host.readTask(1).stopped, undefined);
    const main = await turnIn(0); assert.notEqual(main.code, 1, main.text); assert.equal(host.readTask(1).stopped, undefined, main.text); assert.match(host.readTask(1).waits ?? main.text, /waits for slot 1/);
  } finally { other.kill(); rmSync(lock, { force: true }); rmSync(join(home, 'slot-1.json'), { force: true }); }
});

// --- the model --------------------------------------------------------------------------------------
test('the model does not change under a task of another slot, and none starts while it is about to', { timeout: 60_000 }, async () => {
  world('model', 'one'); const { wanted, withoutModel, modelChanging, want } = host; const { engine } = checkText('machine', '');
  const reserve = `const h = await import(${JSON.stringify(here('../src/host.mjs'))}); h.useProject('demo'); const { reserve } = await import(${JSON.stringify(here('../src/lanes.mjs'))}); console.log('said: ' + reserve(1, { title: 'x', labels: [] })); process.exit()`;
  const asked = async () => (await node(['--input-type=module', '-e', reserve], { PEER_SLOT: '1' })).text.match(/said: (.*)/)?.[1];
  assert.equal(await asked(), 'true');
  // A generator needs the memory of the model: only the main slot may ask for it.
  host.writeTask(1, { stage: 'assets', branch: 'peer/1-x' }); assert.match(await asked() ?? '', /waits for the main slot, which makes the media/); host.writeTask(1, { stage: 'ready' });
  // The engine service, which follows what is wanted.
  const served = join(home, 'model-served.json'); const service = setInterval(() => writeFileSync(served, JSON.stringify({ pid: process.pid, engine: wanted() === null ? null : engine })), 100);
  writeFileSync(served, JSON.stringify({ pid: process.pid, engine })); want('default');
  const other = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 50_000)', '--', 'src/cli.mjs'], { detached: true }); programs.add(other);
  writeFileSync(join(home, 'busy-1.pid'), String(other.pid));
  try {
    let working = false; const freed = withoutModel(async () => { working = true; assert.equal(wanted(), null); });
    await new Promise((r) => setTimeout(r, 1500));
    assert.equal(working, false); assert.equal(wanted(), 'default', 'it still has its model'); assert.equal(modelChanging(), true);
    assert.match(await asked(), /the model is about to change/);
    other.kill(); await freed;
    assert.equal(working, true); assert.equal(wanted(), 'default'); assert.equal(modelChanging(), false);
    want('qwen4-35b'); assert.match(await asked(), /waits for its model: "default" is not in memory/); want('default');
    writeFileSync(join(home, 'hindrances.json'), JSON.stringify({ thermal: { since: Date.now(), last: Date.now(), text: 'this Mac is hot' } }));
    assert.match(await asked(), /waits for this machine: this Mac is hot/);
  } finally { clearInterval(service); for (const f of ['model-served.json', 'busy-1.pid', 'hindrances.json']) rmSync(join(home, f), { force: true }); }
});
