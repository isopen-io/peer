// PEOPLE AT THE CONSOLE: an address of one's own, a session of 12 hours, a code for each change that starts or stops work
// (roadmap/23-console.md, point 3). What a code is worth is judged in src/interfaces/console/people-rules.mjs.
//
// ~/.peer/console/people.json keeps the SHA-256 of each person's key and their wrong codes. It is read at each request, so
// that an address removed in a terminal is worth nothing at the next one. Sessions live in memory: a restart ends them.

import { createHmac, randomBytes } from 'node:crypto';
import { chmodSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { bodyOf, refuse, same, token } from '../api.mjs';
import { HOME, machine, Stop, stop } from '../../config.mjs';
import { note } from './console-journal.mjs';
import { addresses, pairedPeople } from './dashboard.mjs';
import { say } from '../../host.mjs';
import { hashOf, hostOf, judged, oneMore, PER_HOUR, rightsOf, SESSION, twoOf } from './people-rules.mjs';
import { newSecret, verify } from '../totp.mjs';

// --- what is kept -----------------------------------------------------------------------------------
const ROOT = join(HOME, 'console'); const FILE = join(ROOT, 'people.json'); const LOCK = join(ROOT, 'people.lock');
const read = () => {
  if (!existsSync(FILE)) return {};
  if (process.platform !== 'win32' && (statSync(FILE).mode & 0o077) !== 0) stop(`${FILE} can be read by others: chmod 600 it, and invite again`);
  let all; try { all = JSON.parse(readFileSync(FILE, 'utf8')); } catch { /* said below */ }
  if (all === null || typeof all !== 'object' || Array.isArray(all)) stop(`${FILE} cannot be read: delete it, and invite again`);
  return Object.fromEntries(Object.entries(all).filter(([, r]) => /^[0-9a-f]{64}$/.test(r?.key ?? '')).map(([n, r]) => [n, { since: 0, last: -1, wrong: [], closed: 0, ...r }]));
};
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
// The page's server and the terminal both write it, and a lost write would let a code serve twice. Nothing waits inside: it
// is held for an instant, and one that is older was left by a crash.
export const held = (work) => {
  mkdirSync(ROOT, { recursive: true, mode: 0o700 }); if (process.platform !== 'win32') chmodSync(ROOT, 0o700);
  for (let i = 0; ; i += 1) {
    try { closeSync(openSync(LOCK, 'wx')); break; } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      try { if (Date.now() - statSync(LOCK).mtimeMs > 5000) rmSync(LOCK, { force: true }); } catch { /* just given back */ }
      if (i > 300) stop(`${LOCK} stays held: delete it if Peer is not running`);
      pause(20);
    }
  }
  try { return work(); } finally { rmSync(LOCK, { force: true }); }
};
const change = (how) => held(() => {
  const before = read(); const { all = before, ...rest } = how(before);
  if (all !== before) { writeFileSync(`${FILE}.new`, JSON.stringify(all), { mode: 0o600 }); renameSync(`${FILE}.new`, FILE); }
  return rest;
});
const without = (all, name) => Object.fromEntries(Object.entries(all).filter(([n]) => n !== name));
// Before anybody has proved anything, a file that cannot be read opens nothing, and its place is said on this machine only.
let complained = '';
const known = (name) => {
  try { const all = read(); complained = ''; return Object.hasOwn(all, name) ? all[name] : null; } catch (e) {
    if (!(e instanceof Stop)) throw e;
    if (complained !== e.message) say(e.message);
    complained = e.message; return null;
  }
};
// The steps of the codes used at the page, which the remote control reads too (src/interfaces/console/dashboard.mjs, src/interfaces/remote/remote.mjs).
const STEPS = join(HOME, 'dashboard-codes.json');
export const used = () => { try { return JSON.parse(readFileSync(STEPS, 'utf8')) ?? {}; } catch { return {}; } };
export const noteUsed = (all) => { const beside = `${STEPS}.people.${process.pid}`; writeFileSync(beside, JSON.stringify(all), { mode: 0o600 }); renameSync(beside, STEPS); };

// --- the proof --------------------------------------------------------------------------------------
const sessions = new Map();
const signed = (key, words) => createHmac('sha256', key).update(words).digest('hex');
// `/who?at=&n=&as=<person>` or `&session=<id>`: proves that this server holds what the page is about to send. The words are
// those of the owner's proof; the key is the SHA-256 of the person's key or of the session's secret, in hex, as text.
// → { proof }, or null when the address names neither: the dashboard then proves itself with the machine's key.
export const proofFor = (url) => {
  const kind = ['as', 'session'].find((k) => url.searchParams.has(k));
  if (!kind) return null;
  const who = url.searchParams.get(kind);
  // Whoever is unknown gets a proof as well, always the same for the same question, under a key that nobody can make.
  const nobody = signed(token(), `peer dashboard nobody ${JSON.stringify([kind, who])}`);
  const key = (kind === 'as' ? known(who) : sessions.get(who))?.key ?? nobody;
  return { proof: signed(key, `peer dashboard ${JSON.stringify(['at', 'n'].map((k) => url.searchParams.get(k)))}`) };
};

