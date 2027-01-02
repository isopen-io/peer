// THE CONTRACT BETWEEN TWO PEERS: an offer, a bid, an award, a question and its answer, news, a delivery. Their form, what fits,
// what is refused and in which words. Pure: no input, no output.
//
// The other side is hostile until proven otherwise, a Peer as any agent: what it says is read field by field here, and what it
// brings is examined (parcel.mjs), then played again at home. A bid is answered by a program, from what this machine is.

import { withoutOrders } from '../orders.mjs';
import { exact, matches, sensitiveReasons } from '../rules.mjs';
import { withoutLoops } from '../shape.mjs';
import { secretIn } from '../trust.mjs';

const HOUR = 3_600_000;
export const MOST = { title: 200, goal: 20_000, line: 1000, lines: 40, zones: 40, zone: 200, above: 8, depth: 5, files: 2000, words: 10_000 };
const COMMIT = /^[0-9a-f]{40}$/; const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const isOfferId = (v) => typeof v === 'string' && /^o-[0-9a-f]{16}$/.test(v); export const isPeerId = (v) => typeof v === 'string' && /^[0-9a-f]{16}$/.test(v);
const isRepo = (v) => typeof v === 'string' && /^(?!\.\.?\/)[\w.-]{1,100}\/(?!\.\.?$)[\w.-]{1,100}$/.test(v); const isCount = (v, most) => Number.isInteger(v) && v >= 0 && v <= most;
const words = (v, most) => (typeof v === 'string' ? exact(v.replaceAll('\r\n', '\n').slice(0, most)).slice(0, most).trim() : ''); const line = (v, most = MOST.line) => words(v, most).replace(/\s+/g, ' ');
const lines = (v, most = MOST.lines) => (Array.isArray(v) ? v.slice(0, most).map((x) => line(x)).filter(Boolean) : []);
const some = (list, most = 5) => `${list.slice(0, most).join(', ')}${list.length > most ? ` and ${list.length - most} more` : ''}`;

