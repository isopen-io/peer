// THE RULES OF A LINK, without input or output: the invitation, the key, what is signed, what is checked and in which
// order, which right each address asks, and where a followed instance may be (roadmap/23-console.md, point 2).

import { createHash, createHmac } from 'node:crypto';
import { BlockList, isIPv6 } from 'node:net';
import { same } from '../api.mjs';
import { WHOLE } from '../console/console-rules.mjs';

const MINUTE = 60_000;
export const INVITATION_LASTS = 15 * MINUTE;
export const CLOCK = 90_000;
// A request signed 90 s ahead is good for 90 s more: a nonce is kept for both.
export const NONCES_LAST = 2 * CLOCK;
export const CHANGES_AN_HOUR = 60;
export const ANSWER_LIMIT = 2_000_000;
export const REQUEST_LIMIT = 100_000;
export const WAITS = { usual: 10_000, most: 35_000, team: 120_000 };
// The commits of a neighbour travel in a message (src/team/): its address alone takes more, and no more than a few at once.
export const TEAM = '/own/team'; export const TEAM_LIMIT = 9_000_000;
// It is asked where a work is, again and again: counted apart from the changes of a person.
export const TEAM_AN_HOUR = 1200;
// How long an address that proved itself is trusted with words.
export const PROVED_FOR = 10_000;
export const LINK_RIGHTS = ['read', 'talk', 'control', 'work', 'machine', 'terminal'];

const HEX = { nonce: /^[0-9a-f]{32}$/, half: /^[0-9a-f]{64}$/ };
const NAME = /^[a-z0-9][a-z0-9.-]{0,62}$/;
const HOST = /^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/;
const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const sha256 = (v) => createHash('sha256').update(v).digest('hex');
const hmac = (key, v) => createHmac('sha256', key).update(v).digest('hex');
// What a file or another machine names is never looked for in what every object inherits.
export const own = (map, name) => (typeof name === 'string' && isMap(map) && Object.hasOwn(map, name) ? map[name] : null);
export const without = (map, name) => Object.fromEntries(Object.entries(map).filter(([n]) => n !== name));

// --- names and rights -------------------------------------------------------------------------------
export const isName = (v) => typeof v === 'string' && NAME.test(v);
// A host name as each system writes it → a name others can type.
export const nameFrom = (text) => { const n = String(text ?? '').toLowerCase().replace(/[^a-z0-9.-]+/g, '-').replace(/^[^a-z0-9]+/, '').slice(0, 63).replace(/[^a-z0-9]+$/, ''); return isName(n) ? n : 'peer'; };
// → why this link cannot be given, null when it can.
export const rightsProblem = (may) => {
  if (!Array.isArray(may) || may.length === 0) return `say what it may do: ${LINK_RIGHTS.join(', ')}`;
  if (may.includes('admin')) return `a link never administers: ${LINK_RIGHTS.join(', ')}`;
  const odd = may.find((r) => !LINK_RIGHTS.includes(r)); return odd === undefined ? null : `"${String(odd).slice(0, 40)}" is not one of ${LINK_RIGHTS.join(', ')}`;
};
// Every repository, the ones added later too. It is kept as this one word, which no repository can be called: they hold a "/".
export const EVERY = ['all'];
export const isEvery = (projects) => projects.length === 1 && projects[0] === EVERY[0];
export const isRepo = (v) => typeof v === 'string' && /^[\w.-]{1,100}\/[\w.-]{1,100}$/.test(v);

// --- the invitation ---------------------------------------------------------------------------------
const PREFIX = 'peer-link:';
// It names the hub as the instance knows it: that name, not the hub's own, is the one it signs with.
export const invitationText = ({ name, hub, addresses, secret }) => `${PREFIX}${Buffer.from(JSON.stringify({ v: 1, name, hub, addresses, secret })).toString('base64url')}`;
// → the invitation, null for anything else. A terminal may have cut the line in several.
export const readInvitation = (text) => {
  const line = typeof text === 'string' && text.length <= 8192 ? text.replace(/\s+/g, '') : '';
  if (!line.startsWith(PREFIX) || !/^[\w-]+$/.test(line.slice(PREFIX.length))) return null;
  let read; try { read = JSON.parse(Buffer.from(line.slice(PREFIX.length), 'base64url').toString('utf8')); } catch { return null; }
  const { v, name, hub, addresses, secret } = isMap(read) ? read : {};
  const good = v === 1 && isName(name) && isName(hub) && typeof secret === 'string' && HEX.half.test(secret) && Array.isArray(addresses) && addresses.length <= 20 && addresses.every((a) => typeof a === 'string' && a.length <= 300);
  return good ? { name, hub, addresses, secret } : null;
};

