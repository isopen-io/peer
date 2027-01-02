import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

process.env.PEER_HOME = mkdtempSync(join(tmpdir(), 'peer-'));
const { checkText, getValue, machine, MACHINE_FILE, machineTemplate, policyFor, removeValue, setValue, Stop } = await import('../src/config.mjs');
const { agentCommand, opencodeConfig, resolveAgent } = await import('../src/agents.mjs');
const template = machineTemplate(readFileSync(new URL('../templates/peer.yaml', import.meta.url), 'utf8'));

test('the templates are valid, and the machine one says the real defaults', () => {
  const { agents, ...rest } = checkText('machine', template); const { agents: a2, ...defaults } = checkText('machine', '');
  assert.deepEqual(rest, defaults);
  assert.equal(agents.builder.tool, a2.builder.tool);
  checkText('project', readFileSync(new URL('../templates/project.yaml', import.meta.url), 'utf8'));
});
test('a mistake names its key', () => {
  assert.throws(() => checkText('machine', 'merge: always'), /merge: "always" is not one of draft, auto/);
  assert.throws(() => checkText('machine', 'notify: { remind_after: soon }'), /notify\.remind_after: expected a number/);
  assert.throws(() => checkText('machine', 'mergee: auto'), /mergee: unknown setting/);
  assert.throws(() => checkText('machine', 'agents: { builder: { tool: nope } }'), /agents\.builder\.tool: "nope"/);
  assert.throws(() => checkText('machine', 'agents: { builder: { mcp: { docs: {} } } }'), /mcp\.docs: give either/);
  assert.throws(() => checkText('machine', 'projects: { shop: { repo: shop } }'), /expected owner\/name/);
  assert.throws(() => checkText('machine', 'a: [b'), Stop);
  assert.throws(() => checkText('project', 'zones: { api: { paths: [x], affects: [web] } }'), /"web" is not a zone/);
});
test('a screen to compare has a name that can be a file, once, and a tolerance in percent', () => {
  const at = (visual) => () => checkText('project', `acceptance: { servers: { a: { url: "http://a" } }, server: a, targets: { web: { driver: browser, start: x, when: [x], visual: ${visual} } } }`);
  assert.equal(at('[{ name: home, tolerance: 1, steps: [{ open: / }] }]')().acceptance.targets.web.visual.length, 1);
  assert.throws(at('[{ name: ../home }]'), /visual\[0\]\.name: use lower-case/);
  assert.throws(at('[{ name: home }, { name: home }]'), /visual\[1\]\.name: "home" appears twice/);
  assert.throws(at('[{ name: home, tolerance: 101 }]'), /a percentage/);
  assert.throws(at('[{ steps: [] }]'), /name: missing/);
});
test('a repository cannot grant itself the right to merge, to run outside the sandbox, or to choose the tools', () => {
  for (const key of ['merge: auto', 'native: auto', 'agents: {}', 'tools: { mine: { run: x } }', 'flow: []', 'hooks: {}', 'mcp: {}', 'grants: {}']) assert.throws(() => checkText('project', key), /unknown setting/, key);
});
test('hooks are commands of the machine, narrowed by step, kind or agent, with known placeholders only', () => {
  const ok = checkText('machine', 'hooks:\n  before:\n    - run: "echo {issue} {branch} {step} {kind} {agent}"\n      step: code\n      minutes: 5\n  after:\n    - run: "make lint"\n      kind: review');
  assert.deepEqual(ok.hooks.before[0].step, 'code');
  assert.equal(ok.hooks.after[0].kind, 'review');
  assert.deepEqual(checkText('machine', '').hooks, { before: [], after: [] });
  assert.throws(() => checkText('machine', 'hooks: { before: [{ run: x, kind: lint }] }'), /hooks\.before\[0\]\.kind: "lint"/);
  assert.throws(() => checkText('machine', 'hooks: { before: [{ run: x, agent: nobody }] }'), /hooks\.before\[0\]\.agent: "nobody"/);
  assert.throws(() => checkText('machine', 'hooks: { before: [{ run: "echo {file}" }] }'), /hooks\.before\[0\]\.run: unknown placeholder \{file\}/);
  assert.throws(() => checkText('machine', 'hooks: { before: [{ step: code }] }'), /hooks\.before\[0\]\.run: missing/);
  assert.throws(() => checkText('machine', 'hooks: { before: [{ run: x, step: "Code" }] }'), /hooks\.before\[0\]\.step/);
});
test('no test can be aimed at a read-only server', () =>
  assert.throws(() => checkText('project', 'acceptance: { server: p, servers: { p: { url: x, read_only: true } } }'), /read-only/));

