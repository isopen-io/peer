// THE ACCEPTANCE TEST: the task's application, in a browser, a simulator or on Android, facing a test server.
//
// Peer builds, starts and signs in, following the project file; the model then drives the screen from the
// sandbox. The account's password lives in the keychain and never goes through the model.

import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { dirname, join } from 'node:path';
import { nativeGate, startFresh } from './checks.mjs';
import { hostFailure, stop } from './config.mjs';
import {
  APP, baseRef, bytesFromAgent, check, cloneGit, CODE_BOX, fetchBase, git, hostValues, must, NOTES, open, P, placeNative, PORTS, project, reapOrphans, run, say, sleep, taskFolder,
} from './host.mjs';
import { fill, isTest, matches, readAcceptance } from './rules.mjs';
import { parseDevices } from '../tools/android.mjs';
import { screen } from '../tools/screen.mjs';

const plan = () => project().acceptance ?? {};
const settings = () => { const a = plan(); return a.targets ? a : stop('this project describes no acceptance test (acceptance.targets in .peer/project.yaml)'); };

const shows = async (port, texts) => { const { text } = await screen(port, 'read'); return texts.some((t) => text.includes(t)); };
const until = async (condition, seconds, alive = () => true) => {
  for (const end = Date.now() + seconds * 1000; Date.now() < end && alive();) { if (await condition()) return true; await sleep(2000); }
  return false;
};

const password = ({ username, keychain }) => must('security', ['find-generic-password', '-a', username, '-s', keychain, '-w']);

// The steps of the project file, one after the other. When a step has no effect it is the application that is at
// fault, not this machine: the driver already answers.
export const playSteps = async (port, steps, account, tool = screen) => {
  const on = async (texts) => { const { text } = await tool(port, 'read'); return texts.some((t) => text.includes(t)); };
  const say1 = (t) => fill(t, { username: account?.username ?? '' }, { quoted: false });
  for (const s of steps) {
    if (s.if && !(await on(s.if.map(say1)))) continue;
    const why = s.because ?? `the application never showed what this step expects: ${JSON.stringify(s)}`;
    if (s.open) await tool(port, 'open', s.open);
    if (s.wait && !(await until(() => on(s.wait.map(say1)), s.for ?? 60))) stop(why);
    if (s.tap) await tool(port, 'tap', say1(s.tap));
    if (s.secure_field) {
      // The secret is only typed into a masked field, found on screen.
      const field = (await tool(port, 'read')).text.match(/^SecureTextField \((\d+),(\d+)\)/m) ?? stop('no masked field on screen for the password');
      await tool(port, 'xy', field[1], field[2]); await sleep(800);
    }
    if (s.type) await tool(port, 'type', say1(s.type));
    if (s.password) await tool(port, 'type', password(account));
    if (s.key) await tool(port, 'key', s.key);
    if (s.xy) await tool(port, 'xy', ...s.xy.map(String));
    if (s.gone && !(await until(async () => !(await on(s.gone)), s.for ?? 60))) stop(why);
    if (s.pause) await sleep(s.pause * 1000);
    if (s.done) return;
  }
};

// --- drivers ----------------------------------------------------------------------------------------
const simulator = (target, server) => {
  const name = target.simulators?.[server] ?? stop(`no simulator named for the "${server}" server`);
  const { devices } = JSON.parse(must('xcrun', ['simctl', 'list', '-j', 'devices', 'available']));
  return Object.values(devices).flat().find((d) => d.name === name)?.udid ?? hostFailure(`the simulator ${name} is missing: run "peer setup"`);
};
export const testSimulator = () => { const { targets = {}, server } = plan(); const t = Object.values(targets).find((x) => x.driver === 'simulator'); return t ? simulator(t, server) : ''; };
const values = (server, extra) => { const { url } = plan().servers[server]; return { ...hostValues(), url, host: new URL(url).host, ...extra }; };
const environmentOf = (target, v) => Object.fromEntries(Object.entries(target.env ?? {}).map(([k, x]) => [k, fill(x, v, { quoted: false })]));

