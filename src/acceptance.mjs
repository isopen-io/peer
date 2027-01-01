// THE ACCEPTANCE TEST: the task's application, in a browser, a simulator or on Android, facing a test server.
//
// Peer builds, starts and signs in, following the project file; the model then drives the screen from the
// sandbox. The account's password lives in the keychain and never goes through the model.

import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { dirname, join } from 'node:path';
import { nativeGate, startFresh } from './checks.mjs';
import { HostFailure, hostFailure, stop, Stop } from './config.mjs';
import { placeTarget } from './elsewhere.mjs';
import { openEyes } from './eyes.mjs';
import {
  APP, baseRef, bytesFromAgent, check, cloneGit, CODE_BOX, fetchBase, git, hostValues, must, NOTES, open, P, placeNative, PORTS, project, reapOrphans, run, say, sleep, taskFolder,
} from './host.mjs';
import { platform } from './platform.mjs';
import { noPlace, sayPlace } from './places.mjs';
import { fill, isTest, matches, readAcceptance } from './rules.mjs';
import { beyond, compare, differenceFinding, lookFinding, readLooks, readPicture, sayDifference, sideBySide, TOLERANCE, writePicture } from './visual.mjs';
import { parseDevices } from '../tools/android.mjs';
import { ENDED, screen } from '../tools/screen.mjs';
import { readXwd } from './xwd.mjs';

const plan = () => project().acceptance ?? {};
const settings = () => { const a = plan(); return a.targets ? a : stop('this project describes no acceptance test (acceptance.targets in .peer/project.yaml)'); };

const shows = async (port, texts) => { const { text } = await screen(port, 'read'); return texts.some((t) => text.includes(t)); };
const until = async (condition, seconds, alive = () => true, every = 2000) => {
  for (const end = Date.now() + seconds * 1000; Date.now() < end && alive();) { if (await condition()) return true; await sleep(every); }
  return false;
};

const password = ({ username, keychain }) => platform().secret.get(username, keychain) ?? hostFailure(`the password of ${username} cannot be read: ${platform().secret.how(username, keychain)}`);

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
export const testSimulator = () => { const { targets = {}, server } = plan(); const t = Object.values(targets).find((x) => x.driver === 'simulator' && placeTarget(x).here); return t ? simulator(t, server) : ''; };
// A program that needs no server of yours has none, and nothing may then name one.
const serverOf = (server) => plan().servers?.[server] ?? {};
const values = (server, extra) => { const { url } = serverOf(server); return { ...hostValues(), ...(url ? { url, host: new URL(url).host } : {}), ...extra }; };
const environmentOf = (target, v) => Object.fromEntries(Object.entries(target.env ?? {}).map(([k, x]) => [k, fill(x, v, { quoted: false })]));

const openSimulator = async ({ number, target, name, server }) => {
  const port = PORTS.simulator; const udid = simulator(target, server);
  const readOnly = serverOf(server).read_only;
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
  const readOnly = serverOf(server).read_only;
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
    capture: async (f) => { mkdirSync(dirname(f), { recursive: true }); if (run('adb', ['-s', device, 'shell', 'screencap', '-p', '/sdcard/peer-screen.png']).code === 0) run('adb', ['-s', device, 'pull', '/sdcard/peer-screen.png', f]); },
    close: async () => { runner.close(); await sleep(1000); },
  };
};

const openBrowser = async ({ number, target, name, server }) => {
  const port = PORTS.browser;
  const v = values(server, { port: port + 1, work: P.work, udid: '' });
  const options = { work: P.work, port, start: fill(target.start, v), profile: join(CODE_BOX, 'browser', `${P.name}-${server}`), viewport: target.viewport ?? [402, 874], locale: target.locale ?? 'en-US' };
  const runner = open('node', [join(APP, 'tools/browser.mjs'), JSON.stringify(options)], { trace: join(taskFolder(number), `${name}.log`), env: environmentOf(target, v) });
  return {
    port, alive: runner.alive, code: runner.code, close: async () => { runner.close(); await sleep(1000); },
    capture: async (f) => {
      mkdirSync(join(P.work, NOTES), { recursive: true });
      if (!(await screen(port, 'shot', join(P.work, NOTES, 'screen.png'))).ok) return;
      const image = bytesFromAgent('screen.png');
      if (image) writeFileSync(f, image);
    },
  };
};

