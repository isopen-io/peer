// For tests whose agents are scripts written in the test itself: the same commands, without nono, lockf and the macOS
// kernel. It lets the whole pipeline be tested anywhere. What the sandbox refuses is tested elsewhere, in the real one.
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';

const { spawn, spawnSync } = childProcess;
const open = (cmd, args) => {
  if (cmd === '/usr/bin/lockf') return open(args[4], args.slice(5));
  if (cmd !== 'nono') return [cmd, args];
  const rest = args.slice(args.indexOf('--') + 1);
  return [rest[0], rest.slice(1)];
};
childProcess.spawn = (cmd, args, options) => spawn(...open(cmd, args), options);
childProcess.spawnSync = (cmd, args, options) => (args?.some?.((a) => String(a).endsWith('sandboxed.py')) ? { status: 0, stdout: '', stderr: '' } : spawnSync(cmd, args, options));
syncBuiltinESMExports();
