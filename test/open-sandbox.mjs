// For tests whose agents are scripts written in the test itself: the same commands, without the sandbox and the lock of
// this system. It lets the whole pipeline be tested anywhere. What the sandbox refuses is tested elsewhere, in the real one. What was asked of the sandbox stays beside the task, for a test to read.
// First: whether the real sandbox is here is asked before it is replaced below.
import './real-sandbox.mjs';
import { writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { use } from '../src/platform.mjs';
import { signalGroup } from '../src/platform/common.mjs';

use({
  lock: (file, seconds, argv) => argv,
  sandbox: { kind: 'open, for tests', problem: () => null, wrap: ({ cmd, ...where }) => { writeFileSync(join(where.state, `asked-${basename(where.box)}${where.locked ? '-locked' : ''}.json`), JSON.stringify(where)); return [cmd[0], cmd.slice(1)]; }, strays: () => [], leave: (pid) => signalGroup(pid, 'SIGTERM') },
});
