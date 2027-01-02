// SETUP AND CHECK-UP: what each project needs on this machine, and whether everything answers.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { ensureAccount, simulatorNames } from './acceptance.mjs';
import { BUILT_IN } from './agents.mjs';
import { starterIn, workflowFor } from './ci.mjs';
import { HOME, machine, MACHINE_FILE, machineTemplate, setValue, Stop, stop } from './config.mjs';
import { activity, agentNamed, APP, callAgent, cannotRefuse, engineReady, ensureWorkTree, fetchBase, freshNotes, gh, LOGS, must, P, policy, prepareSandbox, project, projectFile, readFromAgent, run, say, serve, sleep, taskFolder, useProject } from './host.mjs';
import { OS, platform } from './platform.mjs';
import { which } from './platform/common.mjs';
import { accountsHere, addRemote, cloneProject, createProject, helpFor, placeOfProject, reachOf, STARTS } from './projects.mjs';
import { usesEngine } from './models/away.mjs';
import { plainPicture } from './rules.mjs';
import { allDoctorLines, DOCTORS } from './seams.mjs';
import { installServices, serviceState, startService } from './services.mjs';

export const ensureMachineFile = () => {
  mkdirSync(HOME, { recursive: true, mode: 0o700 });
  if (!existsSync(MACHINE_FILE)) writeFileSync(MACHINE_FILE, machineTemplate(readFileSync(join(APP, 'templates/peer.yaml'), 'utf8')), { mode: 0o600 });
};

const hasSimulator = (name) => run('xcrun', ['simctl', 'list', 'devices', 'available']).text.includes(`${name} (`);
// A runtime may accept no ordinary iPhone: only the creation tells.
const createSimulator = (name) => {
  const { runtimes, devicetypes } = JSON.parse(must('xcrun', ['simctl', 'list', '-j', 'runtimes', 'devicetypes', 'available']));
  const phones = devicetypes.filter((d) => /^iPhone \d+( Pro)?$/.test(d.name)).reverse().slice(0, 6);
  return runtimes.filter((r) => /iOS/.test(r.identifier)).reverse().some((r) => phones.some((t) => run('xcrun', ['simctl', 'create', name, t.identifier, r.identifier]).code === 0));
};

const setupProject = async (name) => {
  useProject(name);
  const { repo, base, forge } = policy(); cloneProject(name);
  if (!projectFile()) {
    let found; let text = null;
    try { ({ found, text } = starterIn(P.clone)); } catch (e) { if (!(e instanceof Stop)) throw e; say(`${name}: ${e.message}`); }
    writeFileSync(join(P.root, 'project.yaml'), text ?? readFileSync(join(APP, 'templates/project.yaml')));
    say(`${name}: no .peer/project.yaml in the repository, a starter was written: ${join(P.root, 'project.yaml')}${text ? ` (${found.map((k) => k.kind).join(', ')})` : ''}`);
    if (text) { writeFileSync(join(P.root, 'peer-ci.yml'), workflowFor(base)); say(`${name}: its checks for GitHub's machines, to commit as .github/workflows/peer-ci.yml: ${join(P.root, 'peer-ci.yml')}`); }
  }
  const { issues } = project();
  if (forge === 'github') run('gh', ['label', 'create', issues.priority_label, '-R', repo, '--color', '5319E7', '--description', 'Peer takes it first']);
  for (const sim of simulatorNames()) {
    if (OS !== 'macos') { say(`${name}: ${sim} is an iOS simulator, only a Mac has them`); continue; }
    if (hasSimulator(sim)) continue;
    if (!createSimulator(sim)) stop(`no iOS runtime accepts an iPhone for "${sim}": xcodebuild -downloadPlatform iOS`);
    say(`${name}: simulator ${sim} created`);
  }
  await ensureAccount();
  say(`${name}: ready`);
};

