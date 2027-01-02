// LINKS: the right of one instance to read and instruct another, with a key of its own (roadmap/23-console.md, point 2).
//
// Rules without input or output live in src/interfaces/links/link-rules.mjs: what is signed, what is checked and in which order. What is
// kept is in src/interfaces/links/link-store.mjs, the command `peer link` in src/interfaces/links/link-command.mjs, the request to another instance in
// src/interfaces/links/link-ask.mjs.

import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { bodyOf, rawOf, refuse } from '../api.mjs';
import { machine, stop } from '../../config.mjs';
import { note } from '../console/console-journal.mjs';
import { say } from '../../host.mjs';
import { Away } from '../../team/away.mjs';
import { closesPorts } from '../../platform.mjs';
import { ask, exchange, forgotten, healthOf } from './link-ask.mjs';
import { addressProblem, CHANGES_AN_HOUR, CLOCK, EVERY, fingerprint, greeted, helloKey, INVITATION_LASTS, invitationText, isEvery, isHalf, isName, isRepo, judged, linkKey, localPort, own, readInvitation, REQUEST_LIMIT, rightsProblem, signAnswer, signedBy, TEAM, TEAM_AN_HOUR, TEAM_LIMIT, without } from './link-rules.mjs';
import { changeLinks, linksNow, nonceKeeper, selfName } from './link-store.mjs';

export { ask, healthOf, selfName };
export const linkCommand = async (args) => (await import('./link-command.mjs')).linkCommand(args);
const VERSION = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')).version;
const list = (names) => names.join(', ') || 'nothing';

// The very bytes the dashboard sends: the proof covers them.
const wire = (body) => `${JSON.stringify(body)}\n`;
const sealing = (key, nonce) => (status, body) => ({ 'x-peer-proof': signAnswer(key, { nonce, status, body }) });
// Before a good signature, one answer for everything: a link that ended and one that never was look the same.
const bare = () => refuse(401, 'no such link');
const bytesOf = async (request) => { try { return await rawOf(request); } catch { return bare(); } };
// The address of the team takes commits, when a link of this machine gives that right to somebody: a few at once, so that nobody
// fills the memory before its signature is read. Which names exist is not told by it.
let heavy = 0; const TEAMS = 4;
const teamBytes = async (request) => {
  const open = heavy < TEAMS && Object.values(kept(Date.now()).in).some((l) => l.may.includes('work')); if (open) heavy += 1;
  try { return await rawOf(request, open ? TEAM_LIMIT : REQUEST_LIMIT); } catch { return bare(); } finally { if (open) heavy -= 1; }
};
const kept = (now) => { try { return linksNow({ now }); } catch (e) { console.error(e.message); return bare(); } };

// --- making a link ----------------------------------------------------------------------------------
// The names and ports this instance answers under: it never follows itself.
const mine = (port) => { const { dashboard, api, engine } = machine(); return { ports: [dashboard.port, api.port, engine.port, port].filter(Boolean), hosts: dashboard.hosts }; };
// The addresses a hub may be told. Never the one on this machine: over there, that port belongs to whoever took it.
export const addressesHere = ({ port, hosts } = machine().dashboard) => (port ? hosts.map((h) => `https://${h}`) : []);

// → { invitation, expires }: the only time the secret is shown. `projects`: a list of repositories, or "all".
export const invite = async (hub, { may = ['read'], projects = [], now = Date.now(), random = randomBytes } = {}) => {
  if (!isName(hub)) refuse(400, 'name the hub: lower-case letters, digits, dots and dashes');
  const wrong = rightsProblem(may); if (wrong) refuse(400, wrong);
  // Its people would be taken for this instance's own.
  if (hub === selfName()) refuse(409, `this instance is called ${hub} too: give the hub another name`);
  const known = Object.values(machine().projects).map((p) => p.repo);
  const repos = projects === 'all' ? EVERY : Array.isArray(projects) ? projects.map((r) => known.find((k) => k.toLowerCase() === String(r).toLowerCase()) ?? refuse(400, `"${String(r).slice(0, 80)}" is not a repository of this machine: ${list(known)}`)) : refuse(400, '"projects" is a list of repositories, or "all"');
  if (!machine().dashboard.port) refuse(409, 'the page needs a port of its own first: peer config set dashboard.port 8012');
  const secret = random(32).toString('hex'); const expires = now + INVITATION_LASTS;
  await changeLinks((s) => {
    if (own(s.in, hub)) refuse(409, `${hub} already follows this instance: peer link remove ${hub}, first`);
    return { state: { ...s, invites: { ...s.invites, [hub]: { secret, hello: helloKey(secret), may: [...new Set(may)], projects: [...new Set(repos)], since: now, expires, used: null } } } };
  }, { now });
  return { invitation: invitationText({ name: selfName(), hub, addresses: addressesHere(), secret }), expires };
};

