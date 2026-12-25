// THE SERVICES: launchd keeps the model and the loop alive, after a crash as after a restart of the Mac.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { HOME, machine, same, stop } from './config.mjs';
import { adopt, APP, LOGS, PATH, run, say, sleep } from './host.mjs';
import { fill } from './rules.mjs';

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
export const removeServices = () => SERVICES.forEach((name) => { run('launchctl', ['bootout', `${domain()}/${label(name)}`]); rmSync(plist(name), { force: true }); });

// The model server follows peer.yaml: a changed `engine` restarts it. An unreadable file changes nothing.
export const engine = async () => {
  let current = machine().engine; let child;
  const start = () => {
    say(`engine: ${current.model} on port ${current.port}`);
    child = adopt(spawn('/bin/sh', ['-c', `exec ${fill(current.serve, current)}`], { stdio: ['ignore', 'inherit', 'inherit'], detached: true, env: { ...process.env, PATH } }));
    child.on('close', (code) => { if (!child.replaced) process.exit(code || 1); });
  };
  start();
  for (;;) {
    await sleep(5000);
    let next;
    try { next = machine().engine; } catch { continue; }
    if (same(next, current)) continue;
    say('engine settings changed: restarting the model');
    child.replaced = true;
    const gone = new Promise((r) => child.on('close', r));
    child.kill('SIGTERM');
    await Promise.race([gone, sleep(30_000).then(() => child.kill('SIGKILL'))]);
    current = next;
    start();
  }
};
