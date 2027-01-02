// THE PIECES of a request with the effort "sama" (docs/efforts/sama.md): a goal, whatever its subject, cut into works small enough to
// be judged. Pure functions, no input or output. A session writes the pieces; what follows is a program: it joins those that say
// the same thing, sorts and orders them by what they need, and refuses a circle, a criterion that nobody serves, or what is
// already under way.
//
// Nothing counts the pieces of a goal, nor the looks at it. What ends it is a person, the goal itself, or a course that goes
// round or away from it: `roundIn` sees that without a model, and no goal that moves forward is ever stopped by it.

import { issueGraph } from './graph.mjs';
import { simple, withoutOrders } from './orders.mjs';
import { readProposal } from './rules.mjs';
import { sizeOf, withoutLoops } from './shape.mjs';
import { isAway, readZones } from './team/contract.mjs';

// How much is cut at once, never how much is done. `first`: pieces at the start; `more`: those that one look may add; `boxes`:
// criteria of one piece; `criteria`: those of the goal. `still`: looks in a row that reach nothing new, which is going round.
export const BOUNDS = { first: 12, more: 6, boxes: 7, criteria: 40, still: 3, refines: 6 };
// In the order they are taken when nothing else decides. They fit any subject: a product, a study, a course, a film.
export const KINDS = { study: 'what must be known before the rest', base: 'what others stand on', fix: 'what is wrong', new: 'what does not exist yet', document: 'what people read', film: 'a film, of a minute at most', music: 'a piece of music', proof: 'a check that is missing', tidy: 'what only makes it cleaner' };
const RANK = Object.keys(KINDS);
// The studio makes these, from a plan of their own: the rest goes through the steps of a task.
export const inStudio = (kind) => ['film', 'music'].includes(kind);
export const pieceFile = (n) => `piece-${String(n).padStart(2, '0')}.md`;

// --- what a goal asks for ---------------------------------------------------------------------------
export const criteriaOf = (body) => [...String(body ?? '').matchAll(/^\s*[-*+]\s+\[[ xX]\]\s+(.+)$/gm)].map((m) => m[1].trim());

