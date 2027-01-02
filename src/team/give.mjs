// WHAT THIS PEER GIVES TO OTHERS: an offer to several neighbours, their bids, the award, their news and questions, what they deliver.
// This side calls, the other one answers and is asked again: a machine behind a router is reached by the road its owner opened.
//
// Nothing of a delivery is believed. It is fetched aside and examined here (parcel.mjs); that its tests fail without the code, that the
// checks pass and that the judges accept is still to be played, by whoever adopts it. Who decides what to give is above this file.

import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { HOME, machine, Stop, stop } from '../config.mjs';
import { secretIn } from '../trust.mjs';
import { filePart, message } from './a2a.mjs';
import { Away } from './away.mjs';
import { chosen, circle, offerOf, readAsked, readBid, readDelivery, readNews, readOffer, takenBack, told } from './contract.mjs';
import { allGiven, given, machineId, myId, newOfferId, noteGiven } from './desk.mjs';
import { myName, neighbours, reach } from './neighbours.mjs';
import { cloneOf, isBefore, knows, placeOf, receive, wrap } from './parcel.mjs';

const LIVE = ['given', 'asks']; export const covers = (projects, repo) => projects.some((p) => p === 'all' || p.toLowerCase() === repo.toLowerCase());
const saying = (g, said, more = {}) => message({ role: 'user', said, task: g?.award?.task ?? null, ...more });

// --- who may be given work ----------------------------------------------------------------------------------
// The neighbours that the settings name and whose link opens this repository. → [{ name, team, why }]: `team`, what its card says of it, or why not.
export const helpers = async (repo, options = {}) => {
  if (machine().team.give.length === 0) return []; const all = (await neighbours(options)).filter((n) => n.give && n.may.includes('work') && covers(n.projects, repo));
  return Promise.all(all.map(async ({ name }) => {
    try { const { team } = await (await reach(name, options)).card(); const why = !team?.id ? 'it is not a Peer' : team.take === 'never' ? 'it takes no work' : team.paused ? 'it is paused' : null; return { name, team: why ? null : team, ...(why && { why }) }; } catch (e) { if (!(e instanceof Stop)) throw e; return { name, team: null, why: e.message.split('\n')[0] }; }
  }));
};
// Those that would begin at once. One work at a time each: a second one would only wait there behind the first.
export const idle = async (repo, options) => (await helpers(repo, options)).filter((h) => h.team !== null && Number(h.team.ahead) === 0 && !allGiven().some((g) => LIVE.includes(g.state) && g.award.to === h.name));

// --- offered ------------------------------------------------------------------------------------------------
// One neighbour asked: what it bids, in words when it does not. Whoever is above this work is not even asked.
const asked = async (name, offer, options) => {
  const no = (why) => ({ bid: { able: false, why: [why] }, task: null });
  try {
    const n = await reach(name, options); if (!n.give) return no(`${name} is not in team.give: nothing is given to it`); if (!n.may.includes('work')) return no(`${name} may not be given work`); if (!covers(n.projects, offer.repo)) return no(`${offer.repo} is not a project of its link`);
    const { team } = await n.card(); if (!team) return no('it is not a Peer: it answers questions, and takes no contract'); if (circle(offer, team.id)) return no('it gave this work, or the one above it: work never comes back to who gave it');
    const { task } = await n.send(message({ role: 'user', said: { kind: 'offer', offer }, words: `${offer.title}\n\nAn offer of work, under a contract.` })); if (!task) return no('it did not answer the offer'); const bid = readBid(task.said, offer.id);
    return bid.able && circle(offer, bid.by) ? no('it gave this work, or the one above it: work never comes back to who gave it') : { bid, task: bid.able ? task.id : null };
  } catch (e) { if (!(e instanceof Stop)) throw e; return no(e.message.split('\n')[0]); }
};
// An offer to several. `work`: { title, goal, criteria, without, zones, build, needs, commit, until }; `serves`: the work of this Peer
// that it is a part of; `from`: the offer that this work itself came from (workOf(…).offer), when it was given; `id`: one that was made
// before, offered again. → the work, as `given` shows it, with its bids.
export const offerTo = async (names, work, { project, serves = null, from = null, id = null, ...options } = {}) => {
  let offer;
  if (id) { const g = given(id); if (LIVE.includes(g.state)) stop(`${id} is with ${g.award.to}: take it back first`); if (['accepted', 'closed'].includes(g.state)) stop(`${id} is over`); const read = readOffer({ ...g.offer, ...(work?.until ? { until: work.until } : {}) }); offer = read.offer ?? stop(`this offer is over: ${read.why.join('; ')}`); } else {
    const { team, projects } = machine(); const { repo } = projects[project] ?? stop(`unknown project "${project}"`); const made = offerOf({ ...work, id: newOfferId(), repo }, { me: { id: myId(), name: await myName(options) }, from, depth: team.depth, lease_hours: team.lease_hours });
    offer = made.offer ?? stop(`this cannot be offered: ${made.why.join('; ')}`); if (!existsSync(cloneOf(project)) || !knows(offer.commit, { clone: cloneOf(project) })) stop(`the commit ${offer.commit.slice(0, 10)} is not in ${project}`); noteGiven(offer.id, { type: 'offered', offer, project, serves });
  }
  const bids = await Promise.all([...new Set(names)].map(async (name) => ({ name, ...await asked(name, offer, options) }))); bids.forEach(({ name, bid, task }) => noteGiven(offer.id, { type: 'bid', from: name, bid, task })); return given(offer.id);
};
// Who fits best among those who bid. → { to, bid, why }, or null.
export const bestFor = (g) => chosen(Object.entries(g.bids).map(([to, bid]) => ({ to, bid })), { mine: machineId() });

