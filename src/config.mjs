// THE CONFIGURATION: YAML, checked, read again at every step.
//
//   ~/.peer/peer.yaml        this machine: the model, the tools, the agents, the flow, what Peer may do alone, the projects
//   .peer/project.yaml       in each repository: how to prepare, check and try that project
//
// The two never mix: a repository cannot grant itself the right to merge or to run code outside the sandbox.
// A file that cannot be read stops the work. It never silently becomes a default.

import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { parse, parseDocument } from 'yaml';
import { BUILT_IN } from './agents.mjs';
import { flowProblems, toRegExp } from './rules.mjs';

export const HOME = process.env.PEER_HOME ?? join(homedir(), '.peer');
export const MACHINE_FILE = join(HOME, 'peer.yaml');

export class Stop extends Error {}
export const stop = (reason) => { throw new Stop(reason); };
// Only the native gate asks for an approval: it is a fact kept with the task, never read back from a text.
export class NeedsApproval extends Stop { constructor(reason, native) { super(reason); this.native = native; } }
// A failure of this machine (network, disk, simulator, model), not of the task: the loop tries again.
export class HostFailure extends Stop {}
// A setting that cannot be read is nobody's failure: Peer waits for it, and no task pays for it.
export class BadSettings extends HostFailure {}
const unreadable = (reason) => { throw new BadSettings(reason); };
export const hostFailure = (reason) => { throw new HostFailure(reason); };

// --- the shape of each file -------------------------------------------------------------------------
const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const type = (name) => (v, at) => (typeof v === name ? [] : [`${at}: expected a ${name}`]);
const text = type('string'); const number = (v, at) => (Number.isFinite(v) && v >= 0 ? [] : [`${at}: expected a number`]); const flag = type('boolean');
const one = (...values) => (v, at) => (values.includes(v) ? [] : [`${at}: "${v}" is not one of ${values.join(', ')}`]);
const list = (item) => (v, at) => (Array.isArray(v) ? v.flatMap((x, i) => item(x, `${at}[${i}]`)) : [`${at}: expected a list`]);
const mapOf = (item) => (v, at) => (isMap(v) ? Object.entries(v).flatMap(([k, x]) => item(x, `${at}.${k}`)) : [`${at}: expected a map`]);
const shape = (spec, required = []) => (v, at) => {
  if (!isMap(v)) return [`${at || 'file'}: expected a map`];
  const path = (k) => (at ? `${at}.${k}` : k);
  return [
    ...required.filter((k) => v[k] === undefined).map((k) => `${path(k)}: missing`),
    ...Object.entries(v).flatMap(([k, x]) => (Object.hasOwn(spec, k) ? spec[k](x, path(k)) : [`${path(k)}: unknown setting (known: ${Object.keys(spec).join(', ')})`])),
  ];
};
const pattern = (v, at) => { if (typeof v !== 'string') return [`${at}: expected a pattern`]; try { toRegExp(v); return []; } catch (e) { return [`${at}: ${e.message}`]; } };
const patterns = list(pattern);
const words = list(text);

const server = shape({ command: words, env: mapOf(text), url: text, headers: mapOf(text) });
const agents = mapOf(shape({ tool: text, model: text, url: text, context: number, edit: flag, web: flag, deny_commands: words, mcp: mapOf(server), instructions: text, env: mapOf(text) }));
const flow = list(shape({ step: text, kind: text, agent: text, prompt: text, when: patterns, tries: number, minutes: number }, ['step']));
const POLICY = { agents, flow, pick: one('auto', 'label'), merge: one('draft', 'auto'), native: one('ask', 'auto') };
const machineShape = shape({
  ...POLICY,
  tools: mapOf(shape({ run: text, env: mapOf(text), read: words }, ['run'])),
  engine: shape({ model: text, port: number, context: number, memory: text, serve: text }),
  limits: shape({
    open_prs: number, free_disk_gb: number, battery_percent: number,
    agent_minutes: number, agent_silence_minutes: number, check_minutes: number, build_lock: text,
  }),
  projects: mapOf(shape({ ...POLICY, repo: text, base: text, enabled: flag }, ['repo'])),
});
const command = { name: text, run: text, cwd: text, files: patterns, accept: list(number), host: flag, slow: flag };
const step = shape({ if: words, wait: words, gone: words, for: number, because: text, tap: text, type: text, password: flag, secure_field: flag, key: text, open: text, xy: list(number), pause: number, done: flag });
const projectShape = shape({
  instructions: text, language: text, max_file_lines: number, test_files: patterns, protected: patterns,
  issues: shape({ require_milestone: flag, required_sections: list(words), waiting_labels: words, priority_label: text }),
  selection: shape({ skip_titles: patterns, skip_labels: patterns, native_titles: patterns, native_labels: patterns }),
  sensitive: list(shape({ reason: text, match: patterns }, ['reason', 'match'])),
  prepare: shape({ run: text, when: patterns }, ['run']),
  claim: shape({ check: text, started: text }),
  zones: mapOf(shape({ paths: patterns, affects: words, human_only: text, tests: shape(command, ['run']), checks: list(shape(command, ['name', 'run'])) }, ['paths'])),
  checks: list(shape(command, ['name', 'run'])),
  regenerate: list(shape({ name: text, when: patterns, run: text }, ['when', 'run'])),
  host_env: mapOf(text),
  ci: shape({ workflow: text }),
  acceptance: shape({
    servers: mapOf(shape({ url: text, health: text, read_only: flag }, ['url'])), server: text,
    account: shape({ username: text, keychain: text, register: shape({ url: text, body: mapOf(text) }, ['url', 'body']) }, ['username', 'keychain']),
    targets: mapOf(shape({
      driver: one('browser', 'simulator'), platform: text, when: patterns, start: text, env: mapOf(text), build: text, bundle_id: text,
      simulators: mapOf(text), before: text, locale: text, viewport: list(number), ready: words, signed_in: words, sign_in: list(step),
    }, ['driver', 'when', 'start'])),
    unsupported: list(shape({ platform: text, when: patterns }, ['platform', 'when'])),
  }),
});

