// THE COMMAND LINE. `peer help` lists everything. What the services call is in src/node.mjs.

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { stringify } from 'yaml';
import { smoke } from '../../acceptance.mjs';
import { BUILT_IN } from '../../agents.mjs';
import { bench } from '../../bench.mjs';
import { investigate, reviewBranch } from '../../beside.mjs';
import { benchFaces } from '../../bench-faces.mjs';
import { benchMusic } from '../../bench-music.mjs';
import { getValue, HOME, isForeign, machine, MACHINE_FILE, removeValue, setValue, stop } from '../../config.mjs';
import { others } from '../../elsewhere.mjs';
import { help } from './help.mjs';
import { alone, APP, engineReady, gh, LOGS, P, policy, project, readTask, reapOrphans, run, say, taskFolder, usePart, useProject } from '../../host.mjs';
import { candidates, pause, remind, resume, retry } from '../../loop.mjs';
import { make, tryModel, planMake } from '../../make.mjs';
import { checkMarks, testMarks } from '../../marks.mjs';
import { addFrom, addModel, listModels, testModels } from '../../measures.mjs';
import { closeTask, designProject, draftIssue, openIssue, readIssue } from '../../pipeline.mjs';
import { fleetText } from '../../fleet.mjs';
import { runHere } from '../../lanes.mjs';
import { reviewTask } from '../../pulls.mjs';
import { flowText, moveWords, whoChose, workText } from '../../graph.mjs';
import { tell } from '../../mind/said.mjs';
import { memoryFile } from '../../mind/work.mjs';
import { flowFor, flowNow } from '../../proven.mjs';
import { shapeText } from '../../shape.mjs';
import { holdTask, issuesHere, journalHere, sendBack, walkHere, waysBack } from '../../steer.mjs';
import { spent } from '../../status.mjs';
import { memoryCommand, mindCommand } from './mind.mjs';
import { status } from './status.mjs';
import { baseSha } from '../../standing.mjs';
import { lastLead, lead } from '../../lead.mjs';
import { projectState, showLead, takeSteps } from './project.mjs';
import { HANDS, nameIn, WRITERS } from '../../slots.mjs';
import { apiHelp } from '../api.mjs';
import { answerAll } from '../../clarify.mjs';
import { OS, platform } from '../../platform.mjs';
import { isRequest, KIND_WORDS, nameOf, notReady } from '../../rules.mjs';
import { approveProduction, advanceProduction, productionOf } from '../../productions.mjs';
import { requestOf, requests, standIn } from '../../requests.mjs';
import { removeServices, SERVICES, startService, stopService } from '../../services.mjs';
import { agree, drop, showGoal, talk } from './talk.mjs';
import { approve, newProduction, produce, wayOfProduction } from '../../studio.mjs';
import { mediaFor } from '../../assets.mjs';
import { toolboxCommand } from '../../toolbox.mjs';
import { toolsCommand } from '../../workshop.mjs';
import { voiceCommand } from '../../voices.mjs';
import { sync } from '../../sync.mjs';
import { homeOrigin, linkProject } from '../../projects.mjs';
import { pullCommand } from './pulls.mjs';
import { connectText, doctor, init, setup, testAgents } from '../../setup.mjs';

const argv = process.argv.slice(2);
const flag = (name) => { const i = argv.indexOf(name); if (i < 0) return undefined; const [, value] = argv.splice(i, 2); return value ?? stop(`${name} needs a value`); };
const interactive = (cmd, args, options = {}) => { const r = spawnSync(cmd, args, { stdio: 'inherit', ...options }); if (r.error) stop(r.error.message); process.exitCode = r.status ?? 1; };

const ENGINE = ['setup', 'start', 'run', 'talk', 'draft', 'design', 'lead', 'review', 'bench', 'make', 'mark', 'new', 'produce', 'test-agent', 'smoke', 'chat', 'update', 'upgrade'];
// Each slot knows its own sandboxes: one that was used is asked to empty them.
const reapOthers = () => [...WRITERS.slice(1), HANDS].filter((s) => existsSync(join(HOME, nameIn('box/code', s)))).forEach((s) => { const r = run(process.execPath, [join(APP, 'src/cli.mjs'), 'reap'], { env: { ...process.env, PEER_SLOT: String(s) } }); if (r.code !== 0) say(`slot ${s}: ${r.output.trim()}`); });