// --- given ----------------------------------------------------------------------------------------------------
// What the other side needs to start: nothing when it has the commit, or the commits that it lacks.
const startFor = (g, bid) => { if (bid.known) return []; const at = { clone: cloneOf(g.project) }; const from = bid.base && knows(bid.base, at) && isBefore(bid.base, g.offer.commit, at) ? bid.base : null; return [filePart('start.bundle', 'application/x-git-bundle', wrap(g.offer.commit, { from, ...at }))]; };
// The award itself. Sent twice, it is one: cut between the note and the road, or lost on it, it is simply sent again.
const sendAward = async (g, options) => {
  const { to, number, task, refused } = g.award; const n = await reach(to, options);
  return (await n.send(saying(g, { kind: 'award', offer: g.id, number, ...(refused && { refused }) }, { files: startFor(g, g.bids[to]) }), { wait: 120_000 })).task?.id === task;
};
// The number is noted before the award leaves: whatever happens on the way, no other award will ever have the same one. `refused`:
// { words, tests }, why what it delivered under the number before was not accepted: it goes on from there.
export const award = async (id, to, { refused = null, ...options } = {}) => {
  const g = given(id); if (LIVE.includes(g.state)) stop(`${id} is with ${g.award.to} already`); if (['accepted', 'closed', 'delivered'].includes(g.state)) stop(`${id} is ${g.state}`); const bid = Object.hasOwn(g.bids, to) ? g.bids[to] : stop(`${to} was not offered ${id}`); if (!bid.able || !bid.task) stop(`${to} does not take ${id}: ${bid.why.join('; ')}`);
  startFor(g, bid); await reach(to, options); const number = g.number + 1;
  const lost = (why) => noteGiven(id, { type: 'back', number, why }); const noted = noteGiven(id, { type: 'awarded', to, number, task: bid.task, ...(refused && { refused: { ...refused, words: told(refused.words, [HOME, homedir()]).slice(0, 10_000) } }) });
  try { return await sendAward(noted, options) ? given(id) : lost(`${to} did not take the award`); } catch (e) { if (!(e instanceof Stop)) throw e; return lost(`the award did not reach it: ${e.message.split('\n')[0]}`); }
};

