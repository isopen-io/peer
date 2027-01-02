// THE DESK: what this Peer gave to others, and what it took from them, as files that only grow. ~/.peer/team/
//
//   given/<offer>.jsonl      an offer of ours: who was asked, their bids, the award, their news, their questions, what came back
//   taken/<work>.jsonl       an offer of somebody else: who gave it, its terms, the request it became, what was asked and delivered
//   asked/<question>.jsonl   a question about a project, asked by another agent, and its answer
//   parcels/<name>.bundle    the commits that wait to be fetched
//   id                       this Peer, by a number that no name changes
//
// The loop, the page and the command line write here at once. So where things stand is always read again from the events, each
// event is added under a short lock, and what is late or says the same thing twice changes nothing.

import { createHash, randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, linkSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { hostname, totalmem } from 'node:os';
import { join } from 'node:path';
import { HOME, stop } from '../config.mjs';
import { openGiven, requestOf, wake } from '../requests.mjs';
import { awardSays, requestText } from './contract.mjs';

const ROOT = join(HOME, 'team'); const NAMED = { given: /^o-[0-9a-f]{16}$/, taken: /^t-[0-9a-f]{16}$/, asked: /^q-[0-9a-f]{16}$/ };
const hash = (...parts) => createHash('sha256').update(parts.join('\n')).digest('hex').slice(0, 16);
const folder = (...at) => { const d = join(ROOT, ...at); mkdirSync(d, { recursive: true, mode: 0o700 }); return d; };
const fileOf = (side, id) => join(folder(side), `${NAMED[side].test(id) ? id : stop(`"${String(id).slice(0, 40)}" is not a name of the desk`)}.jsonl`);

// --- one at a time -------------------------------------------------------------------------------------
// The page is a thread of the loop's own process: a lock that only knows processes would let both in.
let held = false; const nap = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5 + Math.random() * 20);
const holder = (lock) => { try { return Number(readFileSync(lock, 'utf8')) || null; } catch { return null; } }; const gone = (pid) => { try { process.kill(pid, 0); return false; } catch (e) { return e.code === 'ESRCH'; } };
// Whoever held it was killed: it is taken out of the way first, and given back if somebody else had just taken it.
const clear = (lock, pid) => { const aside = `${lock}.${randomBytes(4).toString('hex')}`; try { renameSync(lock, aside); } catch { return; } try { if (holder(aside) !== pid) linkSync(aside, lock); } catch { /* somebody has it */ } finally { rmSync(aside, { force: true }); } };
export const atDesk = (work) => {
  if (held) return work(); const lock = join(folder(), 'desk.lock');
  for (const start = Date.now(); ;) {
    try { writeFileSync(lock, String(process.pid), { flag: 'wx' }); break; } catch (e) { if (e.code !== 'EEXIST') throw e; }
    const pid = holder(lock); if (pid && gone(pid)) { clear(lock, pid); continue; }
    // It is held for an instant: an old one was left by a crash.
    try { if (Date.now() - statSync(lock).mtimeMs > 30_000) rmSync(lock, { force: true }); } catch { /* just given back */ }
    if (Date.now() - start > 60_000) stop(`${lock} stays held: delete it if Peer is not running`); nap();
  }
  held = true; try { return work(); } finally { held = false; rmSync(lock, { force: true }); }
};
// The line break in front keeps an event readable when the one before it was cut.
const add = (side, id, event, at = Date.now()) => { appendFileSync(fileOf(side, id), `\n${JSON.stringify({ at, ...event })}`, { mode: 0o600 }); };
const eventsIn = (side, id) => (existsSync(fileOf(side, id)) ? readFileSync(fileOf(side, id), 'utf8').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : []);
const idsIn = (side) => (existsSync(join(ROOT, side)) ? readdirSync(join(ROOT, side)) : []).filter((n) => n.endsWith('.jsonl')).map((n) => n.slice(0, -6)).filter((n) => NAMED[side].test(n));

// --- who this is ---------------------------------------------------------------------------------------
// Two programs that start together agree on the first one's.
export const myId = () => {
  const file = join(folder(), 'id'); const read = () => { const v = readFileSync(file, 'utf8').trim(); return /^[0-9a-f]{16}$/.test(v) ? v : stop(`${file} cannot be read: delete it`); }; if (existsSync(file)) return read();
  const mine = `${file}.${randomBytes(4).toString('hex')}`; writeFileSync(mine, randomBytes(8).toString('hex'), { mode: 0o600 }); try { linkSync(mine, file); } catch (e) { if (e.code !== 'EEXIST') throw e; } finally { rmSync(mine, { force: true }); } return read();
};
// The same for every Peer of this computer, where they share its model. It says nothing else of it.
export const machineId = () => hash('machine', hostname(), process.platform, totalmem());
export const newOfferId = () => `o-${randomBytes(8).toString('hex')}`;