// --- the keys ---------------------------------------------------------------------------------------
const bytes = (hex) => Buffer.from(hex, 'hex');
// Signs the hello. It is what an instance keeps of an invitation once used: a second hello is recognised by it, and the
// link's key cannot be made from it.
export const helloKey = (secret) => hmac(bytes(secret), 'peer link hello v1');
export const linkKey = (secret, fromHub, fromInstance) => hmac(bytes(secret), `peer link key v1${fromHub}${fromInstance}`);
export const isHalf = (v) => typeof v === 'string' && HEX.half.test(v);
export const fingerprint = (key) => sha256(`peer link fingerprint v1${key}`).slice(0, 16).match(/.{4}/g).join('-');

// --- what is signed ---------------------------------------------------------------------------------
export const signRequest = (key, { method, target, at, nonce, person, body }) => hmac(bytes(key), JSON.stringify(['peer link v1', method, target, at, nonce, person ?? '', sha256(body ?? '')]));
export const signAnswer = (key, { nonce, status, body }) => hmac(bytes(key), JSON.stringify(['peer link answer v1', nonce, status, sha256(body)]));
export const signedHeaders = (key, { hub, method, target, at, nonce, person = null, body = '' }) => ({
  authorization: `PeerLink ${hub}`, 'x-peer-at': String(at), 'x-peer-nonce': nonce, 'x-peer-person': person ?? '',
  'x-peer-sign': signRequest(key, { method, target, at: String(at), nonce, person, body }),
});
const given = (headers) => ({ at: headers['x-peer-at'] ?? '', nonce: headers['x-peer-nonce'] ?? '', person: headers['x-peer-person'] ?? '', sign: headers['x-peer-sign'] ?? '' });
// → what the request says, once its signature is good; null otherwise.
export const signedBy = (key, { method, target, headers, body }) => {
  const { sign, ...said } = given(headers);
  if (!/^\d{1,16}$/.test(said.at) || !HEX.nonce.test(said.nonce) || !HEX.half.test(sign)) return null;
  return same(sign, signRequest(key, { method, target, ...said, body })) ? { at: Number(said.at), nonce: said.nonce, person: said.person === '' ? null : said.person } : null;
};

