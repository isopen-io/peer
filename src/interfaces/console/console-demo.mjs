// THE INVENTED FLEET: `peer dashboard --demo` serves the page on made-up instances, sessions, links and people.
//
// Everything is in memory: nothing is read from this machine and nothing is written. Every answer fits
// src/interfaces/console/console-shapes.mjs, like the real server's.

import { createHash, createHmac, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { bodyOf, Refused, refuse, same } from '../api.mjs';
import { Stop, stop } from '../../config.mjs';
import { PEOPLE, ROLES } from './console-demo-fleet.mjs';
import { demoMachine } from './console-demo-machine.mjs';
import { demoLibrary } from './console-demo-papers.mjs';
import { demoProjects } from './console-demo-projects.mjs';
import { projectsRoute } from './console-projects.mjs';
import { world } from './console-demo-work.mjs';
import { HEADERS, movedTo, pageFile } from './console-page.mjs';
import { withoutMachines } from './console-mind.mjs';
import { mayGive, papersRoute, veiled } from './console-papers.mjs';
import { effortProblem, TO_TASK } from './console-rules.mjs';
import { cameFrom, listen } from './dashboard.mjs';
import { APP } from '../../host.mjs';
import { addressProblem, invitationText, readInvitation } from '../links/link-rules.mjs';
import { given as givenIn } from '../../given.mjs';
import { conversationOf } from '../../rules.mjs';

// The keys are the names of the roles, and open nothing but this: the page asks for the proof of them as of any other.
const keyOf = (role) => `demo=${role}`; export const ANA = { person: 'ana', key: 'an-invented-address-of-ana' };
const sha = (text) => createHash('sha256').update(text).digest('hex'); const sleep = (ms) => new Promise((done) => { setTimeout(done, ms); });
const version = () => JSON.parse(readFileSync(join(APP, 'package.json'), 'utf8')).version;
// To try "Follow an instance": what the machine called nook would have printed. Nothing answers at that name.
export const INVITATION = invitationText({ name: 'nook', hub: 'desk', addresses: ['https://nook.example.net'], secret: 'ab'.repeat(32) });
// Wrong codes with the owner's key through a tunnel: some came today before you, so that the last ones are quickly typed.
const A_DAY = 20; const BEFORE_YOU = 17;
const PAPERS = ['compose', 'send', 'save', 'rewind', 'remove', 'recover', 'share', 'unshare', 'ask'];
const RIGHT = { project: 'admin', task: 'talk', decide: 'control', open: 'talk', messages: 'talk', accept: 'talk', cancel: 'talk', pause: 'control', resume: 'control', retry: 'control', back: 'control', hold: 'control', tell: 'control', forget: 'control', admin: 'admin', terminal: 'terminal', change: 'control', ...Object.fromEntries(PAPERS.map((k) => [k, 'talk'])) };
const DAY = 12 * 3_600_000;

export const demoServer = ({ clock = Date.now, wait = 250 } = {}) => {
  const d = world({ clock, version: version() }); const { w, self } = d; const { giving, ...documents } = demoLibrary(clock); const sessions = new Map(); const used = new Set(); let wrong = BEFORE_YOU;

  // --- who is asking ------------------------------------------------------------------------------------
  const who = (url) => {
    const { at, n, as, session } = Object.fromEntries(url.searchParams); if (!at || !n) refuse(400, 'give "at", the host of the page, and "n"');
    // The page of the demo names its role, since three keys open it; a person's page and a session name theirs.
    const key = as ? sha(ANA.key) : session ? sha(sessions.get(session)?.secret ?? 'over') : keyOf(url.searchParams.get('demo') ?? 'owner');
    return { proof: createHmac('sha256', key).update(`peer dashboard ${JSON.stringify([at, n])}`).digest('hex') };
  };
  const callerOf = (request) => {
    const [, scheme, given] = /^(\w+) (.+)$/.exec(request.headers.authorization ?? '') ?? [];
    if (scheme === 'Session') { const [id, secret] = given.split('.'); const s = sessions.get(id); if (s && same(sha(secret), sha(s.secret)) && s.until > clock()) return ROLES.admin; refuse(401, 'this session is over: open your address again'); }
    const role = scheme === 'Bearer' && Object.keys(ROLES).find((r) => same(sha(given), sha(keyOf(r))));
    return role ? ROLES[role] : refuse(401, 'this demo opens with #demo=owner, #demo=tunnel, #demo=admin or #demo=user');
  };
  const closed = () => refuse(429, `${A_DAY} wrong codes came today with the owner's key through a tunnel, so nothing more is changed that way: run "peer dashboard" on the machine, which opens it again`);
  const codeFrom = (code, tunnel = false) => {
    if (tunnel && wrong >= A_DAY) closed(); if (code === undefined) refuse(401, 'this change asks for the 6-digit code of your authenticator app');
    if (/^\d{6}$/.test(code) && code !== '000000' && !used.has(code)) return used.add(code);
    if (tunnel && (wrong += 1) >= A_DAY) closed(); return refuse(401, 'this code is wrong, or was already used: wait for the next one');
  };
  const allow = (caller, action, request) => { if (!caller.may.includes(RIGHT[action])) refuse(403, `your rights do not allow this (${RIGHT[action]})`); if (caller.code && (caller.as.owner || !['open', 'messages', 'task', ...PAPERS].includes(action))) codeFrom(request.headers['x-peer-code'], caller.as.owner); };
  const nameOf = (caller) => caller.as.person ?? 'owner'; const theirs = (caller, s) => caller.as.owner || (s.by?.person === caller.as.person && (s.by.hub ?? s.instance) === self.name);

  // As the real server knows them: whose session it is, and what was given to it.
  const library = { ...documents, projects: () => Object.fromEntries(self.projects.map((p) => [p.name, p])), instance: self.name, sessions: (project) => w.sessions.filter((s) => s.instance === self.name && s.project === project).map((s) => ({ id: s.id, by: s.by, given: givenIn(s.events).map((g) => g.id) })) };
  const projects = demoProjects({ clock, self }); const known = (caller) => ({ ...caller, kind: caller.as.owner ? 'owner' : 'person', person: caller.as.person ?? null, hub: null, projects: null });
  const handed = (caller, project, ids) => { mayGive(known(caller), project, ids, library); const list = giving(project, ids); return list.length > 0 ? { given: list } : {}; };

  // --- the addresses --------------------------------------------------------------------------------------
  const reading = {
    'me': (c) => ({ instance: { name: self.name, version: d.version, os: self.os }, as: c.as, from: c.from, may: c.may, write: true, code: c.code, links: w.links.out.length }),
    'sessions.json': (c) => ({ at: clock(), sessions: w.sessions.filter((s) => c.may.includes('read') || theirs(c, s)).map(d.sessionOf), missing: w.instances.filter((i) => !d.well(i) && i.link.state !== 'none').map((i) => i.name) }),
    'repos.json': () => ({ repos: d.reposOf() }),
    'fleet.json': (c) => { needs(c, 'read'); return { at: clock(), instances: w.instances.map((i) => d.summaryOf(i, c.may)) }; },
    'links.json': (c) => { needs(c, 'admin'); return { name: self.name, port: 8012, addresses: ['https://desk.example.net'], out: w.links.out.map((l) => { const i = d.named(l.name); return { ...l, state: i.link.state, seen: d.well(i) ? clock() - 900 : i.link.seen }; }), in: w.links.in.filter((l) => !l.expires || l.expires > clock()) }; },
    'people.json': (c) => { needs(c, 'admin'); return { people: PEOPLE }; },
    'journal.json': (c) => { needs(c, 'admin'); return { lines: w.journal.slice(0, 200) }; },
  };
  const needs = (c, right) => c.may.includes(right) || refuse(403, `your rights do not allow this (${right})`);
  const ownerHere = (c) => Boolean(c.as.owner) && c.from === 'here';
  const NAME = /^[a-z0-9][a-z0-9.-]*$/;
  const link = async (caller, request, [side, name]) => {
    if (request.method === 'DELETE') {
      allow(caller, 'admin', request); if (!w.links[side]?.some((l) => l.name === name)) refuse(404, `no link is called "${name}"`);
      w.links[side] = w.links[side].filter((l) => l.name !== name);
      if (side === 'out') { w.instances = w.instances.filter((i) => i.name !== name); w.sessions = w.sessions.filter((s) => s.instance !== name); }
      d.note(nameOf(caller), `removed ${name}`); return [200, { done: true }];
    }
    needs(caller, 'admin'); const body = await bodyOf(request);
    if (side === 'in') {
      if (!ownerHere(caller)) refuse(403, 'only the owner invites a hub, on the machine itself: "peer link invite <hub>" there');
      if (!NAME.test(body.name ?? '')) refuse(400, 'give the name of the hub: lower-case letters, digits, dots and dashes'); if (body.name === self.name) refuse(400, `this instance is called ${self.name} too: a hub has a name of its own`); if (!Array.isArray(body.may) || body.may.length === 0) refuse(400, 'tick at least one right'); if (w.links.in.some((l) => l.name === body.name)) refuse(409, `${body.name} already follows this instance: remove it first`);
      const projects = body.projects === 'all' ? ['all'] : body.projects ?? []; const odd = projects.find((r) => r !== 'all' && !self.projects.some((p) => p.repo === r)); if (odd) refuse(400, `${odd} is not a repository of this instance`);
      const expires = clock() + 15 * 60_000; w.links.in.push({ name: body.name, may: body.may, projects, since: clock(), seen: null, state: null, address: null, fingerprint: null, expires }); d.note(nameOf(caller), `invited ${body.name}`);
      return [201, { invitation: invitationText({ name: self.name, hub: body.name, addresses: ['https://desk.example.net'], secret: randomBytes(32).toString('hex') }), expires }];
    }
    const read = readInvitation(body.invitation) ?? refuse(400, 'this is not an invitation: paste the whole line, from "peer-link:"');
    if (body.at !== undefined && !ownerHere(caller)) refuse(403, 'only the owner gives an address, on the machine itself: "peer link add --at <address>" there');
    const wrongAt = body.at === undefined ? null : addressProblem(body.at); if (wrongAt) refuse(400, wrongAt);
    const as = body.as ?? read.name; if (!NAME.test(as) || w.instances.some((i) => i.name === as)) refuse(409, `"${as}" is already the name of an instance here: give another`);
    allow(caller, 'admin', request);
    // One text whatever happened at the other end: the words would tell what listens there.
    const address = body.at ?? read.addresses.find((a) => a.startsWith('https://') && addressProblem(a) === null) ?? refuse(409, ownerHere(caller) ? 'this invitation holds no address: with a tunnel, give its end on this machine, such as http://127.0.0.1:8013' : 'no instance was followed with this invitation: ask its owner for another, or follow it on this machine with "peer link add"');
    w.links.out.push({ name: as, may: ['read', 'talk', 'control'], projects: ['acme/handbook'], since: clock(), seen: clock(), state: 'ok', address, fingerprint: randomBytes(4).toString('hex').replace(/^(.{4})/, '$1-'), expires: null });
    w.instances.push({ name: as, os: 'linux', role: 'writer', write: true, machine: { tier: 24, memory: 32, sandbox: 'bubblewrap' }, on: true, paused: false, held: [], link: { state: 'ok', seen: clock(), ms: 21, error: null, may: ['read', 'talk', 'control'] }, projects: [{ name: 'handbook', repo: 'acme/handbook', enabled: true, parts: [] }], kinds: ['software'] });
    d.note(nameOf(caller), `followed ${as}`); return [201, { name: as }];
  };
  const openOne = async (caller, request) => {
    const { repo, text, kind = 'software', part, instance: wanted, given, effort } = await bodyOf(request); const wrong = effortProblem(effort); if (wrong) refuse(wrong.code, wrong.words); const gives = Array.isArray(given) && given.length > 0; if (gives && ![undefined, self.name].includes(wanted)) refuse(409, `what you give is on ${self.name}, and stays there: open the session on ${self.name}, or without it`); const instance = gives ? self.name : wanted;
    if (typeof text !== 'string' || text.trim() === '') refuse(409, 'say what you want first');
    const place = d.placeFor({ repo, kind, instance }) ?? refuse(409, caller.may.includes('read') ? `no instance can take work for ${repo}: ${instance ?? 'none'} may do it now` : 'no instance can take it'); const { i, p } = place; const docs = gives ? handed(caller, p.name, given) : {}; allow(caller, 'open', request); const why = caller.may.includes('read') ? place.why : `it went to ${i.name}`;
    const id = `r${Math.max(0, ...w.sessions.filter((s) => s.instance === i.name && s.project === p.name).map((s) => Number(s.id.slice(1)))) + 1}`; const at = d.iso(clock());
    const s = { instance: i.name, project: p.name, id, kind, by: { ...caller.as, hub: i === self ? null : self.name }, opened: clock(), issue: null, task: null, production: null, events: [{ type: 'opened', ...(part ? { part } : {}), ...(effort ? { effort } : {}), at }, { type: 'said', text: text.trim(), ...docs, ...caller.as.person && { person: caller.as.person }, at }] };
    w.sessions.push(s); d.note(nameOf(caller), `opened ${id} in ${repo}`, i.name);
    return [201, { instance: i.name, project: p.name, why, session: d.sessionOf(s) }];
  };
  const talk = async (caller, request, url, gone, [instance, project, id, action]) => {
    const s = d.find(instance, project, id) ?? refuse(404, `no session "${id}"`);
    if (request.method === 'GET' && !action) {
      if (!caller.may.includes('read') && !theirs(caller, s)) refuse(403, 'this session is not one of yours');
      const [after, most] = ['after', 'wait'].map((k) => Number(url.searchParams.get(k) ?? 0)); const end = Date.now() + Math.min(most, 30) * 1000;
      for (d.settle(); Date.now() < end && !gone() && s.events.length <= after; d.settle()) await sleep(wait);
      return [200, instance === self.name ? veiled(known(caller), project, d.toldOf(s), library) : d.toldOf(s)];
    }
    if (request.method !== 'POST' || !Object.hasOwn(RIGHT, action ?? '')) refuse(405, 'GET or POST');
    if (!theirs(caller, s)) refuse(403, 'this session is not one of yours: only who opened it, or the owner, goes on with it');
    const body = await bodyOf(request); const { status, proposal } = conversationOf(s.events); const at = d.iso(clock());
    const whole = action === 'cancel' && status === 'accepted' && proposal.goal && s.task?.stage === 'goal'; if (['accepted', 'cancelled'].includes(status) && !whole) refuse(409, `${id} is ${status}: open another session`);
    if (action === 'messages') { if (typeof body.text !== 'string' || body.text.trim() === '') refuse(409, 'write your answer first'); }
    if (action === 'accept' && (status !== 'proposed' || proposal.revision !== body.revision)) refuse(409, `${id} has changed: read its last proposal first`);
    const docs = action === 'messages' && body.given ? (instance === self.name ? handed(caller, project, body.given) : refuse(403, 'documents stay on their machine: give them at its own page')) : {}; allow(caller, action, request); s.slow = false;
    s.events.push(action === 'messages' ? { type: 'said', text: body.text.trim(), ...docs, ...(body.apart === true && { apart: true }), ...caller.as.person && { person: caller.as.person }, at } : action === 'accept' ? { type: 'accepted', revision: body.revision, at } : { type: 'cancelled', at });
    if (whole) w.sessions.filter((o) => o.instance === instance && o.project === project && o.of?.goal === id && !o.task).forEach((o) => o.events.push({ type: 'cancelled', at }));
    if (action === 'accept' && proposal.about) {
      const o = d.find(instance, project, proposal.about.number); const stops = proposal.about.do === 'stop'; o.task = stops ? { stage: d.wayOf(d.named(instance), project, o.id).stage, url: null, stopped: 'you stopped it' } : { stage: 'plan', url: null, stopped: null }; if (!stops) o.started = clock() - 6000;
      s.events.push({ type: 'cancelled', text: `${o.id} ${stops ? 'stops' : 'takes this text'}`, at });
    } else if (action === 'accept') s.started = clock();
    d.note(nameOf(caller), `${{ messages: 'answered', accept: 'accepted', cancel: 'gave up' }[action]} ${id} in ${project}`, instance); return [200, d.toldOf(s)];
  };
  // Through a link, a machine stops only when the link is for all of it, and starts again only when a link stopped it.
  const holdable = (i, head) => {
    if (!w.links.out.find((l) => l.name === i.name)?.projects.includes('all')) refuse(403, `${i.name}: a pause stops the whole machine, and this link names only some of its repositories: invite this hub again there, with --projects all`);
    if (i.paused && i.pausedBy !== self.name) refuse(409, `${i.name}: ${head === 'pause' ? 'it is already paused, and not through this link' : 'this pause was not set through this link: lift it on that machine, or at its own page'}`);
  };
  const inside = demoMachine({ clock, wait, may: needs, allow, note: (caller, words, name) => d.note(nameOf(caller), words, name), linkOf: (i) => i.link });
  const one = async (caller, request, url, gone, [name, head, ...rest]) => {
    const i = d.named(name) ?? refuse(404, `no instance is called "${name}"`); if (!d.well(i)) refuse(502, `${name}: ${i.link.error ?? 'no link reaches it'}`);
    if (head === 'requests') return talk(caller, request, url, gone, [name, ...rest]);
    if (['machine', 'terminal'].includes(head)) return inside(caller, request, url, gone, i, [head, ...rest]); const ofProject = () => i.projects.some((p) => p.name === rest[0]) || refuse(404, `no project "${rest[0]}" here for you`);
    if (request.method === 'GET' && head === 'mind' && rest.length === 2) {
      const whole = caller.may.includes('read'); if (i.link && !i.link.may.includes(whole ? 'read' : 'talk')) refuse(403, `the link to ${name} does not allow this (${whole ? 'read' : 'talk'})`); const s = d.find(name, ...rest); if (!whole && !(s && theirs(caller, s))) refuse(403, 'this work is not one of yours');
      const found = d.mindOf(i, ...rest) ?? refuse(404, `no task "${rest[1]}"`); return [200, whole ? found : withoutMachines(found)];
    }
    if (request.method === 'GET') {
      needs(caller, 'read'); if (i.link && !i.link.may.includes('read')) refuse(403, `the link to ${name} does not allow this (read)`); if (head === 'state.json') return [200, { ...d.stateOf(i), write: i.write, code: caller.code }];
      if (head === 'doctor.json') return [200, { at: clock(), lines: [{ ok: true, text: 'git and gh answer, and gh is signed in' }, { ok: true, text: `the sandbox works (${i.machine.sandbox})` }, { ok: true, text: `the model fits in ${i.machine.memory} GB` }, { ok: true, text: 'the page listens on this machine only' }, ...(i.held.length > 0 ? [{ ok: false, text: '9 GB free on the disk, 20 are needed' }] : []), ...(name === 'desk' ? [{ ok: false, text: 'noor is not paired: "peer dashboard invite noor"' }] : [])] }];
      if (head === 'models.json') return [200, d.modelsOf(i)]; if (head === 'team.json') return [200, d.teamOf(i)]; if (head === 'memory' && rest.length === 1) return [200, ofProject() && d.memoryOf(i, rest[0])];
      if (head === 'graphs' && rest.length === 1) return [200, i.projects.some((p) => p.name === rest[0]) ? d.mapOf(i, rest[0]) : refuse(404, `no project "${rest[0]}" here for you`)];
      if (head === 'standing' && rest.length === 1) return [200, i.projects.some((p) => p.name === rest[0]) ? d.standingOf(i, rest[0]) : refuse(404, `no project "${rest[0]}" here for you`)];
      if (head === 'graphs' && rest.length === 2) return [200, d.wayOf(i, ...rest) ?? refuse(404, `no task "${rest[1]}"`)];
    }
    if (request.method !== 'POST' || !['pause', 'resume', 'forget', ...TO_TASK].includes(head)) refuse(404, 'no such address');
    needs(caller, RIGHT[head]); if (i.link && !i.link.may.includes('control')) refuse(403, `the link to ${name} does not give this right (control)`);
    if (i.link && ['pause', 'resume'].includes(head)) holdable(i, head);
    const { to, words } = await bodyOf(request);
    if (head === 'back') { const { ways } = d.wayOf(i, ...rest) ?? refuse(404, `no task "${rest[1]}"`); if (!ways.includes(to)) refuse(409, `${rest[1]} can go back to ${ways.join(' or ')}: a step ahead is never skipped to`); if (typeof words !== 'string' || words.trim() === '') refuse(409, 'say what is wrong: these words are all that the next session gets from you'); }
    if (head === 'hold') { const t = d.wayOf(i, ...rest) ?? refuse(404, `no task "${rest[1]}"`); if (t.stopped) refuse(409, `${rest[1]} is already stopped`); if (['open', 'closed'].includes(t.stage)) refuse(409, `${rest[1]} is done`); }
    if (head === 'tell') { const t = d.wayOf(i, ...rest) ?? refuse(404, `no task "${rest[1]}"`); if (['open', 'closed'].includes(t.stage)) refuse(409, `${rest[1]} is done, its pull request is open: say it there, or send it back`); if (typeof words !== 'string' || words.trim() === '') refuse(409, 'say something: peer tell <issue> "<words>"'); }
    const fact = head === 'forget' && ofProject() && (d.memoryOf(i, rest[0]).facts.find((f) => String(f.n) === rest[1]) ?? refuse(409, `no fact ${rest[1]} is remembered here: it may have been forgotten already`));
    allow(caller, head, request);
    if (fact) d.w.memory[rest[0]] = d.w.memory[rest[0]].filter((f) => f !== fact); else if (head === 'hold') { const s = d.find(name, rest[0], rest[1]) ?? refuse(404, `no task "${rest[1]}"`); s.task = { stage: d.wayOf(i, ...rest).stage, url: null, stopped: 'you stopped it' }; }
    else if (head === 'retry') { const s = d.find(name, rest[0], rest[1]) ?? refuse(404, `no task "${rest[1]}"`); if (!s.task?.stopped) refuse(409, `${s.id} is not stopped`); goOn(s, s.task.stage); }
    else if (head === 'back') { const s = d.find(name, rest[0], rest[1]); d.closeStory(s, { type: 'sent-back', facts: { from: d.wayOf(i, ...rest).stage, to } }); goOn(s, to, false); }
    // What waited for these words goes on with them.
    else if (head === 'tell') { const s = d.find(name, rest[0], rest[1]); if (s) { (s.told ??= []).push({ at: clock(), words: words.trim() }); if (s.task?.stopped) goOn(s, s.task.stage); } } else Object.assign(i, head === 'pause' ? { paused: 'from the page', pausedBy: i.link ? self.name : 'its owner' } : { paused: false, pausedBy: null });
    d.note(nameOf(caller), { pause: 'paused', resume: 'resumed', retry: `retried ${rest[1]} in ${rest[0]}`, back: `sent back ${rest[1]} to ${to} in ${rest[0]}`, hold: `stopped ${rest[1]} in ${rest[0]}`, tell: `told the mind of ${rest[1]} in ${rest[0]}`, forget: `forgot fact ${rest[1]} in ${rest[0]}` }[head], name); return [200, { done: true }];
  };
  // From that step, one after the other, as the others do.
  const goOn = (s, stage, close = true) => { if (close) d.closeStory(s); s.started = clock() - 6000 * (d.stagesOf(s).indexOf(stage) + 1); s.task = { stage, url: null, stopped: null }; };
  const signin = async (request) => {
    const [scheme, given] = (request.headers.authorization ?? '').split(' ');
    if (request.method === 'DELETE') { sessions.delete((given ?? '').split('.')[0]); return [200, { done: true }]; }
    if (scheme !== 'Person' || !same(sha(given ?? ''), sha(`${ANA.person}.${ANA.key}`))) refuse(401, 'this address is not known here'); codeFrom((await bodyOf(request)).code);
    const [id, secret] = [randomBytes(8).toString('hex'), randomBytes(32).toString('hex')]; const until = clock() + DAY; sessions.set(id, { secret, until }); return [200, { session: `${id}.${secret}`, until }];
  };

  return createServer(async (request, response) => {
    const send = (code, type, body, more = {}) => { if (response.destroyed) return; response.writeHead(code, { ...HEADERS, 'content-type': `${type}; charset=utf-8`, ...more }); response.end(body); };
    try {
      if (cameFrom(request.headers, []) !== 'here') refuse(403, 'the demo is for this machine only');
      const url = new URL(request.url, 'http://localhost'); const file = request.method === 'GET' ? pageFile(url.pathname) : null; if (file) return send(200, file.type, file.bytes); if (movedTo(url)) return send(302, 'text/plain', '', { location: movedTo(url) });
      const answer = async () => {
        d.settle(); const [head, ...rest] = url.pathname.split('/').slice(1).map(decodeURIComponent);
        if (head === 'who') return [200, who(url)];
        if (head === 'signin') return signin(request);
        const caller = callerOf(request);
        const paper = await papersRoute(request, url, known(caller), { ...library, write: true, permit: (_, what) => { allow(caller, what, request); return (instance, words) => d.note(nameOf(caller), words, instance); } });
        if (paper) return paper;
        const project = await projectsRoute(request, url, known(caller), { here: projects, write: true, instance: self.name, permit: (_, what) => { allow(caller, what, request); return (instance, words) => d.note(nameOf(caller), words, instance); } });
        if (project) return project;
        if (head === 'links' && request.method !== 'GET') return link(caller, request, rest);
        if (head === 'sessions' && request.method === 'POST') return openOne(caller, request);
        if (head === 'instances' && rest.length > 1) return one(caller, request, url, () => response.destroyed, rest);
        return request.method === 'GET' && rest.length === 0 && Object.hasOwn(reading, head) ? [200, reading[head](caller)] : refuse(404, 'no such address');
      };
      const [code, body] = await answer(); return send(code, 'application/json', `${JSON.stringify(body)}\n`);
    } catch (e) { const known = e instanceof Refused || e instanceof Stop; return send(e instanceof Refused ? e.code : known ? 409 : 500, 'application/json', `${JSON.stringify({ error: known ? e.message : 'the demo itself failed' })}\n`); }
  });
};

export const demoAddresses = (port) => [...Object.keys(ROLES).map((role) => [role, `http://127.0.0.1:${port}/#${keyOf(role)}`]), ['sign in', `http://127.0.0.1:${port}/#p=${ANA.person}.${ANA.key}`]];
export const demo = async (args) => {
  const [flag, given, ...more] = args; const port = flag === undefined ? 0 : Number(given);
  if ((flag !== undefined && flag !== '--port') || more.length > 0 || !Number.isInteger(port) || port < 0 || port > 65_535 || (flag && given === undefined)) stop('peer dashboard --demo [--port <n>]');
  let open; try { open = await listen(demoServer(), port); } catch (e) { stop(e.code === 'EADDRINUSE' ? `port ${port} is taken: give another, or none for a free one` : e.message); }
  const words = { owner: 'the owner, on the machine', tunnel: 'the owner’s key, through a tunnel: a code for each change', admin: 'a person who may do everything, with a code for each change', user: 'a person who may only talk', 'sign in': 'the same person as "admin", from her own address' };
  console.log(`An invented fleet: nothing is read from this machine, and nothing is written.\n\n${demoAddresses(open).map(([role, at]) => `${at}\n    ${words[role]}`).join('\n')}\n\nAny 6 digits are a good code, once each; 000000 is a wrong one.\nTo try "Follow an instance", paste this: ${INVITATION}\nCtrl-C to close it.`);
};