// --- the offer -------------------------------------------------------------------------------------------
// A zone is a plain pattern of files. A regular expression from elsewhere could hold this machine for hours, and is not read.
const zoneProblem = (z) => (typeof z !== 'string' || z === '' || z.length > MOST.zone ? 'a zone is a pattern of files, such as "src/import/**"' : /^(?:\/|~\/|[A-Za-z]:)/.test(z) || z.split('/').includes('..') || /[\p{C}\p{Zl}\p{Zp}"\\`]/u.test(z) ? `the zone ${JSON.stringify(exact(z)).slice(0, 80)} is not a path of the project` : (z.match(/\*+/g) ?? []).length > 4 || (z.match(/[?{]/g) ?? []).length > 8 || (z.match(/{/g) ?? []).length !== (z.match(/}/g) ?? []).length ? `the zone "${z}" cannot be read` : null);
const OS = ['macos', 'linux', 'windows'];
const needsOf = (v) => {
  const why = []; if (v === undefined) return { needs: { os: null, memory_gb: 0, programs: [] }, why }; if (!isMap(v)) return { needs: null, why: ['what it needs cannot be read'] };
  if (v.os !== undefined && v.os !== null && !OS.includes(v.os)) why.push('the system it needs is none of macos, linux and windows'); if (v.memory_gb !== undefined && !(Number.isFinite(v.memory_gb) && v.memory_gb >= 0 && v.memory_gb <= 4096)) why.push('the memory it needs is not a number of GB');
  const programs = v.programs ?? []; if (!Array.isArray(programs) || programs.length > 20 || programs.some((p) => typeof p !== 'string' || !/^[A-Za-z0-9][\w.+-]{0,59}$/.test(p))) why.push('the programs it needs are not a list of names');
  return { needs: { os: v.os ?? null, memory_gb: v.memory_gb ?? 0, programs: why.length > 0 ? [] : programs }, why };
};
// → { offer, why: [] }, or { offer: null, why: [every reason] }. Nothing of a wrong offer is kept.
export const readOffer = (v, { now = Date.now() } = {}) => {
  if (!isMap(v)) return { offer: null, why: ['it holds no offer'] }; const why = []; const need = (ok, text) => { if (!ok) why.push(text); };
  need(isOfferId(v.id), 'the offer has no name of its own'); need(isRepo(v.repo), 'it does not say which project it is for'); need(line(v.title, MOST.title), 'it has no title'); need(words(v.goal, MOST.goal), 'it does not say what is wanted');
  need(typeof v.goal !== 'string' || v.goal.length <= MOST.goal, `what is wanted is longer than ${MOST.goal} characters`);
  const criteria = lines(v.criteria); need(criteria.length > 0, 'it has no criterion: nobody could say when it is done'); need(!Array.isArray(v.criteria) || v.criteria.length <= MOST.lines, `it has more than ${MOST.lines} criteria: cut it in parts`);
  need(typeof v.commit === 'string' && COMMIT.test(v.commit), 'it does not say which commit it starts from');
  const zones = Array.isArray(v.zones) ? v.zones : []; need(zones.length > 0, 'it does not say which files may change'); need(zones.length <= MOST.zones, `it has more than ${MOST.zones} zones`); zones.slice(0, MOST.zones).forEach((z) => { const p = zoneProblem(z); if (p) why.push(p); });
  // Files that are there already, and that the work must make pass: whoever makes it has no other test to write.
  const tests = v.tests === undefined ? [] : Array.isArray(v.tests) ? [...new Set(v.tests)] : [null]; need(tests.length <= MOST.lines && tests.every((t) => !zoneProblem(t) && !/[*?{}]/.test(t)), 'its tests are not a list of files');
  const needs = needsOf(v.needs); why.push(...needs.why); need(v.build === undefined || typeof v.build === 'boolean', '"build" is true or false');
  need(Number.isFinite(v.until), 'it does not say until when'); if (Number.isFinite(v.until)) { need(v.until > now, 'its time is already over'); need(v.until <= now + 90 * 24 * HOUR, 'it lasts longer than 90 days'); }
  need(Number.isFinite(v.lease_hours) && v.lease_hours >= 0.01 && v.lease_hours <= 720, 'its lease is not a number of hours');
  const above = Array.isArray(v.above) ? v.above : []; need(above.length > 0 && above.length <= MOST.above && above.every((a) => isMap(a) && isPeerId(a.id)), 'it does not say who gives it'); need(new Set(above.map((a) => a?.id)).size === above.length, 'the same Peer gives it twice');
  need(isCount(v.depth, MOST.depth), 'it does not say how far it may be given again');
  return why.length > 0 ? { offer: null, why } : { why, offer: { id: v.id, repo: v.repo, title: line(v.title, MOST.title), goal: words(v.goal, MOST.goal), criteria, without: lines(v.without), commit: v.commit, zones: [...new Set(zones)], ...(tests.length > 0 && { tests }), build: v.build === true, needs: needs.needs, until: v.until, lease_hours: v.lease_hours, above: above.map((a) => ({ id: a.id, name: line(a.name, 64) || a.id })), depth: v.depth } };
};
// How many levels are still below: of this machine's own work, what its person set; of a work that was given, never more than that giver let.
export const levelsLeft = (setting, from = null) => (from ? Math.min(from.depth, setting) : setting);
// The offer that this Peer makes. `me`: { id, name }. `from`: the offer that this work itself came from, when it was given.
// → { offer, why }. It is read as the other side reads it, and nothing that looks like a secret leaves.
export const offerOf = (work, { me, from = null, depth = 1, lease_hours: lease = 6, now = Date.now() }) => {
  const left = levelsLeft(depth, from); if (left <= 0) return { offer: null, why: [from ? `${from.above.at(-1).name} gave this work, and it goes no further` : 'this machine gives no work (team.depth)'] };
  const above = [...(from?.above ?? []), me]; const { offer, why } = readOffer({ needs: {}, without: [], build: false, until: now + 7 * 24 * HOUR, lease_hours: lease, ...work, until: Math.min(work.until ?? now + 7 * 24 * HOUR, from?.until ?? Infinity), above, depth: left - 1 }, { now });
  if (!offer) return { offer, why }; const secret = secretIn(JSON.stringify(offer)); return secret ? { offer: null, why: [`it holds what looks like ${secret}: nothing left this machine`] } : { offer, why };
};
// The offer as the text of a request, once it is taken. Its words are those of somebody else: they say what is wanted, and never how far
// Peer goes, how often it tries, what its merge may do without or what it waits for. A title in them opens no section.
const tame = (text) => withoutOrders(withoutLoops(text.replace(/^(?:[ \t]*#{1,6}[ \t]+)+/gm, ''))).split('\n').filter((l) => !/^[ \t]*(?:[-*][ \t]+)?\**depends on\b/i.test(l)).join('\n').trim();
const points = (all) => all.map((c) => tame(`- ${c}`)).filter((l) => l !== '' && l !== '-').join('\n');
export const requestText = (offer) => ({ title: tame(offer.title) || 'Work given by another Peer', body: [`## Context\n\n${tame(offer.goal) || offer.title}`, `## Done when\n\n${points(offer.criteria) || '- what the context says holds'}`, ...(offer.without.length > 0 ? [`## Left out\n\n${points(offer.without)}`] : []), `## What may change\n\nOnly files that match ${opened(offer.zones)}.`].join('\n\n') });
// The text of a work without its criteria, which an offer holds apart.
const BOX = /^\s*[-*+]\s+\[[ xX]\]\s+/; export const withoutCriteria = (body) => String(body ?? '').split(/^(?=#{1,6}\s)/m).map((part) => part.split('\n').filter((l) => !BOX.test(l)).join('\n')).filter((part, i, all) => part.replace(/^#.*/, '').trim() !== '' || (all.length === 1 && part.trim() !== '')).join('').trim();
// Nobody gives work back to one of those who gave it.
export const circle = (offer, id) => offer.above.some((a) => a.id === id);

// --- the bid --------------------------------------------------------------------------------------------
// `machine`: { id, name, os, memory_gb, has(program), machine, take, paused, projects: [{ name, repo, known, base }], models: [{ name, where }], ahead }.
//   known: whether the commit is in its clone; base: the commit that its clone has of the base branch; ahead: the works that wait here.
//   machine: the same word for two Peers of one computer, where both would wait for the same model.
export const bidFor = (offer, here, { now = Date.now() } = {}) => {
  const project = here.projects.find((p) => p.repo.toLowerCase() === offer.repo.toLowerCase()); const { needs } = offer; const missing = needs.programs.filter((p) => !here.has(p));
  const why = [
    here.take === 'never' && 'this Peer takes no work from others (team.take: never)', here.paused && 'this Peer is paused',
    circle(offer, here.id) && 'it gave this work itself, or the one above it: work never comes back to who gave it',
    !project && `it does not know the project ${offer.repo}, or may not work on it for you`,
    needs.os && needs.os !== here.os && `it needs ${needs.os}, and this machine is ${here.os}`, needs.memory_gb > here.memory_gb && `it needs ${needs.memory_gb} GB of memory, and this machine has ${here.memory_gb}`,
    missing.length > 0 && `${some(missing)} ${missing.length > 1 ? 'are' : 'is'} not on this machine`, offer.until - now < HOUR / 4 && 'it must be over in less than a quarter of an hour',
    here.models.length === 0 && 'it has no model to work with',
  ].filter(Boolean);
  const said = { kind: 'bid', offer: offer.id, able: why.length === 0, why, by: here.id, name: here.name };
  return why.length > 0 ? said : { ...said, os: here.os, memory_gb: here.memory_gb, machine: here.machine, ahead: here.ahead, models: here.models.slice(0, 10), known: project.known, base: project.base, lease_hours: offer.lease_hours };
};
export const readBid = (v, offer) => {
  if (!isMap(v) || v.offer !== offer || typeof v.able !== 'boolean') return { able: false, why: ['its answer cannot be read'] }; const why = lines(v.why, 20);
  if (!v.able) return { able: false, why: why.length > 0 ? why : ['it refused, and did not say why'], by: isPeerId(v.by) ? v.by : null, name: line(v.name, 64) };
  if (!isPeerId(v.by)) return { able: false, why: ['it does not say which Peer it is'] };
  const models = (Array.isArray(v.models) ? v.models : []).slice(0, 10).filter(isMap).map((m) => ({ name: line(m.name, 120), where: m.where === 'elsewhere' ? 'elsewhere' : 'here' })).filter((m) => m.name);
  return { able: true, why: [], by: v.by, name: line(v.name, 64), os: OS.includes(v.os) ? v.os : null, memory_gb: isCount(v.memory_gb, 4096) ? v.memory_gb : 0, machine: isPeerId(v.machine) ? v.machine : null, ahead: isCount(v.ahead, 1e6) ? v.ahead : 1e6, models, known: v.known === true, base: typeof v.base === 'string' && COMMIT.test(v.base) ? v.base : null };
};
// Two Peers of one computer that both use its own model wait for each other: the second one brings no speed.
export const waitsForMine = (bid, mine) => bid.machine !== null && bid.machine === mine && !bid.models.some((m) => m.where === 'elsewhere');
// → { to, bid, why }, or null. `bids`: [{ to, bid }]. Free first, then a model that is not ours, then who waits least, then the larger machine.
export const chosen = (bids, { mine = null } = {}) => {
  const [first] = bids.filter((b) => b.bid.able).map((b) => ({ ...b, shared: waitsForMine(b.bid, mine) })).sort((a, b) => Number(a.bid.ahead > 0) - Number(b.bid.ahead > 0) || Number(a.shared) - Number(b.shared) || a.bid.ahead - b.bid.ahead || b.bid.memory_gb - a.bid.memory_gb || (a.to < b.to ? -1 : 1));
  if (!first) return null;
  return { to: first.to, bid: first.bid, why: `${first.bid.ahead === 0 ? 'it is free' : `${first.bid.ahead} work(s) wait there before it`}${first.shared ? ', and it waits for the same model as this Peer' : ''}` };
};

// --- the award, and its number ---------------------------------------------------------------------------
// Work that is taken back is given again under the next number. Only the last one counts, on both sides. `refused`: what was delivered
// under the number before was not accepted, and why; `tests` when its tests are at fault, and not its code.
const refusedIn = (v) => (isMap(v) && words(v.words, MOST.words) ? { refused: { words: words(v.words, MOST.words), tests: v.tests === true } } : {});
export const readAward = (v, offer) => (isMap(v) && v.offer === offer && isCount(v.number, 1000) && v.number > 0 ? { number: v.number, ...refusedIn(v.refused) } : null);
export const awardSays = (number, last) => (last === null || number > last ? 'new' : number === last ? 'same' : 'old');

// --- a question, its answer, news -------------------------------------------------------------------------
export const readAsked = (v) => (isMap(v) && isCount(v.number, 1000) && v.number > 0 && words(v.words, MOST.words) ? { number: v.number, words: words(v.words, MOST.words) } : null);
export const readNews = (v) => ({ words: line(isMap(v) ? v.words : '', MOST.line), at: isMap(v) && Number.isFinite(v.at) ? v.at : null });

// --- the delivery -----------------------------------------------------------------------------------------
// A claim, and never more: what it says was proven is what the other side says. → { delivery, why }.
export const readDelivery = (v, { offer, number }) => {
  if (!isMap(v) || v.offer !== offer) return { delivery: null, why: ['it is not the delivery of this offer'] };
  if (v.number !== number) return { delivery: null, why: [`it is the delivery of award ${isCount(v.number, 1e6) ? v.number : 'unknown'}, and the last one is ${number}: it changes nothing`] }; const why = [];
  if (typeof v.commit !== 'string' || !COMMIT.test(v.commit)) why.push('it does not say which commit it delivers'); const how = v.how === 'remote' ? 'remote' : 'bundle';
  if (how === 'remote' && !(typeof v.ref === 'string' && /^refs\/heads\/peer\/[A-Za-z0-9][A-Za-z0-9-]{0,120}$/.test(v.ref))) why.push('it names no branch of Peer on the shared remote');
  const proven = (Array.isArray(v.proven) ? v.proven : []).slice(0, MOST.lines).filter(isMap).map((p) => ({ what: line(p.what), result: line(p.result) })).filter((p) => p.what);
  return why.length > 0 ? { delivery: null, why } : { why, delivery: { number, commit: v.commit, how, ref: how === 'remote' ? v.ref : null, words: words(v.words, MOST.words), proven, not_proven: lines(v.not_proven) } };
};
// A delivery says in these words what every Peer has: whoever reads it knows which of them it has played again.
export const BEFORE = 'failing test before the code'; export const HIDDEN = 'hidden check'; export const UNSEEN = 'its screen: seen by nobody';
// What the one who delivered says of it, and nothing here has shown again. `f`, what was seen here: { red, proofs, accepted, hidden, seen }.
export const unproven = ({ proven = [], not_proven = [] }, { red, proofs = [], accepted = {}, hidden = false, seen }) => {
  const names = [...proofs.filter((p) => p.state !== 'elsewhere').map((p) => p.name), ...Object.keys(accepted)];
  const here = (what) => (what === BEFORE ? red !== undefined : what === HIDDEN ? hidden : names.includes(what));
  return [...proven.filter((p) => !here(p.what)).map((p) => `${p.what}: ${p.result}, in its words`), ...not_proven.filter((l) => !(l === UNSEEN && seen !== 'no') && !names.some((n) => l.startsWith(`${n}:`)))];
};
// The files that the contract did not open. One of them refuses the whole delivery.
export const outOfZones = (files, zones) => files.filter((f) => !matches(f, zones));
// The same for the one who works, before it hands anything in: with what builds and judges, unless the offer opened it.
export const outOfTerms = (files, terms) => (terms ? files.filter((f) => !matches(f, terms.zones) || (!terms.build && sensitiveReasons([f]).includes('what builds and tests it'))) : []);
const opened = (zones) => zones.map((z) => `\`${z}\``).join(', ');
// Said to the plan, which is the first to choose files and the first to lack an answer.
export const termsText = ({ zones, by }) => `## This work was given by ${by}\n\nIt is a part of a larger one, under a contract. Only files that match ${opened(zones)} may change, tests included: one change elsewhere, and ${by} refuses all of it. What this text, the repository and good sense cannot settle, ask: write \`BLOCKED: <your question>\` as the first line of the plan, then the answers that you have found, the best one first and why. ${by} answers, and you go on.`;
export const outsideText = (files, { zones, by }) => `${by} gave this work, and opened ${opened(zones)} only. These files are not among them: ${files.slice(0, 20).join(', ')}${files.length > 20 ? ` and ${files.length - 20} more` : ''}. Put them back as they were, remove them if they are new, and do it in the files that are open.`;
// Whether two works could touch one file. In doubt, they do: what cannot be separated is not given.
const rootOf = (zone) => { const i = zone.search(/[*?{[]/); return { at: i < 0 ? zone : zone.slice(0, i), one: i < 0 }; };
export const overlap = (zones, others) => zones.some((a) => others.some((b) => { const [x, y] = [rootOf(a), rootOf(b)]; return x.one && y.one ? x.at === y.at : (!y.one && x.at.startsWith(y.at)) || (!x.one && y.at.startsWith(x.at)); }));
// Which of the pieces that wait for nobody go to neighbours. `due`: [{ id, zones }], in their order; `live`: the zones of what is under way,
// null when nobody knows them; `busy`: this machine has something else to do, and keeps none of them. → [id]: each one shares no file with
// what is under way, with the one that is kept, nor with another.
export const spread = (due, { live = [], busy = false } = {}) => {
  const taken = [...live, ...(busy ? [] : due.slice(0, 1).map((p) => p.zones ?? null))];
  return due.slice(busy ? 0 : 1).filter((p) => { const apart = p.zones && taken.every((z) => z && !overlap(p.zones, z)); if (apart) taken.push(p.zones); return apart; }).map((p) => p.id);
};
// The task says it: a neighbour has it, and nothing of it is done here meanwhile. `came`: what it delivered is here, to be proven again.
export const isAway = (task) => Boolean(task?.given) && !task.given.came;
// The zones that a person or a model wrote, as a list. → { zones } or { problem }.
export const readZones = (list) => { const zones = [...new Set((Array.isArray(list) ? list : []).map((z) => (typeof z === 'string' ? z.trim() : z)).filter((z) => z !== ''))]; const problem = zones.length === 0 ? 'no zone is named' : zones.length > MOST.zones ? `more than ${MOST.zones} zones` : zones.map(zoneProblem).find(Boolean); return problem ? { problem } : { zones }; };

// --- what leaves with words --------------------------------------------------------------------------------
// A line that looks like a secret is held back, and this is said. `places`: the folders of this machine, which say who its user is.
export const told = (text, places = []) => places.filter(Boolean).reduce((t, p) => t.replaceAll(p, '~'), String(text ?? '')).split('\n').map((l) => (secretIn(l) ? '(a line that looks like a secret was held back)' : l)).join('\n');

// --- the time ----------------------------------------------------------------------------------------------
// → why the work is taken back, or null. `heard`: when the other side last answered for it, whatever it said.
export const takenBack = ({ offer, awarded, heard }, now = Date.now()) => {
  if (now >= offer.until) return 'its time is over'; const silent = now - Math.max(awarded, heard ?? 0);
  return silent >= offer.lease_hours * HOUR ? `no news for ${offer.lease_hours} h` : null;
};