// --- the commits that wait ------------------------------------------------------------------------------
const parcelFile = (name) => join(folder('parcels'), `${/^[a-z0-9][a-z0-9-]{0,60}$/.test(name) ? name : stop('not the name of a parcel')}.bundle`);
export const keepParcel = (name, bytes) => { const f = parcelFile(name); writeFileSync(`${f}.new`, bytes, { mode: 0o600 }); renameSync(`${f}.new`, f); return name; };
export const parcelOf = (name) => (existsSync(parcelFile(name)) ? readFileSync(parcelFile(name)) : null);

// --- what was given -------------------------------------------------------------------------------------
// `state`: offered · given · asks · delivered (examined, and still to be proven here) · refused · accepted · back · closed.
// What speaks of an award that is not the last one is passed over. `tried`: who had it and did not do it, each with why. A question that
// is `up` is for the person: no mind answers it.
const LIVE = ['given', 'asks']; const lost = (g, why) => [...g.tried, { to: g.award.to, why: [why ?? 'it did not say why'].flat().join('; ') }];
export const givenFrom = (id, events) => events.reduce((g, e) => {
  if (e.type === 'offered') return { ...g, id, offer: e.offer, project: e.project, serves: e.serves ?? null, at: e.at, state: 'offered', bids: {}, number: 0, award: null, heard: null, news: null, asked: [], delivery: null, why: null, tried: [] };
  if (e.type === 'told' && g.award && e.number === g.number) return { ...g, award: { ...g.award, told: true } };
  if (!g.offer || g.state === 'closed') return g; if (e.type === 'bid') return { ...g, bids: { ...g.bids, [e.from]: { ...e.bid, task: e.task ?? null, at: e.at } } }; if (e.type === 'closed') return { ...g, state: 'closed', why: e.why ?? null };
  if (e.type === 'awarded') return awardSays(e.number, g.number || null) === 'new' ? { ...g, number: e.number, award: { to: e.to, number: e.number, task: e.task, at: e.at, told: true, refused: e.refused ?? null }, state: 'given', heard: e.at, news: null, asked: [], delivery: null, why: null } : g;
  if (e.number !== g.number || !g.award) return g;
  if (e.type === 'heard') return { ...g, heard: e.at, news: e.words || g.news }; if (e.type === 'back') return LIVE.includes(g.state) ? { ...g, state: 'back', why: e.why, tried: lost(g, e.why), award: { ...g.award, told: e.told === true } } : g;
  if (e.type === 'asked') return !LIVE.includes(g.state) || g.asked.some((q) => q.number === e.question) ? g : { ...g, heard: e.at, state: 'asks', asked: [...g.asked, { number: e.question, words: e.words, answer: null }] };
  if (e.type === 'raised') return { ...g, asked: g.asked.map((q) => (q.number === e.question ? { ...q, up: true, ...(e.as && { as: e.as }) } : q)) };
  if (e.type === 'answered') { const asked = g.asked.map((q) => (q.number === e.question && q.answer === null ? { ...q, answer: e.words, by: e.by ?? null } : q)); return { ...g, asked, state: g.state === 'asks' && asked.every((q) => q.answer !== null) ? 'given' : g.state }; }
  if (e.type === 'delivered') return LIVE.includes(g.state) ? { ...g, heard: e.at, state: e.ok ? 'delivered' : 'refused', delivery: { ...e.delivery, ok: e.ok, ref: e.ref ?? null, files: e.files ?? [], touched: e.touched ?? [] }, why: e.why ?? null, ...(!e.ok && g.award.refused && { tried: lost(g, e.why) }) } : g;
  if (e.type === 'judged') return g.state !== 'delivered' ? g : e.accepted ? { ...g, state: 'accepted', why: null } : { ...g, state: 'refused', why: e.why ?? null, tests: e.tests === true, ...(g.award.refused && { tried: lost(g, e.why) }) };
  return g;
}, {});
export const given = (id) => { const g = givenFrom(id, eventsIn('given', id)); return g.offer ? g : stop(`nothing was given as "${id}"`); };
export const allGiven = () => idsIn('given').map((id) => givenFrom(id, eventsIn('given', id))).filter((g) => g.offer).sort((a, b) => a.at - b.at);
// → the work as it stands once the event is there. `only`: what must still hold when it is added.
export const noteGiven = (id, event, { at, only = () => true } = {}) => atDesk(() => { if (event.type !== 'offered' && !only(given(id))) return given(id); add('given', id, event, at); return given(id); });

