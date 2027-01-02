// Peers that really work, for the tests of what they give to each other: each one has its own loop, its own model server and agents
// whose sessions are scripts. What a session would write is invented; the loop, the judges, the links, git and the merges are the real ones.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { after } from 'node:test';
import { free, git, peer, shared } from './team-peers.mjs';

const CLI = new URL('../src/cli.mjs', import.meta.url).pathname; const OPEN = new URL('./open-sandbox.mjs', import.meta.url).href;
// The clock of a turn, as far ahead as the one of its page.
const CLOCK = `data:text/javascript,${encodeURIComponent('const real = Date.now; const skew = Number(process.env.SKEW ?? 0); Date.now = () => real() + skew;')}`;
// A program that dies just before one write on its disk, the nth or the first that holds these words: what it told somebody is told, and
// it has not written it.
const DIES = `data:text/javascript,${encodeURIComponent(`import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module'; const at = Number(process.env.DIES); const words = at >= 0 ? null : new RegExp(process.env.DIES); let n = 0; const home = process.env.PEER_HOME;
if (at !== 0) { for (const [name, which] of [['writeFileSync', 0], ['appendFileSync', 0], ['renameSync', 1], ['linkSync', 1]]) { const own = fs[name]; fs[name] = (...all) => { const p = String(all[which]); if (p.startsWith(home) && !/\\.log$|\\/now|\\/work\\/|\\/fake\\//.test(p)) { n += 1; if (words ? words.test((p.slice(home.length) + ' ' + all[1 - which]).replace(/\\s+/g, ' ')) : n === at) { fs.writeSync(1, 'DIES BEFORE ' + name + ' ' + p.slice(home.length) + '\\n'); process.kill(-process.pid, 'SIGKILL'); } } return own(...all); }; } syncBuiltinESMExports(); }`)}`;
export const PROJECT = `zones:
  code:
    paths: ["src/**", "test/**"]
    tests: { run: "node --test {files}", files: ["test/**"] }
    checks:
      - { name: suite, run: "node --test test/*/*.test.mjs" }
`;
export const world = () => shared({ '.peer/project.yaml': PROJECT, 'test/base/price.test.mjs': "import { test } from 'node:test';\nimport '../../src/price.mjs';\ntest('loads', () => {});\n" });

// What the session of a step writes, for a work whose title is "Make a": a folder of its own, and its test. A test replaces one with
// `it.plays({ code: '…' })`, in words of JavaScript: `letter`, `prompt`, `put(path, text)` and `out(words)` are there.
const PLAYS = {
  plan: "put('.peer-task/plan.md', '# Plan\\n\\nsrc/' + letter + '/index.mjs\\n\\n## Decided by default\\n\\nNone\\n');",
  test: "put('test/' + letter + '/' + letter + '.test.mjs', \"import assert from 'node:assert/strict';\\nimport { test } from 'node:test';\\nconst m = await import('../../src/\" + letter + \"/index.mjs').catch(() => ({}));\\ntest('says \" + letter + \"', () => { assert.equal(m.\" + letter + \"?.(), '\" + letter + \"'); });\\n\");",
  code: "put('src/' + letter + '/index.mjs', 'export const ' + letter + ' = () => \\'' + letter + '\\';\\n');",
  fix: "put('src/' + letter + '/index.mjs', 'export const ' + letter + ' = () => \\'' + letter + '\\'; // corrected\\n');",
  examiner: "put('test/examiner.test.mjs', \"import assert from 'node:assert/strict';\\nimport { test } from 'node:test';\\nimport * as m from '../src/\" + letter + \"/index.mjs';\\ntest('hidden', () => { assert.equal(m.\" + letter + \"().length, 1); });\\n\"); put('.peer-task/hidden.json', JSON.stringify([{ requirement: 'it is one letter', file: 'test/examiner.test.mjs' }]));",
  review: "out('VERDICT: {\"accepted\":true,\"findings\":[]}');",
  consult: "put('.peer-task/answer.md', 'src/price.mjs holds it');",
  goal: "const all = (prompt.match(/^\\d+\\. /gm) ?? []).length; put('.peer-task/goal.json', JSON.stringify({ criteria: Array.from({ length: all }, (_, i) => ({ criterion: i + 1, reached: true, where: ['src/price.mjs'] })), course: { state: 'forward', why: 'it is there' } }));",
};
const WHICH = { 'Step: THE PLAN': 'plan', 'THE EXAMINER': 'examiner', 'THE FIX': 'fix', 'THE CODE.': 'code', 'THE FAILING TEST': 'test', 'THE REVIEW': 'review', 'ANSWER ANOTHER AGENT': 'consult', 'IS THE GOAL REACHED': 'goal' };
const agent = (home, plays) => `import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'; import { dirname } from 'node:path';
const prompt = process.argv[2]; const seen = ${JSON.stringify(join(home, 'fake/seen'))};
const which = Object.entries(${JSON.stringify(WHICH)}).find(([w]) => prompt.includes(w))?.[1] ?? 'none'; writeFileSync(seen + '/' + String(readdirSync(seen).length).padStart(3, '0') + '-' + which + '.txt', prompt);
const letter = /Make ([a-z])\\b/.exec(prompt)?.[1] ?? 'z'; const put = (path, text) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); }; const out = (words) => console.log(words);
const plays = {\n${Object.entries(plays).map(([k, v]) => `${k}: async () => { ${v} },`).join('\n')}\n};
if (!plays[which]) { console.error('no script for this step: ' + prompt.slice(0, 200)); process.exit(3); } await plays[which]();\n`;

const servers = []; after(() => servers.forEach((s) => s.close()));
// `plan: true`: its flow begins with a plan. `decide: 'model'`: `it.model.decides(request)` is its mind, asked with the tools of its acts.
export const hands = async (name, { origin, plan = false, decide = 'flow', team = '', ...more } = {}) => {
  const engine = await free(); const model = { decides: null, asked: 0 };
  const server = createServer((q, r) => { let text = ''; q.on('data', (b) => { text += b; }); q.on('end', async () => {
    r.setHeader('connection', 'close'); r.setHeader('content-type', 'application/json'); const request = JSON.parse(text || '{}'); if (!request.tools || !model.decides) return r.end(JSON.stringify({ choices: [] })); model.asked += 1;
    const said = await model.decides(request) ?? {}; const { text: content = '', calls = [] } = said; return r.end(JSON.stringify({ choices: [{ message: { content, tool_calls: calls.map((c, i) => ({ id: `c${i}`, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.args) } })) }, finish_reason: 'stop' }], usage: { prompt_tokens: 1000, completion_tokens: 10 } })); }); });
  await new Promise((done) => { server.listen(engine, '127.0.0.1', done); }); servers.push(server);
  // The model is said to be elsewhere, so that two Peers of this computer do not pass for waiting for the same one.
  const it = await peer(name, { origin, engine, team, project: `, forge: peer`, ...more, yaml: `tools: { fake: { run: "${process.execPath} HOME/fake/agent.mjs {prompt}" } }
agents: { builder: { tool: fake, url: "http://0.0.0.0:${engine}", model: fake }, reviewer: { tool: fake, url: "http://0.0.0.0:${engine}", model: fake }, examiner: { tool: fake, url: "http://0.0.0.0:${engine}", model: fake } }
flow:${plan ? '\n  - { step: plan, agent: builder }' : ''}
  - { step: test, agent: builder }
  - { step: code, agent: builder, tries: 2, restarts: 0 }
  - { step: hidden, agent: examiner, tries: 2 }
  - { step: review, agent: reviewer }
limits: { build_lock: "HOME/lock" }
specialist: ask
merge: auto
decide: ${decide}
lead: ask
${more.yaml ?? ''}` });
  const file = join(it.home, 'peer.yaml'); writeFileSync(file, readFileSync(file, 'utf8').replaceAll('HOME', it.home)); mkdirSync(join(it.home, 'fake/seen'), { recursive: true });
  for (const [k, v] of [['user.name', name], ['user.email', `${name}@example.com`]]) git(it.clone, 'config', k, v);
  it.model = model; it.plays = (own = {}) => writeFileSync(join(it.home, 'fake/agent.mjs'), agent(it.home, { ...PLAYS, ...own })); it.plays();
  it.seen = (which) => readdirSync(join(it.home, 'fake/seen')).sort().filter((f) => !which || f.includes(`-${which}.`)).map((f) => readFileSync(join(it.home, 'fake/seen', f), 'utf8'));
  // One turn of its loop, as the loop plays it: a program of its own. `cut`: looked at all along, and the program is killed once it says so.
  // `dies`: it dies just before this write on its disk, counted from 1, or the first whose place and text match these words.
  it.log = ''; it.turn = (cut, { dies = 0 } = {}) => new Promise((done) => {
    let text = ''; let dead = false; const p = spawn(process.execPath, ['--import', CLOCK, '--import', DIES, '--import', OPEN, CLI, 'turn', 'shop'], { env: { ...process.env, PEER_HOME: it.home, SKEW: String(it.skewed), DIES: String(dies) }, detached: true }); for (const s of [p.stdout, p.stderr]) s.on('data', (b) => { text += b; it.log += b; });
    const watch = cut && setInterval(() => { let now = false; try { now = cut(text); } catch { /* not there yet */ } if (now && !dead) { dead = true; try { process.kill(-p.pid, 'SIGKILL'); } catch { /* already over */ } } }, 5);
    p.on('close', (code, signal) => { clearInterval(watch); done({ code, text, dead: dead || (dies !== 0 && signal === 'SIGKILL') }); });
  });
  // A goal that a person has accepted already, cut into these pieces: [{ letter, zones, needs, kind }], each "Make <letter>".
  it.goal = (pieces, { title = 'The whole shop', body = pieces.map((p) => `- [ ] the shop says ${p.letter}`).join('\n') } = {}) => {
    const dir = join(it.home, 'projects/shop/state'); const id = `r${(existsSync(dir) ? readdirSync(dir).filter((n) => /^r\d+$/.test(n)).length : 0) + 1}`; mkdirSync(join(dir, id), { recursive: true }); const text = `## Context\n\nA shop that says its letters.\n\n## Done when\n\n${body}`; const at = new Date().toISOString();
    const cut = pieces.map((p, i) => ({ n: i + 1, title: `Make ${p.letter}`, kind: p.kind ?? 'new', needs: p.needs ?? [], serves: [i + 1], ...(p.zones === null ? {} : { zones: p.zones ?? [`src/${p.letter}/**`, `test/${p.letter}/**`] }), body: `## Context\n\nsrc/price.mjs has a price.\n\n## Done when\n\n- [ ] ${p.letter}() gives "${p.letter}"` }));
    const all = [{ type: 'opened', key: `k${id}`, effort: 'sama' }, { type: 'said', text: title }, { type: 'proposed', revision: 1, read: 2, title, body: text, goal: { body: text, pieces: cut } }, { type: 'accepted', revision: 1 }];
    writeFileSync(join(dir, id, 'talk.jsonl'), `${all.map((e) => JSON.stringify({ ...e, at })).join('\n')}\n`); return id;
  };
  // A request that a person has accepted already, "Make <letter>", alone.
  it.request = (letter) => {
    const dir = join(it.home, 'projects/shop/state'); const id = `r${(existsSync(dir) ? readdirSync(dir).filter((n) => /^r\d+$/.test(n)).length : 0) + 1}`; mkdirSync(join(dir, id), { recursive: true }); const at = new Date().toISOString();
    const all = [{ type: 'opened', key: `k${id}` }, { type: 'said', text: `Make ${letter}` }, { type: 'proposed', revision: 1, read: 2, title: `Make ${letter}`, body: `## Context\n\nsrc/price.mjs has a price.\n\n## Done when\n\n- [ ] ${letter}() gives "${letter}"` }, { type: 'accepted', revision: 1 }];
    writeFileSync(join(dir, id, 'talk.jsonl'), `${all.map((e) => JSON.stringify({ ...e, at })).join('\n')}\n`); return id;
  };
  // A commit written by hand on top of `start`, as somebody who keeps to no rule would make it: { path: text }, null for a file that goes.
  it.craft = (start, files, message = 'work') => {
    const index = join(it.home, `index-${Math.random()}`); const env = { ...process.env, GIT_INDEX_FILE: index }; const g = (args, input) => execFileSync('git', ['-C', it.clone, ...args], { env, input, encoding: 'utf8' }).trim(); g(['read-tree', start]);
    for (const [path, text] of Object.entries(files)) if (text === null) g(['update-index', '--force-remove', path]); else g(['update-index', '--add', '--cacheinfo', `100644,${g(['hash-object', '-w', '--stdin'], text)},${path}`]);
    return g(['commit-tree', g(['write-tree']), '-p', start, '-m', message]);
  };
  it.task = (n) => { const f = join(it.home, `projects/shop/state/${n}/task.json`); return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {}; };
  it.journal = (n, type) => readFileSync(join(it.home, `projects/shop/state/${n}/journal.jsonl`), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => !type || e.type === type).map((e) => e.facts);
  it.pulls = () => { const d = join(it.home, 'projects/shop/forge'); return (existsSync(d) ? readdirSync(d) : []).filter((f) => /^\d+\.json$/.test(f)).map((f) => JSON.parse(readFileSync(join(d, f), 'utf8'))); };
  return it;
};
// Turns of several loops, one after the other, until `over()`.
export const until = async (over, peers, { most = 30 } = {}) => { for (let i = 0; i < most; i += 1) { if (await over()) return; for (const p of peers) { const r = await p.turn(); assert.ok([0, 10, 11, 13].includes(r.code), `${p.name}: ${r.code}\n${r.text}`); } } assert.fail(`not over after ${most} rounds:\n${peers.map((p) => `=== ${p.name}\n${p.log.slice(-6000)}`).join('\n')}`); };

// --- what the tests of a team share ------------------------------------------------------------------------
// A leader and its neighbours, linked both ways, in a repository of their own.
export const three = async ({ leader = {}, tower = {}, barn } = {}) => {
  const origin = world(); const names = ['tower', ...(barn ? ['barn'] : [])];
  const [laptop, ...others] = await Promise.all([hands('laptop', { origin, team: `{ give: [${names.join(', ')}], lease_hours: 1 }`, ...leader }), hands('tower', { origin, team: '{ take: linked }', ...tower }), ...(barn ? [hands('barn', { origin, team: '{ take: linked }', ...barn })] : [])]);
  for (const o of others) await laptop.ok('link', 'here', o.home); return { origin, laptop, tower: others[0], barn: others[1] };
};
export const merged = (origin) => git(origin, 'log', '--first-parent', '--format=%s', 'main').split('\n').filter((l) => l.startsWith('Merge')); export const filesOf = (origin) => git(origin, 'ls-tree', '-r', '--name-only', 'main').split('\n');
// A piece made here and one at the neighbour's, which the test delivers itself: whatever somebody hostile would send.
export const TEST = (l, says = `assert.equal(m.${l}?.(), '${l}')`) => `import assert from 'node:assert/strict';\nimport { test } from 'node:test';\nconst m = await import('../../src/${l}/index.mjs').catch(() => ({}));\ntest('says ${l}', () => { ${says}; });\n`;
export const CODE = (l, more = '') => `export const ${l} = () => '${l}';${more}\n`; export const PROVEN = { words: 'All of it is there.', proven: [{ what: 'failing test before the code', result: 'proven' }] };
export const two = async (options) => { const all = await three(options); const goal = all.laptop.goal([{ letter: 'a' }, { letter: 'b' }]); const r = await all.laptop.turn(); assert.equal(all.laptop.task('r3').given?.to, 'tower', r.text); return { ...all, goal }; };
export const last = async (it) => (await it.do('desk.allTaken')).at(-1);
// The mind of the leader: `of` answers for the goal, from the text of its scene, and the one of each work lets its flow go on.
export const WHY = 'it is what was read under what has happened'; export const act = (name, args = {}) => ({ calls: [{ name, args: { why: WHY, ...args } }] });
export const led = (it, of) => { it.scenes = []; it.model.decides = async ({ messages }) => { if (!messages[0].content.startsWith('You lead a goal')) return act('next'); const text = messages.findLast((m) => m.role === 'user').content; it.scenes.push(text); return of(text, messages) ?? act('next'); }; };
// The mind of one work: what it answers at each of its decisions, from what it reads.
export const leads = (it, of) => { it.scenes = []; it.model.decides = async ({ messages }) => { const text = messages.findLast((m) => m.role === 'user').content; it.scenes.push(text); return of(text, messages) ?? act('next'); }; };
// The plan of the neighbour asks when its own request is about "b", until it has read an answer.
export const ASKS = { plan: "put('.peer-task/plan.md', letter === 'b' && !prompt.includes('one letter') ? 'BLOCKED: should it say one letter or two?' : '# Plan\\n\\nsrc/' + letter + '/index.mjs\\n\\n## Decided by default\\n\\nNone\\n');" };
// Where the leader dies, one after the other in the same goal: what it had told the other is told, and it has not written it.
export const dying = async (it, moments) => { for (const [what, where] of moments) { const r = await it.turn(null, { dies: where }); assert.ok(r.dead, `it did not die before ${what}: ${r.text}`); } };