// --- which right each address asks ------------------------------------------------------------------
// 'any': whatever the link may do. An address that is not here is not given through a link.
const ASKS = [
  ['GET', /^\/own\/hello$/, 'any'], ['POST', /^\/own\/leave$/, 'any'],
  // What a hub must know to place a session: a link that may only talk still learns whether its repositories can be asked about.
  ['GET', /^\/own\/summary\.json$/, 'any'], ['GET', /^\/own\/(state|doctor|models|team)\.json$/, 'read'],
  ['GET', /^\/own\/(sessions|repos)\.json$/, 'talk'],
  ['GET', /^\/own\/requests\/([^/]+)(\/[^/]+)?$/, 'talk'], ['POST', /^\/own\/requests\/([^/]+)(\/[^/]+\/(messages|accept|cancel))?$/, 'talk'],
  ['POST', /^\/own\/(pause|resume)$/, 'control'], ['POST', /^\/own\/(?:retry|back|hold|tell|forget)\/([^/]+)\/[^/]+$/, 'control'],
  // The titles of the issues and the way of a task: what `state` shows, one at a time.
  ['GET', /^\/own\/graphs\/([^/]+)(\/[^/]+)?$/, 'read'],
  ['GET', /^\/own\/standing\/([^/]+)$/, 'read'], ['GET', /^\/own\/memory\/([^/]+)$/, 'read'],
  // What a mind decided: with "read", or with "talk" for the work of the person who asks. The console says which (`refusal`).
  ['GET', /^\/own\/mind\/([^/]+)\/[^/]+$/, 'any'],
  // Work that one Peer gives to another, and questions about the projects of the link: this address, and nothing else.
  ['GET', /^\/own\/team$/, 'work'], ['POST', /^\/own\/team$/, 'work'],
  // What is inside the machine, and a shell on it: rights of their own, never given with another one.
  ['GET', /^\/own\/machine(\/state)?$/, 'machine'], ['POST', /^\/own\/machine\/(plan|change)$/, 'machine'], ['POST', /^\/own\/terminal(\/[^/]+(\/end)?)?$/, 'terminal'], ['GET', /^\/own\/terminal\/[^/]+$/, 'terminal'],
];
// → { right, project }, null for what no link may ask.
export const asksFor = (method, pathname) => {
  const [, pattern, right] = ASKS.find(([m, p]) => m === method && p.test(pathname)) ?? [];
  if (!right) return null;
  if (!/^\/own\/(requests|retry|back|hold|tell|forget|graphs|standing|mind|memory)\//.test(pathname)) return { right, project: null };
  try { return { right, project: decodeURIComponent(pattern.exec(pathname)[1]) }; } catch { return null; }
};
export const covers = (projects, repo) => typeof repo === 'string' && projects.some((p) => p.toLowerCase() === repo.toLowerCase());

// To leave takes nothing but the link itself, and is never too much. A plan says what a change would do, and does nothing.
// What a neighbour says is not a change of a person: whether work is taken is a setting of its own (`team.take`), and it has its own count.
const isChange = (method, pathname) => method !== 'GET' && !['/own/leave', '/own/machine/plan', TEAM].includes(pathname);
// An award, an answer or a message that is sent again must not serve twice, whatever restarted in between.
const isNoted = (method, pathname) => method !== 'GET' && pathname === TEAM;
// To open a terminal is one change. What is typed in it afterwards is not one more each time: it is neither counted nor
// noted on disk, and the same bytes sent again are still refused, for as long as that terminal can live.
const isTyped = (pathname) => /^\/own\/terminal\/./.test(pathname);
const PART = 'this is about the whole machine, and this link names only some of its repositories: invite this hub again there, with --projects all';
// Why this link does not give what is asked, null when it does.
const notGiven = (link, { method, pathname, person }, { repoOf, write }) => {
  const no = (code, words) => ({ code, words });
  if (person !== null && !/^[a-z0-9][a-z0-9-]{0,62}$/.test(person)) return no(400, 'this is not the name of a person');
  const asks = asksFor(method, pathname);
  if (!asks) return no(403, 'never through a link: do it on the instance itself');
  if (asks.right !== 'any' && !link.may.includes(asks.right)) return no(403, `this link does not give "${asks.right}": invite this hub again, with --may`);
  if (/^\/own\/(machine|terminal)(\/|$)/.test(pathname) && !isEvery(link.projects)) return no(403, PART);
  if (/^\/own\/(pause|resume)$/.test(pathname) && !isEvery(link.projects)) return no(403, WHOLE);
  // One answer for a project it does not name and for one that does not exist.
  if (asks.project !== null && !isEvery(link.projects) && !covers(link.projects, repoOf(asks.project))) return no(403, 'this link does not name that project: invite this hub again, with --projects');
  return isChange(method, pathname) && !write ? no(403, 'that instance is read-only: on it, peer config set dashboard.write true') : null;
};
// The checks on a request, in their order: the link, the signature, the clock, the right, the project, the changes of the
// hour, the nonce. Only a change that is allowed is noted on disk: whatever is refused costs the machine nothing there.
// `fresh(nonce, change)` → null, or why not; `repoOf(project)` → its repository; `write`: whether anything is changed from
// here; `hourly`: `take()` → null, or why not, and `back()`, for a change that was not one.
// → { bare } before a good signature, then { said, refused: null | { code, words } }.
export const judged = async (link, { method, target, pathname, headers, body }, { now, fresh, repoOf, write = true, hourly = { take: () => null, back: () => {} } }) => {
  if (!link) return { bare: true };
  const said = signedBy(link.key, { method, target, headers, body: body ?? '' });
  if (!said) return { bare: true };
  const refused = (code, words) => ({ said, refused: { code, words } });
  if (Math.abs(now - said.at) > CLOCK) return refused(401, 'the clocks of the two machines are more than 90 seconds apart: set them right');
  const change = isChange(method, pathname) && !isTyped(pathname); let why = notGiven(link, { method, pathname, person: said.person }, { repoOf, write }); let taken = false;
  if (!why && change) { why = hourly.take(); taken = !why; }
  const again = await fresh(said.nonce, (change || isNoted(method, pathname)) && !why);
  if (again && taken) hourly.back();
  if (again ?? why) return refused((again ?? why).code, (again ?? why).words);
  return { said, refused: null };
};

// --- where a followed instance may be ---------------------------------------------------------------
// Every address that reaches this machine by its loopback, `0.0.0.0` and `::` included: connecting there goes there too.
const LOOPBACK = new BlockList(); LOOPBACK.addSubnet('127.0.0.0', 8, 'ipv4'); LOOPBACK.addSubnet('0.0.0.0', 8, 'ipv4'); LOOPBACK.addAddress('::1', 'ipv6'); LOOPBACK.addAddress('::', 'ipv6');
export const isLoopback = (ip) => LOOPBACK.check(ip, isIPv6(ip) ? 'ipv6' : 'ipv4');
// `0x7f000001` is 127.0.0.1 for whoever connects: a name is one only when it is read as it is written.
const asWritten = (host) => { try { return new URL(`https://${host}`).hostname === host; } catch { return false; } };
// → why this address is refused, null when it is good. `mine`: the ports and the names this instance answers under.
export const addressProblem = (given, mine = { ports: [], hosts: [] }) => {
  const address = typeof given === 'string' ? given : '';
  const [, local] = /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})$/.exec(address) ?? []; const [, host] = /^https:\/\/([^/:@?#]+)$/.exec(address) ?? [];
  if (local && Number(local) <= 65_535) return mine.ports.includes(Number(local)) ? `${address} is this machine's own port: give the other end of your tunnel, on another port` : null;
  if (host && HOST.test(host) && !/^[\d.]+$/.test(host) && !/(^|\.)localhost$/.test(host) && asWritten(host)) return mine.hosts.includes(host) ? `${host} is a name of this instance` : null;
  return 'an address is http://127.0.0.1:<port>, the end of your tunnel, or https://<name>';
};
export const localPort = (address) => (addressProblem(address) === null && address.startsWith('http:') ? Number(address.split(':')[2]) : null);

// --- what an answer is worth ------------------------------------------------------------------------
const oneLine = (v) => (typeof v === 'string' ? v.replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ').trim().slice(0, 400) : '');
// Nothing of an answer without its proof is shown, not even its status.
export const readAnswer = (key, { nonce, status, proof, body }) => {
  if (typeof proof !== 'string' || !same(proof, signAnswer(key, { nonce, status, body }))) {
    return { state: 'unknown', error: status >= 300 && status < 400 ? 'what answers there sends elsewhere: Peer follows no redirect' : 'what answers there does not know this link: it was removed on that side, or it is another program' };
  }
  let read; try { read = JSON.parse(body.toString('utf8')); } catch { return { state: 'unknown', error: 'the answer is not JSON' }; }
  if (status === 401) return { state: 'clock', error: oneLine(read?.error) || 'the clocks differ' };
  if (status === 403) return { state: 'refused', status, body: read, error: oneLine(read?.error) || 'that instance refuses' };
  return { state: 'ok', status, body: read };
};

const REST = [5_000, 10_000, 30_000, 60_000];
export const backOff = (failures) => (failures <= 0 ? 0 : REST[Math.min(failures, REST.length) - 1]);
export const NEW_HEALTH = { state: null, seen: null, ms: null, error: null, failures: 0, again: 0, proved: null, last: null };
// What is remembered of an instance after an answer. `quick`: its time says something of the path, unlike a long wait.
export const learned = (before, answer, { at, hello = false, reading = true, quick = true }) => {
  if (['ok', 'refused'].includes(answer.state)) {
    // A change refused says nothing of the link: the next reading does.
    const bad = answer.state === 'refused' && reading;
    return { ...before, state: bad ? 'refused' : 'ok', error: bad ? answer.error : null, seen: at, ms: quick ? answer.ms ?? before.ms : before.ms, failures: 0, again: 0, last: null, proved: hello && answer.state === 'ok' ? at : before.proved };
  }
  // Several questions that fail together are one failure.
  const failures = at >= before.again ? before.failures + 1 : before.failures;
  return { ...before, state: answer.state, error: answer.error, failures, again: at >= before.again ? at + backOff(failures) : before.again, proved: null, last: answer };
};

// --- what is kept -----------------------------------------------------------------------------------
export const NO_LINKS = { out: {}, in: {}, invites: {} };
export const areLinks = (v) => isMap(v) && ['out', 'in', 'invites'].every((k) => isMap(v[k]) && Object.values(v[k]).every((l) => isMap(l) && typeof l[k === 'invites' ? 'hello' : 'key'] === 'string' && Array.isArray(l.may) && Array.isArray(l.projects)));
// An invitation past its time is forgotten, used or not.
export const swept = (state, now) => ({ ...state, invites: Object.fromEntries(Object.entries(state.invites).filter(([, i]) => i.expires > now)) });
// An invitation serves one hello. → { state, link } or { state, twice, cut }: used before, `cut` when that ended the link.
export const greeted = (state, hub, { hello, nonce, fromHub, fromInstance, now }) => {
  const invite = own(state.invites, hub);
  if (!invite || invite.hello !== hello) return { state, gone: true };
  if (invite.used) {
    // The same bytes again are an echo of the first hello, not somebody else who holds the invitation.
    if (invite.used === nonce) return { state, twice: true, cut: false };
    return { state: { ...state, in: without(state.in, hub) }, twice: true, cut: own(state.in, hub) !== null };
  }
  const { secret, ...spent } = invite; const link = { key: linkKey(secret, fromHub, fromInstance), may: invite.may, projects: invite.projects, since: now };
  return { state: { ...state, in: { ...state.in, [hub]: link }, invites: { ...state.invites, [hub]: { ...spent, used: nonce } } }, link };
};