// `POST /link/hello`: the one request an invitation's secret signs. → [status, body, headers]
export const hello = async (request, url, { clock = Date.now, random = randomBytes } = {}) => {
  const hub = /^PeerLink (\S+)$/.exec(request.headers.authorization ?? '')?.[1];
  // Before the name, as for any request of a hub.
  const body = await bytesOf(request); const now = clock();
  const invitation = own(kept(now).invites, hub) ?? bare();
  const said = signedBy(invitation.hello, { method: request.method, target: request.url, headers: request.headers, body }) ?? bare();
  const answer = (status, body) => [status, body, sealing(invitation.hello, said.nonce)(status, wire(body))];
  if (Math.abs(now - said.at) > CLOCK) return answer(401, { error: 'the clocks of the two machines are more than 90 seconds apart: set them right' });
  let theirs; try { theirs = (await bodyOf(request)).nonce; } catch { /* said below */ }
  if (request.method !== 'POST' || !isHalf(theirs)) return answer(400, { error: 'this is not a hello' });
  const nonce = random(32).toString('hex');
  const { gone, twice, cut, link } = await changeLinks((s) => greeted(s, hub, { hello: invitation.hello, nonce: said.nonce, fromHub: theirs, fromInstance: nonce, now }), { now });
  if (gone) return bare();
  if (twice) {
    say(`the invitation for ${hub} was used a second time, and refused${cut ? `. One of the two was not ${hub}: its link is removed. Invite it again` : ''}`);
    if (cut) note({ who: 'peer', hub, what: `link of ${hub} removed: its invitation was used twice` }, { at: now });
    return answer(409, { error: 'this invitation was already used: ask for another one' });
  }
  say(`${hub} now follows this instance. Its link: ${fingerprint(link.key)}, the same on both sides. It may ${list(link.may)}, for ${isEvery(link.projects) ? 'every repository' : list(link.projects)}`);
  note({ who: 'owner', hub, what: `${hub} now follows this instance` }, { at: now });
  return answer(200, { name: selfName(), version: VERSION, nonce, may: link.may, projects: link.projects });
};

const invitationIn = (text) => readInvitation(text) ?? refuse(400, 'this is not an invitation: "peer link invite <hub>", on the instance to follow, prints one');
// Everything about an invitation that this machine can judge alone. → { read, name, good: the addresses to try }
// An address of this machine is somebody's word about another machine's tunnel: any program here may hold that port. Only
// the owner gives one, with `at`.
const toFollow = ({ invitation, as, at = null, port = null, now }) => {
  const read = invitationIn(invitation); const name = as ?? read.name;
  if (!isName(name)) refuse(400, 'a name is lower-case letters, digits, dots and dashes');
  if (name === selfName()) refuse(409, `this instance is called ${name} too: give the other one another name, with --as`);
  const known = linksNow({ now }); isFree(known, name);
  if (Object.values(known.invites).some((i) => i.hello === helloKey(read.secret))) refuse(409, 'this invitation is this instance\'s own: give it to the hub');
  const here = mine(port); const offered = at ? [at] : read.addresses.filter((a) => a.startsWith('https:'));
  if (offered.length === 0) refuse(400, 'this invitation names no https:// address: on this machine, its owner opens a tunnel and gives its end, peer link add --at http://127.0.0.1:<port>');
  const good = offered.filter((a) => addressProblem(a, here) === null);
  if (good.length === 0) refuse(400, `${addressProblem(offered[0], here)}. On this machine, the owner gives another with --at`);
  return { read, name, good };
};
const isFree = (s, name) => { if (own(s.out, name)) refuse(409, `${name} is already followed from here: give this one another name, or remove that one first`); };
// What answered, or did not, is said to the owner on the machine. Anybody else would learn from it what runs where.
const NOT_FOLLOWED = 'no instance could be followed with this invitation. It serves once, for 15 minutes: ask for another, or follow it on this machine, where Peer says why: peer link add';
// Follow an instance. `at`: an address other than the invitation's, which only the owner gives, on the machine; `home`:
// whether it is the owner, there. → the name it has here
export const follow = async ({ invitation, as, at = null, person = null, port = null, home = true, now = Date.now(), random = randomBytes, send = exchange }) => {
  const { read, name, good } = toFollow({ invitation, as, at, port, now });
  const fails = (words) => refuse(409, home ? words : NOT_FOLLOWED);
  // One hello for all the addresses: whoever keeps it and sends it again is an echo, not somebody else with the invitation.
  const key = helloKey(read.secret); const half = random(32).toString('hex'); const once = random(16); let failure;
  for (const address of good) {
    // One after the other: the first that proves to be the instance takes the invitation.
    const a = await send({ address, key, me: read.hub, given: Boolean(at) }, { method: 'POST', path: '/link/hello', body: { nonce: half }, random: () => once });
    if (a.state === 'ok' && a.status === 200 && isHalf(a.body?.nonce) && rightsProblem(a.body.may) === null && Array.isArray(a.body.projects)) {
      const link = { address, given: Boolean(at), me: read.hub, key: linkKey(read.secret, half, a.body.nonce), may: a.body.may, projects: isEvery(a.body.projects) ? EVERY : a.body.projects.filter(isRepo), since: now };
      try { await changeLinks((s) => { isFree(s, name); return { state: { ...s, out: { ...s.out, [name]: link } } }; }); } catch (e) { await leave(link); throw e; }
      note({ who: person ?? 'owner', what: `followed ${name}` });
      await ask(name, { path: '/own/hello', wait: 3000 });
      return name;
    }
    // Proven, or perhaps received: the invitation is spent, or will be refused elsewhere for the same reason.
    if (['ok', 'refused', 'clock', 'late'].includes(a.state)) fails(`${address}: ${a.body?.error ?? a.error ?? 'an answer this version does not understand'}${a.state === 'late' ? '. Ask for another invitation' : ''}`);
    failure ??= a.state === 'unknown' ? `what answers at ${address} does not know this invitation: it is older than 15 minutes, it was replaced, or another program is there` : `${address}: ${a.error}`;
  }
  return fails(`${failure}. Is your tunnel open, and Peer's page served over there?`);
};