const choose = (named, { optional = false } = {}) => {
  const { projects } = machine();
  const names = Object.keys(projects);
  if (named) return useProject(named);
  if (names.length === 0) return optional ? null : stop('no project yet: peer init "My project", or peer init owner/name');
  const remote = run('git', ['remote', 'get-url', 'origin']).text.replace(/\.git$/, '').toLowerCase();
  const here = names.find((n) => projects[n].forge === 'peer' && [projects[n].origin, homeOrigin(n)].some((o) => o && o.replace(/\.git$/, '').toLowerCase() === remote))
    ?? names.find((n) => remote.endsWith(`/${projects[n].repo.toLowerCase()}`) || remote.endsWith(`:${projects[n].repo.toLowerCase()}`));
  if (!here && optional) return null;
  return useProject(here ?? (names.length === 1 ? names[0] : stop(`which project? -p ${names.join(' | -p ')}`)));
};

// The graph of the flow and of the issues, or the way one task went on it.
const graphOfProject = () => {
  let media = false; try { media = Boolean(mediaFor()); } catch { /* the project file is read, and its faults said, elsewhere */ }
  console.log(flowText(flowNow(), { media }));
  const { limits, most, large } = policy().loops; const set = shapeText({ limits });
  console.log(`limits     ${set ? `${set}, from "loops" in peer.yaml` : 'those of the flow'}; ${large.from > 0 ? `from ${large.from} criteria on, ${shapeText({ limits: large.limits })}; ` : ''}your words change them, up to ${most}: "at most 8 reviews of the integration"`);
  const g = issuesHere(); if (!g) return console.log('\nissues     not read yet: "peer next", or the loop, reads them');
  const list = (all) => all.slice(0, 12).map((n) => `#${n}`).join(', ') + (all.length > 12 ? `, and ${all.length - 12} more` : '');
  const waves = [...new Set(g.issues.map((i) => i.wave))].filter((w) => w !== null).sort((a, b) => a - b);
  return console.log(['', `issues     ${g.issues.length} open, read ${new Date(g.at).toLocaleString()}`, ...waves.map((w) => `  ${w === 0 ? 'wait for nobody' : `after ${w} other${w > 1 ? 's' : ''} in a row`}: ${list(g.issues.filter((i) => i.wave === w).map((i) => i.number))}`),
    ...(g.longest.length > 1 ? [`  longest row: ${g.longest.map((n) => `#${n}`).join(' → ')}`] : []), ...(g.circles.length > 0 ? [`  WAIT FOR EACH OTHER, so none will ever start: ${list(g.circles)}. Correct their "Depends on"`] : [])].join('\n'));
};
const walkLine = (w) => `${spent(w.seconds * 1000)} of work, ${w.returns} time(s) back${w.seconds > 0 ? `, ${Math.round((100 * w.again) / w.seconds)} % of it in steps played again` : ''}`;
// A film or a piece of music, by its folder or its request.
const graphOfProduction = (name, folder) => { const { graph, walk, stage, title } = wayOfProduction(folder); console.log([`${name}, "${title}", at ${stage}: ${walkLine(walk)}`, workText(graph, walk), ...walk.moves.map((m) => `  ${m.from}: ${moveWords(m)}, ${m.times} time(s)`)].join('\n')); };
const choseLine = ({ mind, other, flow }) => (mind + flow === 0 ? [] : [`chosen by  its mind ${mind} time(s), ${other} of them not simply the next step of the flow${flow > 0 ? `; the flow alone ${flow} time(s), when nobody answered` : ''}: peer mind says why`]);
const graphOfTask = (n) => {
  const whole = isRequest(n) && requests(P.name).find((r) => r.number === n && r.proposal?.goal && r.status === 'accepted'); if (whole) return console.log(showGoal(whole));
  const made = isRequest(n) && readTask(n).work !== 'production' && requests(P.name).find((r) => r.number === n && r.kind && r.status === 'accepted'); if (made) { usePart(made.part); return graphOfProduction(n, productionOf(P.name, made).folder); }
  const t = readTask(n); const { stage, shape } = t; const w = walkHere(n); const ways = waysBack(n); const own = shapeText(shape);
  console.log([flowText(flowFor(t), { media: stage === 'assets', shape }), ...(own ? [`limits     ${own}${shape.revision > 1 ? `, revision ${shape.revision}` : ''}`] : []), '', `${nameOf(n)} at ${stage}: ${walkLine(w)}`,
    ...Object.entries(w.steps).map(([name, s]) => `  ${name.padEnd(14)}${s.times} time(s), ${spent(s.seconds * 1000)}${s.refused ? `, refused ${s.refused}` : ''}`),
    ...w.moves.filter((m) => !['next', 'skip', 'made'].includes(m.by)).map((m) => `  ${m.from}: ${moveWords(m)}, ${m.times} time(s)`), ...choseLine(whoChose(journalHere(n))), ...(ways.length > 0 ? [`peer back ${n} ${ways.join('|')} "<what is wrong>" sends it back with your words`] : [])].join('\n'));
};
const taskNamed = (n) => (n === undefined || isRequest(n) ? n : /^#?[1-9]\d*$/.test(n) ? Number(n.replace('#', '')) : stop(`--about: the number of an issue, or a request such as r3, not "${n}"`));
export const main = async () => {
  // All its words are those of the tool: none is read here.
  if (argv[0] === 'sonde') { process.exitCode = await (await import('../../../tools/sonde/index.mjs')).main(argv.slice(1)); return; }
  // What follows "--" belongs to the program that is watched.
  if (argv[0] === 'observe') return (await import('./observe.mjs')).observeCommand(argv.slice(1), { alone, sonde: async (words) => (await import('../../../tools/sonde/index.mjs')).main(words) });
  const named = flag('-p') ?? flag('--project');
  const approved = flag('--native');
  const listed = flag('--assets');
  const script = flag('--script');
  const part = flag('--part');
  const passes = argv[0] === 'bench' ? flag('--passes') : undefined;
  const musicModel = argv[0] === 'bench' && argv[1] === 'music' ? flag('--model') : undefined;
  // Only `make` knows these: anywhere else, they belong to the request.
  const choices = argv[0] === 'make' ? { name: flag('--model'), out: flag('--out'), seed: flag('--seed'), lyrics: flag('--lyrics'), image: flag('--image'), from: flag('--from'), voice: flag('--voice') } : {};
  const voice = argv[0] === 'voice' ? { consent: flag('--consent'), words: flag('--words'), about: flag('--about'), project: named } : {};
  const pictures = [];
  while (argv[0] === 'talk' && argv.includes('--image')) pictures.push(resolve(flag('--image')));
  const given = []; while (argv[0] === 'talk' && argv.includes('--file')) given.push(flag('--file') ?? '');
  const isKind = (k) => { const i = argv.indexOf(`--${k}`); if (argv[0] !== 'talk' || i < 0) return false; argv.splice(i, 1); return true; };
  const kinds = ['film', 'music'].filter(isKind); const apart = isKind('apart');
  const effort = ['talk', 'review', 'retry'].includes(argv[0]) ? flag('--effort') : undefined;
  const about = argv[0] === 'talk' ? taskNamed(flag('--about')) : undefined;
  if (kinds.length > 1) stop('--film or --music, not both');
  // A runner has neither settings nor projects.
  const inCi = argv[0] === 'ci' ? { job: flag('--job'), file: flag('--file'), base: flag('--base') } : {};
  const take = argv[0] === 'approve' ? flag('--take') : undefined;
  const to = argv[0] === 'approve' ? flag('--to') : undefined;
  const starting = argv[0] === 'init' ? { kind: flag('--kind'), from: flag('--from'), about: flag('--about') } : {};
  const provider = argv[0] === 'models' && argv[1] === 'add' ? flag('--provider') : undefined;
  const zones = argv[0] === 'give' ? flag('--zones') : undefined;
  const open = ['connect'].includes(argv[0]) && argv.includes('--public'); if (open) argv.splice(argv.indexOf('--public'), 1);
  const [command, ...args] = argv;
  const inProject = (work) => () => { choose(named); if (part) usePart(part); return work(); };
  // Outside any project, the machine's own models serve.
  const chooseModels = () => { choose(named, { optional: true }); if (part) { if (!P) stop('--part needs a project: -p <name>'); usePart(part); } };
  // A task is named by its issue, or by the request it comes from.
  const task = () => (isRequest(args[0]) ? args[0] : issue());
  const software = () => { const n = task(); if (isRequest(n)) { const { kind, deliver } = requestOf(P.name, n); if (kind && !deliver) stop(`${n} is a ${KIND_WORDS[kind]}: peer produce ${n}, peer approve ${n} or peer drop ${n}`); } return n; };
  const issue = () => (/^[1-9]\d*$/.test(args[0] ?? '') ? Number(args[0]) : stop(`usage: ${help(command).split('\n')[0]}`));
  const label = (action, done) => { const n = issue(); gh('issue', 'edit', String(n), '-R', P.repo, `--${action}-label`, project().issues.priority_label); say(`#${n} ${done}`); };

  const commands = {
    help: () => console.log(help(args[0])),
    // daily
    status: () => status({ watch: args.includes('--watch') || args.includes('-w') }), pause, resume,
    logs: () => {
      if (/^\d+$/.test(args[0] ?? '') || isRequest(args[0])) {
        choose(named);
        const folder = taskFolder(task());
        const last = readdirSync(folder).filter((f) => f.endsWith('.log')).map((f) => join(folder, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0] ?? stop('this task has no log yet');
        say(last);
        return interactive('tail', ['-n', '60', '-F', last]);
      }
      return interactive('tail', ['-n', '60', '-F', join(LOGS, `${args[0] === 'engine' ? 'engine' : 'loop'}.log`)]);
    },
    start: async () => {
      if (args[0]) {
        const m = machine();
        if (![...BUILT_IN, ...Object.keys(m.tools)].includes(args[0])) stop(`tool: ${[...BUILT_IN, ...Object.keys(m.tools)].join(', ')}`);
        Object.keys(m.agents).filter((a) => !isForeign(m.agents[a])).forEach((a) => setValue(`agents.${a}.tool`, args[0]));
      }
      for (const s of SERVICES) await startService(s);
      await status();
    },
    stop: async () => { ['loop', 'engine'].forEach(stopService); await new Promise((r) => setTimeout(r, 2000)); reapOrphans(); reapOthers(); say('stopped; "peer start" goes on'); },
    // tasks
    next: inProject(async () => { const asked = requests(P.name); const stand = standIn(P.name, asked); asked.filter((r) => r.status === 'accepted' && !r.proposal.goal && (r.kind ? productionOf(P.name, r).step === 'studio' : !readTask(r.number).branch)).map((r) => ({ ...r, ...stand(r) })).filter((r) => r.piece?.state !== 'blocked').sort((a, b) => Number(a.piece?.waits.length > 0) - Number(b.piece?.waits.length > 0)).forEach((r) => console.log(`${r.number}  ${r.piece?.waits.length > 0 ? `(after ${r.piece.waits.join(', ')}) ` : ''}${r.proposal.title.slice(0, 110)}`)); const list = await candidates(); console.log(list.slice(0, 15).map((i) => `#${i.number}  ${i.title.slice(0, 110)}`).join('\n') || 'no issue is ready'); if (list.length > 15) console.log(`… and ${list.length - 15} more`); }),
    add: inProject(() => label('add', 'goes first')), remove: inProject(() => label('remove', 'is no longer first')),
    check: inProject(() => { const n = software(); const reasons = notReady(readIssue(n), project().issues); if (reasons.length > 0) stop(`${nameOf(n)} is not ready:\n- ${reasons.join('\n- ')}`); say(`${nameOf(n)} is ready`); }),
    run: inProject(() => alone(() => runHere(software(), approved, { between: answerAll, assets: listed, script }))),
    graph: () => { if (args[0] && existsSync(join(args[0], 'production.yaml'))) { chooseModels(); return graphOfProduction(args[0], args[0]); } return inProject(() => (args[0] ? graphOfTask(task()) : graphOfProject()))(); }, back: inProject(() => sendBack(task(), args[1], args.slice(2).join(' '))),
    mind: inProject(() => mindCommand(task())), tell: inProject(() => tell(task(), args.slice(1).join(' '))), memory: inProject(() => memoryCommand(args, memoryFile())),
    hold: inProject(() => holdTask(task(), args.slice(1).join(' '))), give: inProject(async () => { const n = task(); if (!args[1]) stop(`usage: ${help('give').split('\n')[0]}`); await (await import('../../team/share.mjs')).giveByHand(n, args[1], { zones: zones === undefined ? null : zones.split(','), words: args.slice(2).join(' ') }); }),
    retry: inProject(() => retry(task(), { effort })), remind: inProject(() => remind(task(), args[1])), close: inProject(async () => { await others; return closeTask(software()); }),
    draft: inProject(() => investigate(() => draftIssue(args.join(' ')))), open: inProject(() => openIssue(args[0], args[1])),
    design: inProject(() => investigate((again) => designProject(args.join(' '), { again }))),
    project: inProject(() => projectState(args[0])),
    lead: inProject(() => (args[0] === 'take' ? takeSteps(args.slice(1)) : args.length === 0 && lastLead()?.next.length > 0 && lastLead().sha === baseSha() ? showLead() : investigate(async (again) => { await lead(args.join(' '), { again }); showLead(); }))),
    // A number is a task whose pull request is open; anything else is a branch.
    review: inProject(() => (/^#?[1-9]\d*$/.test(args[0] ?? '') || isRequest(args[0]) ? reviewTask(taskNamed(args[0]), { words: args.slice(1).join(' '), effort }) : effort === undefined ? investigate(() => reviewBranch(args[0]), { kind: 'review' }) : stop('--effort goes with an issue or a request: a branch gets one opinion'))),
    // The benches of music and of faces need no project.
    bench: () => { if (args[0] === 'faces') return benchFaces(args.slice(1)); if (args[0] !== 'music') return inProject(() => bench(args, passes))(); chooseModels(); return benchMusic(args.slice(1), { model: musicModel }); },
    // without an issue
    talk: inProject(() => talk(args, part, pictures, kinds[0], { about, apart, given, effort })), go: inProject(() => agree(args[0])), drop: inProject(() => drop(args[0])), api: () => console.log(apiHelp()),
    // from a phone
    remote: async () => (await import('../remote/remote.mjs')).remoteCommand(args),
    dashboard: async () => (await import('../console/dashboard.mjs')).dashboard(args),
    link: async () => (await import('../links/links.mjs')).linkCommand(args),
    team: async () => (await import('../team/team-command.mjs')).teamCommand(args, { project: named }),
    // models
    models: () => (args[0] === 'add' ? provider !== undefined ? addFrom(args[1], provider, args[2]) : alone(() => addModel(args[1], args[2], args[3]), { wait: true }) : ['try', 'test'].includes(args[0]) && args[1] ? alone(() => (args[0] === 'try' ? tryModel : testModels)(args[1]), { wait: true }) : args[0] ? stop(help('models').split('\n')[0]) : listModels()),
    keys: async () => (await import('./keys.mjs')).keysCommand(args),
    voice: () => { if (named) choose(named); return args[0] === 'add' ? alone(() => voiceCommand(args, voice), { wait: true }) : voiceCommand(args, voice); },
    tools: inProject(() => toolsCommand(args, P.name)),
    toolbox: () => { chooseModels(); return toolboxCommand(args); },
    make: () => {
      chooseModels(); planMake(args[0], args.slice(1).join(' '), choices);
      return alone(() => make(args[0], args.slice(1).join(' '), choices), { wait: true });
    },
    mark: () => {
      chooseModels();
      if (args[0] === 'check' && args.length === 2) return checkMarks(args[1]);
      if (args[0] === 'test') return alone(() => testMarks(args.slice(1)), { wait: true });
      return stop(`usage: ${help('mark').split('\n')[0]}`);
    },
    // music and films
    new: () => { chooseModels(); if (args.length > 3) stop(`the idea goes between quotes: ${help('new').split('\n')[0]}`); return alone(() => newProduction(args[0], args[1], args[2]), { wait: true }); },
    // A request names its folder: r3.
    approve: () => { if (!isRequest(args[0])) return to === undefined ? approve(args[0], { take }) : stop('--to brings a film or a track of a project to its repository: ask for it with peer talk --film or --music, or copy this file by hand'); choose(named); return approveProduction(P.name, args[0], { take, to }); },
    produce: () => {
      if (isRequest(args[0])) { choose(named); return alone(() => advanceProduction(args[0], { minutes: Infinity }), { wait: true }).then(() => undefined); }
      chooseModels(); return alone(() => produce(args[0]), { wait: true });
    },
    // any product
    kinds: async () => (await import('../../ci.mjs')).kinds(args[0]),
    ci: async () => { const jobs = args.includes('--jobs'); if (args.length > (jobs ? 1 : 0)) stop(help('ci').split('\n')[0]); return (await import('../../ci.mjs')).ci({ ...inCi, jobs }); },
    // setup
    init: () => init(args[0], args[1], starting), connect: () => { if (args.length === 0 && !open) return console.log(connectText()); choose(named); linkProject(P.name, args[0] ?? 'github', { open }); return undefined; }, pull: inProject(() => pullCommand(args)), setup: () => setup(args[0]), doctor,
    fleet: () => console.log(fleetText(machine())),
    config: () => {
      const [action, key, value] = args;
      if (!action) return console.log(`# ${MACHINE_FILE}, with the defaults filled in\n${stringify(machine())}`);
      if (action === 'path') return console.log(MACHINE_FILE);
      if (action === 'edit') { if (OS === 'windows') interactive(process.env.EDITOR ?? 'notepad', [MACHINE_FILE]); else interactive('/bin/sh', ['-c', `${process.env.VISUAL ?? process.env.EDITOR ?? 'nano'} "$0"`, MACHINE_FILE]); machine(); return say('valid; it applies at the next step'); }
      if (!key || (action === 'set' && value === undefined)) return stop(help('config').split('\n')[0]);
      if (action === 'get') { const v = getValue(key); return v === undefined ? stop(`${key} is not set`) : console.log(typeof v === 'object' ? stringify(v).trimEnd() : v); }
      if (action === 'set') { setValue(key, value); return say(`${key} = ${JSON.stringify(getValue(key))}, from the next step on`); }
      if (action === 'unset') { removeValue(key); return say(`${key} is back to its default`); }
      return stop(help('config').split('\n')[0]);
    },
    'test-agent': inProject(() => alone(() => testAgents(args[0]))), smoke: inProject(() => alone(() => smoke(args[0], args[1]))),
    sync: () => sync({ push: !args.includes('--pull') }),
    chat: async () => {
      const m = machine();
      if (!(await engineReady())) stop('the model does not answer: "peer start"');
      if (OS !== 'macos') stop(`"peer chat" opens Splash, which is for a Mac: point your tool at http://127.0.0.1:${m.engine.port}/v1, with "local" as its key`);
      interactive('splash', [args[0] ?? 'claude', '--port', String(m.engine.port)], { env: { ...process.env, SPLASH_API_KEY: 'local' } });
    },
    // bin/peer answers these two by itself, so that a Peer that no longer starts can be updated.
    ...Object.fromEntries(['update', 'upgrade'].map((word) => [word, () => interactive('/bin/bash', [join(APP, 'installer-peer.sh'), word], { env: { ...process.env, PEER_APP: APP } })])),
    uninstall: () => { removeServices(); reapOrphans(); reapOthers(); rmSync(join(homedir(), '.local/bin/peer'), { force: true }); say(`services and command removed; ${HOME} keeps your settings and the work`); },
  };
  if (command === undefined || ['-h', '--help'].includes(command)) return console.log(help());
  if (['-v', '--version'].includes(command)) return console.log(`peer ${run('git', ['-C', APP, 'describe', '--always', '--dirty']).text}`);
  if (!Object.hasOwn(commands, command)) return stop(`unknown command "${command}". "peer help" lists them all.`);
  // Where nothing of a project may run, the commands that would run it say so at once.
  if (platform().refuses && ENGINE.includes(command)) return stop(platform().refuses);
  return commands[command]();
};