// --- heard ------------------------------------------------------------------------------------------------------
const HOUR = 3_600_000;
// What it delivers, brought in and examined, or refused whole. Nothing of it is run.
const delivered = (g, t, at) => {
  const { number } = g.award; const { delivery, why } = readDelivery(t.result.said, { offer: g.id, number }); const note = (event) => noteGiven(g.id, { type: 'delivered', number, ...event }, { at }); if (!delivery) return note({ ok: false, why, delivery: { commit: null } });
  const [file] = t.result.files; if (delivery.how === 'bundle' && !file) return note({ ok: false, why: ['its commits did not come with it'], delivery }); const r = receive(`${g.id}-${number}`, { bytes: file?.bytes ?? null, ref: delivery.ref, commit: delivery.commit }, { from: g.offer.commit, zones: g.offer.zones, build: g.offer.build }, placeOf(g.project));
  return note(r.ok ? { ok: true, delivery, ref: r.ref, files: r.files, touched: r.touched } : { ok: false, why: r.why, delivery });
};
// Asks the neighbour where the work is. → the work as it stands then. Silence is not news: past the lease, or past its time, the work is
// taken back, and whatever comes later changes nothing.
export const hear = async (id, { now = Date.now, ...options } = {}) => {
  const g = given(id); if (!LIVE.includes(g.state)) return g; const { number, to, task } = g.award; const at = now(); const note = (event) => noteGiven(id, { number, ...event }, { at });
  const late = async () => { const why = takenBack({ offer: g.offer, awarded: g.award.at, heard: given(id).heard }, now()); return why ? takeBack(id, why, { now, ...options }) : given(id); };
  let t; try { t = await (await reach(to, options)).get(task); } catch (e) { if (e instanceof Away || (e instanceof Stop && !e.fault)) return late(); if (e.fault === 'no-task') return note({ type: 'back', why: `${to} does not know this work any more`, told: true }); if (e.fault) return late(); throw e; }
  if (t.state === 'completed') return delivered(g, t, at); if (['failed', 'canceled', 'rejected'].includes(t.state)) return note({ type: 'back', why: `${to}: ${t.words.split('\n')[0].slice(0, 300) || t.state}`, told: true });
  // It has not heard of this award: cut after it was noted here, it never left.
  if (['submitted', 'working', 'input-required'].includes(t.state) && (t.said?.award ?? 0) < number) { try { await sendAward(g, options); } catch (e) { if (!(e instanceof Stop)) throw e; } return late(); }
  // It answered for an award that is over: nothing of it is about this one.
  const said = t.said && t.said.offer === id && t.said.award === number ? t.said : null; if (!said) return late();
  if (said.kind === 'question') { const q = readAsked(said); if (q && !g.asked.some((x) => x.number === q.number)) { note({ type: 'asked', question: q.number, words: q.words }); return late(); } }
  const { words } = said.kind === 'news' ? readNews(said) : { words: '' }; if ((words && words !== g.news) || at - g.heard >= g.offer.lease_hours * HOUR / 20) note({ type: 'heard', words }); return late();
};
// Every work that is with somebody, and those that a neighbour was not told were taken back. → the works that moved.
export const hearAll = async (options = {}) => {
  const moved = []; const mark = (g) => JSON.stringify([g.state, g.asked, g.news]);
  for (const g of allGiven()) { if (LIVE.includes(g.state)) { const after = await hear(g.id, options); if (mark(after) !== mark(g)) moved.push(after); } else if (g.award && !g.award.told) await tell(g, options); } return moved;
};
// An answer to a question of the neighbour: of this Peer's mind, or of its person (`by`). Sent twice, it is taken once.
export const answerNeighbour = async (id, question, words, { by = null, ...options } = {}) => {
  const g = given(id); const q = g.asked.find((x) => x.number === question) ?? stop(`${id} asks no question ${question}`); if (q.answer !== null) return g; if (!LIVE.includes(g.state)) stop(`${id} is ${g.state}`); const secret = secretIn(words); if (secret) stop(`the answer holds what looks like ${secret}: nothing left this machine`);
  await (await reach(g.award.to, options)).send(saying(g, { kind: 'answer', question, words }, { words })); return noteGiven(id, { type: 'answered', number: g.number, question, words, by });
};

// --- taken back, judged -------------------------------------------------------------------------------------------
const tell = async (g, options) => { try { await (await reach(g.award.to, options)).cancel(g.award.task); } catch (e) { if (!(e instanceof Stop)) throw e; if (!e.fault) return given(g.id); } return noteGiven(g.id, { type: 'told', number: g.number }); };
// The neighbour is told when it can be: at once, or the next time that it answers.
export const takeBack = async (id, why, { now = Date.now, ...options } = {}) => { const g = noteGiven(id, { type: 'back', number: given(id).number, why }, { at: now(), only: (x) => LIVE.includes(x.state) }); return g.state === 'back' && !g.award.told ? tell(g, options) : g; };
// What this Peer's own checks and judges said of a delivery that was examined. `tests`: its tests are at fault, and not its code.
export const judge = (id, accepted, why = null, { tests = false } = {}) => noteGiven(id, { type: 'judged', number: given(id).number, accepted, why: why === null ? null : [why].flat(), ...(tests && { tests }) }, { only: (g) => g.state === 'delivered' });
// A question that no mind of this Peer answers is for its person. `as`: in which words, when the mind has found better ones.
export const raise = (id, question, as = null) => noteGiven(id, { type: 'raised', number: given(id).number, question, ...(as && { as }) }, { only: (g) => g.asked.some((q) => q.number === question && !q.up) });
export const close = (id, why = null) => { if (LIVE.includes(given(id).state)) stop(`${id} is with ${given(id).award.to}: take it back first`); return noteGiven(id, { type: 'closed', why }); };