// --- defaults ---------------------------------------------------------------------------------------
export const MACHINE_DEFAULTS = {
  pick: 'label', merge: 'draft', native: 'ask',
  tools: {},
  agents: {
    builder: { tool: 'opencode', edit: true },
    reviewer: { tool: 'opencode', edit: false },
  },
  flow: [
    { step: 'plan', agent: 'builder' }, { step: 'test', agent: 'builder', tries: 4 }, { step: 'code', agent: 'builder', tries: 4 },
    { step: 'review', agent: 'reviewer', tries: 3 }, { step: 'acceptance', agent: 'reviewer', tries: 3 },
  ],
  engine: {
    model: 'unsloth/Muse-Glimmer-1.5-30B-GGUF:UD-IQ4_XS', port: 8010, context: 131072, memory: '28G',
    serve: 'splash serve --model {model} --port {port} --max-context {context} --max-concurrent-requests 1 --max-memory {memory} --language-only --persistent-cache --no-webui',
  },
  limits: {
    open_prs: 8, free_disk_gb: 40, battery_percent: 40,
    agent_minutes: 90, agent_silence_minutes: 25, check_minutes: 150, build_lock: '/tmp/peer-build.lock',
  },
  projects: {},
};
export const PROJECT_DEFAULTS = {
  language: 'English', max_file_lines: 1200, test_files: [], protected: [], sensitive: [],
  issues: {
    require_milestone: false, required_sections: [['Context'], ['Done when', 'Acceptance criteria']],
    waiting_labels: ['wontfix', 'duplicate', 'invalid', 'on-hold', 'needs-decision'], priority_label: 'peer',
  },
  selection: {
    skip_titles: ['/production|deploy|migration|purge|docker|\\bCI\\b|workflow/i'], skip_labels: ['/security|\\bci\\b/i'],
    native_titles: ['/\\b(iOS|iPhone|iPad|Android|Kotlin|Swift\\w*|Xcode|simulator)\\b/i'], native_labels: ['/^(ios|android)$/i'],
  },
  zones: {}, checks: [], regenerate: [], host_env: {}, ci: { workflow: 'ci.yml' },
};

const merge = (base, over) => (isMap(base) && isMap(over)
  ? Object.fromEntries([...new Set([...Object.keys(base), ...Object.keys(over)])].map((k) => [k, over[k] === undefined ? base[k] : merge(base[k], over[k])]))
  : over);

