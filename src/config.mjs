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
import { OS } from './platform.mjs';
import { fleetProblems, modelsFrom, ROLES } from './fleet.mjs';
import { SYSTEMS } from './places.mjs';
import { commandProblem, HOLDS } from './grants.mjs';
import { misfit, PROVIDERS, providerNamed, providerProblems } from './models/providers.mjs';
import { sized, TIERS } from './tiers.mjs';
import { joinProblems } from './graph.mjs';
import { EFFORTS } from './orders.mjs';
import { LARGE, MADE, MOST, STEPS } from './shape.mjs';
import { DOCUMENT_KINDS } from './documents.mjs';
import { DELIVERABLE_NAMES } from './practices.mjs';
import { chooseAgents, DEFAULT_MODEL, flowProblems, KINDS, MARK_PLACEHOLDERS, MODEL_KINDS, PLACEHOLDERS, placeholdersIn, SETTINGS, toRegExp } from './rules.mjs';

export const HOME = process.env.PEER_HOME ?? join(homedir(), '.peer');
export const MACHINE_FILE = join(HOME, 'peer.yaml');

export class Stop extends Error {}
export const stop = (reason) => { throw new Stop(reason); };
// The native gate, the list of media and a script for the computer itself ask for an approval: it is a fact kept with the task, never read back from a text.
export class NeedsApproval extends Stop { constructor(reason, { native, assets, script } = {}) { super(reason); this.native = native; this.assets = assets; this.script = script; } }
// Another machine or another person has this task: nothing is wrong with it.
export class Taken extends Stop {}
// The base already does what the issue asks, and Peer has checked the proof: a person closes the issue.
export class Delivered extends Stop { constructor(reason, delivered) { super(reason); this.delivered = delivered; } }
// A failure of this machine (network, disk, simulator, model), not of the task: the loop tries again.
export class HostFailure extends Stop {}
// GitHub cannot be reached: what needs it waits, and no task pays for it.
export class Offline extends HostFailure {}
// A setting that cannot be read is nobody's failure: Peer waits for it, and no task pays for it.
export class BadSettings extends HostFailure {}
// The day's money for the models of a provider is used: that passes by itself, and no task pays for it.
export class Spent extends BadSettings {}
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
const hours = (v, at) => (typeof v === 'string' && /^([01]?\d|2[0-3])-([01]?\d|2[0-3])$/.test(v) && Number(v.split('-')[0]) !== Number(v.split('-')[1]) ? [] : [`${at}: expected two different hours, such as "22-7"`]);
const whole = (least, most) => (v, at) => (Number.isInteger(v) && v >= least && v <= most ? [] : [`${at}: expected a whole number from ${least} to ${most}`]);
export const schema = { shape, list };

// Where the tasks and the pull requests of a project are kept: at GitHub, or by Peer itself (src/forge.mjs), whose git is then
// at `origin`, or on this machine alone.
export const FORGES = ['github', 'peer'];
// An address that git is given: a web or ssh address, or a folder of this machine. None of the other forms, which may start a
// program; and no password, which belongs to the keychain of git.
const ADDRESS = /^(https:\/\/[\w.-]+(:\d+)?\/[\w./~+-]+|ssh:\/\/([\w.-]+@)?[\w.-]+(:\d+)?\/[\w./~+-]+|[\w.-]+@[\w.-]+:[\w./~+-]+|(\/|[A-Za-z]:[\\/])[^\0\r\n]+)$/;
export const isAddress = (v) => typeof v === 'string' && !v.startsWith('-') && !/(^|\/)-/.test(v.split(':').at(-1)) && ADDRESS.test(v);
// Where an agent of somebody else answers: on the web, or at the end of a tunnel of this machine.
export const isAgentAddress = (v) => typeof v === 'string' && v.length <= 500 && /^(https:\/\/[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d{1,5})?|http:\/\/127\.0\.0\.1:\d{1,5})(\/[\w.~/-]*)?$/.test(v);
const originFault = ({ origin: to, forge = FORGES[0] }) => (to === undefined ? [] : [
  ...(forge !== 'peer' ? ['only with "forge: peer": GitHub gives its own address'] : []),
  ...(typeof to === 'string' && /^\w+:\/\/[^/@]*:[^/@]*@/.test(to) ? ['no password in an address: git keeps it for you, "git credential approve"'] : typeof to === 'string' && !isAddress(to) ? ['expected an address such as https://git.example.com/team/shop.git or git@git.example.com:team/shop.git'] : []),
]);

