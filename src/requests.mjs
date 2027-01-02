// THE REQUESTS made to Peer without an issue: one folder each, r1, r2…, beside those of the issues.
//
// The command line, the API and the loop are separate programs that may write together. So a conversation is a file
// that only grows, one event per line, and where it stands is always read again (`conversationOf`).

import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { HOME, machine, policyFor, stop } from './config.mjs';
import { change, hold, mayChange, mayHold, noteLeft, withoutAbout } from './change.mjs';
import { given, giving, isPicture, picturesIn } from './given.mjs';
import { EFFORTS, linesIn, orderLines, ordersFrom, WHOLE } from './orders.mjs';
import { goalStand, hasFailed, inStudio, isLost, mayStart, pieceText, statesOf } from './pieces.mjs';
import { conversationOf, formatOf, isMedia, isRequest, KIND_WORDS, nameOf } from './rules.mjs';
import { ELSE, forFilm, notSupported } from './senses.mjs';
import { loopsLine, loopsOf } from './shape.mjs';

const stateOf = (project) => join(HOME, 'projects', Object.hasOwn(machine().projects, project) ? project : stop(`unknown project "${project}"`), 'state');
const file = (project, id) => join(stateOf(project), id, 'talk.jsonl');
const MOST = 20_000;
export const worded = (text) => {
  if (typeof text !== 'string' || text.trim() === '') stop('the message is empty');
  return text.length > MOST ? stop(`the message is longer than ${MOST} characters`) : text.trim();
};

// Pictures are copied beside the conversation: the file you showed may move or change.
const PICTURES = 8; const PICTURE_MAX = 20 * 1024 * 1024;
const readPictures = (files) => {
  if (files.length > PICTURES) stop(`${PICTURES} pictures at most`);
  return files.map((f) => {
    if (!existsSync(f) || !statSync(f).isFile() || statSync(f).size > PICTURE_MAX) stop(`no picture of at most 20 MB at ${f}`);
    const bytes = readFileSync(f);
    return isMedia('image', bytes) ? bytes : stop(`${f} is not a PNG, JPEG or WebP picture`);
  });
};
const keepPictures = (project, id, pictures) => pictures.map((bytes) => { const name = `shown-${randomBytes(4).toString('hex')}.${formatOf(bytes)}`; writeFileSync(join(stateOf(project), id, name), bytes, { flag: 'wx' }); return name; });
// The line break in front keeps this event readable when the one before it was cut.
export const note = (project, id, event) => appendFileSync(file(project, id), `\n${JSON.stringify({ ...event, at: new Date().toISOString() })}\n`);
// The loop sleeps when it has nothing to do: this wakes it.
export const wake = () => writeFileSync(join(HOME, 'inbox'), '');

export const eventsOf = (project, id) => {
  if (!isRequest(id) || !existsSync(file(project, id))) stop(`${project} has no request "${id}"`);
  // A line cut by a power failure is lost; it does not take the conversation with it.
  return readFileSync(file(project, id), 'utf8').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
};
export const requestOf = (project, id) => {
  const events = eventsOf(project, id); const pictures = events.flatMap((e) => [...(Array.isArray(e.pictures) ? e.pictures : []).map((n) => join(stateOf(project), id, basename(String(n)))), ...picturesIn(project, given([e]))]);
  return { number: id, project, events, given: given(events), pictures: [...new Set(pictures)].filter((f) => existsSync(f)), ...conversationOf(events) };
};
export const requests = (project) => {
  const state = stateOf(project);
  return (existsSync(state) ? readdirSync(state) : []).filter((n) => isRequest(n) && existsSync(file(project, n)))
    .sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))).map((n) => requestOf(project, n));
};
// A piece that the studio makes is planned when its turn comes: what it needs is there by then.
export const unanswered = (project) => { const all = requests(project); return all.filter((r) => r.status === 'thinking' && r.last >= 0 && isDue(project, r, all)); };

