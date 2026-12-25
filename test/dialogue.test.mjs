// The dialogue, in the real sandbox, with a model whose answers are written here.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';

const skip = process.platform !== 'darwin' || spawnSync('nono', ['--version']).status !== 0;
const home = realpathSync(mkdtempSync(join(homedir(), '.peer-test-')));
process.env.PEER_HOME = home;
const host = await import('../src/host.mjs');
const { MACHINE_FILE } = await import('../src/config.mjs');
const { converse, problemsOf } = await import('../src/dialogue.mjs');
const { opencodeConfig, resolveAgent } = await import('../src/agents.mjs');
const { answerTo, decidedIn, formatOf, imagesIn, plainPicture, readQuestions, reasonFor } = await import('../src/rules.mjs');

const put = (f, text) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text); };
const engine = createServer((_, r) => { r.setHeader('content-type', 'application/json'); r.end('{"choices":[]}'); });
const ISSUE = '# The list says it is empty\\n\\n## Context\\nToday nothing is shown.\\n\\n## Done when\\n- [ ] a sentence is shown\\n';
// It asks once, then writes the issue; it keeps what it was given, for the test to read.
const AGENT = `mkdir -p .peer-task; ls .peer-task > "$2/given"
case "$1" in
*"Answer: a sentence"*|*"Decided by default"*": a sentence"*|*"ask nothing more"*|*"asks for this change"*) printf '${ISSUE}' > .peer-task/issue.md; case "$1" in *"asks for this change: shorter"*) printf -- '- [ ] shorter\\n' >> .peer-task/issue.md;; esac;;
*) echo '[{"question":"What should an empty list show?","options":["a sentence","a picture"],"recommended":1}]' > .peer-task/questions.json;;
esac\n`;
before(async () => {
  await new Promise((done) => engine.listen(0, '127.0.0.1', done));
  put(join(home, 'fake/agent.sh'), AGENT);
  writeFileSync(MACHINE_FILE, `engine: { port: ${engine.address().port} }
tools: { fake: { run: "/bin/sh ${home}/fake/agent.sh {prompt} {box}", read: ["${home}/fake"] } }
agents: { builder: { tool: fake }, reviewer: { tool: fake } }
projects: { demo: { repo: me/demo } }\n`);
  host.useProject('demo');
  const origin = join(home, 'origin'); const git = (cwd, ...a) => assert.equal(spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd }).status, 0);
  put(join(origin, '.peer/project.yaml'), 'zones: { code: { paths: ["**"] } }\n');
  git(origin, 'init', '-q', '-b', 'main'); git(origin, 'add', '-A'); git(origin, 'commit', '-qm', 'base');
  mkdirSync(dirname(host.P.clone), { recursive: true }); git(home, 'clone', '-q', origin, host.P.clone);
  host.aside(); host.ensureWorkTree();
});
after(() => { engine.close(); spawnSync('rm', ['-rf', home]); });

const request = (pictures = []) => ({ number: 0, title: 'request', body: 'empty list is ugly', pictures });
const person = (...answers) => { const asked = []; return { asked, read: async (q) => { asked.push(q); return answers.shift() ?? ''; } }; };

test('a vague wish becomes an issue after one question, and a change is taken into account', { skip }, async () => {
  const talk = person('1', 'shorter', '');
  const text = await converse(request(), { agent: 'builder' }, { talk });
  assert.deepEqual(problemsOf(text), []);
  assert.match(text, /- \[ \] shorter/);
  assert.equal(talk.asked.length, 3);
});
test('with nobody there, the recommendation is taken or the question stays open', { skip }, async () => {
  assert.match(await converse(request(), { agent: 'builder' }, { decide: true }), /^# The list/);
  assert.match(await converse(request(), { agent: 'builder' }, {}), /^# The list/);
});
test('a picture is handed to the agent, in a place of its own, beside the task', { skip }, async () => {
  const f = join(home, 'p.png'); writeFileSync(f, plainPicture([1, 2, 3]));
  await converse(request([f]), { agent: 'builder' }, { decide: true });
  assert.match(readFileSync(join(host.AGENT_BOX, 'given'), 'utf8'), /picture-1\.png/);
  assert.match(host.P.work, /\/ask$/); assert.match(host.AGENT_BOX, /ask-agent$/);
  assert.ok(!existsSync(join(home, 'now.json')), 'the status of the task under way is left alone');
});
test('only pictures hosted by GitHub are fetched', () => assert.deepEqual(
  imagesIn('![a](https://github.com/user-attachments/assets/ab-12) <img src="https://user-images.githubusercontent.com/1/x.png"> ![b](http://169.254.169.254/x.png) ![c](https://github.com.evil.io/user-attachments/assets/z) https://github.com/user-attachments/assets/ab-12'),
  ['https://github.com/user-attachments/assets/ab-12', 'https://user-images.githubusercontent.com/1/x.png']));
test('questions and answers', () => {
  assert.equal(readQuestions('nonsense'), null); assert.equal(readQuestions('[]'), null); assert.equal(readQuestions('[{"options":["a"]}]'), null);
  const [q] = readQuestions('[{"question":"q","options":["a","b"],"recommended":2}]');
  assert.deepEqual([answerTo(q, ''), answerTo(q, '1'), answerTo(q, '7'), answerTo(q, ' neither ')], ['b', 'a', '7', 'neither']);
  assert.equal(answerTo(readQuestions('[{"question":"q"}]')[0], ''), '');
});
test('each corrected test keeps its own explanation', () => {
  const why = '# Corrected\nIntro.\n## 1. `web/grid.test.tsx`\nthe catalogue\n## 2. `web/sheet.test.tsx`\nthe three columns\n';
  assert.match(reasonFor('web/sheet.test.tsx', why), /^## 2[\s\S]*three columns$/);
  assert.doesNotMatch(reasonFor('web/sheet.test.tsx', why), /catalogue/);
  assert.equal(reasonFor('other.test.ts', why), why.trim());
});
test('a choice made in your place is found in the plan', () => {
  assert.equal(decidedIn('## 1. Change\nx\n## Decided by default\n- blue, not red\n## Risks\nnone'), '- blue, not red');
  assert.equal(decidedIn('## Decided by default\nNone.'), ''); assert.equal(decidedIn('nothing'), '');
});
test('what a model sees and where it searches follow its settings', () => {
  const see = (engine, agent = {}, models = {}) => resolveAgent('a', { agents: { a: agent }, engine: { model: 'm', port: 1, context: 1, ...engine }, models }).vision;
  assert.equal(see({ serve: 'splash serve' }), true); assert.equal(see({ serve: 'splash --language-only' }), false);
  assert.equal(see({ serve: 'x', vision: false }), false); assert.equal(see({ serve: 'x' }, { model: 'z', url: 'http://lan' }), false);
  assert.equal(see({ serve: 'x' }, { model: 'far' }, { far: { model: 'f', url: 'http://lan', vision: true } }), true);
  const template = JSON.parse(readFileSync(new URL('../templates/opencode.json', import.meta.url), 'utf8'));
  const config = (a) => opencodeConfig(template, { url: 'u', model: 'm', context: 1, mcp: {}, ...a });
  assert.deepEqual(config({ web: true, vision: true }).websearch, { provider: 'exa' }); assert.equal(config({ web: false }).websearch, false);
  assert.deepEqual(config({ vision: true }).providers.local.models.model.capabilities.input, ['text', 'image']);
  assert.equal(formatOf(plainPicture([0, 0, 0])), 'png');
});