// --- a session --------------------------------------------------------------------------------------
const OVER = 'this session is over: open your address again';
const paired = (name) => pairedPeople().find((p) => p.name === name) ?? null;
// One fresh code of this person, and of no other. It serves once, here and for the remote control.
const takeCode = ({ name, secret, lastStep }, key, code, at) => {
  const { gone, refusal, alarm } = change((all) => {
    const record = Object.hasOwn(all, name) ? all[name] : null;
    if (record?.key !== key) return { gone: true };
    const steps = used(); const r = judged(record, { name, secret, code, at, lastStep: Math.max(lastStep, steps[name] ?? -1) });
    if (r.step !== undefined) noteUsed({ ...steps, [name]: r.step });
    return { refusal: r.refusal, alarm: r.alarm, ...(r.record === record ? {} : { all: r.record ? { ...all, [name]: r.record } : without(all, name) }) };
  });
  if (alarm) { say(alarm); note({ who: name, what: alarm }, { at }); }
  if (gone) refuse(401, OVER);
  if (refusal) refuse(...refusal);
};
const open = (record, at) => { if (at < record.closed) refuse(429, 'too many wrong codes: this console is closed for a quarter of an hour'); };
const sessionOf = (given) => {
  const [id, secret] = twoOf(given) ?? []; const mine = sessions.get(id);
  return mine && same(hashOf(secret), mine.key) ? mine : refuse(401, OVER);
};
const givenAs = (request, scheme) => { const [, s, given] = /^(\w+) (.+)$/.exec(request.headers.authorization ?? '') ?? []; return s === scheme ? given : refuse(401, `show "authorization: ${scheme} …"`); };

// `POST /signin` (authorization: Person <name>.<key>, { code }) and `DELETE /signin` (authorization: Session …). → [status, body]
export const signin = async (request, url, { clock = Date.now }) => {
  if (request.method === 'DELETE') { sessions.delete(sessionOf(givenAs(request, 'Session')).id); return [200, { done: true }]; }
  if (request.method !== 'POST') refuse(405, 'POST or DELETE');
  const [name, key] = twoOf(givenAs(request, 'Person')) ?? []; const { code } = await bodyOf(request);
  const record = name ? known(name) : null; const at = clock();
  // A name that is unknown and a key that is wrong are told in the same words.
  if (!record || !same(hashOf(key), record.key)) refuse(401, 'this address is worth nothing: ask for another, "peer dashboard invite <person>" on the machine');
  open(record, at);
  const person = paired(name) ?? refuse(403, `${name} is not paired: "peer dashboard invite ${name}" on the machine`);
  takeCode(person, record.key, code, at);
  for (const [id, s] of sessions) if (s.until <= at) sessions.delete(id);
  const id = randomBytes(16).toString('hex'); const secret = randomBytes(32).toString('hex'); const until = at + SESSION;
  // What it was given for: another address, or another authenticator, is not the same person any more.
  sessions.set(id, { id, key: hashOf(secret), name, address: record.key, secret: person.secret, host: hostOf(request.headers), until });
  return [200, { session: `${id}.${secret}`, until }];
};

// What each person opened or answered within the hour, in all their sessions.
const talked = new Map();
// A request that says `authorization: Session <id>.<secret>`. → the caller src/interfaces/console/console.mjs describes.
export const personCaller = async (request, url, { given, from, clock = Date.now }) => {
  const mine = sessionOf(given); const at = clock(); const { name } = mine;
  // Refused there, and still good where it was given.
  if (hostOf(request.headers) !== mine.host) refuse(401, 'this session was opened under another name: open your address again');
  const record = known(name); const person = paired(name);
  if (at >= mine.until || record?.key !== mine.address || person?.secret !== mine.secret) { sessions.delete(mine.id); refuse(401, OVER); }
  open(record, at);
  const may = rightsOf(machine().remote.people[name]);
  return {
    kind: 'person', from, person: name, hub: null, may, projects: null,
    // Asked again before an answer leaves, and while one is waited for: who was forgotten meanwhile hears nothing more.
    holds: () => { try { return sessions.has(mine.id) && clock() < mine.until && known(name)?.key === mine.address && paired(name)?.secret === mine.secret; } catch { return false; } }, over: OVER,
    // The right first: a code is not spent on what peer.yaml does not allow.
    code: (right) => { if (!may.includes(right)) refuse(403, `peer.yaml does not let ${name} do this (remote.people.${name}.may)`); takeCode(person, record.key, request.headers['x-peer-code'], clock()); return name; },
    spend: (what) => { if (what !== 'talk') return; talked.set(name, oneMore(talked.get(name) ?? [], clock()) ?? refuse(429, `${PER_HOUR} questions and answers in an hour: wait a little`)); },
  };
};

