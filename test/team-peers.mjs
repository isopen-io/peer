// Several Peers on this machine, each a process of its own with its own home, its own page and its own clone of one project: what the
// tests of the team share. Nothing is invented but the work itself: no model is asked here.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { after } from 'node:test';

const url = (f) => JSON.stringify(new URL(`../src/${f}`, import.meta.url).href); const CLI = new URL('../src/cli.mjs', import.meta.url).pathname;
// The page as the loop serves it, and the functions of each part, called from the test.
const PROGRAM = `
  const real = Date.now; let skew = Number(process.env.SKEW ?? 0); Date.now = () => real() + skew;
  const { dashboardServer, listen } = await import(${url('interfaces/console/dashboard.mjs')}); const { machine } = await import(${url('config.mjs')}); const { token } = await import(${url('interfaces/api.mjs')});
  const parts = Object.fromEntries(await Promise.all(['team/give', 'team/answer', 'team/desk', 'team/neighbours', 'team/parcel', 'interfaces/links/links', 'requests', 'change', 'config', 'host'].map(async (n) => [n.split('/').at(-1), await import(${url('')} + n + '.mjs')])));
  const does = {
    skew: (ms) => { skew = ms; },
    // What a Peer that somebody changed would hand in: its own look at the delivery left out.
    raw: (id, commit) => { const t = parts.desk.taken(id); parts.desk.keepParcel(id + '-' + t.number, parts.parcel.wrap(commit, { from: t.offer.commit, clone: parts.parcel.cloneOf(t.project) })); return parts.desk.handIn(id, { commit, how: 'bundle', ref: null, words: 'done', proven: [], not_proven: [] }); },
    say: async (name, text) => { const n = await parts.neighbours.reach(name); return n.send(text); },
  };
  await listen(dashboardServer({ state: async () => ({}) }), machine().dashboard.port);
  process.on('message', async ({ id, name, args }) => { const [part, fn] = name.split('.'); try { process.send({ id, value: (await (fn ? parts[part][fn] : does[part])(...args)) ?? null }); } catch (e) { process.send({ id, error: e.message }); } });
  process.send({ ready: token() });`;

const made = []; after(async () => { for (const i of made) { await i.stop(); rmSync(i.home, { recursive: true, force: true }); } });
const given = new Set();
export const free = () => new Promise((done) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => { if (given.has(port)) done(free()); else { given.add(port); done(port); } }); }); });
const WHO = Object.fromEntries(['AUTHOR', 'COMMITTER'].flatMap((w) => [[`GIT_${w}_NAME`, 'A'], [`GIT_${w}_EMAIL`, 'a@b']]));
export const git = (at, ...args) => { const r = spawnSync('git', ['-C', at, ...args], { encoding: 'utf8', env: { ...process.env, ...WHO } }); assert.equal(r.status, 0, `git ${args[0]}: ${r.stderr}`); return r.stdout.trim(); };
export const put = (at, files) => { for (const [name, text] of Object.entries(files)) { mkdirSync(dirname(join(at, name)), { recursive: true }); writeFileSync(join(at, name), text); } };
export const commit = (at, files, words = 'x') => { put(at, files); git(at, 'add', '-A', '-f'); git(at, 'commit', '-qm', words); return git(at, 'rev-parse', 'HEAD'); };
// The project that they share, and its remote.
export const shared = (files = {}) => {
  const box = realpathSync(mkdtempSync(join(homedir(), '.peer-test-origin-'))); made.push({ home: box, stop: async () => {} }); const from = join(box, 'shop'); mkdirSync(from); git(from, 'init', '-qb', 'main');
  commit(from, { 'README.md': 'shop\n', 'src/price.mjs': 'export const price = (o) => o.lines.length * 3;\n', '.peer/project.yaml': 'protected: ["infra/**"]\n', 'package.json': '{}\n', ...files }, 'base'); git(box, 'clone', '-q', '--bare', from, join(box, 'shop.git')); return join(box, 'shop.git');
};
export const peer = async (name, { origin, yaml = '', team = '', project = '', engine, skew = 0 } = {}) => {
  const home = realpathSync(mkdtempSync(join(homedir(), '.peer-test-team-'))); const port = await free(); let child; let count = 0; const waiting = new Map(); const env = { ...process.env, PEER_HOME: home };
  writeFileSync(join(home, 'peer.yaml'), `engine: { port: ${engine ?? await free()} }\ndashboard: { port: ${port} }\n${team && `team: ${team}\n`}projects: { shop: { repo: me/shop${project} } }\n${yaml}`);
  mkdirSync(join(home, 'console')); writeFileSync(join(home, 'console/self.json'), JSON.stringify({ name })); const clone = join(home, 'projects/shop/repo'); if (origin) { mkdirSync(dirname(clone), { recursive: true }); git(home, 'clone', '-q', origin, clone); }
  const it = {
    name, home, port, clone, at: `http://127.0.0.1:${port}`, said: '', skewed: skew, read: (f) => readFileSync(join(home, f), 'utf8'),
    start: () => new Promise((done, fail) => {
      child = spawn(process.execPath, ['--input-type=module', '-e', PROGRAM], { env: { ...env, SKEW: it.skewed }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] }); for (const s of [child.stdout, child.stderr]) s.on('data', (b) => { it.said += b; }); child.once('exit', () => fail(new Error(it.said)));
      child.on('message', ({ ready, id, value, error }) => { if (ready) { it.token = ready; done(); } else { const w = waiting.get(id); waiting.delete(id); if (error) w.fail(new Error(error)); else w.done(value); } });
    }),
    stop: () => new Promise((done) => { if (!child || child.exitCode !== null || child.signalCode) return done(); child.once('exit', done); child.kill(); return undefined; }),
    do: (fn, ...args) => new Promise((done, fail) => { count += 1; waiting.set(count, { done, fail }); child.send({ id: count, name: fn, args }); }),
    skew: async (ms) => { it.skewed = ms; if (child && child.exitCode === null && !child.signalCode) await it.do('skew', ms); },
    peer: (args, input = '') => new Promise((done) => { let text = ''; const p = spawn(process.execPath, [CLI, ...args], { env }); p.stdout.on('data', (b) => { text += b; }); p.stderr.on('data', (b) => { text += b; }); p.on('close', (code) => done({ code, text })); p.stdin.end(input); }),
    ok: async (...args) => { const r = await it.peer(args); assert.equal(r.code, 0, r.text); return r.text; },
  };
  made.push(it); await it.start(); return it;
};