// WHAT PEER IS HERE, chosen when it is installed. A companion works by itself and has its page; a backend waits for commands.
// The choice writes ordinary settings, each of which may be changed after. Only this file reads `mode`.
export const MODES = { companion: 'an AI companion: it works by itself, day and night, and you follow and steer it from its page', backend: 'a backend: nothing runs by itself and no page listens, you or your scripts give each command' };
const PAGE = 8012;
export const chooseMode = (mode) => {
  if (!Object.hasOwn(MODES, mode)) stop(`usage: peer setup [${Object.keys(MODES).join('|')}]`);
  const { api, dashboard, engine } = machine(); const port = [PAGE, PAGE + 1, PAGE + 2].find((p) => p !== api.port && p !== engine.port);
  const wanted = mode === 'companion' ? { 'dashboard.port': dashboard.port || port, 'dashboard.write': true, 'dashboard.machine': true } : { 'dashboard.port': 0 };
  setValue('mode', mode); Object.entries(wanted).forEach(([key, value]) => setValue(key, String(value)));
  say(`this machine is ${MODES[mode]}`);
};
const askMode = async ({ input = process.stdin, output = process.stdout } = {}) => {
  if (!input.isTTY) return say('not chosen yet, what Peer is here: "peer setup companion" or "peer setup backend"');
  const line = createInterface({ input, output });
  try {
    console.log(`\nWhat is Peer on this machine?\n  1  ${MODES.companion}\n  2  ${MODES.backend}\n"peer setup companion" and "peer setup backend" change it later.\n`);
    for (;;) { const said = (await line.question('1 or 2: ')).trim().toLowerCase(); const mode = { 1: 'companion', 2: 'backend' }[said] ?? said; if (Object.hasOwn(MODES, mode)) return chooseMode(mode); }
  } finally { line.close(); }
};
export const nextSteps = ({ mode, projects }) => {
  const add = Object.keys(projects).length === 0 ? ['peer init "My project"   start a project on this machine, from nothing', 'peer init owner/name     add one that is at GitHub'] : [];
  if (mode === 'companion') return [...add, 'peer start               work day and night, with its page', 'peer dashboard           the address of the page: your work, and Sonde for the machine'];
  if (mode === 'backend') return [...add, 'peer talk "<request>"    ask for something', 'peer run <issue>         do one issue now', 'peer make <kind> "<…>"   make one file', 'peer help                every command'];
  return [...add, 'peer start               work day and night', 'peer help                the rest'];
};

export const setup = async (mode) => {
  if (platform().refuses) stop(platform().refuses);
  ensureMachineFile();
  machine();
  // Asked first: the model takes a while to come.
  if (mode !== undefined) chooseMode(mode); else if (!machine().mode) await askMode();
  for (const name of Object.keys(machine().projects)) await setupProject(name);
  installServices();
  await startService('engine');
  say('waiting for the model (the first time, it downloads several GB)');
  for (let i = 0; !(await engineReady({ seconds: 20 })); i += 1) { if (i > 240) stop(`the model does not start: ${join(LOGS, 'engine.log')}`); await sleep(15_000); }
  say('the model answers');
  const now = machine();
  // Chosen as a companion, it starts to work: nobody has to know one more command. A backend waits.
  if (now.mode === 'companion') { await startService('loop'); say('it works from now on: "peer pause" makes it wait, "peer stop" stops it'); }
  if (now.mode === 'backend' && serviceState('loop') === 'running') say('it still works by itself: "peer stop" ends that');
  console.log(`\n  peer doctor              check everything\n${nextSteps(now).map((l) => `  ${l}`).join('\n')}\n`);
};

// `said`: owner/name at GitHub, the address of a repository anywhere else, or the name of a project that does not exist yet.
export const init = async (said, base, { kind, from, about } = {}) => {
  said ??= from && basename(resolve(from));
  if (!said) stop(`usage: peer init "<name>" [--kind ${Object.keys(STARTS).join('|')}] [--from <folder>] | <owner/name> [branch] | <git address> [branch]`);
  ensureMachineFile();
  const repo = /^(?:https:\/\/|(?:ssh:\/\/)?git@)github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(said)?.[1] ?? said;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) {
    const far = /[/\\:]/.test(repo); if (far && (kind || from)) stop('--kind and --from start a project on this machine: give it a name, not an address');
    const made = far ? addRemote(repo, base) : createProject(repo, { kind: kind ?? 'web', from, about, ...(base && { base }) });
    await setupProject(made); return say(far ? `next: "peer doctor", then "peer talk -p ${made}"` : `next: "peer talk -p ${made}" to ask for something; "peer connect -p ${made}" when it should go to GitHub or to a git server`);
  }
  if (kind || from) stop('--kind and --from start a project on this machine: give it a name, not owner/name');
  const branch = base ?? gh('repo', 'view', repo, '--json', 'defaultBranchRef', '-q', '.defaultBranchRef.name');
  const name = repo.split('/')[1].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (!machine().projects[name]) setValue(`projects.${name}`, JSON.stringify({ repo, base: branch }));
  await setupProject(name);
  say(`next: describe it in ${projectFile()}, then "peer doctor"`);
};

