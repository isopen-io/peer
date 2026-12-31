// THE REQUESTS made to Peer without an issue: one folder each, r1, r2…, beside those of the issues.
//
// The command line, the API and the loop are separate programs that may write together. So a conversation is a file
// that only grows, one event per line, and where it stands is always read again (`conversationOf`).

import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { HOME, machine, policyFor, stop } from './config.mjs';
import { change, hold, mayChange, mayHold, withoutAbout } from './change.mjs';
import { given, giving, isPicture, picturesIn } from './given.mjs';
import { EFFORTS } from './orders.mjs';
import { conversationOf, formatOf, isMedia, isRequest, KIND_WORDS, nameOf } from './rules.mjs';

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
export const unanswered = (project) => requests(project).filter((r) => r.status === 'thinking' && r.last >= 0);

const noPicture = (kind, files, list) => { if (kind === 'music' && (files.length > 0 || list.some(isPicture))) stop('a picture says nothing to a music model: describe what it makes you hear'); };
// `apart`: whoever asks may not stop or change the work of others, so it is not looked for, and they are not told of it.
// `by`: who asks and through which instance, for a request opened from the console. In a terminal, nobody is named.
// `given`: the names of what is given with it, such as f3 or d1 (given.mjs). `effort`: how far its specialist goes (orders.mjs).
export const openRequest = (project, text, part, { files = [], given: ids, issue, kind, by, about, apart, effort } = {}) => {
  // A list of one word would pass for that word as a key, and be written as a list.
  if (kind !== undefined && (typeof kind !== 'string' || !Object.hasOwn(KIND_WORDS, kind))) stop(`kind: ${Object.keys(KIND_WORDS).join(' or ')}, or nothing for software`);
  if (effort !== undefined && !EFFORTS.includes(effort)) stop(`effort: ${EFFORTS.join(', ')}`);
  if (effort !== undefined && kind !== undefined) stop('a film or a piece of music has no specialist: only software takes an effort');
  stateOf(project); const list = giving(project, ids); noPicture(kind, files, list);
  if (about !== undefined) { if (kind !== undefined) stop('a film or a piece of music is not a change to a task'); mayChange(stateOf(project), about); }
  const words = worded(text); const pictures = readPictures(files); const state = stateOf(project);
  const { parts } = policyFor(project);
  if (part !== undefined && !parts.some((p) => p.part === part)) stop(`part: ${parts.map((p) => p.part).join(' or ') || `${project} has none`}`);
  mkdirSync(state, { recursive: true });
  // Creating the folder takes the name: two programs cannot both succeed.
  const last = Math.max(0, ...readdirSync(state).filter(isRequest).map((n) => Number(n.slice(1))));
  for (let n = last + 1; ; n += 1) {
    try { mkdirSync(join(state, `r${n}`)); } catch (e) { if (e.code === 'EEXIST') continue; throw e; }
    note(project, `r${n}`, { type: 'opened', key: randomBytes(3).toString('hex'), ...(part === undefined ? {} : { part }), ...(issue === undefined ? {} : { issue }), ...(about === undefined ? {} : { about }), ...(apart ? { apart: true } : {}), ...(effort === undefined ? {} : { effort }), ...(kind === undefined ? {} : { kind }), ...(by ? { by, ...(by.hub ? { link: true } : {}) } : {}) });
    note(project, `r${n}`, { type: 'said', text: words, pictures: keepPictures(project, `r${n}`, pictures), ...(list.length > 0 ? { given: list } : {}) });
    wake();
    return requestOf(project, `r${n}`);
  }
};
const started = (project, id) => existsSync(join(stateOf(project), id, 'task.json'));
export const answer = (project, id, text, { files = [], given: ids, person, apart } = {}) => {
  const pictures = readPictures(files);
  const { status, kind } = requestOf(project, id); const words = worded(text); const list = giving(project, ids);
  noPicture(kind, files, list);
  if (['accepted', 'cancelled'].includes(status)) stop(`${id} is ${status}: make another request`);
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
export const accept = (project, id, revision) => {
  const before = requestOf(project, id); const about = before.proposal?.about;
  if (about && before.status === 'cancelled' && before.over && before.proposal.revision === revision) return before;
  if (about && ['proposed', 'accepted'].includes(before.status)) (about.do === 'stop' ? mayHold : mayChange)(stateOf(project), about.number);
  if (about && before.status === 'accepted' && before.proposal.revision === revision) return applied(project, id);
  if (before.status === 'accepted' && before.proposal.revision === revision) return before;
  if (before.issue !== undefined) stop(`${id} makes issue #${before.issue} clear: accept it with "peer go ${id}"`);
  if (before.status !== 'proposed') stop(`${id} has no proposal to accept yet: it is ${before.status}`);
  if (before.proposal.revision !== revision) stop(`${id} has changed: read proposal ${before.proposal.revision} first`);
  note(project, id, { type: 'accepted', revision });
  wake();
  const after = requestOf(project, id);
  if (after.status === 'accepted' && about) return applied(project, id);
  return after.status === 'accepted' ? after : stop(`${id} has just changed: read it again`);
};
export const cancel = (project, id) => {
  // A production publishes nothing: it can be given up at any time, and its folder stays.
  const { kind, deliver } = requestOf(project, id);
  if ((!kind || deliver) && started(project, id) && (!kind || JSON.parse(readFileSync(join(stateOf(project), id, 'task.json'), 'utf8')).branch)) stop(`${id} has started: close its pull request instead`);
  note(project, id, { type: 'cancelled' });
  return requestOf(project, id);
};

// A conversation about an existing issue ends with that issue, which is then done like any other.
export const settled = (project, id) => note(project, id, { type: 'cancelled', text: 'its issue now says it' });
// What the pipeline works from: the accepted text, with the shape of an issue.
// `key` tells apart the r1 of two machines that work on the same repository.
export const requestIssue = (project, id) => {
  const { status, proposal, part, key, pictures, given: list, kind, deliver } = requestOf(project, id);
  if (kind && !deliver) stop(`${id} is a ${KIND_WORDS[kind]}: peer produce ${id}`);
  if (status !== 'accepted') stop(`${id} is not accepted, it is ${status}: peer talk ${id}`);
  if (proposal.about) stop(`${id} is about ${nameOf(proposal.about.number)}, not a task of its own: peer go ${id}`);
  return { number: id, title: proposal.title, body: proposal.body, state: 'OPEN', authorAssociation: 'OWNER', milestone: {}, labels: [], part, key, pictures: kind ? [] : pictures, given: kind ? [] : list, ...(kind ? { kind } : {}) };
};
