// For tests whose agents are scripts written in the test itself: the same commands, without the sandbox and the lock of
// this system. It lets the whole pipeline be tested anywhere. What the sandbox refuses is tested elsewhere, in the real one.
import { use } from '../src/platform.mjs';
import { signalGroup } from '../src/platform/common.mjs';

use({
  lock: (file, seconds, argv) => argv,
  sandbox: { kind: 'open, for tests', problem: () => null, wrap: ({ cmd }) => [cmd[0], cmd.slice(1)], strays: () => [], leave: (pid) => signalGroup(pid, 'SIGTERM') },
});