// Asked about a picture made here, whose answer cannot be guessed from the words.
// A model that thinks first needs room before its one word.
const seesPictures = async (agent) => {
  const [name, rgb] = [['red', [230, 0, 0]], ['green', [0, 160, 0]], ['blue', [0, 0, 230]]][Math.floor(Math.random() * 3)];
  try {
    const r = await fetch(`${agent.url}/v1/chat/completions`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer local' }, signal: AbortSignal.timeout(180_000),
      body: JSON.stringify({ model: agent.model, max_tokens: 4000, messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: `data:image/png;base64,${plainPicture(rgb).toString('base64')}` } }, { type: 'text', text: 'Which colour fills this picture? One English word.' }] }] }),
    });
    return r.ok && new RegExp(`\\b${name}\\b`, 'i').test((await r.json()).choices?.[0]?.message?.content ?? '');
  } catch { return false; }
};
// One model answers one request at a time here: silent while a task has it, it is at work, and nothing is broken.
export const modelSaid = ({ ready, busy }) => {
  if (ready) return { ok: true, text: 'the model generates' };
  if (busy) return { ok: null, text: 'the model is at work for a task, and had no answer to give within a minute: "peer status" says whether it moves' };
  return { ok: false, text: 'the model generates nothing: "peer logs engine"' };
};
const usesGithub = (m) => Object.values(m.projects).some((p) => (p.forge ?? 'github') === 'github');
export const connectText = () => {
  const needs = helpFor(accountsHere()); const all = Object.keys(machine().projects).map(placeOfProject);
  return [...all.map((p) => `  ${p.name.padEnd(20)}${p.where === 'here' ? 'on this machine only' : p.address}${p.where === 'github' ? '' : ', tasks and pull requests in Peer'}`), ...(all.length === 0 ? nextSteps(machine()).slice(0, 2).map((l) => `  ${l}`) : []),
    '', ...(needs.length === 0 ? ['  this machine is signed in to GitHub, and git knows who you are'] : needs.map((h) => `  · ${h.why}${h.run ? `\n      ${h.run}` : ''}`)),
    ...(all.some((p) => p.where === 'here') ? ['', '  peer connect github -p <project>          a private repository of your account; --public opens it to everyone', '  peer connect <owner/name> -p <project>    that one', '  peer connect <git address> -p <project>   GitLab, Gitea, your own server: tasks and pull requests stay in Peer'] : [])].join('\n');
};
export const doctor = async () => {
  let missing = 0;
  const line = (ok, good, bad = good) => { console.log(`  ${ok ? '✓' : '✗'} ${ok ? good : bad}`); if (!ok) missing += 1; };
  const present = (tool) => which(tool) !== null;
  console.log('Machine');
  const m = machine();
  line(true, `${MACHINE_FILE} is valid`);
  const app = (...a) => run('git', ['-C', APP, ...a]);
  const asked = app('fetch', '-q', 'origin', '+refs/heads/main:refs/remotes/origin/main').code === 0;
  const behind = asked ? Number(app('rev-list', '--count', 'HEAD..origin/main').text) : 0;
  // An older Peer works: it is said, not counted as missing.
  console.log(`  ${asked && behind === 0 ? '✓' : '·'} ${!asked ? 'the latest version of Peer could not be read' : behind === 0 ? 'Peer is the latest' : `Peer is ${behind} change(s) behind: "peer update"`}`);
  const tools = [...new Set(Object.keys(m.projects).flatMap((n) => { useProject(n); const p = policy(); return p.flow.map((s) => agentNamed(s.agent).tool); }))].filter((t) => BUILT_IN.includes(t));
  const own = usesEngine(m);
  ['git', ...(usesGithub(m) ? ['gh'] : []), ...platform().needs, ...tools, ...(own ? [m.engine.serve.split(' ')[0]] : [])].forEach((t) => line(present(t), t, `${t} is missing`));
  const model = own ? modelSaid({ ready: await engineReady({ seconds: 60 }), busy: Boolean(activity()) }) : { ok: null, text: 'no work uses the model of this machine' };
  if (model.ok === null) console.log(`  · ${model.text}`); else line(model.ok, model.text, model.text);
  const eyes = Object.keys(m.projects).length > 0 && agentNamed();
  // A question to a provider is paid: nobody asks it at each look.
  if (eyes?.provider) console.log(`  · ${eyes.entry} is at the provider "${eyes.provider.name}"${eyes.vision ? ', and sees pictures, as peer.yaml says' : ''}: "peer models test ${eyes.entry}" asks it something`);
  else if (eyes?.vision) line(await seesPictures(eyes), 'the model sees pictures', 'the model does not see pictures: "peer logs engine", or remove --language-only from engine.serve');
  else if (eyes) console.log('  – the model does not see pictures: remove --language-only from engine.serve');
  if (own) line(serviceState('engine') === 'running', 'engine service', 'engine service is off: "peer start"');
  (await allDoctorLines()).forEach((l) => line(l.ok, l.good, l.bad));
  // What is not set up stops nothing here: it is said with the gesture that sets it up.
  helpFor(accountsHere()).forEach((h) => console.log(`  · ${h.why}${h.run ? `: ${h.run}` : ''}`));
  for (const name of Object.keys(m.projects)) {
    console.log(name);
    useProject(name);
    try {
      const file = projectFile();
      const p = project();
      line(true, `${file} is valid`);
      line(Object.keys(p.zones).length > 0, `zones: ${Object.keys(p.zones).join(', ')}`, 'no zone described: Peer would check nothing, so it refuses to work');
      const at = reachOf(name); line(at.ok, at.text);
      for (const [server, s] of Object.entries(p.acceptance?.servers ?? {})) {
        const wrong = cannotRefuse(server, s); if (wrong) { line(false, '', wrong); continue; }
        const code = await fetch(s.health ?? s.url, { signal: AbortSignal.timeout(15_000) }).then((r) => r.status, (e) => e.message);
        line(code >= 200 && code < 400, `${server} server${s.read_only ? ` (read only${platform().sandbox.denies ? `; the sandbox refuses it ${platform().sandbox.denies}` : ''})` : ''}`, `${server} server: ${code}`);
      }
      simulatorNames().forEach((s) => line(hasSimulator(s), `simulator ${s}`, `simulator ${s} is missing: "peer setup"`));
    } catch (e) { line(false, '', e.message); }
  }
  if (missing > 0) stop(`${missing} point(s) to settle`);
  console.log('\nEverything is ready.');
};
// The part of the check-up that asks nothing of the model, the network or GitHub: a page may ask for it again and again.
// The fleet's part is left out, since it asks the other machines. → [{ ok, text }]
export const quickCheck = async () => {
  const m = machine();
  const line = (ok, good, bad = good) => ({ ok: Boolean(ok), text: ok ? good : bad }); const own = usesEngine(m);
  const each = await allDoctorLines(DOCTORS.filter((f) => f !== './fleet.mjs'));
  return [
    line(true, 'peer.yaml is valid'),
    ...['git', ...(usesGithub(m) ? ['gh'] : []), ...platform().needs, ...(own ? [m.engine.serve.split(' ')[0]] : [])].map((t) => line(which(t) !== null, t, `${t} is missing`)),
    ...[...(own ? [['engine', 'the model server']] : []), ['loop', 'the loop']].map(([name, words]) => line(serviceState(name) === 'running', `${words} runs`, `${words} is off: "peer start"`)),
    ...each.map((l) => line(l.ok, l.good, l.bad)),
    ...Object.keys(m.projects).map((name) => {
      useProject(name);
      try { return line(Object.keys(project().zones).length > 0, `${name}: its description is valid`, `${name}: no zone described: Peer would check nothing, so it refuses to work`); } catch (e) { return line(false, '', `${name}: ${e.message}`); }
    }),
  ];
};

