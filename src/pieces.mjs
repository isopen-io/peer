// THE PIECES of a large request (docs/efforts/sama.md): a goal that a person accepts once, cut into works small enough to be judged. Pure
// functions, no input or output. A session writes the pieces; what follows is a program: it joins those that say the same thing,
// sorts and orders them by what they need, and refuses a circle, a criterion that nobody serves, or what is already under way.
//
// Nothing here goes on for ever: so many pieces, so many looks at the goal, and each look may only open what the goal still misses.

import { issueGraph } from './graph.mjs';
import { simple, withoutOrders } from './orders.mjs';
import { readProposal } from './rules.mjs';
import { sizeOf, withoutLoops } from './shape.mjs';

// `first`: pieces at the start; `more`: those that one look may add; `looks`: how often the goal is compared with the product
// before a person decides; `boxes`: criteria of one piece; `criteria`: those of the goal.
export const BOUNDS = { first: 12, more: 6, looks: 3, boxes: 7, criteria: 40 };
// In the order they are taken when nothing else decides: what others stand on, what is broken, then what is new.
export const KINDS = { base: 'what others stand on', fix: 'what is broken', feature: 'what is new', test: 'a proof that is missing', document: 'what people read', tidy: 'what only makes it cleaner' };
const RANK = Object.keys(KINDS);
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
    into.set(p.n, twin.n); Object.assign(twin, { needs: [...twin.needs, ...p.needs], serves: once([...twin.serves, ...p.serves]), body: rest === '' ? twin.body : `${twin.body}\n\n## Also asked as "${p.title}"\n\n${lower(rest, 1)}`, also: [...(twin.also ?? []), p.title] });
  }
  return kept.map((k) => ({ ...k, needs: once(k.needs.map((n) => into.get(n) ?? n)).filter((n) => n !== k.n) }));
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
const FIELDS = { kind: FIELD('kind'), needs: FIELD('depends on'), serves: FIELD('serves') };
// Read under the title alone, above its first section: further down, "kind:" may be a word of the product.
const split = (text) => { const at = text.search(/^##\s/m); return at < 0 ? [text, ''] : [text.slice(0, at), text.slice(at)]; };
const said = (head, name) => [...head.matchAll(FIELDS[name])].map((m) => m[1].trim());
const numbers = (texts) => once(texts.flatMap((t) => t.match(/\d+/g) ?? []).map(Number));
// `files`: [{ n, text }]. `count`: how many criteria the goal has; `due`: those that must be served, all of them at the start.
// `taken`: [{ name, title }], what is known already. → { pieces, joined }, in the order they are taken, or { problem }.
export const readPieces = (files, { rules, count, due = Array.from({ length: count }, (_, i) => i + 1), most = BOUNDS.first, taken = [] }) => {
  const bad = []; const known = new Set(files.map((f) => f.n));
  if (files.length > most) bad.push(`${files.length} pieces: ${most} at most. Join those that one change would carry`);
  const read = files.map(({ n, text }) => {
    const at = pieceFile(n); const no = (why) => { bad.push(`${at}: ${why}`); };
    const [head, rest] = split(text); const kind = said(head, 'kind')[0]?.toLowerCase().match(/[a-z]+/)?.[0] ?? 'feature'; const needs = numbers(said(head, 'needs')); const serves = numbers(said(head, 'serves'));
    const { title, body, problem } = readProposal(Object.values(FIELDS).reduce((t, r) => t.replace(r, ''), head) + rest, rules, at);
    if (problem) { bad.push(problem.replace(/\n- /g, ' ')); return null; }
    if (!RANK.includes(kind)) no(`"Kind:" is one of ${RANK.join(', ')}`);
    if (needs.includes(n)) no('it depends on itself');
    needs.filter((d) => d !== n && !known.has(d)).forEach((d) => no(`it depends on ${d}, and there is no ${pieceFile(d)}`));
    if (serves.length === 0) no('under its title, "Serves:" names the criteria of the goal that it brings closer, such as "Serves: 1, 3"');
    serves.filter((s) => !due.includes(s)).forEach((s) => no(s >= 1 && s <= count ? `criterion ${s} is already reached` : `the goal has no criterion ${s}`));
    const size = sizeOf(body); if (size === 0) no('its criteria are boxes, "- [ ] …"'); if (size > BOUNDS.boxes) no(`${size} criteria: ${BOUNDS.boxes} at most, cut it`);
    // Only a person sets limits and gives orders: a line that a model wrote does neither.
    return { n, title, kind, needs, serves, body: withoutOrders(withoutLoops(body)) };
  }).filter(Boolean);
  read.forEach((p) => { const same = taken.find((t) => twins(t.title, p.title)); if (same) bad.push(`${pieceFile(p.n)}: this is ${same.name}, "${same.title}", ${same.why ?? 'already known'}. Leave it out, or say in its title what it adds`); });
  if (bad.length > 0) return { problem: refusal(bad) };
  const pieces = joined(read); const { circles } = graphed(pieces);
  if (circles.length > 0) bad.push(`${circles.map(pieceFile).join(', ')} wait for each other, so none could start: take out of them what the others need, as a piece of its own`);
  due.filter((c) => !pieces.some((p) => p.serves.includes(c))).forEach((c) => bad.push(`no piece serves criterion ${c}`));
  return bad.length > 0 ? { problem: refusal(bad) } : { pieces: inOrder(pieces), joined: pieces.flatMap((p) => (p.also ?? []).map((t) => [p.title, t])) };
};
const refusal = (bad) => `The pieces are refused:\n${bad.map((b) => `- ${b}`).join('\n')}`;

// --- what a person reads ----------------------------------------------------------------------------
// The titles of a text go down, so that it can stand inside another one. What is code stays as it is.
const lower = (text, by) => { let code = false; return text.split('\n').map((l) => { if (/^\s*```/.test(l)) code = !code; return code ? l : l.replace(/^(#{1,6})(?=\s)/, (h) => '#'.repeat(Math.min(6, h.length + by))); }).join('\n'); };
const after = ({ needs }) => (needs.length > 0 ? `after ${needs.join(', ')}` : 'waits for nobody');
export const planText = (body, pieces) => [
  body, `## The ${pieces.length} pieces, in the order Peer takes them`,
  `Each one becomes a request of its own, with its own proofs and its own pull request, and starts once those it needs are merged. When all are merged, a fresh session compares the product with the ${criteriaOf(body).length} criteria above. What is missing becomes other pieces, ${BOUNDS.more} at most each time, for these criteria only. After ${BOUNDS.looks} looks Peer stops, and says what is reached and what is not. Accepting this text accepts all of it.`,
  ...pieces.map((p) => `### ${p.n}. ${p.title}\n\n${p.kind}, ${after(p)}, for ${p.serves.length > 1 ? 'criteria' : 'criterion'} ${p.serves.join(', ')}\n\n${lower(p.body, 2)}`),
].join('\n\n');
// The text that one piece is made for. It names the others, so that nobody does their work, nor waits for what they bring.
export const pieceText = (piece, { goal, title, others }) => [
  [`> This is one piece of ${goal}, "${title}". It does what follows and nothing else.`, ...others.map((o) => `> ${o.before ? 'Merged before it' : 'Made apart, not here'}: ${o.name}, "${o.title}".`)].join('\n'), piece.body,
].join('\n\n');

// --- where they stand -------------------------------------------------------------------------------
const LOST = ['refused', 'given up', 'blocked'];
const stateOf = ({ status, task }) => (status === 'cancelled' ? 'given up' : task?.stage === 'closed' ? (task.refused ? 'refused' : 'delivered') : task?.stopped ? 'stopped' : task?.stage === 'open' ? 'open' : task?.branch ? 'at work' : 'waits');
// `pieces`: [{ id, needs, status, task }], each after those it needs. One that needs what a person refused will never start.
export const statesOf = (pieces) => pieces.reduce((all, p) => { const own = stateOf(p); const of = (id) => all.find((x) => x.id === id)?.state ?? 'given up'; return [...all, { ...p, state: own === 'waits' && p.needs.some((id) => LOST.includes(of(id))) ? 'blocked' : own, waits: own === 'waits' ? p.needs.filter((id) => of(id) !== 'delivered') : [] }]; }, []);
export const mayStart = (p) => p.state === 'waits' && p.waits.length === 0;
export const isLost = (p) => LOST.includes(p.state);
// Nothing more will come of any of them: it is time to look at the goal.
export const allSettled = (states) => states.length > 0 && states.every((p) => p.state === 'delivered' || isLost(p));
export const standWords = (states) => [`${states.filter((p) => p.state === 'delivered').length} of ${states.length} pieces merged`, ...['at work', 'open', 'stopped', ...LOST].flatMap((s) => { const ids = states.filter((p) => p.state === s).map((p) => p.id); return ids.length > 0 ? [`${s}: ${ids.join(', ')}`] : []; })].join(' · ');

// What whoever shows a goal is given: its pieces in order, and what the last look found of each criterion.
export const goalStand = (body, looks, states, over) => ({ pieces: states.map(({ id, title, kind, state, waits }) => ({ id, title, kind, state, waits })), looks: looks.length, criteria: criteriaOf(body).map((text, i) => ({ text, ...(looks.at(-1)?.answers.find((a) => a.criterion === i + 1) ?? {}) })), over });

// --- the look at the goal ---------------------------------------------------------------------------
// What the session is told: each criterion with what was done for it, so that it does not propose the same way again.
export const goalText = (criteria, states) => criteria.map((c, i) => { const mine = states.filter((p) => p.serves.includes(i + 1)); return `${i + 1}. ${c}\n${mine.map((p) => `   - ${p.id}, "${p.title}": ${p.state}`).join('\n') || '   - no piece served it'}`; }).join('\n');
// Its word on each criterion. "Reached" names where in the product, and `exists` says whether that is there.
// → { answers: [{ criterion, reached, where | missing, left }] } or { problem }. `left`: the lost piece that explains it.
export const readGoal = (text, { criteria, lost = [], exists = () => true }) => {
  let v; try { v = JSON.parse(text ?? 'null'); } catch (e) { return { problem: `\`.peer-task/goal.json\` is not JSON: ${e.message}` }; }
  const list = Array.isArray(v?.criteria) ? v.criteria : null; if (!list) return { problem: 'Write `.peer-task/goal.json`: {"criteria":[{"criterion":1,"reached":true,"where":["path"]}]}' };
  const bad = []; const words = (x) => (typeof x === 'string' ? x.trim() : '');
  const answers = criteria.map((_, i) => {
    const n = i + 1; const mine = list.filter((a) => Number(a?.criterion) === n); const [a] = mine;
    if (mine.length !== 1) { bad.push(`criterion ${n}: ${mine.length === 0 ? 'no answer' : 'more than one answer'}`); return null; }
    if (a.reached === true) {
      const where = (Array.isArray(a.where) ? a.where : [a.where]).map(words).filter(Boolean).slice(0, 8); const gone = where.filter((w) => !exists(w.replace(/:\d.*$/, '')));
      if (where.length === 0) bad.push(`criterion ${n}: "where" names the files that show it, a test if there is one`); if (gone.length > 0) bad.push(`criterion ${n}: there is no ${gone.join(', ')} in the product`);
      return { criterion: n, reached: true, where };
    }
    const missing = words(a.missing).slice(0, 600); if (a.reached !== false || missing.length < 10) { bad.push(`criterion ${n}: "reached" is true, with "where", or false, with "missing" in 10 to 600 characters`); return null; }
    if (a.left !== undefined && !lost.includes(a.left)) { bad.push(`criterion ${n}: "left" names a piece that the person refused or gave up: ${lost.join(', ') || 'there is none'}`); return null; }
    return { criterion: n, reached: false, missing, ...(a.left === undefined ? {} : { left: a.left }) };
  });
  return bad.length > 0 ? { problem: `\`.peer-task/goal.json\` is refused:\n${bad.map((b) => `- ${b}`).join('\n')}` } : { answers };
};
// What other pieces must still bring: not what a person refused.
export const stillDue = (answers) => answers.filter((a) => !a.reached && a.left === undefined).map((a) => a.criterion);
export const answersText = (criteria, answers) => answers.map((a) => `- ${a.reached ? '[x]' : '[ ]'} ${criteria[a.criterion - 1]}${a.reached ? '' : `\n  missing: ${a.missing}${a.left ? ` (you left ${a.left} out)` : ''}`}`).join('\n');