const noPicture = (kind, files, list) => { if (kind === 'music' && (files.length > 0 || list.some(isPicture))) stop('a picture says nothing to a music model: describe what it makes you hear'); };
// Said to whoever sends it, before anything is written: no session here would read it.
const readHere = (project, part, kind, files, list) => { const all = policyFor(project, part); const sent = [...files.map((f) => ({ name: basename(f), sense: 'picture' })), ...list]; const no = notSupported(kind === 'film' ? forFilm(sent, all) : sent, all); if (no) stop(`${no}\n${ELSE}`); };
// Creating the folder takes the name: two programs cannot both succeed.
const newName = (state) => {
  mkdirSync(state, { recursive: true });
  const last = Math.max(0, ...readdirSync(state).filter(isRequest).map((n) => Number(n.slice(1))));
  for (let n = last + 1; ; n += 1) try { mkdirSync(join(state, `r${n}`)); return `r${n}`; } catch (e) { if (e.code !== 'EEXIST') throw e; }
};
// `apart`: whoever asks may not stop or change the work of others, so it is not looked for, and they are not told of it.
// `by`: who asks and through which instance, for a request opened from the console. In a terminal, nobody is named.
// `given`: the names of what is given with it, such as f3 or d1 (given.mjs). `effort`: how far Peer goes for it (orders.mjs).
// `lead`: Peer proposes it by itself, and no person has asked for it.
export const openRequest = (project, text, part, { files = [], given: ids, issue, kind: made, by, about, apart, effort, lead } = {}) => {
  // A list of one word would pass for that word as a key, and be written as a list.
  if (made !== undefined && (typeof made !== 'string' || !Object.hasOwn(KIND_WORDS, made))) stop(`kind: ${Object.keys(KIND_WORDS).join(' or ')}, or nothing for anything else`);
  if (effort !== undefined && !EFFORTS.includes(effort)) stop(`effort: ${EFFORTS.join(', ')}`);
  stateOf(project); const list = giving(project, ids); noPicture(made, files, list);
  // With the effort "sama", a film is a goal like any other: one of its pieces is the film, and the studio makes that one.
  const wants = made !== undefined && (effort ?? policyFor(project, part).effort) === WHOLE ? made : undefined; const kind = wants ? undefined : made;
  if (about !== undefined) { if (made !== undefined) stop('a film or a piece of music is not a change to a task'); mayChange(stateOf(project), about); }
  const words = worded(text); const pictures = readPictures(files); const state = stateOf(project);
  const { parts } = policyFor(project);
  if (part !== undefined && !parts.some((p) => p.part === part)) stop(`part: ${parts.map((p) => p.part).join(' or ') || `${project} has none`}`);
  readHere(project, part, kind, files, list);
  const id = newName(state);
  note(project, id, { type: 'opened', key: randomBytes(3).toString('hex'), ...(part === undefined ? {} : { part }), ...(issue === undefined ? {} : { issue }), ...(about === undefined ? {} : { about }), ...(apart ? { apart: true } : {}), ...(effort === undefined ? {} : { effort }), ...(kind === undefined ? {} : { kind }), ...(wants ? { wants } : {}), ...(lead ? { lead: true } : {}), ...(by ? { by, ...(by.hub ? { link: true } : {}) } : {}) });
  note(project, id, { type: 'said', text: words, pictures: keepPictures(project, id, pictures), ...(list.length > 0 ? { given: list } : {}) });
  wake();
  return requestOf(project, id);
};
// One that was offered to a neighbour has a task too, and nothing of it is here yet.
const begun = (task) => Boolean(task && (task.branch || task.stopped || !task.given));
const started = (project, id) => existsSync(join(stateOf(project), id, 'task.json'));
export const answer = (project, id, text, { files = [], given: ids, person, apart } = {}) => {
  const pictures = readPictures(files);
  const { status, kind, part: opened } = requestOf(project, id); const words = worded(text); const list = giving(project, ids);
  noPicture(kind, files, list);
  if (['accepted', 'cancelled'].includes(status)) stop(`${id} is ${status}: make another request`);
  readHere(project, opened, kind, files, list);
  note(project, id, { type: 'said', text: words, pictures: keepPictures(project, id, pictures), ...(list.length > 0 ? { given: list } : {}), ...(person ? { person } : {}), ...(apart ? { apart: true } : {}) });
  wake();
  return requestOf(project, id);
};
// You accept the text you have read. If it changed meanwhile, nothing is accepted.
// A proposal about a task under way is over once that task has its note: nothing else is developed for it.
const applied = (project, id) => {
  const { about, title, body } = requestOf(project, id).proposal; const state = stateOf(project); const name = nameOf(about.number);
  if (about.do === 'stop') hold(state, about.number, withoutAbout(body)); else change(state, about.number, { title, body: withoutAbout(body), hash: about.hash, from: id });
  note(project, id, { type: 'cancelled', text: about.do === 'stop' ? `${name} stops` : `${name} takes this text` });
  wake();
  return requestOf(project, id);
};
// `alone`: nobody pressed anything, its effort says that Peer starts by itself.
export const accept = (project, id, revision, { alone = false } = {}) => {
  const before = requestOf(project, id); const about = before.proposal?.about;
  if (about && before.status === 'cancelled' && before.over && before.proposal.revision === revision) return before;
  if (about && ['proposed', 'accepted'].includes(before.status)) (about.do === 'stop' ? mayHold : mayChange)(stateOf(project), about.number);
  if (about && before.status === 'accepted' && before.proposal.revision === revision) return applied(project, id);
  if (before.status === 'accepted' && before.proposal.revision === revision) return before;
  if (before.issue !== undefined) stop(`${id} makes issue #${before.issue} clear: accept it with "peer go ${id}"`);
  if (before.status !== 'proposed') stop(`${id} has no proposal to accept yet: it is ${before.status}`);
  if (before.proposal.revision !== revision) stop(`${id} has changed: read proposal ${before.proposal.revision} first`);
  note(project, id, { type: 'accepted', revision, ...(alone ? { alone } : {}) });
  wake();
  const after = requestOf(project, id);
  if (after.status === 'accepted' && about) return applied(project, id);
  return after.status === 'accepted' ? after : stop(`${id} has just changed: read it again`);
};
export const cancel = (project, id) => {
  // A production publishes nothing: it can be given up at any time, and its folder stays.
  const { kind, deliver, status, proposal } = requestOf(project, id);
  // With a goal go the pieces that nobody has begun. One at work, or whose pull request is open, is stopped or closed by its name.
  if (proposal?.goal && status === 'accepted') {
    note(project, id, { type: 'cancelled' });
    piecesOf(project, id).filter((p) => p.status !== 'cancelled' && !begun(p.task)).forEach((p) => note(project, p.id, { type: 'cancelled' }));
    wake(); return requestOf(project, id);
  }
  if ((!kind || deliver) && started(project, id) && (!kind || JSON.parse(readFileSync(join(stateOf(project), id, 'task.json'), 'utf8')).branch)) stop(`${id} has started: close its pull request instead`);
  note(project, id, { type: 'cancelled' });
  return requestOf(project, id);
};

