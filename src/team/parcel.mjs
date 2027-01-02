// THE COMMITS BETWEEN TWO PEERS: wrapped as a git bundle, or named on a remote that both share; brought in aside, and examined.
//
// What comes in waits in a store of its own, next to the objects of the clone, as git does for a push it receives. It is examined
// there. Refused, nothing of it stays; accepted, it is kept under refs/peer/given/<name>. Nothing here lays down a file or runs
// one: no hook, no attribute, no program of the other side.

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { HOME, readProjectFile, stop } from '../config.mjs';
import { must, remoteFailure, run } from '../host.mjs';
import { isTest, protectedPaths, sensitiveReasons } from '../rules.mjs';
import { exclusively } from '../slots.mjs';
import { secretIn, secretsAdded } from '../trust.mjs';
import { outOfZones } from './contract.mjs';

// What a parcel may weigh, wrapped and unwrapped. More than that goes by the shared remote.
export const MOST = { bytes: 5_000_000, blob: 10_000_000, all: 50_000_000, commits: 200, files: 2000 };
const COMMIT = /^[0-9a-f]{40}$/; const NAME = /^[a-z0-9][a-z0-9-]{0,60}$/; const sha = (v) => (COMMIT.test(v) ? v : stop('not a commit')); const MINUTE = 60_000;
const refOf = (kind, name) => `refs/peer/${kind}/${NAME.test(name) ? name : stop(`not the name of a parcel: ${JSON.stringify(name)}`)}`;
export const givenRef = (name) => refOf('given', name); export const startRef = (name) => refOf('start', name);
// Where the commits of a project are, and what its own file says of them: the file of its base branch, or the one kept on this machine.
export const cloneOf = (project) => join(HOME, 'projects', project, 'repo');
export const placeOf = (project) => {
  const clone = cloneOf(project); const file = [join(HOME, 'projects', project, 'project.yaml'), join(clone, '.peer/project.yaml')].find((f) => existsSync(f)) ?? stop(`${project} has no .peer/project.yaml`);
  const { protected: closed, test_files: tests } = readProjectFile(file); return { clone, closed, tests };
};
// The settings of whoever started Peer decide nothing of how a stranger's commits are read.
const SAFE = ['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', '-c', 'transfer.fsckObjects=true', '-c', 'fetch.fsckObjects=true', '-c', 'fetch.unpackLimit=1', '-c', 'transfer.unpackLimit=1', '-c', 'core.bigFileThreshold=8m', '-c', 'gc.auto=0', '-c', 'maintenance.auto=false', '-c', 'core.quotePath=false', '-c', 'protocol.ext.allow=never'];
const git = (clone, args, options = {}) => run('git', [...SAFE, '-C', clone, ...args], { timeout: MINUTE, ...options });
const sure = (clone, args, options = {}) => must('git', [...SAFE, '-C', clone, ...args], { timeout: MINUTE, ...options });
const isThere = (clone, commit, options) => git(clone, ['cat-file', '-t', commit], options).text === 'commit';
export const knows = (commit, { clone }) => COMMIT.test(commit) && isThere(clone, commit);
const over = (clone, from, to, options) => git(clone, ['merge-base', '--is-ancestor', from, to], options).code === 0;