// A program in a terminal, a service, a window: like the browser, the driver and what it opens stay in the sandbox.
const openInside = async ({ number, target, name, server }) => {
  const port = PORTS[target.driver]; const v = values(server, { port: port + 1, work: P.work, udid: '' });
  const options = { work: P.work, port, start: target.start && fill(target.start, v), screen: target.screen ?? false, base: target.base ?? '/', viewport: target.viewport };
  const runner = open('node', [join(APP, `tools/${target.driver}.mjs`), JSON.stringify(options)], { trace: join(taskFolder(number), `${name}.log`), env: environmentOf(target, v) });
  return {
    port, alive: runner.alive, code: runner.code, close: async () => { runner.close(); await sleep(1000); },
    capture: async (f) => {
      if (target.driver !== 'desktop') return;
      mkdirSync(join(P.work, NOTES), { recursive: true });
      if (!(await screen(port, 'shot', join(P.work, NOTES, 'screen.xwd'))).ok) return;
      const image = bytesFromAgent('screen.xwd');
      if (image) writeFileSync(f, writePicture(readXwd(image)));
    },
  };
};
const OPENS = { simulator: openSimulator, android: openAndroid, browser: openBrowser, terminal: openInside, http: openInside, desktop: openInside };

// The program of the task ends before anything can be tried: its defect, not this machine's.
class DoesNotStart extends Stop {}
const openTarget = async (options) => {
  const { number, target, name, server } = options;
  const { account } = plan();
  // Whoever already listens there would receive the test account's password: nothing the model started may still run.
  reapOrphans();
  const port = PORTS[target.driver];
  for (const p of [port, port + 1, port + 2]) if (!(await until(async () => !(await busy(p)), 15, undefined, 300))) hostFailure(`port ${p} is already in use: the acceptance test needs it`);
  const session = await OPENS[target.driver](options);
  try {
    if (!(await until(async () => (await screen(session.port, 'wait', '0')).ok, 300, session.alive, 300))) {
      const log = join(taskFolder(number), `${name}.log`);
      // What it wrote last may come just after its end.
      if (session.code?.() === ENDED) { await sleep(300); throw new DoesNotStart(`${name}: the program does not start\n${readFileSync(log, 'utf8').trim().slice(-2000)}`); }
      hostFailure(`${name}: the driver does not start, see ${log}`);
    }
    if (target.ready && !(await until(() => shows(session.port, target.ready), 90))) stop(`${name}: the application does not show its first screen`);
    if (!serverOf(server).read_only && target.sign_in) await playSteps(session.port, target.sign_in, account);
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
// --- what the screen looks like ---------------------------------------------------------------------
// The base branch is the only reference: Peer opens it on this machine, with the same steps, and photographs it. Nothing
// is kept in the repository, so no branch can hand over its own reference, and none grows old.
const NATIVE = (target) => ['simulator', 'android'].includes(target.driver);
// What these show is text, and all of it is read: there is no picture to look at.
const TEXT = { terminal: 'terminal', http: 'service' };
const pictureFolder = (number) => { const d = join(taskFolder(number), 'visual'); mkdirSync(d, { recursive: true }); return d; };
// Two pictures alike in a row: what was still moving has settled. It takes its name at the end: an interruption leaves none
// that looks finished.
const still = async (session, file) => {
  const part = file.replace(/\.png$/, '.part.png');
  const take = async () => { rmSync(part, { force: true }); await session.capture(part); return existsSync(part) ? readFileSync(part) : hostFailure('the driver gives no picture of the screen'); };
  let last = await take();
  for (let n = 0; n < 6; n += 1) { await sleep(500); const now = await take(); if (now.equals(last)) break; last = now; }
  renameSync(part, file);
};
// → the reason for each picture that could not be taken.
const photograph = async (session, target, account, fileOf) => {
  const missing = {};
  for (const v of target.visual) {
    try { await playSteps(session.port, v.steps ?? [], account); await still(session, fileOf(v)); } catch (e) {
      if (!(e instanceof Stop) || e instanceof HostFailure) throw e;
      missing[v.name] = e.message.split('\n')[0].slice(0, 300);
    }
  }
  return missing;
};
const photographBase = async ({ number, name, target, server, base }) => {
  if (!target.visual?.length) return {};
  const key = createHash('sha256').update(JSON.stringify([base, server, target])).digest('hex').slice(0, 12);
  const fileOf = (v) => join(pictureFolder(number), `${name}-${v.name}-base-${key}.png`);
  if (target.visual.every((v) => existsSync(fileOf(v)))) return { fileOf, missing: {} };
  say(`${name}: photographing the base branch first`);
  const branch = NATIVE(target) ? null : git('symbolic-ref', '--short', 'HEAD');
  try {
    if (NATIVE(target)) placeNative(base);
    else {
      git('checkout', '-q', '-f', '--detach', base);
      const failed = await startFresh(join(taskFolder(number), 'prepare.log'));
      if (failed) hostFailure(`the preparation of the base branch failed: ${failed.slice(-800)}`);
    }
    const session = await openTarget({ number, target, name, server });
    try { return { fileOf, missing: await photograph(session, target, plan().account, fileOf) }; } finally { await session.close(); }
  } catch (e) {
    // The base may not even install or start, and the task be what repairs it. A machine that fails is seen just after,
    // when the task itself is opened.
    if (!(e instanceof Stop)) throw e;
    return { fileOf, missing: Object.fromEntries(target.visual.map((v) => [v.name, e.message.split('\n')[0].slice(0, 300)])) };
  } finally { if (branch) { reapOrphans(); git('checkout', '-q', '-f', branch); } }
};
const compareWithBase = async ({ number, name, target, platform, session, before }) => {
  if (!target.visual?.length) return [];
  const fileOf = (v) => join(pictureFolder(number), `${name}-${v.name}.png`);
  const missing = await photograph(session, target, plan().account, fileOf);
  return target.visual.map((v) => {
    const shot = { platform, name: v.name, picture: `visual-${v.name}.png`, tolerance: v.tolerance ?? TOLERANCE };
    if (before.missing[v.name]) return { ...shot, why: `no picture of the base branch: ${before.missing[v.name]}` };
    if (missing[v.name]) return { ...shot, why: `the base branch shows this screen, the task does not: ${missing[v.name]}` };
    try {
      const [a, b] = [readPicture(readFileSync(before.fileOf(v))), readPicture(readFileSync(fileOf(v)))];
      const r = compare(a, b);
      const sheet = beyond(r, shot.tolerance) ? sideBySide(a, b, r.box) : null;
      if (sheet) writeFileSync(join(pictureFolder(number), `${name}-${v.name}-compared.png`), writePicture(sheet));
      say(`${platform}, ${v.name}: ${sayDifference(r)}`);
      return { ...shot, said: sayDifference(r), exact: r.box === null, beyond: sheet !== null, sheet };
    } catch (e) { return { ...shot, why: e.message }; }
  });
};

const textual = (kind, command, { screen: whole }) => (kind === 'service'
  ? `## This is a service\nIt has no screen, and answers over HTTP. \`${command} open <path>\` asks for a path; \`${command} request POST <path> '<json>'\` sends something (GET, HEAD, POST, PUT, PATCH, DELETE); \`${command} header authorization 'Bearer <token>'\` goes with every request that follows; cookies are kept. Each one, and \`read\`, gives the status, the type and the body of the last answer. The other verbs do nothing here.`
  : `## This is a terminal\n\`${command} run '<command line>'\` plays a command line from the root of the repository and gives ${whole ? 'the screen it draws' : 'its exit code and what it wrote'}. \`type\` writes to the program that is running, \`key\` sends enter, tab, escape, up, down, left, right or ctrl-c, \`read\` shows the terminal again, \`wait\` waits. The other verbs do nothing here.`);
export const accept = async (task, paths, ask, { sees: own = false, through = false } = {}) => {
  // `through`: another model of this computer looks for the one that drives the screen.
  const sees = own || through;
  const { number } = task.issue;
  const { targets = {}, unsupported = [], server } = plan();
  const visible = visibleIn(paths);
  const touched = Object.entries(targets).filter(([, t]) => visible.some((p) => matches(p, t.when))).map(([name, target]) => ({ name, target, place: placeTarget(target) }));
  const lost = touched.filter((t) => t.place.nowhere);
  if (lost.length > 0) stop(lost.map((t) => noPlace(`the target "${t.name}"`, t.place.nowhere)).join('\n'));
  const chosen = touched.filter((t) => t.place.here).map((t) => [t.name, t.target]);
  const findings = unsupported.filter((u) => visible.some((p) => matches(p, u.when))).map((u) => ({ criterion: `${u.platform} screen`, state: 'unverifiable', seen: 'this machine has no acceptance test for it yet' }));
  findings.push(...touched.filter((t) => !t.place.here).map(({ name, target, place }) => ({ criterion: `${target.platform ?? name} screen`, state: 'unverifiable', seen: `not seen on this machine: placed on ${sayPlace(place)}`, place })));
  if (chosen.length === 0 && findings.length === 0) return { seen: 'none', findings: [], failures: [] };
  if (chosen.length > 0 && server !== undefined) await up(server);
  for (const [name, target] of chosen) {
    const platform = target.platform ?? name;
    if (NATIVE(target)) nativeGate(task.base, task.approved);
    const before = await photographBase({ number, name, target, server, base: task.base });
    say(`acceptance test on ${platform}`);
    if (NATIVE(target)) placeNative(git('rev-parse', 'HEAD'));
    else {
      const failed = await startFresh(join(taskFolder(number), 'prepare.log'));
      if (failed) hostFailure(`the preparation failed: ${failed.slice(-800)}`);
    }
    let session;
    try { session = await openTarget({ number, target, name, server }); } catch (e) {
      if (!(e instanceof DoesNotStart)) throw e;
      findings.push({ criterion: `the application starts on ${platform}`, state: 'false', seen: e.message }); continue;
    }
    let eyes;
    try {
      await session.capture(join(taskFolder(number), `${name}-before.png`));
      const shots = await compareWithBase({ number, name, target, platform, session, before });
      eyes = await openEyes({ session, port: PORTS[target.driver] + 2, folder: taskFolder(number), name });
      const command = `node ${join(APP, 'tools/screen.mjs')} ${eyes.port}`;
      const words = TEXT[target.driver];
      const output = await ask(words ? textual(words, command, target) : eyes.instructions(command, sees, shots, !own), { __SCREEN__: command, __PLATFORM__: platform, __LOOK__: '' });
      await session.capture(join(taskFolder(number), `${name}-after.png`));
      const looks = readLooks(output, eyes.pictures);
      findings.push(...readAcceptance(output), ...(words ? (eyes.answers() > 0 ? [] : [{ criterion: `${platform}: the program was tried`, state: 'unverifiable', seen: 'the model asked it nothing that got an answer' }]) : [lookFinding(platform, sees, eyes.pictures, looks.opened)]), ...shots.map((s) => differenceFinding(s, { sees, ...looks })));
    } finally { eyes?.close(); await session.close(); }
  }
  writeFileSync(join(taskFolder(number), 'acceptance.json'), JSON.stringify(findings, null, 2));
  return { seen: findings.every((c) => c.state === 'proven') ? 'yes' : 'no', findings, failures: findings.filter((c) => c.state === 'false') };
};

export const simulatorNames = () => Object.values(plan().targets ?? {}).filter((t) => placeTarget(t).here).flatMap((t) => Object.values(t.simulators ?? {}));

// --- by hand ----------------------------------------------------------------------------------------
// The account is born on the test server; its password exists only in the keychain.
export const ensureAccount = async () => {
  const { account } = plan();
  if (!account) return say('no test account described');
  const { username, keychain, register } = account;
  if (platform().secret.has(username, keychain)) return say(`test account ${username}: in the keychain`);
  if (!register) stop(`the password of ${username} is not in the keychain:\n  ${platform().secret.how(username, keychain)}`);
  const secret = `Aa1${randomBytes(12).toString('hex')}`;
  const body = Object.fromEntries(Object.entries(register.body).map(([k, v]) => [k, fill(v, { username, password: secret }, { quoted: false })]));
  const r = await fetch(register.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
  if (r.status === 409) stop(`${username} already exists on the server, but its password is not in this keychain: copy the "${keychain}" item from the other Mac`);
  if (!r.ok) stop(`registration refused (${r.status}): ${(await r.text()).slice(0, 300)}`);
  if (!platform().secret.put(username, keychain, secret)) hostFailure(`the password of ${username} could not be kept in the keychain`);
  return say(`test account ${username}: created`);
};

// The smoke test opens the base branch's application on a server. On a read-only server it stops at the
// first screen: no account, nothing written.
export const smoke = async (server, only) => {
  const { servers, targets } = settings();
  // Without a server of yours, only the target is named.
  if (!servers) [server, only] = [undefined, only ?? server];
  else if (!Object.hasOwn(servers, server ?? '')) stop(`server: ${Object.keys(servers).join(' or ')}`);
  if (only && !Object.hasOwn(targets, only)) stop(`target: ${Object.keys(targets).join(' or ')}`);
  const chosen = Object.entries(targets).filter(([n]) => !only || n === only);
  const placed = chosen.filter(([, t]) => placeTarget(t).here);
  chosen.filter(([, t]) => !placeTarget(t).here).forEach(([n, t]) => { const p = placeTarget(t); say(p.nowhere ? noPlace(`the target "${n}"`, p.nowhere) : `${n}: not opened here, placed on ${sayPlace(p)}`); });
  if (placed.length === 0) stop('nothing can be opened on this machine');
  if (server !== undefined) { await up(server); say(`${server}: the server answers`); }
  fetchBase();
  const head = cloneGit('rev-parse', baseRef());
  if (placed.some(([, t]) => !NATIVE(t))) {
    if (git('status', '--porcelain', '--', '.', `:!${NOTES}`) !== '') stop(`${P.work} holds a task's uncommitted work`);
    git('checkout', '-q', '--detach', head);
    const failed = await startFresh(join(taskFolder(0), 'prepare.log'));
    if (failed) hostFailure(`the preparation failed: ${failed.slice(-800)}`);
  }
  for (const [name, target] of placed) {
    if (NATIVE(target)) placeNative(head);
    const session = await openTarget({ number: 0, target, name, server });
    try {
      const f = join(taskFolder(0), `smoke-${server ?? 'local'}-${name}.png`);
      await session.capture(f);
      console.log((await screen(session.port, 'read')).text.slice(0, 1500));
      if (serverOf(server).read_only && target.signed_in && await shows(session.port, target.signed_in)) stop(`a session is open on ${server}: it must never be`);
      say(`${name}${server ? ` on ${server}` : ''}: works${existsSync(f) ? `, screenshot in ${f}` : ''}`);
    } finally { await session.close(); }
  }
};