// Work that another Peer gave, once it is taken (src/team/desk.mjs). Its terms were accepted with the award, so the request is born
// accepted, in one file written in one go. `from`: { work, offer, number, by, zones, build, commit, until, above, depth }. One award
// opens one request, however often it comes: whoever calls holds the lock of the desk.
export const openGiven = (project, { title, body, from }) => {
  const known = requests(project).find((r) => r.from?.work === from.work && r.from.number === from.number); if (known) return known.number;
  const state = stateOf(project); const id = newName(state); const at = new Date().toISOString();
  const all = [{ type: 'opened', key: randomBytes(3).toString('hex'), by: { owner: true, hub: from.by }, link: true, from }, { type: 'said', text: `Work given by ${from.by}: ${title}` }, { type: 'proposed', revision: 1, read: 2, title, body }, { type: 'accepted', revision: 1 }];
  writeFileSync(`${file(project, id)}.new`, `${all.map((e) => JSON.stringify({ ...e, at })).join('\n')}\n`); renameSync(`${file(project, id)}.new`, file(project, id)); wake();
  return id;
};
// A conversation about an existing issue ends with that issue, which is then done like any other.
export const settled = (project, id) => note(project, id, { type: 'cancelled', text: 'its issue now says it' });
// What the pipeline works from: the accepted text, with the shape of an issue.
// `key` tells apart the r1 of two machines that work on the same repository.
export const requestIssue = (project, id) => {
  const { status, proposal, part, key, kind, deliver, of } = requestOf(project, id);
  // What the person showed with the whole is shown with each of its pieces.
  const { pictures, given: list } = requestOf(project, of?.goal ?? id);
  if (kind && !deliver) stop(`${id} is a ${KIND_WORDS[kind]}: peer produce ${id}`);
  if (status !== 'accepted') stop(`${id} is not accepted, it is ${status}: peer talk ${id}`);
  if (proposal.about) stop(`${id} is about ${nameOf(proposal.about.number)}, not a task of its own: peer go ${id}`);
  if (proposal.goal) stop(`${id} is cut into pieces, each one a request that the loop takes in its turn: "peer talk ${id}" shows them`);
  return { number: id, title: proposal.title, body: proposal.body, state: 'OPEN', authorAssociation: 'OWNER', milestone: {}, labels: [], part, key, pictures: kind ? [] : pictures, given: kind ? [] : list, ...(kind ? { kind } : {}) };
};