const server = shape({ command: words, env: mapOf(text), url: text, headers: mapOf(text) });
const commands = list((v, at) => { const why = commandProblem(v); return why ? [`${at}: ${why}`] : []; });
// What the agents of one project may use: this machine lends it, and the project file may ask for less.
const grants = shape({ shell: commands, web: flag, cloud: flag, mcp: words });
const agents = mapOf(shape({ tool: text, model: text, url: text, context: number, vision: flag, edit: flag, web: flag, search: text, deny_commands: words, mcp: mapOf(server), instructions: text, env: mapOf(text), a2a: text, may: list(one('consult', 'work')), projects: words }));
const flow = list(shape({ step: text, kind: text, agent: text, model: text, prompt: text, when: patterns, tries: number, restarts: number, minutes: number, join: text, what: text, back: text, always: flag }, ['step']));
// The numbers and the people of the remote control. A repository has no such section: only this machine names who commands it.
const phone = (v, at) => (typeof v === 'string' && /^\+[1-9]\d{6,14}$/.test(v) ? [] : [`${at}: expected a number such as "+33600000000", between quotes`]);
const remote = shape({
  poll_seconds: (v, at) => (Number.isFinite(v) && v >= 10 && v <= 3600 ? [] : [`${at}: expected 10 to 3600 seconds`]), approve: one('never', 'totp'),
  channels: mapOf(shape({ kind: one('twilio', 'modem'), number: phone, account: text, whatsapp: flag, secret_env: text }, ['kind', 'number'])),
  people: mapOf(shape({ sms: phone, whatsapp: phone, may: list(one('read', 'control', 'talk', 'approve', 'admin', 'machine', 'terminal')) })), notify: words,
});
const remoteProblems = (raw) => {
  const [channels, people] = ['channels', 'people'].map((k) => Object.entries(isMap(raw?.[k]) ? raw[k] : {}).filter(([, v]) => isMap(v)));
  const numbers = (m) => people.map(([, p]) => p[m]).filter(Boolean);
  return [
    ...[['channels', channels], ['people', people]].flatMap(([k, all]) => all.filter(([n]) => !/^[a-z0-9][a-z0-9-]*$/.test(n)).map(([n]) => `remote.${k}.${n}: use lower-case letters, digits and dashes`)),
    ...channels.flatMap(([n, c]) => [
      ...(c.kind === 'twilio' && !/^AC[0-9a-f]{32}$/i.test(c.account ?? '') ? [`remote.channels.${n}.account: expected Twilio's account, AC and 32 letters or digits`] : []),
      ...(c.kind === 'modem' && c.whatsapp ? [`remote.channels.${n}.whatsapp: a modem sends SMS only`] : []),
      ...(c.secret_env !== undefined && !/^[A-Z][A-Z0-9_]*$/.test(c.secret_env) ? [`remote.channels.${n}.secret_env: give the name of an environment variable, never the secret itself`] : []),
      // It would answer itself for ever.
      ...(people.some(([, p]) => [p.sms, p.whatsapp].includes(c.number)) ? [`remote.channels.${n}.number: this is a person's number too`] : []),
    ]),
    // Never guessed: one of them shows everybody's work.
    ...people.filter(([, p]) => p.may === undefined).map(([n]) => `remote.people.${n}.may: say what ${n} may do, [talk] for who creates with Peer, [read, talk] for who also runs it`),
    ...['sms', 'whatsapp'].filter((m) => new Set(numbers(m)).size !== numbers(m).length).map((m) => `remote.people: two people have the same ${m} number`),
    ...(Array.isArray(raw?.notify) ? raw.notify : []).filter((n) => !people.some(([p]) => p === n)).map((n) => `remote.notify: "${n}" is not one of remote.people`),
  ];
};
// Several marks may go into one file, each surviving what removes another; the rest is one model for each kind.
// The mind may have several too: the next one answers only when the one before does not.
const SEVERAL = ['mark', 'mind'];
const use = shape({ ...Object.fromEntries([...MODEL_KINDS, 'mind'].map((k) => [k, SEVERAL.includes(k) ? (v, at) => (typeof v === 'string' ? [] : words(v, at)) : text])), document: text, vision: text });
const parts = list(shape({ part: text, titles: patterns, labels: patterns, agents, use }, ['part']));
const loops = shape({ most: number, limits: mapOf(number), large: shape({ from: number, limits: mapOf(number) }) });
const POLICY = { agents, use, flow, loops, pick: one('auto', 'label'), merge: one('draft', 'auto', 'never'), native: one('ask', 'auto'), assets: one('ask', 'auto'), questions: one('ask', 'decide'), steps: one('auto', 'flow'), decide: one('model', 'flow'), lead: one('ask', 'idle'), specialist: one('auto', 'ask'), effort: one(...EFFORTS), research: one('auto', 'never') };
// A command of the machine, run on the host around a flow step. A repository cannot grant itself one: it is not in POLICY.
const hook = shape({ run: text, step: text, kind: text, agent: text, minutes: number }, ['run']);
const hooks = shape({ before: list(hook), after: list(hook) });
const machineShape = shape({
  ...POLICY,
  hooks,
  // What the mind of one work may cost (src/mind/): its decisions, by effort, and how often it looks before one.
  mind: shape({ acts: shape(Object.fromEntries(['low', 'medium', 'high'].map((k) => [k, whole(1, 10_000)]))), looks: whole(0, 50) }),
  mode: one('companion', 'backend'),
  tier: one('auto', ...TIERS),
  tools: mapOf(shape({ run: text, env: mapOf(text), read: words }, ['run'])),
  // Who answers for a model that is elsewhere: src/models/. What each line may say is checked there, where no error repeats a key.
  providers: mapOf(shape(Object.fromEntries(['speaks', 'url', 'key', 'header'].map((k) => [k, () => []])))), currency: text,
  // What holds for the whole machine, whatever a project says.
  grants: shape({ cloud: flag }),
  models: mapOf(shape({ kind: one(...MODEL_KINDS), model: text, provider: text, price: shape({ in: number, out: number, cached: number, written: number }, ['in', 'out']), url: text, context: number, vision: flag, memory: text, serve: text, run: text, with_image: text, with_voice: text, options: words, voices: mapOf(text), config: text, file: text, install: text, license: text,
    layer: one('signature', 'watermark'), find: text, takes: words, answers: shape({ found: pattern, absent: pattern, other: pattern, broken: pattern }, ['found', 'absent']) }, ['kind'])),
  // What a script may ask for, and whether Peer fetches it: toolbox.mjs. A repository has no say in it.
  toolbox: shape({ download: one('auto', 'ask', 'never'), packages: one('any', 'listed'), computer: one('ask', 'never'), python: list((v, at) => (typeof v === 'string' && /^[A-Za-z0-9][\w.-]*==[\w.!+-]+$/.test(v) ? [] : [`${at}: expected a package and its exact version, such as reportlab==4.2.5`])) }),
  mcp: mapOf(server),
  engine: shape({ model: text, port: number, context: number, vision: flag, memory: text, serve: text }),
  api: shape({ port: number }),
  dashboard: shape({ port: number, write: flag, hosts: words, machine: flag, change: list(one('devices', 'kernel', 'power', 'storage', 'network', 'services', 'identity')), terminal: flag }),
  notify: shape({ done: flag, remind_after: number }),
  // Work given to other Peers, and taken from them: src/team/.
  team: shape({ take: one('never', 'linked'), give: words, depth: number, lease_hours: number }),
  fleet: shape({ name: text, machines: mapOf(shape({ role: one(...ROLES), os: one('linux', 'macos', 'windows'), url: text, model: text, context: number, vision: flag }, ['role'])) }, ['name', 'machines']),
  remote,
  limits: shape({
    writers: number,
    open_prs: number, free_disk_gb: number, battery_percent: number,
    agent_minutes: number, agent_silence_minutes: number, check_minutes: number, make_minutes: number, studio_minutes: number, studio_hours: hours, build_lock: text,
    effort_hours: shape({ low: number, medium: number, high: number }),
    spend: shape({ day: number, work: number }),
  }),
  projects: mapOf(shape({ ...POLICY, parts, grants, repo: text, base: text, enabled: flag, forge: one(...FORGES), origin: text }, ['repo'])),
});
// A 3D object starts from a picture: a project asks for that kind by its name.
const ASSETS = ['image', 'video', 'music', 'sound', 'voice'];
// Where it may be judged. Absent: everywhere, as before.
const systems = (v, at) => (Array.isArray(v) && v.length === 0 ? [`${at}: name at least one of ${SYSTEMS.join(', ')}`] : list(one(...SYSTEMS))(v, at));
const programs = list((v, at) => (typeof v === 'string' && /^[A-Za-z0-9][\w.+-]*$/.test(v) ? [] : [`${at}: expected the name of a program`]));
const job = (v, at) => (typeof v === 'string' && v.trim() === v && v !== '' ? [] : [`${at}: expected the name of a CI job, as GitHub shows it`]);
const where = { on: systems, needs: programs, ci: job };
const command = { name: text, run: text, cwd: text, files: patterns, accept: list(number), ends: text, host: flag, slow: flag, ...where };
const step = shape({ if: words, wait: words, gone: words, for: number, because: text, tap: text, type: text, password: flag, secure_field: flag, key: text, open: text, xy: list(number), pause: number, done: flag });
const projectShape = shape({
  instructions: text, runtimes: list((v, at) => (typeof v === 'string' && /^[a-z][a-z0-9+_-]{0,40}@[\w.+-]{1,40}$/.test(v) ? [] : [`${at}: expected a language or a program and its version, such as go@1.24`])), language: text, max_file_lines: number, affected_tests: number, test_files: patterns, protected: patterns,
  issues: shape({ require_milestone: flag, required_sections: list(words), waiting_labels: words, priority_label: text }),
  selection: shape({ skip_titles: patterns, skip_labels: patterns, native_titles: patterns, native_labels: patterns }),
  sensitive: list(shape({ reason: text, match: patterns }, ['reason', 'match'])),
  prepare: shape({ run: text, when: patterns }, ['run']),
  claim: shape({ check: text, started: text }),
  zones: mapOf(shape({ paths: patterns, affects: words, security: flag, human_only: text, tests: shape(command, ['run']), checks: list(shape(command, ['name', 'run'])) }, ['paths'])),
  checks: list(shape(command, ['name', 'run'])),
  regenerate: list(shape({ name: text, when: patterns, run: text }, ['when', 'run'])),
  host_env: mapOf(text),
  tools: grants,
  ci: shape({ workflow: text }),
  assets: shape({ paths: patterns, kinds: list(one(...ASSETS, '3d')), max_mb: number }, ['paths']),
  documents: shape({ paths: patterns, kinds: list(one(...DOCUMENT_KINDS)), max_mb: number }),
  // What the phases of a project deliver: where, when Peer does not see it, and what this project does without.
  practices: shape({ elsewhere: (v, at) => (isMap(v) ? [...Object.keys(v).flatMap((k) => one(...DELIVERABLE_NAMES)(k, `${at}.${k}`)), ...mapOf(text)(v, at)] : [`${at}: expected a name and a place on each line`]), unneeded: list(one(...DELIVERABLE_NAMES)) }),
  acceptance: shape({
    servers: mapOf(shape({ url: text, health: text, read_only: flag }, ['url'])), server: text,
    account: shape({ username: text, keychain: text, register: shape({ url: text, body: mapOf(text) }, ['url', 'body']) }, ['username', 'keychain']),
    targets: mapOf(shape({
      driver: one('browser', 'simulator', 'android', 'terminal', 'http', 'desktop'), ...where, screen: flag, base: text, platform: text, devices: mapOf(text), package: text, activity: text, adb: text, when: patterns, start: text, env: mapOf(text), build: text, bundle_id: text,
      simulators: mapOf(text), before: text, locale: text, viewport: list(number), ready: words, signed_in: words, sign_in: list(step),
      visual: list(shape({ name: text, steps: list(step), tolerance: number }, ['name'])),
    }, ['driver', 'when'])),
    unsupported: list(shape({ platform: text, when: patterns }, ['platform', 'when'])),
  }),
});