// --- what was taken --------------------------------------------------------------------------------------
// `state`: offered · working · asks · delivered · failed · canceled. The last three are ends.
const ENDS = ['delivered', 'failed', 'canceled'];
export const takenFrom = (id, events) => events.reduce((t, e) => {
  if (e.type === 'offered') return { ...t, id, offer: e.offer, by: e.by, key: e.key, circle: e.circle, project: e.project, at: e.at, last: e.at, state: 'offered', number: 0, request: null, start: null, refused: null, asked: [], news: null, delivery: null, why: null };
  if (!t.offer || ENDS.includes(t.state)) return t; const now = { ...t, last: e.at };
  if (e.type === 'awarded') return awardSays(e.number, t.number || null) === 'new' ? { ...now, state: 'working', number: e.number, start: e.start ?? t.start, refused: e.refused ?? null } : t; if (t.number === 0) return e.type === 'canceled' ? { ...now, state: 'canceled', why: e.why ?? null } : t;
  if (e.type === 'opened') return { ...now, request: e.request }; if (e.type === 'news') return { ...now, news: e.words }; if (e.type === 'failed' || e.type === 'canceled') return { ...now, state: e.type, why: e.why ?? null };
  if (e.type === 'asked') return { ...now, state: 'asks', asked: [...t.asked, { number: t.asked.length + 1, words: e.words, answer: null }] };
  if (e.type === 'answered') { const asked = t.asked.map((q) => (q.number === e.question && q.answer === null ? { ...q, answer: e.words } : q)); return { ...now, asked, state: asked.every((q) => q.answer !== null) ? 'working' : t.state }; }
  return e.type === 'delivered' ? { ...now, state: 'delivered', delivery: e.delivery } : t;
}, {});
// A person may have given the request up here, from any of its places: the one who gave the work hears it.
const withRequest = (t) => { if (!t.request || ENDS.includes(t.state)) return t; try { const r = requestOf(t.project, t.request); return r.status === 'cancelled' ? { ...t, state: 'canceled', why: 'a person gave it up there' } : t; } catch { return { ...t, state: 'canceled', why: 'its request is not there any more' }; } };
const readTaken = (id) => withRequest(takenFrom(id, eventsIn('taken', id)));
export const taken = (id) => { const t = readTaken(id); return t.offer ? t : stop(`nothing was taken as "${id}"`); };
export const allTaken = () => idsIn('taken').map(readTaken).filter((t) => t.offer).sort((a, b) => a.at - b.at);
const sameOffer = (key, offer) => allTaken().filter((t) => t.key === key && t.offer.id === offer);
// What is offered and never given is forgotten after a day, and nobody fills this disk with offers.
const WAITING = 50; const DAY = 86_400_000;
const sweep = (now) => allTaken().filter((t) => t.state === 'offered' && now - t.at > DAY).forEach((t) => rmSync(fileOf('taken', t.id), { force: true }));
// An offer that this Peer is able to do is noted, and has a name here. Made twice, it has the same one; made again once the first
// work is over, because it was taken back, another one. `by`: { name, key, circle } of who gives.
export const noteOffer = (offer, by, project, { now = Date.now() } = {}) => atDesk(() => {
  sweep(now); const before = sameOffer(by.key, offer.id); const open = before.find((t) => !ENDS.includes(t.state)); if (open) return open;
  if (allTaken().filter((t) => t.state === 'offered' && t.key === by.key).length >= WAITING) stop(`${WAITING} offers wait for an answer already`);
  const id = `t-${hash(by.key, offer.id, before.length)}`; add('taken', id, { type: 'offered', offer, by: by.name, key: by.key, circle: by.circle, project }, now); return taken(id);
});
// The award: the offer becomes a request of that project, already accepted. → { work } or { why }. Made twice, it is one request. What was
// delivered and `refused` goes on in the request that made it: its reason goes back to who made it, and nothing begins from nothing.
export const takeWork = (id, number, { start = null, refused = null, now = Date.now() } = {}) => atDesk(() => {
  const t = taken(id); const last = Math.max(0, ...sameOffer(t.key, t.offer.id).map((x) => x.number)); const says = awardSays(number, last || null);
  if (says === 'old' || (says === 'same' && t.number !== number)) return { why: `award ${number} is over: the last one is ${last}` }; if (ENDS.includes(t.state)) return { why: `this work is over here: ${t.state}` };
  // Given again before this side heard that it had been taken back: the work goes on, under the new number.
  if (says === 'new') add('taken', id, { type: 'awarded', number, start, ...(refused && { refused }) }, now); if (t.request) return { work: taken(id) };
  const before = refused && sameOffer(t.key, t.offer.id).findLast((x) => x.id !== id && x.state === 'delivered' && x.request); if (before) { add('taken', id, { type: 'opened', request: before.request }, now); wake(); return { work: taken(id) }; }
  const { offer } = t; const request = openGiven(t.project, { ...requestText(offer), from: { work: id, offer: offer.id, number, by: t.by, zones: offer.zones, ...(offer.tests && { tests: offer.tests }), build: offer.build, commit: offer.commit, start: start ?? t.start, until: offer.until, above: offer.above, depth: offer.depth } });
  add('taken', id, { type: 'opened', request }, now); return { work: taken(id) };
});
// The work that a request of this machine came from, under its last award, or null: nobody gave it.
export const workOf = (project, request) => allTaken().findLast((t) => t.project === project && t.request === request) ?? null;
const during = (id, event, at) => atDesk(() => { const t = taken(id); if (ENDS.includes(t.state)) stop(`this work is over: ${t.state}${t.why ? `, ${t.why}` : ''}`); if (t.number === 0) stop('nobody gave this work yet'); add('taken', id, event, at); return taken(id); });
// What the one who works says to the one who gave it. Nothing is sent: it is read at the next time it is asked for.
export const tellGiver = (id, words, { at } = {}) => during(id, { type: 'news', words: String(words).slice(0, 1000) }, at);
export const askGiver = (id, words, { at } = {}) => during(id, { type: 'asked', words: String(words).slice(0, 10_000) }, at);
export const failWork = (id, why, { at } = {}) => during(id, { type: 'failed', why: String(why).slice(0, 1000) }, at);
// `delivery`: { commit, how, ref, words, proven, not_proven }, its bundle already kept under `<work>-<number>`.
export const handIn = (id, delivery, { at } = {}) => during(id, { type: 'delivered', delivery }, at);
// From the one who gave it. An answer is taken once, and wakes whoever waits for it.
export const answerTaken = (id, question, words, { at } = {}) => atDesk(() => { const t = taken(id); if (ENDS.includes(t.state)) return { why: `this work is over here: ${t.state}` }; const q = t.asked.find((x) => x.number === question); if (!q) return { why: `no question has the number ${question}` }; if (q.answer === null) { add('taken', id, { type: 'answered', question, words }, at); wake(); } return { work: taken(id) }; });
export const cancelTaken = (id, why, { at } = {}) => atDesk(() => { const t = taken(id); if (!ENDS.includes(t.state)) { add('taken', id, { type: 'canceled', why }, at); wake(); } return taken(id); });