// --- a request in pieces (src/pieces.mjs, src/goal.mjs) ----------------------------------------------
const taskIn = (project, id) => { try { return JSON.parse(readFileSync(join(stateOf(project), id, 'task.json'), 'utf8')); } catch { return null; } };
// The pieces of a goal, each with where it stands. `all`: the requests of this project, when they were just read.
export const piecesOf = (project, goal, all = requests(project)) => statesOf(all.filter((r) => r.of?.goal === goal).map((r) => ({ id: r.number, title: r.proposal?.title ?? r.of.title ?? '', kind: r.of.kind, look: r.of.look, n: r.of.n, needs: r.of.needs, serves: r.of.serves, ...(r.of.zones && { zones: r.of.zones }), status: r.status, ...(r.why ? { why: r.why } : {}), task: taskIn(project, r.number) })));
// A goal that a person stopped, or that stopped by itself, starts nothing, and what it has under way waits with it.
const isHeld = (project, goal) => Boolean(taskIn(project, goal)?.stopped || noteLeft(stateOf(project), goal, 'hold'));
export const mayGoOn = (project, r, all) => { if (!r.of) return true; const p = piecesOf(project, r.of.goal, all).find((x) => x.id === r.number); return !isHeld(project, r.of.goal) && p.waits.length === 0 && !isLost(p) && !hasFailed(p); };
// A piece whose turn has not come is not started; any other accepted request may be.
export const isDue = (project, r, all) => !r.of || (mayGoOn(project, r, all) && mayStart(piecesOf(project, r.of.goal, all).find((p) => p.id === r.number)));
// Where a request in pieces stands, for whoever shows it: → (request) => {}, { goal } or { piece }. A list reads each goal once.
export const standIn = (project, all) => {
  const seen = new Map(); const states = (goal) => { if (!seen.has(goal)) seen.set(goal, piecesOf(project, goal, all)); return seen.get(goal); };
  return (r) => {
    if (r.of) { const { state, waits } = states(r.of.goal).find((p) => p.id === r.number) ?? { state: 'waits', waits: [] }; return { piece: { of: r.of.goal, state, waits, ...(['waits', 'stopped'].includes(state) && isHeld(project, r.of.goal) ? { held: true } : {}) } }; }
    if (!r.proposal?.goal || !['accepted', 'cancelled'].includes(r.status)) return {};
    const t = taskIn(project, r.number); return { goal: { ...goalStand(r.proposal.goal.body, r.looks ?? [], states(r.number), t?.stage === 'closed'), ...(t?.question && !t.stopped && r.status === 'accepted' ? { asks: t.question } : {}) } };
  };
};
// One request for each piece, in order. The person accepted them with the goal, so each is born accepted. Written in one go, and
// only by the loop: cut in the middle, the next turn opens those that are missing.
export const openPieces = (project, goal) => {
  const { proposal, looks = [], events, part } = requestOf(project, goal); const { by, link, apart } = events.find((e) => e.type === 'opened'); const { limits } = loopsOf(proposal.body); const opened = [];
  const own = [...(Object.keys(limits).length > 0 ? [loopsLine(limits)] : []), ...orderLines(ordersFrom(linesIn(proposal.body)))].join('\n');
  [proposal.goal.pieces, ...looks.map((l) => l.pieces ?? [])].forEach((pieces, look) => {
    const had = new Map(piecesOf(project, goal).filter((p) => p.look === look).map((p) => [p.n, p.id]));
    pieces.forEach((p) => {
      if (had.has(p.n)) return;
      const others = pieces.filter((o) => o.n !== p.n).map((o) => ({ name: had.get(o.n) ?? `piece ${o.n}`, title: o.title, before: p.needs.includes(o.n) }));
      const id = newName(stateOf(project)); const at = new Date().toISOString(); had.set(p.n, id); opened.push(id);
      const text = pieceText(p, { goal, title: proposal.title, others }); const studio = inStudio(p.kind);
      const all = [
        { type: 'opened', key: randomBytes(3).toString('hex'), ...(part === undefined ? {} : { part }), ...(by ? { by, ...(link ? { link } : {}) } : {}), ...(apart ? { apart } : {}), ...(studio ? { kind: p.kind, effort: WHOLE } : {}), of: { goal, look, n: p.n, title: p.title, kind: p.kind, needs: p.needs.map((n) => had.get(n)), serves: p.serves, ...(p.zones && { zones: p.zones }) } },
        // The studio has a plan of its own, written from this brief when the turn of this piece comes.
        ...(studio ? [{ type: 'said', text: `${p.title}\n\n${text}`.slice(0, MOST) }] : [{ type: 'said', text: `One piece of ${goal}: ${p.title}` },
          { type: 'proposed', revision: 1, read: 2, title: p.title, body: [text, own].filter(Boolean).join('\n\n') }, { type: 'accepted', revision: 1 }]),
      ];
      writeFileSync(`${file(project, id)}.new`, `${all.map((e) => JSON.stringify({ ...e, at })).join('\n')}\n`); renameSync(`${file(project, id)}.new`, file(project, id));
    });
  });
  if (opened.length > 0) wake();
  return opened;
};
