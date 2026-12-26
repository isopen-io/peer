// THE MACHINE'S OWN WAYS: the only place that knows which system this is. The rest of Peer asks here.

import { release } from 'node:os';

export const SYSTEMS = { darwin: 'macos', linux: 'linux', win32: 'windows' };
// PEER_OS is for the tests: another system's ways are read here with programs that stand in for its own.
export const OS = process.env.PEER_OS ?? SYSTEMS[process.platform] ?? 'linux';
export const WSL = OS === 'linux' && /microsoft/i.test(release());

const FILES = { macos: 'darwin', linux: 'linux', windows: 'windows' };
// What each one answers:
//   name, plug        how a person calls this machine, and is asked to plug it in
//   refuses           null, or why nothing of a project may run here
//   needs             the programs without which nothing starts
//   shell             { program, lang, path: folders, env: (box) → what tools need in the sandbox }
//   lock              (file, seconds, argv) → argv that waits its turn; it answers 75 when the turn never came
//   processes         { command: (pid), table: () → [[pid, parent]] }
//   sandbox           { kind, denies, problem: () → null or what to do, wrap: (request) → [program, arguments],
//                       closes: () → false when it is known that one port cannot be closed to it,
//                       strays: (marks, outside) → pids, leave: (pid) }
//   service           { installed, state, install, start, stop, restart, remove: (name), note }
//   power, alert      () → { battery: null | { percent, plugged }, hot }, (text) → { code }
//   secret            { get, has, put, how: (account, name) }
let ways = (await import(`./platform/${FILES[OS] ?? 'linux'}.mjs`)).default;
export const platform = () => ways;
// Without it nothing keeps the code of one task away from the application that another is testing: one at a time then.
export const closesPorts = () => ways.sandbox.closes?.() !== false;
// Another set of ways, for a test. Returns the one before.
export const use = (others) => { const before = ways; ways = { ...before, ...others }; return before; };

// Said by `peer doctor`: → [{ ok, good, bad }].
const NAMES = { macos: 'macOS', linux: 'Linux', windows: 'Windows' };
export const doctorLines = () => {
  const { sandbox } = ways; const wrong = sandbox.problem();
  return [{ ok: true, good: `system: ${NAMES[OS] ?? OS}${WSL ? ' in WSL2' : ''}, ${release()}` }, { ok: !wrong, good: `sandbox: ${sandbox.kind}`, bad: `sandbox: ${wrong}` },
    ...(closesPorts() ? [] : [{ ok: true, good: 'this kernel cannot close single ports (Linux 6.7 can): one task at a time whatever limits.writers says, a check for another machine takes its turn, and "peer talk" waits for the task to end' }])];
};