// --- the questions of others -----------------------------------------------------------------------------
// `state`: waits · answered · failed · canceled. The first answer stands.
const askedFrom = (id, events) => events.reduce((q, e) => (e.type === 'asked' ? { id, project: e.project, words: e.words, by: e.by, key: e.key, at: e.at, last: e.at, state: 'waits', answer: null, why: null } : q.state !== 'waits' ? q : e.type === 'answered' ? { ...q, last: e.at, state: 'answered', answer: e.words } : ['failed', 'canceled'].includes(e.type) ? { ...q, last: e.at, state: e.type, why: e.why } : q), {});
export const questions = () => idsIn('asked').map((id) => askedFrom(id, eventsIn('asked', id))).filter((q) => q.project).sort((a, b) => a.at - b.at);
export const question = (id) => { const q = askedFrom(id, eventsIn('asked', id)); return q.project ? q : stop(`nothing was asked as "${id}"`); };
export const waitingQuestions = (project) => questions().filter((q) => q.project === project && q.state === 'waits');
const ASKING = 5;
// `message`: the name that the other side gave to its message. Sent twice, it is one question.
export const askHere = (project, words, by, message, { now = Date.now() } = {}) => atDesk(() => {
  const id = `q-${hash(by.key, message)}`; if (existsSync(fileOf('asked', id))) return question(id); const mine = questions().filter((q) => q.key === by.key); if (mine.filter((q) => q.state === 'waits').length >= ASKING) stop(`${ASKING} of your questions wait already: this Peer answers one at a time`);
  mine.filter((q) => q.state !== 'waits' && now - q.last > 30 * DAY).forEach((q) => rmSync(fileOf('asked', q.id), { force: true })); add('asked', id, { type: 'asked', project, words, by: by.name, key: by.key }, now); wake(); return question(id);
});
export const answerHere = (id, words, { at } = {}) => atDesk(() => { if (question(id).state === 'waits') add('asked', id, { type: 'answered', words }, at); return question(id); });
export const noAnswer = (id, why, { at } = {}) => atDesk(() => { if (question(id).state === 'waits') add('asked', id, { type: 'failed', why }, at); return question(id); });
export const giveUpQuestion = (id, { at } = {}) => atDesk(() => { if (question(id).state === 'waits') add('asked', id, { type: 'canceled', why: 'you gave this question up' }, at); return question(id); });