// --- wrapped ------------------------------------------------------------------------------------------
// → the bytes of the bundle: what `to` has and `from` has not. `from` null: the whole of it.
export const wrap = (to, { from = null, clone: at }) => {
  if (!isThere(at, sha(to))) stop(`the commit ${to.slice(0, 10)} is not here`); if (from !== null && !over(at, sha(from), to)) stop(`${to.slice(0, 10)} does not come after ${from.slice(0, 10)}`);
  const box = mkdtempSync(join(storeOf(at), 'tmp_objdir-peer-')); const ref = refOf('parcel', box.slice(-6).toLowerCase().replaceAll(/[^a-z0-9]/g, '0'));
  try {
    sure(at, ['update-ref', ref, to]); sure(at, ['bundle', 'create', '-q', '--version=2', join(box, 'bundle'), ref, ...(from ? [`^${from}`] : [])]); const bytes = readFileSync(join(box, 'bundle'));
    return bytes.length > MOST.bytes ? stop(`these commits weigh ${Math.ceil(bytes.length / 1e6)} MB, ${MOST.bytes / 1e6} at most: put them on a remote that both share`) : bytes;
  } finally { git(at, ['update-ref', '-d', ref]); rmSync(box, { recursive: true, force: true }); }
};
// The head of a bundle, read here: what it needs, and the one commit it brings. → { commit, needs, pack } or { problem }.
export const readBundle = (bytes) => {
  const no = (problem) => ({ problem }); const end = bytes.subarray(0, 64 * 1024).indexOf('\n\n'); if (!bytes.subarray(0, 16).equals(Buffer.from('# v2 git bundle\n')) || end < 0) return no('it is not a bundle of git');
  const lines = bytes.subarray(16, end).toString('latin1').split('\n'); const needs = lines.filter((l) => l.startsWith('-')).map((l) => l.slice(1, 41)); const brings = lines.filter((l) => !l.startsWith('-')).map((l) => l.slice(0, 40));
  if ([...needs, ...brings].some((c) => !COMMIT.test(c))) return no('its bundle cannot be read'); return brings.length === 1 ? { commit: brings[0], needs, pack: bytes.subarray(end + 2) } : no('its bundle brings more than one branch');
};

// --- brought in, aside -----------------------------------------------------------------------------------
const storeOf = (clone) => sure(clone, ['rev-parse', '--path-format=absolute', '--git-path', 'objects']);
// What the two ways have in common: a store aside, `work` in it, then the packs next to the others, or nothing.
const aside = (clone, work) => {
  const store = storeOf(clone); const box = mkdtempSync(join(store, 'tmp_objdir-incoming-peer')); mkdirSync(join(box, 'pack')); const env = { ...process.env, GIT_OBJECT_DIRECTORY: box, GIT_ALTERNATE_OBJECT_DIRECTORIES: store };
  const keep = (ref, commit) => exclusively('git', () => {
    const files = readdirSync(join(box, 'pack')); mkdirSync(join(store, 'pack'), { recursive: true });
    // The index comes last: with it the pack is there, and not before.
    for (const f of files.sort((a, b) => Number(a.endsWith('.idx')) - Number(b.endsWith('.idx')))) renameSync(join(box, 'pack', f), join(store, 'pack', f)); sure(clone, ['update-ref', ref, commit]);
  });
  try { return work({ env, keep }); } finally { rmSync(box, { recursive: true, force: true }); }
};
const why = (output) => output.replace(/\s+/g, ' ').trim().slice(-200) || 'git says nothing more';
const unpack = (clone, bytes, commit, env) => {
  if (!Buffer.isBuffer(bytes) || bytes.length > MOST.bytes) return `it weighs more than ${MOST.bytes / 1e6} MB`; const read = readBundle(bytes); if (read.problem) return read.problem; if (read.commit !== commit) return 'its bundle brings another commit than the one it names';
  const missing = read.needs.filter((c) => !isThere(clone, c)); if (missing.length > 0) return `it starts from ${missing[0].slice(0, 10)}, which is not here`;
  const r = git(clone, ['index-pack', '--stdin', '--fix-thin', '--strict', `--max-input-size=${MOST.bytes}`], { env, input: read.pack }); return r.code === 0 ? null : `git refuses what it holds: ${why(r.output)}`;
};
// From the remote that this clone already has, never from an address that the other side names.
const fetched = (clone, ref, commit, env) => {
  const listed = git(clone, ['ls-remote', 'origin', ref], { timeout: 10 * MINUTE }); if (listed.code !== 0) remoteFailure(`git ls-remote: ${listed.output.trim().slice(-300)}`);
  const there = listed.text.split('\n').map((l) => l.split('\t')).find(([, name]) => name === ref)?.[0]; if (!there) return `the shared remote has no ${ref}`; if (there !== commit) return `on the shared remote, ${ref} holds ${there.slice(0, 10)}, not the commit it names`;
  const r = git(clone, ['fetch', '-q', '--no-tags', '--no-write-fetch-head', '--no-recurse-submodules', '--refmap=', 'origin', ref], { env, timeout: 10 * MINUTE }); return r.code === 0 ? null : `git refuses what it holds: ${why(r.output)}`;
};
const bring = (clone, { bytes, ref, commit }, env) => (ref ? fetched(clone, ref, commit, env) : unpack(clone, bytes, commit, env)) ?? (isThere(clone, commit, { env }) ? null : 'the commit that it names did not come with it');
// The commit a work starts from, from the one who gives it. → { ref } or { why }.
export const receiveStart = (name, { bytes, commit }, { clone }) => (COMMIT.test(commit) ? aside(clone, ({ env, keep }) => { const no = bring(clone, { bytes, commit }, env); if (no) return { why: [no] }; keep(startRef(name), commit); return { ref: startRef(name) }; }) : { why: ['it names no commit'] });