test('a change is seen at once, keeps the comments, and an invalid one is never written', () => {
  writeFileSync(MACHINE_FILE, `${template.replace('projects: {}', 'projects: { shop: { repo: me/shop, base: dev }, site: { repo: me/site } }')}`);
  assert.equal(machine().merge, 'draft');
  setValue('merge', 'auto'); setValue('projects.shop.merge', 'draft'); setValue('projects.shop.agents.reviewer.tool', 'codex');
  assert.equal(machine().merge, 'auto');
  assert.equal(policyFor('shop').merge, 'draft'); assert.equal(policyFor('site').merge, 'auto');
  assert.equal(policyFor('shop').agents.reviewer.tool, 'codex'); assert.equal(policyFor('site').agents.reviewer.tool, 'opencode');
  assert.equal(policyFor('shop').base, 'dev'); assert.equal(policyFor('site').base, 'main');
  assert.match(readFileSync(MACHINE_FILE, 'utf8'), /# In what order/);
  assert.throws(() => setValue('merge', 'yes'), Stop);
  assert.equal(getValue('merge'), 'auto');
  removeValue('merge');
  assert.equal(getValue('merge'), 'draft');
});
test('a file broken by hand stops the work instead of falling back to defaults', () => {
  const good = readFileSync(MACHINE_FILE, 'utf8');
  writeFileSync(MACHINE_FILE, 'merge: [');
  assert.throws(() => machine(), Stop);
  writeFileSync(MACHINE_FILE, good);
});

const settings = checkText('machine', 'agents: { builder: { web: true, deny_commands: ["rm *"], mcp: { docs: { command: [npx, docs] }, web: { url: "http://x" } } }, own: { tool: aider, model: other, url: "http://lan:1/" } }\ntools: { aider: { run: "aider --model {model} --base {url} --message {prompt}" } }');
const call = { prompt: "it's", title: 't', box: '/box' };
test('a person has rights that somebody wrote: none is guessed', () => assert.throws(() => checkText('machine', 'remote: { people: { ana: {} } }'), /people\.ana\.may: say what ana may do, \[talk\]/));
test('rights and MCP servers reach every built-in tool', () => {
  const b = resolveAgent('builder', settings); const r = resolveAgent('reviewer', settings);
  const base = JSON.parse(readFileSync(new URL('../templates/opencode.json', import.meta.url), 'utf8'));
  const denies = (a) => opencodeConfig(base, a).policies.filter((p) => p.effect === 'deny').map((p) => p.resource);
  assert.ok(denies(b).includes('shell:rm *')); assert.ok(!denies(b).includes('webfetch:*')); assert.ok(denies(r).includes('webfetch:*'));
  assert.deepEqual(opencodeConfig(base, b).mcp.servers.docs, { type: 'local', command: ['npx', 'docs'] });
  const claude = agentCommand({ ...r, tool: 'claude' }, {}, call).cmd;
  assert.ok(claude.includes('Edit') && claude.includes('WebFetch')); assert.ok(!claude.includes('--mcp-config'));
  const codex = agentCommand({ ...b, tool: 'codex' }, {}, call).cmd;
  assert.ok(codex.includes('mcp_servers.docs={"command"="npx","args"=["docs"]}')); assert.ok(codex.includes('web_search="live"'));
});
test('a tool of your own is described by its command, and an agent may use another model server', () => {
  const { cmd } = agentCommand(resolveAgent('own', settings), settings.tools, call);
  assert.equal(cmd[2], "aider --model 'other' --base 'http://lan:1' --message 'it'\\''s'");
});
test('the web is given by name: the agents that write code and checks do not have it', async () => {
  const { policyFor } = await import('../src/config.mjs');
  const web = (text) => { writeFileSync(MACHINE_FILE, `${text}\nprojects: { p: { repo: a/b } }\n`); const { agents, flow } = policyFor('p'); return [flow[0].agent, ...['researcher', 'builder', 'examiner', 'reviewer'].map((n) => Boolean(agents[n].web))]; };
  assert.deepEqual(web(''), ['researcher', true, false, false, false]);
  assert.deepEqual(web('agents: { builder: { web: true } }'), ['researcher', true, true, false, false]);
  assert.deepEqual(web('agents: { researcher: { web: false } }'), ['researcher', false, false, false, false]);
});
test('the examiner works as the builder does, until it is given a tool or a model', async () => {
  const { writeFileSync } = await import('node:fs'); const { MACHINE_FILE, policyFor } = await import('../src/config.mjs');
  const examiner = (text) => { writeFileSync(MACHINE_FILE, `${text}\nprojects: { p: { repo: a/b } }\n`); const { tool, model, url, edit } = policyFor('p').agents.examiner; return { tool, model, url, edit }; };
  assert.deepEqual(examiner('agents: { builder: { tool: codex, model: org/x, url: "http://far" } }'), { tool: 'codex', model: 'org/x', url: 'http://far', edit: true });
  assert.deepEqual(examiner('agents: { builder: { tool: codex, model: org/x, url: "http://far" }, examiner: { model: qwen4-35b } }'), { tool: 'codex', model: 'qwen4-35b', url: undefined, edit: true });
  assert.deepEqual(examiner('agents: { examiner: { tool: claude } }'), { tool: 'claude', model: undefined, url: undefined, edit: true });
});
test('who chooses what comes after each step is a setting of the machine and of a project, and what it costs one of the machine', async () => {
  const { checkText, policyFor } = await import('../src/config.mjs'); const { MOST_ACTS } = await import('../src/mind/ledger.mjs'); const { LIMITS } = await import('../src/mind/mind.mjs'); const wrong = (text) => { try { checkText('machine', text); return ''; } catch (e) { return e.message; } };
  const read = (text) => { writeFileSync(MACHINE_FILE, `${text}\n`); const { decide, mind } = policyFor('p'); return { decide, mind }; };
  assert.deepEqual(read('projects: { p: { repo: a/b } }'), { decide: 'model', mind: { acts: MOST_ACTS, looks: LIMITS.looks } }, 'the limits are the ones that were measured');
  assert.equal(read('projects: { p: { repo: a/b, decide: flow } }').decide, 'flow'); assert.deepEqual(read('mind: { acts: { low: 5 }, looks: 0 }\nprojects: { p: { repo: a/b } }').mind, { acts: { ...MOST_ACTS, low: 5 }, looks: 0 });
  assert.match(wrong('decide: me'), /decide: "me" is not one of model, flow/); assert.match(wrong('mind: { acts: { low: 0 } }'), /mind\.acts\.low: expected a whole number from 1/); assert.match(wrong('mind: { looks: 1.5 }'), /mind\.looks/); assert.match(wrong('mind: { acts: { max: 9 } }'), /mind\.acts\.max/); assert.match(wrong('projects: { p: { repo: a/b, mind: { looks: 3 } } }'), /mind/);
});
