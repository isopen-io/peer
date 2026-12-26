// THE MACHINE'S OWN WAYS: the only place that knows which system this is. The rest of Peer asks here.

import { release } from 'node:os';

export const SYSTEMS = { darwin: 'macos', linux: 'linux', win32: 'windows' };
// PEER_OS is for the tests: another system's ways are read here with programs that stand in for its own.
export const OS = process.env.PEER_OS ?? SYSTEMS[process.platform] ?? 'linux';
export const WSL = OS === 'linux' && /microsoft/i.test(release());

const FILES = { macos: 'darwin', linux: 'linux', windows: 'windows' };
let ways = (await import(`./platform/${FILES[OS] ?? 'linux'}.mjs`)).default;
export const platform = () => ways;
// Another set of ways, for a test. Returns the one before.
export const use = (others) => { const before = ways; ways = { ...before, ...others }; return before; };

// Said by `peer doctor`: → [{ ok, good, bad }].
export const doctorLines = () => [];