const openSimulator = async ({ number, target, name, server }) => {
  const port = PORTS.simulator; const udid = simulator(target, server);
  const readOnly = plan().servers[server].read_only;
  const v = values(server, { udid, port, work: P.native });
  mkdirSync(P.derived, { recursive: true });
  if (target.build) {
    const r = await check(fill(target.build, v), { host: true, trace: join(taskFolder(number), `build-${name}.log`) });
    if (r.code !== 0) stop(`the application does not build for the simulator:\n${r.output.split('\n').filter((l) => /error:/.test(l)).slice(0, 8).join('\n') || r.output.slice(-800)}`);
  }
  // A session opened on the test server never faces a read-only one.
  if (readOnly) { run('xcrun', ['simctl', 'shutdown', udid]); must('xcrun', ['simctl', 'erase', udid]); }
  run('xcrun', ['simctl', 'boot', udid]);
  must('xcrun', ['simctl', 'bootstatus', udid, '-b']);
  if (target.before) must('/bin/sh', ['-c', fill(target.before, v)]);
  const runner = open('/bin/sh', ['-c', fill(target.start, v)], { host: true, trace: join(taskFolder(number), `${name}.log`), env: environmentOf(target, v) });
  return {
    port, alive: runner.alive, capture: (f) => run('xcrun', ['simctl', 'io', udid, 'screenshot', f]),
    close: async () => { runner.close(); await sleep(2000); run('xcrun', ['simctl', 'shutdown', udid]); },
  };
};

// Android, like the simulator, runs outside the sandbox: Gradle, adb and the emulator are the host's.
const androidDevice = (target, server) => {
  const named = target.devices?.[server];
  if (named) return named;
  const r = run('adb', ['devices']);
  if (r.code !== 0) hostFailure(`adb does not answer (${r.output.trim().slice(-200)}): install Android platform-tools, then run "peer setup"`);
  return parseDevices(r.output)[0] ?? hostFailure('no Android device is attached: start an emulator or plug in a phone, then run "peer setup"');
};
const openAndroid = async ({ number, target, name, server }) => {
  const port = PORTS.android; const device = androidDevice(target, server);
  const readOnly = plan().servers[server].read_only;
  const v = values(server, { device, port, work: P.native, package: target.package ?? '', activity: target.activity ?? '' });
  mkdirSync(P.derived, { recursive: true });
  if (target.build) {
    const r = await check(fill(target.build, v), { host: true, trace: join(taskFolder(number), `build-${name}.log`) });
    if (r.code !== 0) stop(`the application does not build for Android:\n${r.output.split('\n').filter((l) => /error:/.test(l)).slice(0, 8).join('\n') || r.output.slice(-800)}`);
  }
  if (target.before) must('/bin/sh', ['-c', fill(target.before, v)]);
  if (readOnly && target.package) run('adb', ['-s', device, 'shell', 'pm', 'clear', target.package]);
  if (target.start) must('/bin/sh', ['-c', fill(target.start, v)]);
  else if (target.package) must('adb', ['-s', device, 'shell', 'am', 'start', '-W', '-n', `${target.package}/${target.activity ?? '.MainActivity'}`]);
  const runner = open('node', [join(APP, 'tools/android.mjs'), JSON.stringify({ device, port, adb: target.adb ?? 'adb' })], { host: true, trace: join(taskFolder(number), `${name}.log`), env: environmentOf(target, v) });
  return {
    port, alive: runner.alive,
    capture: async (f) => { mkdirSync(dirname(f), { recursive: true }); run('adb', ['-s', device, 'shell', 'screencap', '-p', '/sdcard/peer-screen.png']); run('adb', ['-s', device, 'pull', '/sdcard/peer-screen.png', f]); },
    close: async () => { runner.close(); await sleep(1000); },
  };
};