// Splash is for Apple Silicon. Elsewhere llama.cpp serves the same model, pictures included, on a card or without one.
const SERVE = OS === 'macos' ? 'splash serve --model {model} --port {port} --max-context {context} --max-concurrent-requests 1 --max-memory {memory} --persistent-cache --no-webui'
  : 'llama-server -hf {model} --alias {model} --host 127.0.0.1 --port {port} --ctx-size {context} --parallel 1';
// The starter file says this machine's own line.
// Linux refuses to open in /tmp a file that belongs to somebody else: each account has its own.
const BUILD_LOCK = OS === 'linux' ? `/tmp/peer-build-${process.getuid?.() ?? 0}.lock` : '/tmp/peer-build.lock';
export const machineTemplate = (text) => (OS === 'macos' ? text : text.replace(/^# It sees pictures\..*\r?\n/m, '# It sees pictures. With --no-mmproj in "serve" it no longer does: then add "vision: false".\n').replace(/^( {2}serve: >-\r?\n)(?: {4}.*\r?\n)+/m, `$1    ${SERVE}\n`).replace(/^( {2}build_lock: ).*$/m, `$1${BUILD_LOCK}`));

// --- defaults ---------------------------------------------------------------------------------------
export const MACHINE_DEFAULTS = {
  pick: 'label', merge: 'draft', native: 'ask', assets: 'ask', questions: 'ask', lead: 'ask',
  // Who chooses the steps of a work: its plan, by what the need asks for, or only the flow below. src/route.mjs.
  steps: 'auto',
  // Who chooses what comes after each step: a model, held by the laws, or only the flow. src/mind/.
  decide: 'model', mind: { acts: { low: 30, medium: 80, high: 200 }, looks: 12 },
  // Who reads a pull request once it is open, and how far they go: src/specialist.mjs.
  specialist: 'auto', effort: 'medium',
  // Whether the web is read before the work: src/research.mjs.
  research: 'auto',
  tools: {}, mcp: {},
  // The usual ones are built in (src/models/providers.mjs). No model of theirs is used until a person names one.
  providers: {}, currency: 'USD', grants: { cloud: true },
  // How often each loop may be played, beyond what the flow says: src/shape.mjs.
  loops: { most: MOST, limits: {}, large: LARGE },
  // By the memory of the machine: src/tiers.mjs.
  tier: 'auto',
  agents: {
    builder: { tool: 'opencode', edit: true },
    reviewer: { tool: 'opencode', edit: false },
    // Reads the web, and cannot change the project: what a page says never reaches the hands that write code directly.
    researcher: { edit: false, web: true },
    // Without a tool of its own, it is the builder: whoever may write code may write its checks.
    examiner: { edit: true },
  },
  flow: [
    { step: 'plan', agent: 'researcher' }, { step: 'test', agent: 'builder', tries: 4 }, { step: 'code', agent: 'builder', tries: 4, restarts: 1 },
    { step: 'hidden', agent: 'examiner', tries: 3 },
    { step: 'review', agent: 'reviewer', tries: 3 }, { step: 'acceptance', agent: 'reviewer', tries: 3 },
  ],
  // Each command was checked against its project's own documentation. "peer models" says which programs are missing.
  models: {
    'qwen4-35b': { kind: 'text', model: 'unsloth/Qwen4-35B-A3B-GGUF:UD-Q4_K_M', memory: '32G', license: 'Apache 2.0' },
    // Never a default: tight on 48 GB, and not yet run by Peer. The context stays short because llama.cpp fails on a Mac
    // after a long prompt (ggml-org/llama.cpp#35215). Splash does not read this model yet (incoai/splash#1483).
    'nemochonk-nano': {
      kind: 'text', model: 'ISTA-DASLab/NemoChonk-Nano-95B-A7B-Preview-GSQ-RCO-GGUF:IQ2_S', context: 49152, vision: false,
      license: 'Mistral 5 ecosystem: free under 1 billion dollars of yearly revenue, except to sell access to the model',
      install: 'brew install --HEAD llama.cpp',
      serve: 'llama-server -hf {model} --alias {model} --host 127.0.0.1 --port {port} --ctx-size {context} --parallel 1 --n-gpu-layers all --no-mmproj --cache-ram 0',
    },
    'flux2-klein': {
      kind: 'image', model: 'flux2-klein-4b', file: 'png', license: 'Apache 2.0', install: 'uv tool install --upgrade mflux',
      run: 'mflux-generate-flux2 --model {model} --steps 4 --seed {seed} --prompt {prompt} --output {out}',
      with_image: 'mflux-generate-flux2-edit --model {model} --steps 4 --seed {seed} --image-paths {image} --prompt {prompt} --output {out}',
      options: ['--width {width} --height {height}'],
    },
    'ltx-2.5': {
      kind: 'video', model: 'dgrauet/ltx-2.5-mlx-q8', file: 'mp4', license: 'LTX-2 community: free under 10 million dollars of yearly revenue',
      install: 'git clone https://github.com/dgrauet/ltx-2-mlx ~/ltx-2-mlx && cd ~/ltx-2-mlx && uv sync --all-extras',
      run: '~/ltx-2-mlx/.venv/bin/ltx-2-mlx generate --distilled --low-ram --model {model} --frame-rate 24 --seed {seed} --prompt {prompt} --output {out}',
      with_image: '~/ltx-2-mlx/.venv/bin/ltx-2-mlx generate --distilled --low-ram --model {model} --frame-rate 24 --seed {seed} --image {image} 0 1.0 --prompt {prompt} --output {out}',
      options: ['--width {width} --height {height}', '--frames {frames}', '--frame-rate {fps}'],
    },
    'ace-step': {
      kind: 'music', file: 'flac', license: 'MIT', install: 'git clone https://github.com/ace-step/ACE-Step-1.5 ~/ACE-Step-1.5 && cd ~/ACE-Step-1.5 && uv sync',
      run: 'cd ~/ACE-Step-1.5 && uv run python cli.py --config {config}',
      config: 'caption = {prompt}\nlyrics = {lyrics}\nseed = {seed}\nsave_dir = {folder}\naudio_format = "flac"\nbatch_size = 1\nthinking = false\n',
      options: ['duration = {seconds}', 'bpm = {bpm}', 'keyscale = {key}', 'vocal_language = {language}'],
    },
    'stable-audio': {
      kind: 'sound', file: 'wav', license: 'Stability AI community: free under 1 million dollars of yearly revenue', install: 'git clone https://github.com/Stability-AI/stable-audio-3 ~/stable-audio-3 && cd ~/stable-audio-3/optimized/mlx && ./install.sh',
      run: 'cd ~/stable-audio-3/optimized/mlx && ./sa3 --dit sm-sfx --decoder same-s --seed {seed} --prompt {prompt} --out {out}',
      options: ['--seconds {seconds}'],
    },
    // Chosen by hand: it starts from a picture, and one of its weights asks for an account and the acceptance of its licence.
    trellis2: {
      kind: '3d', file: 'glb', license: 'MIT, and the DINOv3 licence for one of its weights',
      install: 'git clone https://github.com/lyonsno/trellis2mlx ~/trellis2mlx && cd ~/trellis2mlx && uv venv .venv --python python3.11 && uv pip install -e .  # then its weights: docs/engine/platform.md',
      run: 'cd ~/trellis2mlx && PYTHONPATH=. .venv/bin/python generate.py --image {image} --seed {seed} --output {out}',
    },
    'qwen3-tts': {
      kind: 'voice', model: 'mlx-community/Qwen3-TTS-12Hz-0.6B-CustomVoice-8bit', file: 'wav', license: 'Apache 2.0', install: 'uv tool install --force mlx-audio --prerelease=allow',
      run: 'mlx_audio.tts.generate --model {model} --voice Vivian --join_audio --output_path {folder} --file_prefix voice --text {prompt}',
      // Only its "Base" version clones, and it takes no name of a voice.
      with_voice: 'mlx_audio.tts.generate --model mlx-community/Qwen3-TTS-12Hz-0.6B-Base-bf16 --ref_audio {voice_sample} --ref_text {voice_words} --join_audio --output_path {folder} --file_prefix voice --text {prompt}',
      options: ['--voice {voice}', '--lang_code {language_name}'],
      voices: {
        Vivian: 'young woman, bright', Serena: 'young woman, warm and gentle', Uncle_Fu: 'older man, low and mellow', Dylan: 'young man, clear', Eric: 'man, lively, slightly husky',
        Ryan: 'man, dynamic', Aiden: 'man, sunny, American', Ono_Anna: 'young woman, playful, Japanese', Sohee: 'woman, warm, Korean',
      },
    },
    // Not used until you ask: peer config set use.transcript whisper, peer config set use.listen qwen2-audio, peer config set use.stems demucs.
    whisper: {
      kind: 'transcript', model: 'mlx-community/whisper-large-v3-turbo', file: 'txt', install: 'uv tool install --force mlx-audio --prerelease=allow',
      run: 'mlx_audio.stt.generate --model {model} --audio {audio} --output-path {folder}/transcript --format txt', options: ['--language {language}'],
    },
    'qwen2-audio': {
      kind: 'listen', model: 'mlx-community/Qwen2-Audio-7B-Instruct-4bit', file: 'txt', license: 'Apache 2.0', install: 'uv tool install --force mlx-audio --prerelease=allow',
      run: 'mlx_audio.stt.generate --model {model} --audio {audio} --prompt {prompt} --output-path {folder}/heard --format txt',
    },
    // Marks: not used until you ask, peer config set use.mark '[audioseal, trustmark, c2patool]'. docs/work/studio.md says what was
    // checked, where and when. The version of torch is held: audioseal 0.2.1 does not start with torch 2.16.
    audioseal: {
      kind: 'mark', layer: 'watermark', takes: ['wav'], license: 'MIT', install: 'brew install uv',
      run: "uv run --no-project --python 3.12 --with audioseal==0.2.1 --with 'torch>=2.6,<2.10' python {programs}/audioseal_mark.py put {file} {out}",
      find: "uv run --no-project --python 3.12 --with audioseal==0.2.1 --with 'torch>=2.6,<2.10' python {programs}/audioseal_mark.py find {file}",
      answers: { found: '/^peer-mark: found$/m', absent: '/^peer-mark: absent$/m', other: '/^peer-mark: other$/m' },
    },
    trustmark: {
      kind: 'mark', layer: 'watermark', takes: ['png'], license: 'MIT', install: 'brew install uv',
      run: "uv run --no-project --python 3.12 --with trustmark==0.9.2 --with 'torch>=2.6,<2.10' python {programs}/trustmark_mark.py put {file} {out}",
      find: "uv run --no-project --python 3.12 --with trustmark==0.9.2 --with 'torch>=2.6,<2.10' python {programs}/trustmark_mark.py find {file}",
      answers: { found: '/^peer-mark: found$/m', absent: '/^peer-mark: absent$/m', other: '/^peer-mark: other$/m' },
    },
    c2patool: {
      kind: 'mark', layer: 'signature',
      // Not flac: it would put its manifest before the start of the file, where some players no longer know it.
      takes: ['png', 'jpg', 'webp', 'mp4', 'm4a', 'wav', 'mp3'], license: 'Apache 2.0 or MIT', install: 'brew install c2patool',
      run: 'c2patool {file} --manifest {config} --output {out} --force', find: 'c2patool {file}',
      config: '{"alg": "es256", "private_key": {signing_key}, "sign_cert": {signing_certificate}, "claim_generator_info": [{"name": "Peer"}], "assertions": [{"label": "c2pa.actions", "data": {"actions": [{"action": "c2pa.created", "digitalSourceType": "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"}]}}]}\n',
      answers: {
        found: '/^(?=[\\s\\S]*"validation_state": "(Valid|Trusted)")(?=[\\s\\S]*"digitalSourceType": "[^"]*\\/trainedAlgorithmicMedia")/',
        broken: '/"validation_state": "Invalid"/', other: '/"validation_state": "(Valid|Trusted)"/', absent: '/No claim found/',
      },
    },
    demucs: { kind: 'stems', file: 'wav', license: 'MIT', install: 'brew install uv', run: 'uvx demucs --out {folder} {audio}' },
  },
  use: { text: 'default', image: 'flux2-klein', video: 'ltx-2.5', music: 'ace-step', sound: 'stable-audio', voice: 'qwen3-tts', diagram: 'default' },
  engine: {
    model: 'unsloth/Muse-Glimmer-1.5-30B-GGUF:UD-IQ4_XS', port: 8010, context: 131072, memory: '28G',
    serve: SERVE,
  },
  toolbox: { download: 'auto', packages: 'any', computer: 'ask', python: [] },
  // 0: nothing listens.
  api: { port: 0 },
  dashboard: { port: 0, write: false, hosts: [], machine: false, change: [], terminal: false },
  // remind_after, in hours; 0: never a second time.
  notify: { done: false, remind_after: 12 },
  // Nothing is taken from another Peer, and nothing given to one, until a person says so.
  team: { take: 'never', give: [], depth: 1, lease_hours: 6 },
  // Without a channel, nothing is asked and nothing leaves.
  remote: { poll_seconds: 20, approve: 'never', channels: {}, people: {}, notify: [] },
  limits: {
    // Tasks under way at the same minute. One, whatever the machine, until two are measured to be worth it (roadmap/04).
    writers: 1,
    open_prs: 8, free_disk_gb: 40, battery_percent: 40,
    agent_minutes: 90, agent_silence_minutes: 25, check_minutes: 150, make_minutes: 240, studio_minutes: 60, build_lock: BUILD_LOCK,
    // The work that one subject may take at these efforts, since a person last spoke of it. 0: no end. "max" and "sama" have none.
    effort_hours: { low: 2, medium: 8, high: 24 },
    // In `currency`, for the models that have a price: what one day, and one work, may cost. 0: no limit.
    spend: { day: 0, work: 0 },
  },
  projects: {},
  hooks: { before: [], after: [] },
};
export const PROJECT_DEFAULTS = {
  language: 'English', runtimes: [], max_file_lines: 1200, affected_tests: 40, test_files: [], protected: [], sensitive: [],
  issues: {
    require_milestone: false, required_sections: [['Context'], ['Done when', 'Acceptance criteria']],
    waiting_labels: ['wontfix', 'duplicate', 'invalid', 'on-hold', 'needs-decision'], priority_label: 'peer',
  },
  selection: {
    skip_titles: ['/production|deploy|migration|purge|docker|\\bCI\\b|workflow/i'], skip_labels: ['/security|\\bci\\b/i'],
    native_titles: ['/\\b(iOS|iPhone|iPad|Android|Kotlin|Swift\\w*|Xcode|simulator)\\b/i'], native_labels: ['/^(ios|android)$/i'],
  },
  zones: {}, checks: [], regenerate: [], host_env: {}, ci: { workflow: 'ci.yml' },
  // Written by the model and made by Peer, with no generator: any project may ask for one. "kinds: []" refuses them.
  documents: { paths: ['docs/**', 'design/**'], kinds: DOCUMENT_KINDS, max_mb: 10 },
  practices: { elsewhere: {}, unneeded: [] },
};

const merge = (base, over) => (isMap(base) && isMap(over)
  ? Object.fromEntries([...new Set([...Object.keys(base), ...Object.keys(over)])].map((k) => [k, over[k] === undefined ? base[k] : merge(base[k], over[k])]))
  : over);

// `settled` looks at the settings once the defaults are there: what only the whole can say.
const load = (file, check, defaults, source = readFileSync(file, 'utf8'), settled = () => []) => {
  let raw;
  try { raw = parse(source) ?? {}; } catch (e) { return unreadable(`${file} is not valid YAML: ${e.message.split('\n')[0]}`); }
  const refuse = (problems) => { if (problems.length > 0) unreadable(`${file} has ${problems.length} problem(s):\n${problems.map((p) => `  - ${p}`).join('\n')}`); };
  refuse(check(raw, ''));
  const read = merge(typeof defaults === 'function' ? defaults(raw) : defaults, raw);
  // A machine that serves a model is one more name of the catalogue.
  if (isMap(read.fleet)) read.models = { ...read.models, ...modelsFrom(read.fleet) };
  refuse(settled(read));
  // Without the section, a task may ask for no media.
  return isMap(read.assets) ? { ...read, assets: { kinds: ASSETS, max_mb: 10, ...read.assets } } : read;
};

const placesFor = (model) => (model?.kind === 'mark' ? MARK_PLACEHOLDERS : [...PLACEHOLDERS, ...SETTINGS]);
// A list of commands that a tool of the flow cannot hold would be a promise nobody keeps.
const unheld = (raw, n) => {
  const own = raw.projects[n]; const all = [MACHINE_DEFAULTS.agents, raw.agents, own.agents].filter(isMap).reduce((a, b) => merge(a, b)); const steps = own.flow ?? raw.flow ?? MACHINE_DEFAULTS.flow;
  const toolOf = (a) => all[a]?.tool ?? (['researcher', 'examiner'].includes(a) ? all.builder?.tool : undefined) ?? 'opencode';
  return [...new Set((Array.isArray(steps) ? steps : []).map((s) => s?.agent ?? 'builder'))].filter((a) => !HOLDS.includes(toolOf(a)))
    .map((a) => `projects.${n}.grants.shell: the agent "${a}" works with ${toolOf(a)}, which cannot be held to a list of commands (${HOLDS.join(', ')} can)`);
};
// An agent of somebody else, which speaks A2A (src/team/): it answers questions, and plays no step of a flow.
export const isForeign = (a) => isMap(a) && a.a2a !== undefined;
const ours = (agents) => Object.fromEntries(Object.entries(isMap(agents) ? agents : {}).filter(([, a]) => !isForeign(a)));
const foreignProblems = (agents, where) => Object.entries(isMap(agents) ? agents : {}).filter(([, a]) => isMap(a)).flatMap(([n, a]) => {
  const at = `${where}agents.${n}`; if (!isForeign(a)) return ['may', 'projects'].filter((k) => a[k] !== undefined).map((k) => `${at}.${k}: only with "a2a", the address of an agent of somebody else`);
  const more = Object.keys(a).filter((k) => !['a2a', 'may', 'projects'].includes(k)); const may = Array.isArray(a.may) ? a.may : []; const projects = Array.isArray(a.projects) ? a.projects : [];
  return [
    ...(where === '' ? [] : [`${at}.a2a: an agent of somebody else is named once, for the whole machine`]), ...(Object.hasOwn(MACHINE_DEFAULTS.agents, n) ? [`${at}.a2a: "${n}" is an agent of this Peer, choose another name`] : []), ...(/^[a-z0-9][a-z0-9-]{0,63}$/.test(n) ? [] : [`${at}: use lower-case letters, digits and dashes`]),
    ...(typeof a.a2a === 'string' && !isAgentAddress(a.a2a) ? [`${at}.a2a: expected an address such as https://agents.example.com, without a password`] : []), ...more.map((k) => `${at}.${k}: an agent of somebody else has only "a2a", "may" and "projects"`),
    ...(may.includes('work') && projects.length === 0 ? [`${at}.projects: name the projects that it may be given work for`] : []), ...projects.filter((p) => typeof p === 'string' && !/^[\w.-]+\/[\w.-]+$/.test(p)).map((p) => `${at}.projects: "${p}" is not owner/name`),
  ];
});
const teamProblems = (team) => (isMap(team) ? [
  ...(team.depth !== undefined && !(Number.isInteger(team.depth) && team.depth >= 0 && team.depth <= 5) ? ['team.depth: expected a whole number from 0 to 5'] : []), ...(typeof team.lease_hours === 'number' && !(team.lease_hours >= 0.01 && team.lease_hours <= 720) ? ['team.lease_hours: expected a number of hours, 720 at most'] : []),
  ...(Array.isArray(team.give) ? team.give : []).filter((n) => typeof n === 'string' && !/^[a-z0-9][a-z0-9-]{0,63}$/.test(n)).map((n) => `team.give: "${n}" is not the name of a neighbour: lower-case letters, digits and dashes`),
] : []);
const LOOPS = [...new Set([...STEPS, ...Object.values(MADE).flat()])];
const loopProblems = (loops, general, steps) => {
  if (!isMap(loops)) return [];
  const most = loops.most ?? general?.most ?? MOST; const known = [...LOOPS, ...(Array.isArray(steps) ? steps : []).map((s) => s?.step).filter((s) => typeof s === 'string')];
  const each = (all, where) => Object.entries(isMap(all) ? all : {}).flatMap(([n, v]) => (!known.includes(n) ? [`${where}.${n}: no loop has this name (known: ${[...new Set(known)].join(', ')})`] : typeof v === 'number' && !(Number.isInteger(v) && v >= 1 && v <= most) ? [`${where}.${n}: expected a whole number from 1 to ${most}, "loops.most"`] : []));
  return [...(loops.most !== undefined && !(Number.isInteger(loops.most) && loops.most >= 1 && loops.most <= 100) ? ['most: expected a whole number from 1 to 100'] : []), ...each(loops.limits, 'limits'), ...each(loops.large?.limits, 'large.limits')];
};
const checkMachine = (raw, at) => {
  const names = isMap(raw?.projects) ? Object.keys(raw.projects) : [];
  const tools = [...BUILT_IN, ...Object.keys(isMap(raw?.tools) ? raw.tools : {})];
  const engine = { ...MACHINE_DEFAULTS.engine, ...(isMap(raw?.engine) ? raw.engine : {}) };
  const own = merge(MACHINE_DEFAULTS.models, isMap(raw?.models) ? raw.models : {});
  const catalogue = { ...own, ...modelsFrom(raw?.fleet) };
  // A name that is not in the catalogue is refused: sent as it is, the model already in memory could answer in its place.
  const named = (name, kinds, at) => (name === undefined || (name === DEFAULT_MODEL && kinds.includes('text')) || (Object.hasOwn(catalogue, name) && kinds.includes(catalogue[name]?.kind)) ? []
    : [`${at}: "${name}" is not a ${kinds[0]} model (known: ${[...(kinds.includes('text') ? [DEFAULT_MODEL] : []), ...Object.keys(catalogue).filter((n) => kinds.includes(catalogue[n]?.kind))].join(', ') || 'none'})`]);
  const blind = (name) => typeof name === 'string' && Object.hasOwn(catalogue, name) && catalogue[name]?.kind === 'text' && !(catalogue[name].vision ?? (catalogue[name].url === undefined && catalogue[name].provider === undefined && !/--language-only/.test(catalogue[name].serve ?? '')));
  const chosen = (own, where) => [
    ...Object.entries(isMap(own?.use) ? own.use : {}).flatMap(([kind, names]) => (SEVERAL.includes(kind) ? [names].flat() : [names]).flatMap((name) => named(name, kind === 'diagram' ? ['diagram', 'text'] : [['document', 'vision', 'mind'].includes(kind) ? 'text' : kind], `${where}use.${kind}`))),
    ...(Array.isArray(own?.use?.mind) && own.use.mind.length === 0 ? [`${where}use.mind: name at least one model`] : []),
    ...(blind(own?.use?.vision) ? [`${where}use.vision: "${own.use.vision}" sees no picture (vision, or --language-only in what serves it)`] : []),
    ...Object.entries(isMap(own?.agents) ? own.agents : {}).filter(([, a]) => typeof a?.model === 'string').flatMap(([n, a]) => {
      const listed = a.model === DEFAULT_MODEL || Object.hasOwn(catalogue, a.model);
      if (listed && a.url !== undefined) return [`${where}agents.${n}.url: "${a.model}" comes from the catalogue, give its url in models.${a.model}`];
      return listed || (a.url === undefined && !a.model.includes('/') && a.model !== engine.model) ? named(a.model, ['text'], `${where}agents.${n}.model`) : [];
    }),
  ];
  const team = (own, where) => {
    const all = { ...MACHINE_DEFAULTS.agents, ...ours(raw?.agents), ...ours(own?.agents) };
    const steps = own?.flow ?? raw?.flow ?? MACHINE_DEFAULTS.flow;
    return [
      ...Object.entries(all).filter(([, a]) => a?.tool !== undefined && !tools.includes(a.tool)).map(([n, a]) => `${where}agents.${n}.tool: "${a.tool}" is not one of ${tools.join(', ')}`),
      ...Object.entries(all).flatMap(([n, a]) => Object.entries(isMap(a?.mcp) ? a.mcp : {}).filter(([, s]) => Boolean(s?.url) === Boolean(s?.command?.length)).map(([s]) => `${where}agents.${n}.mcp.${s}: give either "command" or "url"`)),
      ...chosen(own, where), ...loopProblems(own?.loops, raw?.loops, steps).map((p) => `${where}loops.${p}`),
      ...(Array.isArray(steps) ? steps.flatMap((s) => named(s?.model, ['text'], `${where}flow: step "${s?.step}"`)) : []),
      ...(Array.isArray(steps) ? [...flowProblems(steps, Object.keys(all)), ...joinProblems(steps)].map((p) => `${where}flow: ${p}`) : []),
    ];
  };
  const servers = isMap(raw?.mcp) ? raw.mcp : {};
  return [
    ...Object.entries(servers).filter(([, s]) => Boolean(s?.url) === Boolean(s?.command?.length)).map(([s]) => `mcp.${s}: give either "command" or "url"`),
    ...Object.keys(servers).filter((n) => !/^[A-Za-z0-9][\w-]*$/.test(n)).map((n) => `mcp.${n}: use letters, digits, dashes and underscores`),
    ...names.flatMap((n) => (Array.isArray(raw.projects[n]?.grants?.mcp) ? raw.projects[n].grants.mcp : []).filter((s) => !Object.hasOwn(servers, s)).map((s) => `projects.${n}.grants.mcp: "${s}" is not in mcp (known: ${Object.keys(servers).join(', ') || 'none'})`)),
    ...names.filter((n) => raw.projects[n]?.grants?.shell).flatMap((n) => unheld(raw, n)),
    ...machineShape(raw, at), ...team(raw, ''), ...names.flatMap((n) => (raw.projects[n]?.flow || raw.projects[n]?.agents || raw.projects[n]?.use ? team(raw.projects[n], `projects.${n}.`) : [])),
    ...names.flatMap((n) => {
      const all = Array.isArray(raw.projects[n]?.parts) ? raw.projects[n].parts.filter(isMap) : [];
      const agentsOf = Object.keys({ ...MACHINE_DEFAULTS.agents, ...ours(raw.agents), ...ours(raw.projects[n]?.agents) });
      return all.flatMap((p, i) => {
        const where = `projects.${n}.parts[${i}].`;
        return [
          ...chosen(p, where), ...(all.findIndex((x) => x.part === p.part) !== i ? [`${where}part: "${p.part}" appears twice`] : []),
          ...Object.keys(isMap(p.agents) ? p.agents : {}).filter((a) => !agentsOf.includes(a)).map((a) => `${where}agents.${a}: unknown agent (known: ${agentsOf.join(', ')})`),
          ...Object.entries(isMap(p.agents) ? p.agents : {}).filter(([, a]) => a?.tool !== undefined && !tools.includes(a.tool)).map(([a, v]) => `${where}agents.${a}.tool: "${v.tool}" is not one of ${tools.join(', ')}`),
        ];
      });
    }),
    ...Object.entries(catalogue).flatMap(([n, m]) => [
      ...(n === DEFAULT_MODEL || !/^[a-z0-9][a-z0-9.-]*$/.test(n) ? [`models.${n}: choose another name (lower-case letters, digits, dots, dashes; not "${DEFAULT_MODEL}")`] : []),
      ...(m?.kind === 'text' && !m.model ? [`models.${n}.model: missing`] : []),
      ...(m?.price !== undefined && m?.provider === undefined ? [`models.${n}.price: only with a provider, whose answers Peer counts`] : []),
      ...(m?.provider === undefined ? [] : [
        ...(m.kind !== 'text' ? [`models.${n}.provider: only for a text model, a ${m.kind} model is a command`] : []),
        ...['url', 'serve', 'memory'].filter((k) => m[k] !== undefined).map((k) => `models.${n}.${k}: not with a provider, which has its own address (providers.${m.provider}.url)`),
        ...(typeof m.provider === 'string' && !providerNamed(m.provider, isMap(raw?.providers) ? raw.providers : {}) ? [`models.${n}.provider: "${m.provider}" is not known (built in: ${Object.keys(PROVIDERS).join(', ')}; yours go in "providers")`] : []),
      ]),
      ...(m?.kind === 'mark' ? ['layer', 'run', 'find', 'takes', 'answers'].filter((k) => !m[k]).map((k) => `models.${n}.${k}: missing, a mark is a command that writes a marked file, and another that finds the mark again`) : []),
      ...(MODEL_KINDS.includes(m?.kind) && !['text', 'mark'].includes(m.kind) ? ['run', 'file'].filter((k) => !m[k]).map((k) => `models.${n}.${k}: missing, a ${m.kind} model is a command that writes a file`) : []),
      ...(m?.kind === 'text' ? [] : [['run', m?.run], ['find', m?.find], ['with_image', m?.with_image], ['with_voice', m?.with_voice], ['config', m?.config], ...(Array.isArray(m?.options) ? m.options : []).map((o, i) => [`options[${i}]`, o])]
        .flatMap(([k, t]) => (typeof t === 'string' ? placeholdersIn(t) : []).filter((p) => !placesFor(m).includes(p)).map((p) => `models.${n}.${k}: unknown placeholder {${p}} (known: ${placesFor(m).join(', ')})`))),
      ...(typeof m?.file === 'string' && !/^[a-z0-9]+$/.test(m.file) ? [`models.${n}.file: expected an extension, such as png`] : []),
    ]),
    ...fleetProblems(raw?.fleet, Object.keys(own)),
    ...providerProblems(raw?.providers),
    ...(typeof raw?.currency === 'string' && !/^[A-Za-z$€£¥]{1,5}$/.test(raw.currency) ? ['currency: expected a word such as EUR, in which the prices of "models" are written'] : []),
    ...[raw?.limits?.writers].filter((n) => n !== undefined && ![1, 2, 3].includes(n)).map((n) => `limits.writers: ${n} is not 1, 2 or 3`),
    ...remoteProblems(raw?.remote),
    ...teamProblems(raw?.team), ...foreignProblems(raw?.agents, ''), ...names.flatMap((n) => [raw.projects[n], ...(Array.isArray(raw.projects[n]?.parts) ? raw.projects[n].parts : [])].flatMap((p) => foreignProblems(p?.agents, `projects.${n}.`))),
    ...(raw?.api?.port ? [raw.api.port].filter((p) => !Number.isInteger(p) || p < 1024 || p > 65535 || p === engine.port).map((p) => `api.port: ${p} is not a free port between 1024 and 65535 (the model has ${engine.port})`) : []),
    ...(raw?.dashboard?.port ? [raw.dashboard.port].filter((p) => !Number.isInteger(p) || p < 1024 || p > 65535 || p === engine.port || p === raw?.api?.port).map((p) => `dashboard.port: ${p} is not a free port between 1024 and 65535 (the model has ${engine.port}${raw?.api?.port ? `, the API ${raw.api.port}` : ''})`) : []),
    ...(Array.isArray(raw?.dashboard?.hosts) ? raw.dashboard.hosts : []).filter((h) => typeof h === 'string' && !/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(h)).map((h) => `dashboard.hosts: "${h}" is not a name such as mac.example.ts.net, in lower case, without a scheme or a port`),
    ...names.filter((n) => !/^[a-z0-9][a-z0-9-]*$/.test(n)).map((n) => `projects.${n}: use lower-case letters, digits and dashes`),
    ...names.filter((n) => !/^[\w.-]+\/[\w.-]+$/.test(raw.projects[n]?.repo ?? '')).map((n) => `projects.${n}.repo: expected owner/name`),
    ...names.filter((n) => raw.projects[n]?.base !== undefined && !/^[\w][\w./-]*$/.test(raw.projects[n].base)).map((n) => `projects.${n}.base: not a branch name`),
    ...names.flatMap((n) => originFault(raw.projects[n] ?? {}).map((w) => `projects.${n}.origin: ${w}`)),
    ...['before', 'after'].flatMap((when) => (Array.isArray(raw?.hooks?.[when]) ? raw.hooks[when] : []).flatMap((h, i) => {
      const at = `hooks.${when}[${i}]`;
      const knownAgents = Object.keys({ ...MACHINE_DEFAULTS.agents, ...ours(raw?.agents) });
      return [
        ...(h?.kind !== undefined && !KINDS.includes(h.kind) ? [`${at}.kind: "${h.kind}" is not one of ${KINDS.join(', ')}`] : []),
        ...(h?.agent !== undefined && !knownAgents.includes(h.agent) ? [`${at}.agent: "${h.agent}" is not one of ${knownAgents.join(', ')}`] : []),
        ...(h?.step !== undefined && !/^[a-z][a-z0-9-]*$/.test(h.step) ? [`${at}.step: "${h.step}" should be lower-case letters, digits and dashes`] : []),
        ...(typeof h?.run === 'string' ? placeholdersIn(h.run).filter((p) => !['issue', 'branch', 'step', 'kind', 'agent'].includes(p))
          .map((p) => `${at}.run: unknown placeholder {${p}} (known: issue, branch, step, kind, agent)`) : []),
      ];
    })),
  ];
};
const PICTURED = ['browser', 'simulator', 'android', 'desktop'];
const standsAlone = ({ servers, server, account, targets }) => servers === undefined && server === undefined && account === undefined
  && isMap(targets) && Object.values(targets).every((t) => t?.driver !== 'simulator' && !JSON.stringify(t ?? '').match(/\{(url|host)\}/));
const targetProblems = (targets) => Object.entries(targets).filter(([, t]) => isMap(t)).flatMap(([n, t]) => [
  t.visual !== undefined && !PICTURED.includes(t.driver) && `visual: a ${t.driver} target has no picture to compare`,
  t.screen !== undefined && t.driver !== 'terminal' && 'screen: only for a terminal target',
  t.base !== undefined && t.driver !== 'http' && 'base: only for an http target',
  typeof t.base === 'string' && !t.base.startsWith('/') && 'base: a path that starts with "/"',
].filter(Boolean).map((p) => `acceptance.targets.${n}.${p}`));
const checkProject = (raw, at) => {
  const zones = isMap(raw?.zones) ? raw.zones : {};
  const servers = raw?.acceptance?.servers ?? {}; const server = raw?.acceptance?.server;
  return [
    ...projectShape(raw, at),
    ...Object.entries(zones).flatMap(([z, v]) => (Array.isArray(v?.affects) ? v.affects : []).filter((a) => !Object.hasOwn(zones, a)).map((a) => `zones.${z}.affects: "${a}" is not a zone`)),
    ...Object.entries(zones).filter(([, v]) => v?.tests?.ci !== undefined).map(([z]) => `zones.${z}.tests.ci: a test is proven to fail on this machine, or not at all; give "ci" to a check`),
    ...targetProblems(isMap(raw?.acceptance?.targets) ? raw.acceptance.targets : {}),
    // A program that needs no server of yours names none.
    ...(raw?.acceptance?.targets && !Object.hasOwn(servers, server ?? '') && !standsAlone(raw.acceptance) ? ['acceptance.server: name one of acceptance.servers'] : []),
    // Android can open an installed application by its name, a terminal waits for commands; the others need one.
    ...Object.entries(isMap(raw?.acceptance?.targets) ? raw.acceptance.targets : {}).filter(([, t]) => isMap(t) && !t.start && !(t.driver === 'android' && t.package) && !(t.driver === 'terminal' && !t.screen))
      .map(([n, t]) => `acceptance.targets.${n}.start: missing${t.driver === 'android' ? ', or give "package"' : ''}`),
    // The name becomes the name of a file.
    ...Object.entries(isMap(raw?.acceptance?.targets) ? raw.acceptance.targets : {}).flatMap(([n, t]) => (Array.isArray(t?.visual) ? t.visual : []).flatMap((v, i, all) => [
      ...(typeof v?.name === 'string' && !/^[a-z0-9][a-z0-9-]*$/.test(v.name) ? [`acceptance.targets.${n}.visual[${i}].name: use lower-case letters, digits and dashes`] : []),
      ...(all.findIndex((x) => x?.name === v?.name) !== i ? [`acceptance.targets.${n}.visual[${i}].name: "${v?.name}" appears twice`] : []),
      ...(v?.tolerance > 100 ? [`acceptance.targets.${n}.visual[${i}].tolerance: a percentage, 100 at most`] : []),
    ])),
    ...(servers[server]?.read_only ? ['acceptance.server: a read-only server cannot receive tests'] : []),
  ];
};

const forHere = (raw) => sized(MACHINE_DEFAULTS, raw);
// A tool and a model that do not speak the same language: said here, for each project, rather than in the middle of a work.
const languageProblems = (m) => {
  const says = (tool, model) => { const own = Object.hasOwn(m.models, model ?? '') ? m.models[model] : undefined; const why = own?.provider && misfit(tool, providerNamed(own.provider, m.providers)); return why ? [`"${model}": ${why}`] : []; };
  const of = (own, piece, where) => {
    const team = withTools(teamOf(m, own, piece)); const choices = { ...own.use, ...piece.use };
    return [
      ...Object.entries(team).flatMap(([n, a]) => says(a.tool, a.model).map((p) => `${where}agents.${n}: ${p}`)),
      ...(own.flow ?? m.flow).filter((s) => s.model).flatMap((s) => says((team[s.agent] ?? Object.values(team)[0]).tool, s.model).map((p) => `${where}flow: step "${s.step}": ${p}`)),
      ...['mind', 'text', 'document', 'vision', 'diagram'].flatMap((k) => [(where === '' ? m.use : choices)[k] ?? []].flat().flatMap((name) => says(undefined, name).map((p) => `${where}use.${k}: ${p}`))),
    ];
  };
  return [...of({}, {}, ''), ...Object.entries(m.projects).flatMap(([n, own]) => [
    ...(own.agents || own.use || own.flow ? of(own, {}, `projects.${n}.`) : []),
    ...(own.parts ?? []).flatMap((piece, i) => of(own, piece, `projects.${n}.parts[${i}].`)),
  ])].filter((p, i, all) => all.indexOf(p) === i);
};
export const machine = () => (existsSync(MACHINE_FILE) ? load(MACHINE_FILE, checkMachine, forHere, undefined, languageProblems) : forHere({}));
export const readProjectFile = (file) => load(file, checkProject, PROJECT_DEFAULTS);
export const checkText = (kind, source) => load(kind, kind === 'project' ? checkProject : checkMachine, kind === 'project' ? PROJECT_DEFAULTS : forHere, source, kind === 'project' ? undefined : languageProblems);

const withTools = (all) => Object.fromEntries(Object.entries(all).map(([n, a]) => [n, { tool: 'opencode', ...a }]));
const teamOf = (m, own, piece) => {
  // An agent that names its own model or server keeps it; the machine's general choice only fills what is missing.
  const agents = Object.fromEntries(Object.entries(ours(m.agents)).map(([n, a]) => [n, a.model === undefined && a.url === undefined && m.use.text !== DEFAULT_MODEL ? { ...a, model: m.use.text } : a]));
  const team = [own, piece].reduce((all, choice) => chooseAgents(all, choice, merge), agents);
  // Its own model does not answer at the builder's address.
  const { url, context, web, ...builder } = team.builder;
  // The web is given to an agent by name, never inherited.
  ['examiner', 'researcher'].forEach((name) => {
    const asked = [m, own, piece].map((x) => x.agents?.[name] ?? {}).reduce((a, b) => ({ ...a, ...b }), {});
    if (asked.tool === undefined) team[name] = { ...builder, ...(asked.model === undefined ? { ...(url && { url }), ...(context && { context }) } : {}), ...asked };
  });
  return team;
};
// What this machine allows for one project: the general choice, unless that project has its own.
export const policyFor = (name, part) => {
  const m = machine();
  const own = m.projects[name] ?? unreadable(`unknown project "${name}" (known: ${Object.keys(m.projects).join(', ') || 'none'})`);
  const choices = Object.fromEntries(Object.entries(own).filter(([k]) => Object.hasOwn(POLICY, k)));
  const piece = (own.parts ?? []).find((p) => p.part === part) ?? {}; const team = teamOf(m, own, piece);
  return {
    ...m, ...choices, loops: merge(m.loops, own.loops ?? {}), parts: own.parts ?? [], part: piece.part, use: { ...m.use, ...own.use, ...piece.use },
    // The word of the whole machine against the cloud is the last one.
    agents: withTools(team), grants: m.grants.cloud ? own.grants : { ...own.grants, cloud: false }, repo: own.repo, base: own.base ?? 'main', enabled: own.enabled !== false, forge: own.forge ?? FORGES[0], ...(own.origin && { origin: own.origin }),
  };
};

// Comments and order survive. Nothing is written unless the result is valid.
const edit = (change) => {
  const doc = parseDocument(existsSync(MACHINE_FILE) ? readFileSync(MACHINE_FILE, 'utf8') : '');
  if (doc.errors.length > 0) stop(`${MACHINE_FILE} is not valid YAML: ${doc.errors[0].message.split('\n')[0]}`);
  change(doc);
  const next = String(doc);
  load(MACHINE_FILE, checkMachine, forHere, next, languageProblems);
  writeFileSync(`${MACHINE_FILE}.new`, next, { mode: 0o600 });
  renameSync(`${MACHINE_FILE}.new`, MACHINE_FILE);
};
export const setValue = (key, value) => edit((doc) => doc.setIn(key.split('.'), parse(value)));
export const removeValue = (key) => edit((doc) => doc.deleteIn(key.split('.')));
export const getValue = (key) => key.split('.').reduce((v, k) => (isMap(v) ? v[k] : undefined), machine());
export const same = isDeepStrictEqual;