// --- ending one -------------------------------------------------------------------------------------
// The other side is told when it can be. It learns it at the next request otherwise: the key is gone.
const leave = async (link) => { const a = await exchange(link, { method: 'POST', path: '/own/leave', wait: 3000 }); return a.state === 'ok' && a.status === 200; };
// → { found, told }
export const removeOut = async (name, who = null) => {
  let link; await changeLinks((s) => { link = own(s.out, name); return { state: { ...s, out: without(s.out, name) } }; });
  if (!link) return { found: false };
  forgotten(name); note({ who: who ?? 'owner', what: `stopped following ${name}` });
  return { found: true, told: await leave(link), me: link.me };
};
export const removeIn = async (hub, who = null) => {
  let found; await changeLinks((s) => { found = own(s.in, hub) !== null || own(s.invites, hub)?.used === null; return { state: { ...s, in: without(s.in, hub), invites: without(s.invites, hub) } }; });
  if (found) note({ who: who ?? 'owner', hub, what: `${hub} no longer follows this instance` });
  return { found };
};

// --- a hub calls ------------------------------------------------------------------------------------
const seenIn = new Map(); const changes = new Map(); const fresh = nonceKeeper();
const hourlyOf = (mark, now) => {
  const lately = () => (changes.get(mark) ?? []).filter((t) => now - t < 3_600_000);
  return {
    take: () => { const l = lately(); if (l.length >= CHANGES_AN_HOUR) return { code: 429, words: `this link has made ${CHANGES_AN_HOUR} changes in an hour: wait` }; changes.set(mark, [...l, now]); return null; },
    back: () => { const l = lately(); const i = l.lastIndexOf(now); changes.set(mark, l.filter((_, n) => n !== i)); },
  };
};
// A request that says `authorization: PeerLink <hub>`. → the caller src/interfaces/console/console.mjs describes, with `seal(status, body)`,
// which gives the headers that prove the answer, and `holds()`: whether the link is still there, asked again before an answer
// leaves. It refuses with a bare 401 until the signature is good.
// What is refused after that must carry its proof: the caller then has no right left and `refused`, which `linksRoute`
// says first, and so does whatever else asks it for anything.
export const linkCaller = async (request, url, hub, { clock = Date.now, keeper = fresh, write = machine().dashboard.write } = {}) => {
  // Read before the name is looked up: whoever announces a body and sends none waits as long for any name.
  const body = await (url.pathname === TEAM && request.method === 'POST' ? teamBytes(request) : bytesOf(request));
  const now = clock(); const link = own(kept(now).in, hub) ?? bare(); const { method, headers } = request; const mark = fingerprint(link.key);
  const { bare: unknown, said, refused } = await judged(link, { method, target: request.url, pathname: url.pathname, headers, body }, {
    now, fresh: keeper, repoOf: (project) => own(machine().projects, project)?.repo ?? null, write, hourly: hourlyOf(mark, now),
  });
  if (unknown) bare();
  seenIn.set(mark, now);
  const no = () => { if (refused) refuse(refused.code, refused.words); };
  // Whoever leaves is answered with the key it has just given up.
  const holds = () => { if (url.pathname === '/own/leave') return true; try { return fingerprint(own(linksNow().in, hub)?.key ?? '') === mark; } catch { return false; } };
  return {
    kind: 'link', from: 'link', person: said.person, hub, link: mark, refused, holds,
    here: link.here === true, may: refused ? [] : [...link.may], projects: refused ? [] : isEvery(link.projects) ? null : [...link.projects], seal: sealing(link.key, said.nonce),
    code: (right) => { no(); return link.may.includes(right) ? null : refuse(403, `this link does not give "${right}"`); },
    // A change is counted before anybody hears of it: nothing is left to count here.
    spend: no,
  };
};

