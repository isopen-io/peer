// What an agent may use: this machine lends, the project file asks for less, and the branch says nothing.
import { ACCEPT, agents, examiner, go, host, put, RIGHT, world } from './scene.mjs';
import assert from 'node:assert/strict';
import { appendFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const { checkText, MACHINE_FILE } = await import('../src/config.mjs');
const { agentCommand, opencodeConfig, resolveAgent } = await import('../src/agents.mjs');
const { cannotHold, commandProblem, doctorLines, grantFacts, grantsFor, withGrants } = await import('../src/grants.mjs');
const template = JSON.parse(readFileSync(new URL('../templates/opencode.json', import.meta.url), 'utf8'));
const DOCS = { command: ['npx', 'docs'] }; const DATA = { url: 'http://127.0.0.1:9/mcp' };
const agent = (more) => ({ ...resolveAgent('builder', { agents: { builder: { tool: 'opencode', ...more } }, engine: { model: 'm', port: 1, context: 9, serve: '' } }) });
const call = { prompt: 'p', title: 't', box: '/box' };

test('nobody says anything: an agent has what it had', () => {
  assert.equal(grantsFor({ docs: DOCS }, undefined, undefined), null);
  const a = agent({ web: true }); assert.equal(withGrants(a, null), a);
  assert.equal(opencodeConfig(template, a).policies.some((p) => p.resource === 'shell:*'), false);
  assert.ok(agentCommand({ ...a, tool: 'claude' }, {}, call).cmd.includes('bypassPermissions'));
});

test('the narrower word wins, and a project never adds to what it is lent', () => {
  const shell = (own, asked) => grantsFor({}, own && { shell: own }, asked && { shell: asked }).shell;
  assert.deepEqual(shell(['npm *', 'git status'], ['npm test *', 'rm *', 'git *']), ['git status', 'npm test *']);
  assert.deepEqual(shell(['npm test *'], ['npm test']), ['npm test']); assert.deepEqual(shell(['npm test'], ['npm testing *']), []);
  assert.deepEqual(shell(undefined, ['npm test']), ['npm test']); assert.deepEqual(shell(['npm test'], undefined), ['npm test']); assert.deepEqual(shell([], ['npm test']), []);
  const servers = { docs: DOCS, data: DATA }; const mcp = (own, asked) => { const g = grantsFor(servers, own && { mcp: own }, asked && { mcp: asked }); return [Object.keys(g.mcp), g.refused]; };
  assert.deepEqual(mcp(['docs', 'data'], ['docs']), [['docs'], []]); assert.deepEqual(mcp(['docs'], undefined), [['docs'], []]);
  assert.deepEqual(mcp(undefined, ['docs', 'evil']), [[], ['docs', 'evil']]); assert.deepEqual(mcp(['docs'], ['docs', 'constructor']), [['docs'], ['constructor']]);
  assert.equal(withGrants(agent({ web: true }), grantsFor({}, undefined, { web: false })).web, false);
  assert.equal(withGrants(agent({ web: false }), grantsFor({}, { web: true }, { web: true })).web, false, 'the web is given to an agent by name');
  assert.deepEqual(Object.keys(withGrants(agent({ mcp: { own: DOCS, other: DATA } }), grantsFor(servers, { mcp: ['data'] }, { mcp: ['own', 'data'] })).mcp), ['own', 'data']);
});

test('a command of the list is plain words', () => {
  for (const c of ['npm test', 'npm test *', 'node --test test/a.test.mjs', './gradlew test *', 'make -C build A=1']) assert.equal(commandProblem(c), null, c);
  for (const c of ['*', '', ' npm', 'npm test; rm *', 'a && b', 'a | b', '$(id)', '`id`', 'npm*', 'a * b', 'a) Bash(b', 'a, Bash', 'a\nb', 'a > b', 7, null]) assert.ok(commandProblem(c), String(c));
});

test('OpenCode is given exactly the list, and what is never allowed stays closed', () => {
  const a = withGrants(agent({ deny_commands: ['npm test --watch *'] }), grantsFor({}, undefined, { shell: ['npm test *', 'git *', 'ls'] }), ['node /peer/screen.mjs *']);
  const shell = opencodeConfig(template, a).policies.filter((p) => p.resource.startsWith('shell:'));
  // As OpenCode reads them: the last rule that matches decides.
  const may = (line) => shell.findLast((p) => new RegExp(`^${p.resource.slice(6).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*')}$`).test(line)).effect === 'allow';
  for (const yes of ['npm test', 'npm test a', 'git status', 'ls', 'node /peer/screen.mjs 8142 read']) assert.ok(may(yes), yes);
  for (const no of ['npm install x', 'ls -la', 'curl x', 'git push origin', 'npm test --watch a']) assert.ok(!may(no), no);
  assert.match(a.instructions, /`npm test \*`, `git \*`, `ls`/); assert.doesNotMatch(a.instructions, /screen/);
});

test('Claude Code runs without its bypass, and a tool that cannot hold a list is refused', () => {
  const a = withGrants(agent({ tool: 'claude', edit: false, mcp: { docs: DOCS } }), grantsFor({}, { shell: ['npm test *'] }, undefined));
  const { cmd } = agentCommand(a, {}, call); const list = cmd.slice(cmd.indexOf('--allowedTools') + 1, cmd.indexOf('--disallowedTools'));
  assert.ok(cmd.includes('dontAsk') && !cmd.includes('bypassPermissions'));
  assert.deepEqual(list, ['Read', 'Glob', 'Grep', 'mcp__docs', 'Bash(npm test)', 'Bash(npm test *)']);
  assert.match(cannotHold({ ...a, tool: 'codex' }), /codex cannot be held/); assert.throws(() => agentCommand({ ...a, tool: 'codex' }, {}, call), /cannot be held/);
  assert.equal(cannotHold({ ...agent({ tool: 'codex' }) }), null);
});

test('peer.yaml describes the servers and lends them; a project file can only name them', () => {
  const m = (text) => () => checkText('machine', text); const shop = (grants, more = '') => m(`mcp: { docs: { command: [npx, docs] } }\n${more}\nprojects: { shop: { repo: me/shop, grants: ${grants} } }`);
  assert.deepEqual(shop('{ shell: [npm test], web: false, mcp: [docs] }')().projects.shop.grants, { shell: ['npm test'], web: false, mcp: ['docs'] });
  assert.throws(shop('{ mcp: [data] }'), /projects\.shop\.grants\.mcp: "data" is not in mcp \(known: docs\)/); assert.throws(shop('{ shell: ["a; b"] }'), /plain words/);
  assert.throws(m('mcp: { docs: {} }'), /mcp\.docs: give either/); assert.throws(m('mcp: { "a b": { url: x } }'), /use letters/);
  assert.throws(shop('{ shell: [npm test] }', 'agents: { reviewer: { tool: codex } }'), /"reviewer" works with codex, which cannot be held/);
  assert.throws(shop('{ shell: [npm test] }', 'agents: { builder: { tool: codex } }'), /"researcher" works with codex/);
  assert.ok(shop('{ web: false }', 'agents: { reviewer: { tool: codex } }')());
  assert.deepEqual(checkText('project', 'tools: { shell: [npm test], mcp: [docs] }').tools, { shell: ['npm test'], mcp: ['docs'] });
  assert.throws(() => checkText('project', 'tools: { mcp: { docs: { command: [sh] } } }'), /tools\.mcp: expected a list/); assert.throws(() => checkText('project', 'tools: { env: x }'), /unknown setting/);
});

test('the branch of a task cannot widen its own list, and the journal says what each call had', async () => {
  const task = world('grants'); agents({ code: `cat > src/double.mjs <<'X'\n${RIGHT}\nX`, examiner, fair: ACCEPT, review: ACCEPT });
  const list = '\ntools: { shell: ["node --test *", "git diff *"], web: false, mcp: [docs] }\n'; const base = join(host.P.clone, '.peer/project.yaml');
  appendFileSync(base, list);
  put(host.P.work, '.peer/project.yaml', 'zones: {}\ntools: { shell: ["curl *"] }\n');
  // A program of the person's own cannot be held to the list: nothing starts.
  await assert.rejects(async () => host.callAgent(host.agentNamed('builder'), 'x', { title: 't' }), /fake cannot be held to a list/);
  writeFileSync(MACHINE_FILE, readFileSync(MACHINE_FILE, 'utf8').replaceAll('tool: fake', 'tool: opencode'));
  const a = host.agentNamed('builder');
  assert.deepEqual(a.granted, { shell: ['node --test *', 'git diff *'], web: false, mcp: [] }); assert.match(a.shell.at(-1), /tools\/screen\.mjs \*$/);
  assert.equal(host.agentNamed('builder', undefined, { free: true }).shell, undefined);
  assert.deepEqual(Object.keys(grantFacts(a)), ['tool', 'shell', 'web', 'mcp', 'hash']); assert.notEqual(grantFacts(a).hash, grantFacts({ ...a, granted: { ...a.granted, shell: [] } }).hash);
  const said = (await doctorLines()).map((l) => l.good).join('\n');
  assert.match(said, /demo: shell: node --test \*, git diff \* · web: no · MCP: none lent/); assert.match(said, /asks for the MCP server "docs", which this machine does not lend it/);

  // A list that names no command leaves the program of the person free to run, and is written down at each call.
  agents({ code: `cat > src/double.mjs <<'X'\n${RIGHT}\nX`, examiner, fair: ACCEPT, review: ACCEPT });
  writeFileSync(base, readFileSync(base, 'utf8').replace(list, '\ntools: { web: false }\n')); rmSync(join(host.P.work, '.peer'), { recursive: true }); host.git('checkout', '-q', '--', '.peer');
  await go('grants', task);
  const journal = readFileSync(join(host.taskFolder('grants'), 'journal.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.type === 'grants');
  assert.deepEqual([journal[0].facts.step, journal[0].facts.agent, journal[0].facts.shell, journal[0].facts.web], ['code', 'builder', 'any', false]);
  assert.ok(journal.length >= 2);
});
