// One small project, and agents whose answers are scripts: what the software tests share.
import './open-sandbox.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before } from 'node:test';

export const home = realpathSync(mkdtempSync(join(homedir(), '.peer-test-')));
process.env.PEER_HOME = home;
export const host = await import('../src/host.mjs');
const { cloneGit, ensureWorkTree, git, markBoxes, taskFolder, useProject, writeTask } = host;
const { MACHINE_FILE } = await import('../src/config.mjs');
const { advance } = await import('../src/pipeline.mjs');

// One answer per connection: a test that blocks for longer than a kept one lives would find it closed.
// A test may say what the model answers to a question that has instructions: `model.says(messages)`. When that throws, the line is cut.
// `model.decides(request)` answers what is asked with tools, as a mind does: { text, calls: [{ name, args }] }, now or later.
export const model = { says: null, decides: null };
const engine = createServer((q, r) => {
  r.setHeader('connection', 'close'); r.setHeader('content-type', 'application/json'); let text = ''; q.on('data', (b) => { text += b; });
  q.on('end', async () => {
    if (model.decides && text.includes('"tools"')) { const { text: said = '', calls = [] } = await model.decides(JSON.parse(text)); return r.end(JSON.stringify({ choices: [{ message: { content: said, tool_calls: calls.map((c, i) => ({ id: `c${i}`, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.args) } })) }, finish_reason: 'stop' }], usage: { prompt_tokens: 1000, completion_tokens: 10 } })); }
    let content; if (model.says && text.includes('"system"')) try { content = model.says(JSON.parse(text).messages); } catch { return r.destroy(); } return r.end(JSON.stringify({ choices: content === undefined ? [] : [{ message: { content } }] })); });
});
export const put = (root, path, text) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); };
export const sh = (cwd, ...args) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
export const spec = (name, body) => `import assert from 'node:assert/strict';\nimport { test } from 'node:test';\nimport * as m from '../src/double.mjs';\ntest('${name}', () => { ${body} });\n`;
export const file = (path, text) => `mkdir -p "$(dirname ${path})"; cat > ${path} <<'X'\n${text}\nX\n`;

export const VISIBLE = spec('doubles two', 'assert.equal(m.double(2), 4);');
export const HIDDEN = spec('doubles anything SECRET', 'assert.equal(m.double(21), 42);');
export const LIST = JSON.stringify([{ requirement: 'any number is doubled', file: 'test/examiner.test.mjs' }, { requirement: 'it is fast', file: null, why: 'a duration' }]);
export const RIGHT = 'export const double = (x) => x * 2;';
export const CHEAT = 'export const double = () => 4;';
export const ACCEPT = `echo 'VERDICT: {"accepted":true,"findings":[]}'`;