const load = (file, check, defaults, source = readFileSync(file, 'utf8')) => {
  let raw;
  try { raw = parse(source) ?? {}; } catch (e) { return unreadable(`${file} is not valid YAML: ${e.message.split('\n')[0]}`); }
  const problems = check(raw, '');
  if (problems.length > 0) unreadable(`${file} has ${problems.length} problem(s):\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  return merge(defaults, raw);
};

const checkMachine = (raw, at) => {
  const names = isMap(raw?.projects) ? Object.keys(raw.projects) : [];
  const tools = [...BUILT_IN, ...Object.keys(isMap(raw?.tools) ? raw.tools : {})];
  const team = (own, where) => {
    const all = { ...MACHINE_DEFAULTS.agents, ...(isMap(raw?.agents) ? raw.agents : {}), ...(isMap(own?.agents) ? own.agents : {}) };
    const steps = own?.flow ?? raw?.flow ?? MACHINE_DEFAULTS.flow;
    return [
      ...Object.entries(all).filter(([, a]) => a?.tool !== undefined && !tools.includes(a.tool)).map(([n, a]) => `${where}agents.${n}.tool: "${a.tool}" is not one of ${tools.join(', ')}`),
      ...Object.entries(all).flatMap(([n, a]) => Object.entries(isMap(a?.mcp) ? a.mcp : {}).filter(([, s]) => Boolean(s?.url) === Boolean(s?.command?.length)).map(([s]) => `${where}agents.${n}.mcp.${s}: give either "command" or "url"`)),
      ...(Array.isArray(steps) ? flowProblems(steps, Object.keys(all)).map((p) => `${where}flow: ${p}`) : []),
    ];
  };
  return [
    ...machineShape(raw, at), ...team(raw, ''), ...names.flatMap((n) => (raw.projects[n]?.flow || raw.projects[n]?.agents ? team(raw.projects[n], `projects.${n}.`) : [])),
    ...names.filter((n) => !/^[a-z0-9][a-z0-9-]*$/.test(n)).map((n) => `projects.${n}: use lower-case letters, digits and dashes`),
    ...names.filter((n) => !/^[\w.-]+\/[\w.-]+$/.test(raw.projects[n]?.repo ?? '')).map((n) => `projects.${n}.repo: expected owner/name`),
    ...names.filter((n) => raw.projects[n]?.base !== undefined && !/^[\w][\w./-]*$/.test(raw.projects[n].base)).map((n) => `projects.${n}.base: not a branch name`),
  ];
};
const checkProject = (raw, at) => {
  const zones = isMap(raw?.zones) ? raw.zones : {};
  const servers = raw?.acceptance?.servers ?? {}; const server = raw?.acceptance?.server;
  return [
    ...projectShape(raw, at),
    ...Object.entries(zones).flatMap(([z, v]) => (Array.isArray(v?.affects) ? v.affects : []).filter((a) => !Object.hasOwn(zones, a)).map((a) => `zones.${z}.affects: "${a}" is not a zone`)),
    ...(raw?.acceptance?.targets && !Object.hasOwn(servers, server ?? '') ? ['acceptance.server: name one of acceptance.servers'] : []),
    ...(servers[server]?.read_only ? ['acceptance.server: a read-only server cannot receive tests'] : []),
  ];
};

export const machine = () => (existsSync(MACHINE_FILE) ? load(MACHINE_FILE, checkMachine, MACHINE_DEFAULTS) : MACHINE_DEFAULTS);
export const readProjectFile = (file) => load(file, checkProject, PROJECT_DEFAULTS);
export const checkText = (kind, source) => load(kind, kind === 'project' ? checkProject : checkMachine, kind === 'project' ? PROJECT_DEFAULTS : MACHINE_DEFAULTS, source);

const withTools = (all) => Object.fromEntries(Object.entries(all).map(([n, a]) => [n, { tool: 'opencode', ...a }]));
// What this machine allows for one project: the general choice, unless that project has its own.
export const policyFor = (name) => {
  const m = machine();
  const own = m.projects[name] ?? unreadable(`unknown project "${name}" (known: ${Object.keys(m.projects).join(', ') || 'none'})`);
  const choices = Object.fromEntries(Object.entries(own).filter(([k]) => Object.hasOwn(POLICY, k)));
  return { ...m, ...choices, agents: withTools(merge(m.agents, own.agents ?? {})), repo: own.repo, base: own.base ?? 'main', enabled: own.enabled !== false };
};

// Comments and order survive. Nothing is written unless the result is valid.
const edit = (change) => {
  const doc = parseDocument(existsSync(MACHINE_FILE) ? readFileSync(MACHINE_FILE, 'utf8') : '');
  if (doc.errors.length > 0) stop(`${MACHINE_FILE} is not valid YAML: ${doc.errors[0].message.split('\n')[0]}`);
  change(doc);
  const next = String(doc);
  load(MACHINE_FILE, checkMachine, MACHINE_DEFAULTS, next);
  writeFileSync(`${MACHINE_FILE}.new`, next, { mode: 0o600 });
  renameSync(`${MACHINE_FILE}.new`, MACHINE_FILE);
};
export const setValue = (key, value) => edit((doc) => doc.setIn(key.split('.'), parse(value)));
export const removeValue = (key) => edit((doc) => doc.deleteIn(key.split('.')));
export const getValue = (key) => key.split('.').reduce((v, k) => (isMap(v) ? v[k] : undefined), machine());
export const same = isDeepStrictEqual;
