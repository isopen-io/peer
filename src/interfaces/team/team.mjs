// THE ADDRESS THAT LISTENS, for agents that are not linked: `/.well-known/agent-card.json` and `/a2a`, on the port of the page, in
// A2A 1.0. It is closed until the owner gives a first key: `peer team key <name>`. A key is shown once, and only its hash stays here. It
// says what its agent may do and for which projects, and it is worth a number of requests an hour. What is answered is in
// src/team/answer.mjs, the same as for a linked Peer.

import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME, machine, stop } from '../../config.mjs';
import { CARD_PATH, Fault, faulted, isId, versionProblem } from '../../team/a2a.mjs';
import { answerTo, cardFor } from '../../team/answer.mjs';
import { atDesk } from '../../team/desk.mjs';
import { bodyOf, Refused, refuse, same } from '../api.mjs';
import { note } from '../console/console-journal.mjs';
import { EVERY, isEvery, isName, own, without } from '../links/link-rules.mjs';
import { selfName } from '../links/links.mjs';

export const MAY = ['consult', 'work'];
// Requests, and questions or offers among them, that one key is worth in an hour.
const AN_HOUR = { requests: 1200, messages: 60 }; const LIMITS = { consult: 100_000, work: 9_000_000 }; const WAIT = 20_000;

// --- the keys --------------------------------------------------------------------------------------------
const FILE = join(HOME, 'team/keys.json'); const hash = (key) => createHash('sha256').update(key).digest('hex'); const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const keysNow = () => {
  if (!existsSync(FILE)) return {}; if (process.platform !== 'win32' && (statSync(FILE).mode & 0o077) !== 0) stop(`${FILE} can be read by others: chmod 600 it`);
  let read; try { read = JSON.parse(readFileSync(FILE, 'utf8')); } catch { /* said below */ } return isMap(read) && Object.values(read).every((k) => isMap(k) && /^[0-9a-f]{64}$/.test(k.hash) && Array.isArray(k.may) && Array.isArray(k.projects)) ? read : stop(`${FILE} cannot be read: delete it, and make the keys again`);
};
const change = (work) => atDesk(() => { const next = work(keysNow()); mkdirSync(join(HOME, 'team'), { recursive: true, mode: 0o700 }); writeFileSync(`${FILE}.new`, JSON.stringify(next), { mode: 0o600 }); if (process.platform !== 'win32') chmodSync(`${FILE}.new`, 0o600); renameSync(`${FILE}.new`, FILE); });
// → the key, which nobody can read again. Made a second time under one name, the first one ends.
export const giveKey = (name, { may = ['consult'], projects = [], now = Date.now(), random = randomBytes } = {}) => {
  if (!isName(name)) stop('name the agent: lower-case letters, digits, dots and dashes'); if (may.length === 0 || may.some((m) => !MAY.includes(m))) stop(`--may: ${MAY.join(', ')}, or both`); const known = Object.values(machine().projects).map((p) => p.repo);
  const repos = projects === 'all' ? EVERY : projects.map((r) => known.find((k) => k.toLowerCase() === String(r).toLowerCase()) ?? stop(`"${String(r).slice(0, 80)}" is not a repository of this machine: ${known.join(', ') || 'none'}`)); if (repos.length === 0) stop('name its projects: --projects <repository>,… or all');
  const key = `peer-team-${random(32).toString('base64url')}`; change((all) => ({ ...all, [name]: { hash: hash(key), may: [...new Set(may)], projects: [...new Set(repos)], since: now } })); note({ who: 'owner', what: `gave a key of the team to ${name}` }); return key;
};
export const takeKey = (name) => { let found = false; change((all) => { found = own(all, name) !== null; return without(all, name); }); if (found) note({ who: 'owner', what: `ended the key of ${name}` }); return found; };

// --- who calls ---------------------------------------------------------------------------------------------
const calls = new Map();
const spent = (mark, kind, most, now) => { const id = `${kind} ${mark}`; const lately = (calls.get(id) ?? []).filter((t) => now - t < 3_600_000); calls.set(id, [...lately, now].slice(-most - 1)); return lately.length >= most; };
// Every key is compared, whichever is the good one.
const holderOf = (request) => { const [, given] = /^Bearer (\S{1,200})$/i.exec(request.headers.authorization ?? '') ?? []; if (!given) return null; const mine = hash(given); return Object.entries(keysNow()).reduce((found, [name, k]) => (same(k.hash, mine) ? { name, ...k } : found), null); };
const unknown = () => [401, { error: 'show the key that the owner of this Peer gave you: authorization: Bearer <key>' }, { 'www-authenticate': 'Bearer' }];
// `from`: 'here' or 'tunnel', as the page reads it. → [status, body, headers], null for any other address.
export const teamRoute = async (request, url, { from, clock = Date.now } = {}) => {
  const isCard = url.pathname === CARD_PATH; if (!isCard && url.pathname !== '/a2a') return null; if (Object.keys(keysNow()).length === 0) refuse(404, 'no such address');
  if (isCard) { if (request.method !== 'GET') refuse(405, 'GET'); return [200, cardFor({ url: `${from === 'here' ? 'http' : 'https'}://${request.headers.host}/a2a` })]; }
  if (request.method !== 'POST') refuse(405, 'POST'); const who = holderOf(request); if (!who) return unknown(); const mark = who.hash.slice(0, 16); const now = clock();
  if (spent(mark, 'requests', AN_HOUR.requests, now)) refuse(429, `this key is worth ${AN_HOUR.requests} requests an hour: wait`); const wrong = versionProblem(request.headers['a2a-version']);
  // What is not JSON is a fault of the protocol, and has its number there.
  let body; try { body = await bodyOf(request, who.may.includes('work') ? LIMITS.work : LIMITS.consult); } catch (e) { if (!(e instanceof Refused) || e.code !== 400) throw e; return [200, faulted(null, new Fault('parse', e.message))]; }
  if (wrong) return [200, faulted(isId(body.id) || Number.isSafeInteger(body.id) ? body.id : null, wrong)]; if (body.method === 'SendMessage' && spent(mark, 'messages', AN_HOUR.messages, now)) refuse(429, `this key is worth ${AN_HOUR.messages} messages an hour: wait`);
  return [200, await answerTo(body, { name: who.name, key: `key ${mark}`, circle: 'outside', may: who.may, projects: isEvery(who.projects) ? null : who.projects, me: selfName() }, { wait: WAIT })];
};

// Said by `peer doctor`, with no name: a hub reads these lines too.
export const doctorLines = () => {
  const { team, dashboard } = machine(); const keys = Object.keys(keysNow()).length; if (team.take === 'never' && keys === 0) return []; const closed = !dashboard.port;
  return [{ ok: !closed, good: `team: ${team.take === 'linked' ? 'takes work from linked Peers' : 'takes no work'}, ${keys === 0 ? 'closed to other agents' : `${keys} key(s) given to other agents`}`, bad: 'team: nobody can reach this Peer, its page has no port: peer config set dashboard.port 8012' }];
};
