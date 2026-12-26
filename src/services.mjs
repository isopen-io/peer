// THE SERVICES: launchd keeps the model and the loop alive, after a crash as after a restart of the Mac.

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { HOME, machine, same, stop } from './config.mjs';
import { activity, adopt, APP, besideWork, LOGS, PATH, run, say, served, serving, sleep, wanted } from './host.mjs';
import { engineFor, fill } from './rules.mjs';

export const SERVICES = ['engine', 'loop'];
const label = (name) => `io.isopen.peer.${name}`;
const domain = () => `gui/${process.getuid()}`;
const plist = (name) => join(homedir(), 'Library/LaunchAgents', `${label(name)}.plist`);
const xml = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;');

export const serviceState = (name) => (/state = running/.test(run('launchctl', ['print', `${domain()}/${label(name)}`]).output) ? 'running' : 'off');
export const installServices = () => {
  mkdirSync(LOGS, { recursive: true }); mkdirSync(join(homedir(), 'Library/LaunchAgents'), { recursive: true });
  SERVICES.forEach((name) => {
    // caffeinate: the Mac does not fall asleep while Peer works.
    const args = ['/usr/bin/caffeinate', '-is', process.execPath, join(APP, 'src/cli.mjs'), name];
    const log = join(LOGS, `${name}.log`);
    writeFileSync(plist(name), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>${label(name)}</string>
<key>ProgramArguments</key><array>${args.map((a) => `<string>${xml(a)}</string>`).join('')}</array>
<key>WorkingDirectory</key><string>${xml(HOME)}</string>
<key>EnvironmentVariables</key><dict><key>PATH</key><string>${xml(PATH)}</string><key>LANG</key><string>en_US.UTF-8</string><key>PEER_HOME</key><string>${xml(HOME)}</string></dict>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>30</integer><key>ExitTimeOut</key><integer>30</integer><key>ProcessType</key><string>Interactive</string>
<key>StandardOutPath</key><string>${xml(log)}</string><key>StandardErrorPath</key><string>${xml(log)}</string>
</dict></plist>
`);
  });
};
export const startService = async (name) => {
  if (!existsSync(plist(name))) stop('Peer is not set up: run "peer setup"');
  run('launchctl', ['enable', `${domain()}/${label(name)}`]);
  if (serviceState(name) === 'running') return;
  run('launchctl', ['bootout', `${domain()}/${label(name)}`]);
  await sleep(1000);
  const r = run('launchctl', ['bootstrap', domain(), plist(name)]);
  if (r.code !== 0) stop(`${name} does not start: ${r.output.trim()}`);
};
export const stopService = (name) => { run('launchctl', ['bootout', `${domain()}/${label(name)}`]); run('launchctl', ['disable', `${domain()}/${label(name)}`]); };
export const restart = (name) => run('launchctl', ['kickstart', '-k', `${domain()}/${label(name)}`]);
// The engine service lives for weeks: after an update it still runs the old code. It says which one it started with,
// and starts again when that has changed and nobody is using the model.
const engineCode = () => createHash('sha256').update(['agents', 'config', 'host', 'rules', 'services'].map((f) => readFileSync(join(APP, 'src', `${f}.mjs`), 'utf8')).join('\0')).digest('hex');
// The program behind the model, as its real file: Homebrew gives each version its own folder.
export const programOf = (engine) => { const name = engine?.serve?.trim().split(/\s+/)[0]; const file = name && PATH.split(':').map((d) => join(d, name)).find((f) => existsSync(f)); return file ? realpathSync(file) : ''; };
export const latestEngine = (engine = served()?.engine) => `${engineCode()} ${programOf(engine)}`;
export const refreshEngine = () => {
  if (serviceState('engine') !== 'running') return 'off';
  if (served()?.code === latestEngine()) return 'same';
  if (activity() || besideWork()) return 'busy';
  restart('engine');
  return 'restarted';
};
// What `peer update` plays last, with the new code.
export const updated = () => {
  machine();
  if (serviceState('loop') === 'running') return say('the loop and the model server follow by themselves, between two tasks');
  const done = refreshEngine();
  if (done === 'restarted') return say('the model server starts again with these versions');
  return done === 'busy' ? say('a command is using the model: once it ends, "peer stop" then "peer start" gives the model server these versions') : undefined;
};
export const removeServices = () => SERVICES.forEach((name) => { run('launchctl', ['bootout', `${domain()}/${label(name)}`]); rmSync(plist(name), { force: true }); });

// The model server follows peer.yaml and the work under way: a changed `engine`, or another model wanted, restarts it. An unreadable file changes nothing.
export const engine = async () => {
  const goal = () => { const name = wanted(); return name === null ? null : engineFor(machine(), name); };
  let current = goal(); let child; let early = 0; const code = engineCode();
  process.on('exit', () => serving());
  const start = () => {
    serving(current, `${code} ${programOf(current)}`);
    if (current === null) { child = undefined; say('engine: memory given back'); return; }
    say(`engine: ${current.model} on port ${current.port}`);
    child = adopt(spawn('/bin/sh', ['-c', `exec ${fill(current.serve, current)}`], { stdio: ['ignore', 'inherit', 'inherit'], detached: true, env: { ...process.env, PATH } }));
    const mine = child; const since = Date.now();
    mine.on('close', (code) => {
      if (mine.replaced) return;
      // The server of the service before this one may still hold the port for a few seconds. Leaving now would cost the
      // half minute launchd waits before it starts a service again.
      if (Date.now() - since > 5000 || early >= 6) process.exit(code || 1);
      early += 1; child = undefined;
      setTimeout(() => { if (!child && current !== null) start(); }, 2000);
    });
  };
  start();
  for (;;) {
    await sleep(3000);
    let next;
    try { next = goal(); } catch { continue; }
    if (same(next, current)) continue;
    if (child) {
      say('another model or other settings: stopping this one');
      child.replaced = true;
      const gone = new Promise((r) => child.on('close', r));
      child.kill('SIGTERM');
      const late = setTimeout(() => child.kill('SIGKILL'), 30_000);
      await gone;
      clearTimeout(late);
    }
    current = next; early = 0;
    start();
  }
};