// Said by `peer doctor`, with no name: a hub reads these lines too. → [{ ok, good, bad }]
export const doctorLines = ({ closes = closesPorts } = {}) => {
  let ends; try { ends = Object.values(linksNow().out).filter((l) => localPort(l.address) !== null).length; } catch (e) { return [{ ok: false, good: '', bad: e.message }]; }
  return ends === 0 || closes() ? [] : [{ ok: true, good: `links: this system cannot close single ports (Linux 6.7 can): what a project runs here can reach the ends of ${ends} tunnel(s) to followed instances. Without a key, it is only refused there` }];
};

// --- the addresses ----------------------------------------------------------------------------------
// The instances this one follows. → [{ name, me, address, may, projects, since, fingerprint }], `me`: what that instance calls this one
export const followed = () => Object.entries(linksNow().out).map(([name, { me, address, may, projects, since, key }]) => ({ name, me, address, may, projects, since, fingerprint: fingerprint(key) }));
// Who follows this one, and the invitations nobody has used yet.
export const following = () => {
  const all = linksNow(); const line = { state: null, address: null };
  return [
    ...Object.entries(all.in).map(([name, { may, projects, since, key }]) => ({ ...line, name, may, projects, since, seen: seenIn.get(fingerprint(key)) ?? null, fingerprint: fingerprint(key), expires: null })),
    ...Object.entries(all.invites).filter(([, i]) => i.used === null).map(([name, { may, projects, since, expires }]) => ({ ...line, name, may, projects, since, seen: null, fingerprint: null, expires })),
  ];
};
const outLine = ({ me, ...l }) => { const { state, seen } = healthOf(l.name); return { ...l, seen, state, expires: null }; };
// Whoever does not answer at once is shown as it was: a slow machine never holds the page up.
const soon = (work, ms = 1500) => { let t; return Promise.race([work, new Promise((r) => { t = setTimeout(r, ms); })]).finally(() => clearTimeout(t)); };
// The owner, with the machine's own key, on the machine itself.
const atHome = (caller) => caller.kind === 'owner' && caller.from === 'here';
const administers = async (caller, ground, change) => {
  if (caller.kind === 'link' || !caller.may.includes('admin')) refuse(403, caller.kind === 'link' ? 'never through a link: do it on the instance itself' : 'this asks for the right "admin" (remote.people in peer.yaml)');
  if (!change) return null;
  if (!ground.settings().write) refuse(403, 'this page is read-only: peer config set dashboard.write true');
  return await caller.code('admin') ?? caller.person;
};
const ofLink = async (request, url, caller, ground) => {
  if (caller.refused) refuse(caller.refused.code, caller.refused.words);
  if (url.pathname === TEAM) return ofTeam(request, caller);
  if (request.method === 'GET') return url.pathname === '/own/hello' ? [200, { name: selfName(), version: VERSION, at: ground.clock() }] : null;
  if (url.pathname === '/own/leave') {
    await changeLinks((s) => { const link = own(s.in, caller.hub); return { state: link && fingerprint(link.key) === caller.link ? { ...s, in: without(s.in, caller.hub) } : s }; });
    say(`${caller.hub} no longer follows this instance`); note({ who: caller.person ?? 'owner', hub: caller.hub, what: `${caller.hub} no longer follows this instance` });
    return [200, { done: true }];
  }
  return null;
};
// What a neighbour says to this Peer, and what it answers (src/team/answer.mjs). The link names who speaks, and its projects.
const calls = new Map();
const ofTeam = async (request, caller) => {
  const now = Date.now(); const lately = (calls.get(caller.link) ?? []).filter((t) => now - t < 3_600_000); if (lately.length >= TEAM_AN_HOUR) refuse(429, `this link was used ${TEAM_AN_HOUR} times in an hour by its team: wait`); calls.set(caller.link, [...lately, now]);
  const { answerTo, cardFor } = await import('../../team/answer.mjs'); const me = selfName();
  const who = { name: caller.hub, key: `link ${caller.link}`, circle: caller.here ? 'here' : 'fleet', may: ['work', 'consult'], projects: caller.projects, me }; return [200, request.method === 'GET' ? cardFor({ url: TEAM, name: me, caller: who }) : await answerTo(await bodyOf(request, TEAM_LIMIT), who)];
};
// The instances that this one follows with the right "work", as the neighbours of its team (src/seams.mjs).
export const teammates = () => Object.entries(linksNow().out).filter(([, l]) => l.may.includes('work')).map(([name, link]) => {
  const said = async (what) => {
    const a = await ask(name, { path: TEAM, large: true, ...what }); if (a.state === 'ok' && a.status === 200) return a.body;
    if (['late', 'unreachable'].includes(a.state) || (a.state === 'ok' && (a.status === 429 || a.status >= 500))) throw new Away(a.error ?? a.body?.error ?? `it answers ${a.status}`); stop(String(a.error ?? a.body?.error ?? `it answers ${a.status}`).slice(0, 300));
  };
  return { name, circle: link.here ? 'here' : 'fleet', may: ['work', 'consult'], projects: link.projects, address: link.address, card: () => said({}), talk: (envelope, { wait = 30_000 } = {}) => said({ method: 'POST', body: envelope, wait }) };
});