// --- the same thing twice ---------------------------------------------------------------------------
const SMALL = new Set('a an the of to in on for and or with from by is are le la les l un une des de du d et ou au aux dans pour avec sur par est sont'.split(' '));
const wordsOf = (title) => new Set(simple(String(title ?? '')).split(/[^\p{L}\p{N}]+/u).filter((w) => w !== '' && !SMALL.has(w)));
// Two titles say the same when four of their words out of five are common to both, whatever the order.
export const twins = (a, b) => { const x = wordsOf(a); const y = wordsOf(b); const both = [...x].filter((w) => y.has(w)).length; const all = x.size + y.size - both; return all > 0 && both / all >= 0.8; };
const once = (list) => [...new Set(list)].sort((a, b) => a - b);
// The second joins the first: nothing it asks for is lost, and whoever needed it needs the first.
const joined = (pieces) => {
  const kept = []; const into = new Map();
  for (const p of pieces) {
    const twin = kept.find((k) => twins(k.title, p.title)); if (!twin) { kept.push({ ...p }); continue; }
    const had = new Set(twin.body.split('\n').map((l) => l.trim())); const more = p.body.split('\n').filter((l) => /^\s*(#{1,6}\s|$)/.test(l) || !had.has(l.trim())).join('\n');
    // A section whose every line was already there goes too.
    const rest = more.split(/^(?=#{1,6}\s)/m).filter((s) => s.replace(/^#.*/, '').trim() !== '').join('').replace(/\n{3,}/g, '\n\n').trim();
    into.set(p.n, twin.n); Object.assign(twin, { zones: twin.zones && p.zones && [...new Set([...twin.zones, ...p.zones])], needs: [...twin.needs, ...p.needs], serves: once([...twin.serves, ...p.serves]), body: rest === '' ? twin.body : `${twin.body}\n\n## Also asked as "${p.title}"\n\n${lower(rest, 1)}`, also: [...(twin.also ?? []), p.title] });
  }
  return kept.map(({ zones, ...k }) => ({ ...k, ...(zones && { zones }), needs: once(k.needs.map((n) => into.get(n) ?? n)).filter((n) => n !== k.n) }));
};

// --- the links between them -------------------------------------------------------------------------
const graphed = (pieces) => issueGraph(pieces.map((p) => ({ number: p.n, body: `Depends on: ${p.needs.map((n) => `#${n}`).join(', ')}` })));
// What it needs comes first; then its kind, then the one that holds up the longest row, then the order they were written in.
const inOrder = (pieces) => {
  const chain = new Map(graphed(pieces).nodes.map((n) => [n.number, n.chain])); const left = new Map(pieces.map((p) => [p.n, p])); const row = [];
  while (left.size > 0) {
    const [next] = [...left.values()].filter((p) => p.needs.every((n) => !left.has(n))).sort((a, b) => RANK.indexOf(a.kind) - RANK.indexOf(b.kind) || chain.get(b.n) - chain.get(a.n) || a.n - b.n);
    row.push(next); left.delete(next.n);
  }
  const at = new Map(row.map((p, i) => [p.n, i + 1]));
  return row.map((p, i) => ({ ...p, n: i + 1, needs: once(p.needs.map((n) => at.get(n))) }));
};

// --- what the session wrote -------------------------------------------------------------------------
const FIELD = (name) => new RegExp(`^[ \\t>]*(?:[-*][ \\t]+)?\\**${name}\\**[ \\t]*:\\**[ \\t]*(.*)$`, 'gim');
const FIELDS = { kind: FIELD('kind'), needs: FIELD('depends on'), serves: FIELD('serves'), zones: FIELD('zones') };
// Read under the title alone, above its first section: further down, "kind:" may be a word of the product.
const split = (text) => { const at = text.search(/^##\s/m); return at < 0 ? [text, ''] : [text.slice(0, at), text.slice(at)]; };
const said = (head, name) => [...head.matchAll(FIELDS[name])].map((m) => m[1].trim());
// The files that a piece has for itself, which a neighbour needs to take it. What cannot be read is as if it had named none: it is made here.
const zonesIn = (texts) => { const { zones } = readZones(texts.flatMap((t) => t.replaceAll('`', '').split(/,(?![^{]*})|\s+/))); return zones ? { zones } : {}; };
const numbers = (texts) => once(texts.flatMap((t) => t.match(/\d+/g) ?? []).map(Number));
// `files`: [{ n, text }]. `count`: how many criteria the goal has; `due`: those that must be served, all of them at the start.
// `taken`: [{ name, title }], what is known already. → { pieces, joined }, in the order they are taken, or { problem }.
export const readPieces = (files, { rules, count, due = Array.from({ length: count }, (_, i) => i + 1), most = BOUNDS.first, taken = [] }) => {
  const bad = []; const known = new Set(files.map((f) => f.n));
  if (files.length > most) bad.push(`${files.length} pieces: ${most} at most. Join those that one change would carry`);
  const read = files.map(({ n, text }) => {
    const at = pieceFile(n); const no = (why) => { bad.push(`${at}: ${why}`); };
    const [head, rest] = split(text); const kind = said(head, 'kind')[0]?.toLowerCase().match(/[a-z]+/)?.[0] ?? 'new'; const needs = numbers(said(head, 'needs')); const serves = numbers(said(head, 'serves'));
    const { title, body, problem } = readProposal(Object.values(FIELDS).reduce((t, r) => t.replace(r, ''), head) + rest, rules, at);
    if (problem) { bad.push(problem.replace(/\n- /g, ' ')); return null; }
    if (!RANK.includes(kind)) no(`"Kind:" is one of ${RANK.join(', ')}`);
    if (needs.includes(n)) no('it depends on itself');
    needs.filter((d) => d !== n && !known.has(d)).forEach((d) => no(`it depends on ${d}, and there is no ${pieceFile(d)}`));
    if (serves.length === 0) no('under its title, "Serves:" names the criteria of the goal that it brings closer, such as "Serves: 1, 3"');
    serves.filter((s) => !due.includes(s)).forEach((s) => no(s >= 1 && s <= count ? `criterion ${s} is already reached` : `the goal has no criterion ${s}`));
    const size = sizeOf(body); if (size === 0) no('its criteria are boxes, "- [ ] …"'); if (size > BOUNDS.boxes) no(`${size} criteria: ${BOUNDS.boxes} at most, cut it`);
    // Only a person sets limits and gives orders: a line that a model wrote does neither.
    return { n, title, kind, needs, serves, ...zonesIn(said(head, 'zones')), body: withoutOrders(withoutLoops(body)) };
  }).filter(Boolean);
  read.forEach((p) => { const same = taken.find((t) => twins(t.title, p.title)); if (same) bad.push(`${pieceFile(p.n)}: this is ${same.name}, "${same.title}", ${same.why ?? 'already known'}. Leave it out, or say in its title what it adds`); });
  if (bad.length > 0) return { problem: refusal(bad) };
  const pieces = joined(read); const { circles } = graphed(pieces);
  if (circles.length > 0) bad.push(`${circles.map(pieceFile).join(', ')} wait for each other, so none could start: take out of them what the others need, as a piece of its own`);
  // A list that is full has no room for the last criteria: the next look at the goal cuts them in their turn.
  const later = due.filter((c) => !pieces.some((p) => p.serves.includes(c))); if (files.length < most) later.forEach((c) => bad.push(`no piece serves criterion ${c}`));
  return bad.length > 0 ? { problem: refusal(bad) } : { pieces: inOrder(pieces), joined: pieces.flatMap((p) => (p.also ?? []).map((t) => [p.title, t])) };
};
const refusal = (bad) => `The pieces are refused:\n${bad.map((b) => `- ${b}`).join('\n')}`;

// --- what a person reads ----------------------------------------------------------------------------
// The titles of a text go down, so that it can stand inside another one. What is code stays as it is.
const lower = (text, by) => { let code = false; return text.split('\n').map((l) => { if (/^\s*```/.test(l)) code = !code; return code ? l : l.replace(/^(#{1,6})(?=\s)/, (h) => '#'.repeat(Math.min(6, h.length + by))); }).join('\n'); };
const after = ({ needs }) => (needs.length > 0 ? `after ${needs.join(', ')}` : 'waits for nobody');
const ENDS = 'What is missing becomes other pieces, for these criteria only, by another way than the one that was not enough. Nothing counts how often: Peer stops once the goal is reached, when you say so, or when its own check sees that it goes round, may be about to, or moves away from the goal.';
export const planText = (body, pieces) => {
  const count = criteriaOf(body).length; const later = Array.from({ length: count }, (_, i) => i + 1).filter((c) => !pieces.some((p) => p.serves.includes(c)));
  if (pieces.length === 1 && pieces[0].whole) return [body, '## How Peer goes about it', `One piece carries all of it. Once it is delivered, a fresh session compares the result with the criteria above. ${ENDS}`].join('\n\n');
  return [body, `## The ${pieces.length} pieces, in the order Peer takes them`, `Each one becomes a request of its own, with its own proofs, and starts once those it needs are delivered. When none is left, a fresh session compares the result with the ${count} criteria above. ${ENDS} Accepting this text accepts all of it.${later.length > 0 ? ` Criteria ${later.join(', ')} come after these pieces, at the first comparison.` : ''}`, ...listedPieces(pieces)].join('\n\n');
};
const listedPieces = (pieces) => pieces.map((p) => `### ${p.n}. ${p.title}\n\n${p.kind}, ${after(p)}, for ${p.serves.length > 1 ? 'criteria' : 'criterion'} ${p.serves.join(', ')}${p.zones ? `, in ${p.zones.join(', ')}` : ''}\n\n${lower(p.body, 2)}`);
// The text that one piece is made for. It names the others, so that nobody does their work, nor waits for what they bring.
export const pieceText = (piece, { goal, title, others }) => [
  [`> This is ${piece.whole ? 'all' : 'one piece'} of ${goal}, "${title}". It does what follows and nothing else.`, ...others.map((o) => `> ${o.before ? 'Delivered before it' : 'Made apart, not here'}: ${o.name}, "${o.title}".`)].join('\n'), piece.body,
].join('\n\n');

// --- where they stand -------------------------------------------------------------------------------
// A person refused these, or what they need: they do not come back.
const LOST = ['refused', 'given up', 'blocked'];
// These ended by themselves, or wait for one that did: what they were for is still to be done, by another way.
const FAILED = ['failed', 'left behind'];
const spent = (task) => task?.stage === 'open' && Boolean(task.specialist?.spent || task.merging?.spent);
// `given`: a neighbour makes it. What stopped on an approval, a decision or the word of a person waits for that person. `itself` (src/loop.mjs): it had tried all it could.
const stateOf = ({ status, task }) => (status === 'cancelled' ? 'given up' : task?.stage === 'closed' ? (task.refused ? 'refused' : task.failed ? 'failed' : 'delivered') : task?.made ? 'delivered' : status === 'failed' || task?.stopped?.itself || spent(task) ? 'failed'
  : task?.stopped ? 'stopped' : isAway(task) ? 'given' : task?.stage === 'open' ? 'open' : task?.branch || task?.given || task?.stage === 'studio' ? 'at work' : 'waits');
const whyOf = ({ task, why }) => String(task?.failed ?? task?.stopped?.reason ?? (spent(task) ? `its pull request is still refused: ${[...(task.specialist?.findings ?? []).map((f) => f.text), ...(task.merging?.holds ?? [])].join('; ')}` : why) ?? '').split('\n').slice(0, 6).join(' ').slice(0, 600);
// `pieces`: [{ id, needs, status, task }], each after those it needs. One that needs what a person refused will never start.
export const statesOf = (pieces) => pieces.reduce((all, p) => {
  const own = stateOf(p); const of = (id) => all.find((x) => x.id === id)?.state ?? 'given up'; const needs = (list) => own === 'waits' && p.needs.some((id) => list.includes(of(id)));
  const state = needs(LOST) ? 'blocked' : needs(FAILED) ? 'left behind' : own; const why = state === 'failed' ? whyOf(p) : ''; const { why: _, ...kept } = p;
  return [...all, { ...kept, state, waits: own === 'waits' ? p.needs.filter((id) => of(id) !== 'delivered') : [], ...(why ? { why } : {}) }];
}, []);
export const mayStart = (p) => p.state === 'waits' && p.waits.length === 0;
export const isLost = (p) => LOST.includes(p.state);
export const hasFailed = (p) => FAILED.includes(p.state);
// Nothing more will come of any of them: it is time to look at the goal.
export const allSettled = (states) => states.length > 0 && states.every((p) => p.state === 'delivered' || isLost(p) || hasFailed(p));
export const standWords = (states) => [`${states.filter((p) => p.state === 'delivered').length} of ${states.length} pieces delivered`, ...['at work', 'given', 'open', 'stopped', ...FAILED, ...LOST].flatMap((s) => { const ids = states.filter((p) => p.state === s).map((p) => p.id); return ids.length > 0 ? [`${s}: ${ids.join(', ')}`] : []; })].join(' · ');

// What whoever shows a goal is given: its pieces in order, and what the last look found of each criterion.
export const goalStand = (body, looks, states, over) => ({ pieces: states.map(({ id, title, kind, state, waits, task }) => ({ id, title, kind, state, waits, ...(state === 'given' && { with: task.given.to }) })), looks: looks.length, criteria: criteriaOf(body).map((text, i) => ({ text, ...(looks.at(-1)?.answers.find((a) => a.criterion === i + 1) ?? {}) })), course: looks.at(-1)?.course, over });

// --- the look at the goal ---------------------------------------------------------------------------
// What the session is told: each criterion with what was done for it, so that it does not propose the same way again.
export const goalText = (criteria, states) => criteria.map((c, i) => { const mine = states.filter((p) => p.serves.includes(i + 1)); return `${i + 1}. ${c}\n${mine.map((p) => `   - ${p.id}, "${p.title}": ${p.state}${p.why ? `. ${p.why}` : ''}`).join('\n') || '   - no piece served it'}`; }).join('\n');
// Its word on each criterion, then on the course of the whole. "Reached" names where that is seen, and `exists` says whether it is
// there: a file, or the name of a piece that was made outside the repository.
// → { answers: [{ criterion, reached, where | missing, left }], course } or { problem }. `left`: the lost piece that explains it.
// `first`: no look came before this one, so nothing can have been tried twice.
export const COURSES = { forward: 'it comes closer', 'maybe loop': 'the next pieces would look like those before', loop: 'it goes round', drift: 'it moves away from what was asked' };
const courseIn = (v, first, words) => {
  const state = words(v?.state).toLowerCase(); const why = words(v?.why).slice(0, 600);
  if (!Object.hasOwn(COURSES, state)) return { problem: `"course" says where this goes: {"state": ${Object.keys(COURSES).map((c) => `"${c}"`).join(' | ')}, "why": "…"}` };
  if (state === 'forward') return { course: { state, ...(why ? { why } : {}) } };
  if (first && state !== 'drift') return { problem: '"course": this is the first look, so nothing was tried twice yet' };
  return why.length < 10 ? { problem: `"course": say why it is "${state}", with the pieces or the looks that show it, in 10 to 600 characters` } : { course: { state, why } };
};
export const readGoal = (text, { criteria, lost = [], exists = () => true, first = true }) => {
  let v; try { v = JSON.parse(text ?? 'null'); } catch (e) { return { problem: `\`.peer-task/goal.json\` is not JSON: ${e.message}` }; }
  const list = Array.isArray(v?.criteria) ? v.criteria : null; if (!list) return { problem: 'Write `.peer-task/goal.json`: {"criteria":[{"criterion":1,"reached":true,"where":["path"]}],"course":{"state":"forward"}}' };
  const bad = []; const words = (x) => (typeof x === 'string' ? x.trim() : '');
  const answers = criteria.map((_, i) => {
    const n = i + 1; const mine = list.filter((a) => Number(a?.criterion) === n); const [a] = mine;
    if (mine.length !== 1) { bad.push(`criterion ${n}: ${mine.length === 0 ? 'no answer' : 'more than one answer'}`); return null; }
    if (a.reached === true) {
      const where = (Array.isArray(a.where) ? a.where : [a.where]).map(words).filter(Boolean).slice(0, 8); const gone = where.filter((w) => !exists(w.replace(/:\d.*$/, '')));
      if (where.length === 0) bad.push(`criterion ${n}: "where" names the files that show it, a test if there is one`); if (gone.length > 0) bad.push(`criterion ${n}: there is no ${gone.join(', ')} there`);
      return { criterion: n, reached: true, where };
    }
    const missing = words(a.missing).slice(0, 600); if (a.reached !== false || missing.length < 10) { bad.push(`criterion ${n}: "reached" is true, with "where", or false, with "missing" in 10 to 600 characters`); return null; }
    if (a.left !== undefined && !lost.includes(a.left)) { bad.push(`criterion ${n}: "left" names a piece that the person refused or gave up: ${lost.join(', ') || 'there is none'}`); return null; }
    return { criterion: n, reached: false, missing, ...(a.left === undefined ? {} : { left: a.left }) };
  });
  const { course, problem } = courseIn(v.course, first, words); if (problem) bad.push(problem);
  return bad.length > 0 ? { problem: `\`.peer-task/goal.json\` is refused:\n${bad.map((b) => `- ${b}`).join('\n')}` } : { answers, course };
};
// What other pieces must still bring: not what a person refused.
export const stillDue = (answers) => answers.filter((a) => !a.reached && a.left === undefined).map((a) => a.criterion);
export const answersText = (criteria, answers) => answers.map((a) => `- ${a.reached ? '[x]' : '[ ]'} ${criteria[a.criterion - 1]}${a.reached ? '' : `\n  missing: ${a.missing}${a.left ? ` (you left ${a.left} out)` : ''}`}`).join('\n');

// --- the course -------------------------------------------------------------------------------------
// The same question, answered by a program from the looks since a person last spoke, this one included. A goal has a counted
// number of criteria, so one that reaches something new from time to time ends by itself: only standing still, coming and going,
// or losing ground stops it. → { state, why }, or null while it moves.
const reachedIn = (look) => new Set(look.answers.filter((a) => a.reached).map((a) => a.criterion));
export const roundIn = (looks) => {
  const sets = looks.map(reachedIn); const last = looks.at(-1); if (!last || last.answers.every((a) => a.reached)) return null;
  const known = new Set(); const fresh = sets.map((s) => { const more = [...s].filter((c) => !known.has(c)); more.forEach((c) => known.add(c)); return more.length > 0; });
  const still = fresh.length - 1 - fresh.lastIndexOf(true); const lacks = (look) => look.answers.filter((a) => !a.reached); const before = looks.slice(-BOUNDS.still, -1);
  // What is missing is no longer the same: a hard subject is refined for a while before one more criterion holds.
  const moved = before.some((look) => lacks(last).some((a) => !lacks(look).some((b) => b.criterion === a.criterion && twins(a.missing, b.missing))));
  if (still >= (moved ? BOUNDS.refines : BOUNDS.still)) return { state: 'loop', why: `${still} looks in a row have reached nothing new${moved ? '' : ', and miss the same things'}` };
  const swings = last.answers.map((a) => a.criterion).filter((c) => sets.filter((s, i) => i > 0 && !s.has(c) && sets[i - 1].has(c)).length >= 2);
  if (swings.length > 0) return { state: 'loop', why: `${swings.length > 1 ? 'criteria' : 'criterion'} ${swings.join(', ')} ${swings.length > 1 ? 'were' : 'was'} reached and lost twice: what one piece brings, another takes away` };
  const [a, b, c] = sets.slice(-3).map((s) => s.size); return sets.length >= 3 && a > b && b > c ? { state: 'drift', why: `each of the last two looks reaches less than the one before: ${a}, ${b}, then ${c} criteria` } : null;
};
// What the next look is shown of those before it, with what a program sees coming. A model that is told nothing of the past
// cannot see that it repeats it.
export const historyText = (looks, criteria) => {
  if (looks.length === 0) return ''; const previous = looks.at(-2)?.answers ?? []; const again = looks.at(-1).answers.filter((a) => !a.reached && previous.some((b) => b.criterion === a.criterion && !b.reached && twins(a.missing, b.missing))).map((a) => a.criterion);
  return ['## The looks before this one', ...looks.map((l, i) => `Look ${i + 1}: ${reachedIn(l).size} of ${criteria.length} criteria reached.${l.answers.filter((a) => !a.reached).map((a) => `\n- missing for ${a.criterion}: ${a.missing}`).join('')}${l.pieces.length > 0 ? `\n- pieces opened then: ${l.pieces.map((p) => `"${p.title}"`).join(', ')}` : ''}`),
    ...(again.length > 0 ? [`A program sees that ${again.length > 1 ? 'criteria' : 'criterion'} ${again.join(', ')} ${again.length > 1 ? 'were' : 'was'} missing twice in nearly the same words, although pieces were made in between.`] : [])].join('\n\n');
};