// Each agent of the flow writes a file, runs a command and gives its answer.
export const testAgents = async (only) => {
  fetchBase(); ensureWorkTree();
  if (only && !Object.hasOwn(policy().agents, only)) stop(`agent: ${Object.keys(policy().agents).join(' or ')}`);
  // The same agent counts twice when a step gives it another model.
  // The trial is a command that no project lists: it is played without the lists.
  const free = { free: true };
  const all = only ? [agentNamed(only, undefined, free)] : policy().flow.map((s) => agentNamed(s.agent, s.model, free));
  for (const agent of all.filter((a, i) => all.findIndex((b) => b.name === a.name && b.model === a.model) === i)) {
    const { name } = agent;
    if (!(await serve(agent))) stop('the model generates nothing');
    prepareSandbox(agent);
    freshNotes();
    const start = Date.now();
    const r = await callAgent(agent, 'Run the shell command `echo $((6*7)) > .peer-task/try.txt`, then read that file. Finish with one line holding DONE followed by the number you read.', { title: 'try', minutes: 6, trace: join(taskFolder(0), 'try.log') });
    const read = readFromAgent('try.txt')?.trim();
    const ok = r.code === 0 && read === '42' && /DONE\W+42/.test(r.output);
    say(`${name} (${agent.tool}, ${agent.model}): ${ok ? 'works' : 'FAILED'} in ${Math.round((Date.now() - start) / 1000)} s`);
    if (!ok) stop(`code ${r.code}, file "${read}"\n${r.output.slice(-1200)}`);
  }
};