// `/people.json`. → [status, body], null for any other address.
export const peopleRoute = async (request, url, caller) => {
  if (url.pathname !== '/people.json') return null;
  if (request.method !== 'GET') refuse(405, 'GET');
  if (caller.kind === 'link' || !caller.may.includes('admin')) refuse(403, 'only for whoever administers this instance');
  const invited = read(); const here = new Set(pairedPeople().map((p) => p.name));
  return [200, { people: Object.entries(machine().remote.people).map(([name, p]) => ({ name, may: p.may ?? ['read'], paired: here.has(name), console: Object.hasOwn(invited, name), media: ['sms', 'whatsapp'].filter((m) => p[m] !== undefined) })) }];
};

// --- at the machine ---------------------------------------------------------------------------------
const inTerminal = () => {
  const line = createInterface({ input: process.stdin, output: process.stdout }); const left = new AbortController();
  ['SIGINT', 'close'].forEach((e) => line.once(e, () => left.abort()));
  return { ask: (text) => line.question(text, { signal: left.signal }).catch(() => null), close: () => line.close() };
};
const TRIES = 5;
// The secret is kept only once the app has shown a good code: one that was copied wrong would lock its owner out.
const pairNow = async (name, { terminal, clock }) => {
  const secret = newSecret(); const { ask, close } = terminal();
  console.log(`${name} is not paired yet. In an authenticator app on ${name}'s phone, add an account by hand, time based, 6 digits:
     ${secret.match(/.{4}/g).join(' ')}
   or open this address there:
     otpauth://totp/Peer:${name}?secret=${secret}&issuer=Peer
`);
  try {
    for (let i = 0; i < TRIES; i += 1) {
      const code = await ask('The 6 digits the app shows now: '); const at = clock();
      if (code === null) break;
      const step = verify(secret, code.replace(/\s/g, ''), at);
      if (step !== null) return await (await import('../remote/remote.mjs')).pairHere(name, { secret, step, at });
      console.log('This is not the code of this account at this hour.');
    }
  } finally { close(); }
  return stop(`${name} is not paired, and has no address: start again, and check the clock of the phone and of this machine`);
};

// peer dashboard invite <person> | forget <person>
export const inviteCommand = async ([name, ...rest], { terminal = inTerminal, clock = Date.now, screen = Boolean(process.stdout.isTTY) } = {}) => {
  const { dashboard, remote: { people } } = machine();
  if (name === undefined || rest.length > 0) stop('usage: peer dashboard invite <person>');
  if (!Object.hasOwn(people, name)) stop(`person: ${Object.keys(people).join(' or ') || 'none is described yet'}. To describe one: peer config set remote.people.<name> '{ may: [talk] }' for who creates with Peer, or '{ may: [read, talk] }' for who also runs it`);
  // It is shown here and nowhere else: never into a file, a log or another program.
  if (!screen) stop('peer dashboard invite shows a secret: run it in a terminal');
  if (!dashboard.port) stop('the page needs a port of its own first: peer config set dashboard.port 8012');
  if (!paired(name)) await pairNow(name, { terminal, clock });
  const key = randomBytes(32).toString('hex'); let again = false;
  change((all) => { again = Object.hasOwn(all, name); return { all: { ...all, [name]: { key: hashOf(key), since: clock(), last: -1, wrong: [], closed: 0 } } }; });
  const [here, ...away] = addresses(dashboard.port, dashboard, `p=${name}.${key}`);
  console.log(`
${here}
${away.map((a) => `through your tunnel   ${a}\n`).join('')}
This is ${name}'s address, shown this once: give it to nobody else, then clear this screen.${again ? ' The one they had is worth nothing any more.' : ''}
It opens with a code of their authenticator app, and may: ${rightsOf(people[name]).join(', ') || 'nothing yet'} (remote.people.${name}.may).
${dashboard.write ? '' : 'The page is read-only. To ask, answer and accept from it: peer config set dashboard.write true\n'}The page is there while the loop runs (peer start), or with "peer dashboard".`);
};
export const forgetCommand = async ([name, ...rest]) => {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name ?? '') || rest.length > 0) stop('usage: peer dashboard forget <person>');
  const { had } = change((all) => (Object.hasOwn(all, name) ? { had: true, all: without(all, name) } : { had: false }));
  if (!had) stop(`${name} has no address of the console`);
  // Their authenticator still speaks for them by SMS, or through a tunnel with the machine's own key.
  say(`${name}'s address is removed, and their sessions are over. They stay paired: "peer remote unpair ${name}" ends that too`);
};
