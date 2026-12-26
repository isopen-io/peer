// THE SERVICES: the system keeps the model and the loop alive, after a crash as after a restart of the machine.

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { HOME, machine, same, stop } from './config.mjs';
import { activity, adopt, APP, besideWork, LOGS, PATH, say, served, serving, sleep, wanted } from './host.mjs';
import { platform } from './platform.mjs';
import { engineFor, fill } from './rules.mjs';

export const SERVICES = ['engine', 'loop'];
const service = () => platform().service;
export const serviceState = (name) => service().state(name);
export const installServices = () => {
  mkdirSync(LOGS, { recursive: true });
  SERVICES.forEach((name) => service().install(name, { argv: [process.execPath, join(APP, 'src/cli.mjs'), name], log: join(LOGS, `${name}.log`), home: HOME, path: PATH }));
  const note = service().note?.(); if (note) say(note);
};
export const startService = async (name) => {
  if (platform().refuses) stop(platform().refuses);
  if (!service().installed(name)) stop('Peer is not set up: run "peer setup"');
  const r = await service().start(name);
  if (r.code !== 0) stop(`${name} does not start: ${r.output.trim()}`);
};
export const stopService = (name) => { service().stop(name); };
export const restart = (name) => service().restart(name);
// The engine service lives for weeks: after an update it still runs the old code. It says which one it started with,
// and starts again when that has changed and nobody is using the model.
const engineCode = () => createHash('sha256').update(['agents', 'config', 'host', 'platform', 'platform/common', 'platform/darwin', 'platform/linux', 'rules', 'services'].map((f) => readFileSync(join(APP, 'src', `${f}.mjs`), 'utf8')).join('\0')).digest('hex');
// The program behind the model, as its real file: Homebrew gives each version its own folder.
export const programOf = (engine) => { const name = engine?.serve?.trim().split(/\s+/)[0]; const file = name && PATH.split(delimiter).map((d) => join(d, name)).find((f) => existsSync(f)); return file ? realpathSync(file) : ''; };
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
export const removeServices = () => SERVICES.forEach((name) => service().remove(name));

// The model server follows peer.yaml and the work under way: a changed `engine`, or another model wanted, restarts it. An unreadable file changes nothing.
export const engine = async () => {
  if (platform().refuses) stop(platform().refuses);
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