// --- examined --------------------------------------------------------------------------------------------
// Each commit of it, one by one: what a commit adds and the next one takes away stays in the history.
const changesOf = (clone, commits, env) => {
  const out = sure(clone, ['diff-tree', '--stdin', '-r', '-z', '--root', '--no-renames', '--no-commit-id'], { env, input: `${commits.join('\n')}\n` }); const parts = out.split('\0'); const all = [];
  for (let i = 0; i + 1 < parts.length; i += 2) { const [, mode, , blob] = parts[i].replace(/^\n?:/, '').split(' '); all.push({ path: parts[i + 1], mode, blob }); }
  return all;
};
const some = (list, most = 5) => { const all = [...new Set(list)]; return `${all.slice(0, most).join(', ')}${all.length > most ? ` and ${all.length - most} more` : ''}`; };
const shown = (p) => (/[\p{C}\p{Zl}\p{Zp}"\\`]/u.test(p) ? JSON.stringify(p).slice(0, 120) : p);
// → every reason to refuse it whole. An empty list, and only that, lets it in.
const examined = (clone, { from, commit, zones, build }, { closed, tests }, env = process.env) => {
  const on = { env }; if (!over(clone, from, commit, on)) return { why: [`it does not come after ${from.slice(0, 10)}, the commit that was agreed`] }; const commits = sure(clone, ['rev-list', '--reverse', `--max-count=${MOST.commits + 1}`, `${from}..${commit}`], on).split('\n').filter(Boolean);
  if (commits.length === 0) return { why: ['it changes nothing'] }; if (commits.length > MOST.commits) return { why: [`it holds more than ${MOST.commits} commits`] }; if (sure(clone, ['rev-list', '--merges', `${from}..${commit}`], on) !== '') return { why: ['it holds a merge: only commits that follow the agreed one are taken'] };
  const changes = changesOf(clone, commits, env); const paths = [...new Set(changes.map((c) => c.path))]; if (paths.length === 0) return { why: ['it changes nothing'] }; if (paths.length > MOST.files) return { why: [`it changes more than ${MOST.files} files`] };
  const blobs = [...new Set(changes.filter((c) => !/^0+$/.test(c.blob) && c.mode !== '160000').map((c) => c.blob))]; const sizes = blobs.length === 0 ? [] : sure(clone, ['cat-file', '--batch-check=%(objecttype) %(objectsize)'], { ...on, input: `${blobs.join('\n')}\n` }).split('\n').map((l) => l.split(' '));
  if (sizes.some(([type]) => type !== 'blob')) return { why: ['it does not hold all of its files'] }; if (sizes.some(([, n]) => Number(n) > MOST.blob) || sizes.reduce((n, [, s]) => n + Number(s), 0) > MOST.all) return { why: [`its files weigh too much: ${MOST.blob / 1e6} MB for one, ${MOST.all / 1e6} for all`] };
  const odd = paths.filter((p) => /[\p{C}\p{Zl}\p{Zp}"\\`]|(^|\/)-/u.test(p) || /(^|\/)\.git(\/|$)/i.test(p)); const out = outOfZones(paths, zones); const shut = protectedPaths(paths, closed); const judges = build ? [] : paths.filter((p) => sensitiveReasons([p]).includes('what builds and tests it'));
  const links = changes.filter((c) => c.mode === '120000').map((c) => c.path); const modules = changes.filter((c) => c.mode === '160000').map((c) => c.path); const strange = changes.filter((c) => !['100644', '100755', '000000', '120000', '160000'].includes(c.mode)).map((c) => c.path);
  const text = sure(clone, ['log', '-p', '--format=', '--text', '--no-color', '--no-renames', '--no-ext-diff', '--no-textconv', '--src-prefix=a/', '--dst-prefix=b/', `${from}..${commit}`], on); const secrets = secretsAdded(text, tests).map((s) => s.where); const said = secretIn(sure(clone, ['log', '--format=%B%n%an%n%cn', `${from}..${commit}`], on));
  return { why: [
    odd.length > 0 && `names of files that are refused: ${some(odd.map(shown))}`, out.length > 0 && `outside the zones that were agreed: ${some(out.map(shown))}`, shut.length > 0 && `only a person changes these here: ${some(shut.map(shown))}`,
    judges.length > 0 && `it changes what builds or judges, and the offer did not open it: ${some(judges.map(shown))}`, links.length > 0 && `it brings links: ${some(links.map(shown))}`, modules.length > 0 && `it brings submodules: ${some(modules.map(shown))}`, strange.length > 0 && `it brings files of no known kind: ${some(strange.map(shown))}`,
    secrets.length > 0 && `it adds what looks like a secret: ${some(secrets.map(shown))}`, said && `the words of a commit hold what looks like ${said}`,
  ].filter(Boolean), files: paths, commits };
};
// The delivery of a neighbour, brought in and examined. → { ok: true, ref, commit, files, commits, touched } with `touched` the tests
// that were there before and that it changes, or { ok: false, why }. Nothing of it was run: what it proves is still to be played.
export const receive = (name, { bytes = null, ref = null, commit }, { from, zones, build = false }, at) => {
  const { clone } = at; if (!COMMIT.test(commit) || !COMMIT.test(from)) return { ok: false, why: ['it names no commit'] }; if (!isThere(clone, from)) return { ok: false, why: [`the commit that was agreed, ${from.slice(0, 10)}, is not here any more`] };
  return aside(clone, ({ env, keep }) => {
    const no = bring(clone, { bytes, ref, commit }, env); if (no) return { ok: false, why: [no] }; const read = examined(clone, { from, commit, zones, build }, at, env); if (read.why.length > 0) return { ok: false, why: read.why };
    const before = new Set(sure(clone, ['ls-tree', '-r', '-z', '--name-only', from]).split('\0')); keep(givenRef(name), commit);
    return { ok: true, ref: givenRef(name), commit, files: read.files, commits: read.commits, touched: read.files.filter((p) => before.has(p) && isTest(p, at.tests)) };
  });
};
// What was kept of one is forgotten, and git removes its objects when it cleans.
export const forget = (name, { clone }) => { for (const ref of [givenRef(name), startRef(name)]) git(clone, ['update-ref', '-d', ref]); };
// The same reading, by the one who delivers: what would be refused there is known here first. → every reason, or an empty list.
export const examine = (commit, { from, zones, build = false }, at) => (isThere(at.clone, sha(commit)) && isThere(at.clone, sha(from)) ? examined(at.clone, { from, commit, zones, build }, at).why : ['the commit, or the one that it starts from, is not here']);
export const isBefore = (from, to, { clone }) => over(clone, from, to);
export const tipOf = (ref, { clone }) => { const t = git(clone, ['rev-parse', '--verify', '-q', `${ref}^{commit}`]).text; return COMMIT.test(t) ? t : null; };