// `decide: flow` unless a test is about the mind (test/mind-engine.test.mjs): what it says of the flow must not wait for a model.
// Each stage has its script. What every session could read is kept: the hidden checks must never be in it.
let port;
export const agents = (scripts, { restarts = 0, tries = 2, extra = '', specialist = 'ask', decide = 'flow' } = {}) => {
  const cases = { 'ANSWER ANOTHER AGENT': 'consult', 'WHAT THE WORLD ALREADY KNOWS': 'research', 'THE DIFFICULTY, SEEN AGAIN': 'again', 'Step: THE PLAN': 'plan', 'Step: MAKE.': 'make', 'Step: THE JUDGE.': 'judge', 'THE READING OF THE PLAN': 'spec', 'THE EXAMINER': 'examiner', 'IS THE CHECK FAIR': 'fair', 'THE FIX': 'fix', 'THE CODE.': 'code', 'THE FAILING TEST': 'test', 'THE REVIEW': 'review', 'THE SECURITY REVIEW': 'security', 'THE SPECIALIST': 'specialist', 'FROM AN IDEA': 'design', 'CLARIFY THE REQUEST': 'clarify', 'LEAD THE PROJECT': 'lead', 'IS THE GOAL REACHED': 'goal', 'THE ACCEPTANCE TEST': 'acceptance' };
  put(home, 'fake/agent.sh', `n=$(ls ${home}/fake/seen | wc -l | tr -d ' ')\nprintf '%s' "$1" > ${home}/fake/seen/$n.prompt\ncase "$1" in\n${Object.entries(cases).filter(([, k]) => scripts[k]).map(([words, k]) => `*"${words}"*) if [ ${k} = code ] || [ ${k} = fix ]; then grep -rl SECRET . ${home}/box > ${home}/fake/seen/$n.leak 2>/dev/null; fi\n${scripts[k]}\n;;`).join('\n')}\n*) echo "no script for this step"; exit 3;;\nesac\n`);
  rmSync(join(home, 'fake/seen'), { recursive: true, force: true }); mkdirSync(join(home, 'fake/seen'), { recursive: true });
  writeFileSync(MACHINE_FILE, `engine: { port: ${port} }
tools: { fake: { run: "/bin/sh ${home}/fake/agent.sh {prompt}" } }
agents: { builder: { tool: fake }, reviewer: { tool: fake }, examiner: { tool: fake } }
flow:${scripts.plan ? '\n  - { step: plan, agent: builder }' : ''}
  - { step: test, agent: builder }
  - { step: code, agent: builder, tries: ${tries}, restarts: ${restarts} }
  - { step: hidden, agent: examiner, tries: 2 }
  - { step: review, agent: reviewer }
limits: { build_lock: "${home}/lock" }
specialist: ${specialist}
decide: ${decide}
projects: { demo: { repo: me/demo, base: main } }
${extra}`);
};
// The plan goes to an agent that may read the web and change nothing, as the one Peer comes with. Needs a script for the plan.
export const withWeb = () => writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replace('agents: {', 'agents: { researcher: { tool: fake, edit: false, web: true },').replace('step: plan, agent: builder', 'step: plan, agent: researcher'));
export const seen = (ending) => readdirSync(join(home, 'fake/seen')).filter((f) => f.endsWith(ending)).sort((a, b) => parseInt(a, 10) - parseInt(b, 10)).map((f) => readFileSync(join(home, 'fake/seen', f), 'utf8'));
export const PROJECT = `zones:
  code:
    paths: ["src/**", "test/**"]
    tests: { run: "node --test {files}", files: ["test/**"] }
    checks:
      - { name: suite, run: "node --test test/*.test.mjs" }
`;
export const origin = (number, project = PROJECT) => {
  useProject('demo');
  rmSync(host.P.root, { recursive: true, force: true });
  const from = join(home, `origin-${number}`);
  mkdirSync(from); sh(from, 'init', '-q', '-b', 'main');
  put(from, 'src/double.mjs', 'export const double = () => 0;\n'); put(from, '.peer/project.yaml', project);
  put(from, 'test/user.test.mjs', "import { test } from 'node:test';\nimport '../src/double.mjs';\ntest('loads', () => {});\n");
  sh(from, 'add', '-A'); sh(from, 'commit', '-qm', 'base');
  mkdirSync(join(host.P.root, 'state'), { recursive: true }); sh(home, 'clone', '-q', from, host.P.clone);
  cloneGit('config', 'user.name', 't'); cloneGit('config', 'user.email', 't@t');
  return from;
};
export const issueOf = (number) => ({ number, title: 'Double', body: 'double(x) is twice x', labels: [], state: 'OPEN' });
// A task whose test is proven, about to be coded.
export const world = (number, project) => {
  origin(number, project); ensureWorkTree();
  const base = git('rev-parse', 'HEAD');
  git('switch', '-q', '-c', `peer/${number}`);
  put(host.P.work, 'test/double.test.mjs', VISIBLE); git('add', '-A'); git('commit', '-qm', 'failing test');
  mkdirSync(join(host.P.work, '.peer-task'), { recursive: true });
  const task = { stage: 'code', branch: `peer/${number}`, base, tests: ['test/double.test.mjs'], red: 'proven', provenAt: git('rev-parse', 'HEAD') };
  writeTask(number, task);
  writeFileSync(join(taskFolder(number), 'plan.md'), 'Change src/double.mjs');
  return task;
};
export const go = (number, task, until = ['review'], { issue = issueOf(number), latest } = {}) => advance(task, issue, task.branch, undefined, until, undefined, latest);
export const examiner = file('test/examiner.test.mjs', HIDDEN) + file('.peer-task/hidden.json', LIST);

before(async () => { await new Promise((done) => engine.listen(0, '127.0.0.1', done)); ({ port } = engine.address()); agents({}); markBoxes(); });
// A notice is written by a program of its own, which may end just after the test. The retries of rmSync ask for the same
// folder again without a look at what came in it since, so all of it is asked for again here.
after(async () => { engine.close(); for (let i = 0; ; i += 1) { try { rmSync(home, { recursive: true, force: true }); return; } catch (e) { if (i === 50) throw e; await new Promise((r) => { setTimeout(r, 100); }); } } });
// Others' work reaches the base branch, on the server and here.
export const deliver = (sha) => {
  sh(host.P.clone, 'push', '-q', 'origin', `${sha}:refs/heads/theirs`);
  sh(sh(host.P.clone, 'remote', 'get-url', 'origin'), 'update-ref', 'refs/heads/main', sha);
  git('update-ref', 'refs/remotes/origin/main', sha);
};