// The addresses of links: `/links.json`, `POST /links`, `POST /links/in`, `DELETE /links/out|in/<name>`, and `/own/hello`,
// which a hub asks to see that the instance is there. → [status, body], null for any other address.
export const linksRoute = async (request, url, caller, ground) => {
  if (caller.kind === 'link') { const said = await ofLink(request, url, caller, ground); if (said) return said; }
  const { method } = request; const path = url.pathname;
  if (path === '/links.json') {
    if (method !== 'GET') refuse(405, 'GET');
    await administers(caller, ground, false);
    await Promise.all(followed().map((l) => soon(ask(l.name, { path: '/own/hello' }))));
    const { port, hosts } = ground.settings();
    return [200, { name: selfName(), port, addresses: addressesHere({ port, hosts }), out: followed().map(outLine), in: following() }];
  }
  if (path !== '/links' && !path.startsWith('/links/')) return null;
  const [, way, coded] = /^\/links\/(out|in)\/([^/]+)$/.exec(path) ?? [];
  if (path === '/links' || path === '/links/in') {
    if (method !== 'POST') refuse(405, 'POST');
    // Read before the code is spent: a code serves once.
    await administers(caller, ground, false);
    // What a link gives outlives whoever made it, and their rights: only the owner gives one, where no code or key can be copied.
    if (path === '/links/in' && !atHome(caller)) refuse(403, 'an invitation is made on the machine itself, by its owner: on that machine, peer link invite <hub>');
    const body = await bodyOf(request); const { invitation, as, at } = body; const given = { invitation, as: as || undefined, at: at || null, port: request.socket.localPort };
    if (path === '/links') {
      if (body.at !== undefined && !atHome(caller)) refuse(403, 'another address than the invitation\'s is given on the machine itself: peer link add --at <address>');
      toFollow({ ...given, now: Date.now() });
    }
    const who = await administers(caller, ground, true);
    if (path === '/links/in') {
      const { name, may = ['read'], projects = [] } = body;
      const made = await invite(name, { may, projects });
      note({ who: 'owner', what: `invited ${name} to follow this instance` });
      return [201, made];
    }
    const name = await follow({ ...given, person: who, home: atHome(caller) });
    return [201, outLine(followed().find((l) => l.name === name) ?? refuse(409, `${name} was removed meanwhile`))];
  }
  if (!way) return refuse(404, 'no such address');
  if (method !== 'DELETE') refuse(405, 'DELETE');
  await administers(caller, ground, false); let name; try { name = decodeURIComponent(coded); } catch { refuse(400, 'unreadable address'); }
  if (!(way === 'out' ? followed() : following()).some((l) => l.name === name)) refuse(404, `no link is called "${name.slice(0, 63)}"`);
  const who = await administers(caller, ground, true);
  const { found, told } = await (way === 'out' ? removeOut : removeIn)(name, who);
  return found ? [200, { done: true, ...(way === 'out' ? { told } : {}) }] : refuse(404, `no link is called "${name.slice(0, 63)}"`);
};