const openBrowser = async ({ number, target, name, server }) => {
  const port = PORTS.browser;
  const v = values(server, { port: port + 1, work: P.work, udid: '' });
  const options = { work: P.work, port, start: fill(target.start, v), profile: join(CODE_BOX, 'browser', `${P.name}-${server}`), viewport: target.viewport ?? [402, 874], locale: target.locale ?? 'en-US' };
  const runner = open('node', [join(APP, 'tools/browser.mjs'), JSON.stringify(options)], { trace: join(taskFolder(number), `${name}.log`), env: environmentOf(target, v) });
  return {
    port, alive: runner.alive, close: async () => { runner.close(); await sleep(1000); },
    capture: async (f) => {
      mkdirSync(join(P.work, NOTES), { recursive: true });
      if (!(await screen(port, 'shot', join(P.work, NOTES, 'screen.png'))).ok) return;
      const image = bytesFromAgent('screen.png');
      if (image) writeFileSync(f, image);
    },
  };
};

const openTarget = async (options) => {
  const { number, target, name, server } = options;
  const { servers, account } = plan();
  // Whoever already listens there would receive the test account's password: nothing the model started may still run.
  reapOrphans();
  const port = PORTS[target.driver];
  for (const p of [port, port + 1]) if (await busy(p)) hostFailure(`port ${p} is already in use: the acceptance test needs it`);
  const session = await (target.driver === 'simulator' ? openSimulator : target.driver === 'android' ? openAndroid : openBrowser)(options);
  try {
    if (!(await until(async () => (await screen(session.port, 'wait', '0')).ok, 300, session.alive))) hostFailure(`${name}: the driver does not start, see ${join(taskFolder(number), `${name}.log`)}`);
    if (target.ready && !(await until(() => shows(session.port, target.ready), 90))) stop(`${name}: the application does not show its first screen`);
    if (!servers[server].read_only && target.sign_in) await playSteps(session.port, target.sign_in, account);
    return session;
  } catch (e) {
    // An unexpected screen is understood by looking at it.
    await session.capture(join(taskFolder(number), `${name}-failure.png`));
    writeFileSync(join(taskFolder(number), `${name}-failure.txt`), (await screen(session.port, 'read')).text);
    await session.close();
    throw e;
  }
};

const busy = (port) => new Promise((done) => { const c = connect(port, '127.0.0.1'); c.on('connect', () => { c.destroy(); done(true); }); c.on('error', () => done(false)); });
const up = async (server) => {
  const s = plan().servers[server];
  const status = await fetch(s.health ?? s.url, { signal: AbortSignal.timeout(15_000) }).then((r) => r.status, (e) => e.message);
  if (!(status >= 200 && status < 400)) hostFailure(`the ${server} server does not answer: ${status}`);
};

// --- in the pipeline --------------------------------------------------------------------------------
const visibleIn = (paths) => paths.filter((p) => !isTest(p, project().test_files));
export const touchesScreen = (paths) => { const { targets = {}, unsupported = [] } = plan(); return [...Object.values(targets), ...unsupported].some((t) => visibleIn(paths).some((p) => matches(p, t.when))); };
// Names and positions say nothing of a cut text, an overlap or a colour: a model that sees also looks.
const LOOK = (port) => { const f = join(P.work, NOTES, 'screen.png'); return `To LOOK at the screen as a person does: \`node ${join(APP, 'tools/screen.mjs')} ${port} shot ${f}\`, then open \`${f}\` with your file-reading tool. Do it on each screen the task changed: cut or overlapping text, missing picture, wrong colour, unreadable contrast.`; };
export const accept = async (task, paths, ask, { sees = false } = {}) => {
  const { number } = task.issue;
  const { targets = {}, unsupported = [], server } = plan();
  const visible = visibleIn(paths);
  const chosen = Object.entries(targets).filter(([, t]) => visible.some((p) => matches(p, t.when)));
  const findings = unsupported.filter((u) => visible.some((p) => matches(p, u.when))).map((u) => ({ criterion: `${u.platform} screen`, state: 'unverifiable', seen: 'this machine has no acceptance test for it yet' }));
  if (chosen.length === 0 && findings.length === 0) return { seen: 'none', findings: [], failures: [] };
  if (chosen.length > 0) await up(server);
  for (const [name, target] of chosen) {
    const platform = target.platform ?? name;
    say(`acceptance test on ${platform}`);
    if (target.driver === 'simulator' || target.driver === 'android') { nativeGate(task.base, task.approved); placeNative(git('rev-parse', 'HEAD')); }
    else {
      const failed = await startFresh(join(taskFolder(number), 'prepare.log'));
      if (failed) hostFailure(`the preparation failed: ${failed.slice(-800)}`);
    }
    const session = await openTarget({ number, target, name, server });
    try {
      await session.capture(join(taskFolder(number), `${name}-before.png`));
      const output = await ask('', { __SCREEN__: `node ${join(APP, 'tools/screen.mjs')} ${session.port}`, __PLATFORM__: platform, __LOOK__: sees && (target.driver === 'browser' || target.driver === 'android') ? LOOK(session.port) : '' });
      await session.capture(join(taskFolder(number), `${name}-after.png`));
      findings.push(...readAcceptance(output));
    } finally { await session.close(); }
  }
  writeFileSync(join(taskFolder(number), 'acceptance.json'), JSON.stringify(findings, null, 2));
  return { seen: findings.every((c) => c.state === 'proven') ? 'yes' : 'no', findings, failures: findings.filter((c) => c.state === 'false') };
};

export const simulatorNames = () => Object.values(plan().targets ?? {}).flatMap((t) => Object.values(t.simulators ?? {}));

// --- by hand ----------------------------------------------------------------------------------------
// The account is born on the test server; its password exists only in the keychain.
export const ensureAccount = async () => {
  const { account } = plan();
  if (!account) return say('no test account described');
  const { username, keychain, register } = account;
  if (run('security', ['find-generic-password', '-a', username, '-s', keychain]).code === 0) return say(`test account ${username}: in the keychain`);
  if (!register) stop(`the password of ${username} is not in the keychain:\n  security add-generic-password -a ${username} -s ${keychain} -w`);
  const secret = `Aa1${randomBytes(12).toString('hex')}`;
  const body = Object.fromEntries(Object.entries(register.body).map(([k, v]) => [k, fill(v, { username, password: secret }, { quoted: false })]));
  const r = await fetch(register.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
  if (r.status === 409) stop(`${username} already exists on the server, but its password is not in this keychain: copy the "${keychain}" item from the other Mac`);
  if (!r.ok) stop(`registration refused (${r.status}): ${(await r.text()).slice(0, 300)}`);
  must('security', ['add-generic-password', '-a', username, '-s', keychain, '-w', secret]);
  return say(`test account ${username}: created`);
};

// The smoke test opens the base branch's application on a server. On a read-only server it stops at the
// first screen: no account, nothing written.
export const smoke = async (server, only) => {
  const { servers, targets } = settings();
  if (!Object.hasOwn(servers, server ?? '')) stop(`server: ${Object.keys(servers).join(' or ')}`);
  if (only && !Object.hasOwn(targets, only)) stop(`target: ${Object.keys(targets).join(' or ')}`);
  await up(server);
  say(`${server}: the server answers`);
  fetchBase();
  const head = cloneGit('rev-parse', baseRef());
  if (Object.entries(targets).some(([n, t]) => t.driver === 'browser' && (!only || n === only))) {
    if (git('status', '--porcelain', '--', '.', `:!${NOTES}`) !== '') stop(`${P.work} holds a task's uncommitted work`);
    git('checkout', '-q', '--detach', head);
    const failed = await startFresh(join(taskFolder(0), 'prepare.log'));
    if (failed) hostFailure(`the preparation failed: ${failed.slice(-800)}`);
  }
  for (const [name, target] of Object.entries(targets).filter(([n]) => !only || n === only)) {
    if (target.driver === 'simulator' || target.driver === 'android') placeNative(head);
    const session = await openTarget({ number: 0, target, name, server });
    try {
      const f = join(taskFolder(0), `smoke-${server}-${name}.png`);
      await session.capture(f);
      console.log((await screen(session.port, 'read')).text.slice(0, 1500));
      if (servers[server].read_only && target.signed_in && await shows(session.port, target.signed_in)) stop(`a session is open on ${server}: it must never be`);
      say(`${name} on ${server}: works, screenshot in ${f}`);
    } finally { await session.close(); }
  }
};
