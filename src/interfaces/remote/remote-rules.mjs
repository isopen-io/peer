// WHO MAY COMMAND PEER FROM A PHONE, AND WITH WHICH WORDS. Pure functions, no input or output.
//
// A sender's number can be forged, a message can be read, sent again or sent by the thousand. So a number opens nothing
// by itself: it is known to peer.yaml, paired at this machine, and every command that changes something ends with a
// code of the person's authenticator app, taken once. The words are a fixed grammar: none ever reaches a shell.

import { exact, nameOf } from '../../rules.mjs';
import { spent } from '../../status.mjs';
import { verify } from '../totp.mjs';
import { secretIn } from '../../trust.mjs';

const MINUTE = 60_000; const HOUR = 60 * MINUTE; const DAY = 24 * HOUR;
export const FRESH = 10 * MINUTE; const AHEAD = 2 * MINUTE;
export const PER_HOUR = 20; export const WRONG = 5; export const PAIRING = 10 * MINUTE; export const OFFER = 5 * MINUTE;
export const LONGEST = 600; const INBOUND = 1600;

// --- what comes in ----------------------------------------------------------------------------------
// What a screen does not show (control, direction, tag and variation characters) could speak to the model unseen.
export const cleaned = (text) => String(text).replace(/\t/g, ' ').replace(/(?!\n)[\p{Cc}\p{Cf}\p{Cs}\p{Co}\u2028\u2029\u{fe00}-\u{fe0f}\u{e0100}-\u{e01ef}]/gu, '').trim();

const MAY = {
  status: 'read', waiting: 'read', read: 'read', help: 'read', pause: 'control', resume: 'control', remind: 'control', tell: 'control',
  talk: 'talk', answer: 'talk', go: 'talk', drop: 'talk', approve: 'approve', yes: 'approve',
};
const USAGE = {
  status: 'status', waiting: 'waiting', read: 'read <id> [page]', pause: 'pause [why]', resume: 'resume', remind: 'remind <id> [hours]', tell: 'tell <id> <text>',
  talk: 'talk <project> <text>', answer: 'answer <id> <text>', go: 'go <id>', drop: 'drop <id>', approve: 'approve <id>',
};
const coded = (verb) => MAY[verb] !== 'read';
const usage = (verb) => `${USAGE[verb] ?? 'yes <id> <word>'}${coded(verb) ? ' <code>' : ''}`;
export const helpFor = (may) => [...Object.keys(USAGE).filter((v) => may.includes(MAY[v])).map(usage), ...(may.some((m) => m !== 'read') ? ['<code>: the 6 digits your authenticator app shows'] : []), 'With several projects: read shop r3'].join('\n');

const ID = '#?(r?[1-9]\\d{0,8})';
const aimed = (rest) => {
  const m = new RegExp(`^${ID}(?:\\s+([\\s\\S]*))?$`, 'i').exec(rest) ?? null;
  if (m) return { id: m[1].toLowerCase(), text: m[2] ?? '' };
  const n = new RegExp(`^([a-z0-9][a-z0-9-]*)\\s+${ID}(?:\\s+([\\s\\S]*))?$`, 'i').exec(rest);
  return n && { project: n[1].toLowerCase(), id: n[2].toLowerCase(), text: n[3] ?? '' };
};
const none = (rest) => (rest === '' ? {} : null);
const only = (rest) => { const a = aimed(rest); return a && a.text === '' ? a : null; };
const READ = {
  status: none, waiting: none, help: none, resume: none, go: only, drop: only, approve: only,
  pause: (rest) => ({ text: rest.replace(/\s+/g, ' ').slice(0, 200) }),
  talk: (rest) => { const m = /^([a-z0-9][a-z0-9-]*)\s+([\s\S]+)$/i.exec(rest); return m && { project: m[1].toLowerCase(), text: m[2] }; },
  answer: (rest) => { const a = aimed(rest); return a && a.text !== '' ? a : null; }, tell: (rest) => READ.answer(rest),
  read: (rest) => { const a = aimed(rest); return a && /^([1-9]\d?)?$/.test(a.text) ? { ...a, page: Number(a.text || 1) } : null; },
  remind: (rest) => { const a = aimed(rest); return a && /^([1-9]\d{0,2})?$/.test(a.text) ? { ...a, hours: a.text ? Number(a.text) : undefined } : null; },
  yes: (rest) => { const a = aimed(rest); return a && /^[a-z0-9]{4}$/i.test(a.text) ? { ...a, word: a.text.toUpperCase() } : null; },
};
// → { verb, code, …what it names } or { problem }. The code leaves the text here: nothing later sees it.
export const parse = (text) => {
  const [, first = '', all = ''] = /^(\S+)\s*([\s\S]*)$/.exec(text) ?? []; const verb = first.toLowerCase();
  if (!Object.hasOwn(MAY, verb)) return { problem: 'I do not know this word. Send: help' };
  const m = coded(verb) ? /^([\s\S]*?)(?:^|\s+)(\d{3}) ?(\d{3})$/.exec(all) : null;
  const read = READ[verb]((m ? m[1] : all).trim());
  return read ? { verb, ...read, ...(m ? { code: m[2] + m[3] } : {}) } : { verb, problem: `Write: ${usage(verb)}` };
};

// --- who speaks -------------------------------------------------------------------------------------
export const mediumOf = (channel) => (channel.whatsapp ? 'whatsapp' : 'sms');
export const senderOf = ({ from }, medium, people) => Object.entries(people).find(([, p]) => p[medium] !== undefined && p[medium] === from)?.[0];
// The numbers of the day it was paired: one that is changed in peer.yaml since is another number.
export const isPaired = (state, name, medium, number) => Object.hasOwn(state.paired, name) && number !== undefined && state.paired[name].numbers[medium] === number;

export const EMPTY = { paired: {}, pairing: {}, seen: {}, heard: {}, calls: {}, offers: {}, read: {}, talks: {}, dropped: { strangers: 0, upTo: 0 } };
const without = (map, key) => Object.fromEntries(Object.entries(map).filter(([k]) => k !== key));
export const unpaired = (state, name) => ({ ...state, ...Object.fromEntries(['paired', 'pairing', 'offers', 'read', 'heard'].map((k) => [k, without(state[k], name)])), talks: Object.fromEntries(Object.entries(state.talks).filter(([, t]) => t.name !== name)) });
export const pairingFor = (state, name, { secret, code, at }) => ({ ...state, pairing: { ...state.pairing, [name]: { secret, code, until: at + PAIRING, wrong: 0 } } });

// Two counts: whoever forges a number uses up the first, and never the one of the person who shows good codes.
const counted = (state, name, kind, at) => {
  const mine = state.calls[name] ?? {}; const past = (mine[kind] ?? []).filter((t) => at - t < HOUR && t <= at);
  // The one that says "too many" is the last to be answered.
  return { count: past.length, state: past.length > PER_HOUR ? state : { ...state, calls: { ...state.calls, [name]: { ...mine, [kind]: [...past, at] } } } };
};

// One message → { state, reply, act, alarm, log }. `state` is written before anything is done: a crash loses a command
// and never plays it twice. What gets no answer gets none on purpose: an answer would tell a stranger he was heard.
export const judge = (message, before, { remote, medium, at }) => {
  const { people, approve } = remote; const name = senderOf(message, medium, people);
  if (name === undefined) {
    const { strangers, upTo } = before.dropped;
    return { state: message.at > upTo && message.at - at <= AHEAD ? { ...before, dropped: { strangers: strangers + 1, upTo: message.at } } : before };
  }
  if (Object.hasOwn(before.seen, message.id)) return { state: before };
  // Older ones are refused by their age: a day is more than enough to know the others again.
  const seen = { ...Object.fromEntries(Object.entries(before.seen).filter(([, t]) => at - t < DAY)), [message.id]: at };
  let state = { ...before, seen };
  if (!(at - message.at <= FRESH && message.at - at <= AHEAD)) return { state };
  const text = cleaned(message.text);

  const pairing = Object.hasOwn(state.pairing, name) && at < state.pairing[name].until ? state.pairing[name] : null;
  const asked = /^pair\s+(\d{4} ?\d{4})$/i.exec(text)?.[1].replace(' ', '');
  if (asked && pairing) {
    if (asked === pairing.code) {
      const { sms, whatsapp } = people[name];
      const paired = { secret: pairing.secret, since: at, lastStep: -1, wrong: 0, numbers: { ...(sms && { sms }), ...(whatsapp && { whatsapp }) } };
      state = unpaired(state, name);
      return { name, log: 'paired', state: { ...state, paired: { ...state.paired, [name]: paired }, heard: { ...state.heard, [name]: { [medium]: message.at } } }, reply: 'Paired. Send: help' };
    }
    const wrong = pairing.wrong + 1;
    return { name, log: 'wrong pairing code', state: { ...state, pairing: wrong >= WRONG ? without(state.pairing, name) : { ...state.pairing, [name]: { ...pairing, wrong } } }, reply: wrong >= WRONG ? 'Too many wrong codes. Start again at the machine: peer remote pair' : 'This is not the code the machine shows.' };
  }
  if (!isPaired(state, name, medium, message.from)) return { state };
  state = { ...state, heard: { ...state.heard, [name]: { ...state.heard[name], [medium]: message.at } } };

  const answer = (reply, more = {}) => {
    const { count, state: next } = counted(state, name, 'free', at);
    if (count > PER_HOUR) return { name, state: next, ...more, act: undefined, reply: more.alarm ? reply : undefined };
    return { name, state: next, ...more, ...(count === PER_HOUR && !more.alarm ? { act: undefined, reply: 'Too many messages: I answer these again within the hour. A command with a good code still works.' } : { reply }) };
  };
  const may = people[name].may ?? [];
  if (text.length > INBOUND) return answer(`This message is too long: ${INBOUND} characters at most.`);
  const said = parse(text); const { verb, code } = said;
  if (verb && !may.includes(MAY[verb])) return answer(`You may not do that from here: remote.people.${name}.may, in peer.yaml, says who may.`);
  if (said.problem) return answer(said.problem);
  if (MAY[verb] === 'approve' && approve !== 'totp') return answer('Approving from a phone is off on this machine (remote.approve). Read the change there.');
  if (!coded(verb)) return verb === 'help' ? answer(helpFor(may)) : answer(undefined, { act: said });
  if (code === undefined) return answer(`This needs the 6 digits of your authenticator app at the end: ${usage(verb)}`);

  // The code is judged at the time the operator received the message: a slow network does not make it late.
  const paired = state.paired[name]; const step = verify(paired.secret, code, message.at, paired.lastStep);
  if (step === null) {
    // A good code that was already used is a hurried person or a copy, never a guess.
    if (verify(paired.secret, code, message.at) !== null) return answer('This code was already used: wait for the next one.');
    const wrong = paired.wrong + 1;
    if (wrong >= WRONG) { state = unpaired(state, name); return answer('Too many wrong codes: this number is no longer paired. Pair it again at the machine.', { log: 'unpaired after wrong codes', alarm: `${name}'s phone sent ${WRONG} wrong codes in a row and is no longer paired: "peer remote pair ${name}" if it was them` }); }
    state = { ...state, paired: { ...state.paired, [name]: { ...paired, wrong } } };
    return answer('Wrong code, nothing was done.', { log: 'wrong code' });
  }
  state = { ...state, paired: { ...state.paired, [name]: { ...paired, lastStep: step, wrong: 0 } } };
  const proven = counted(state, name, 'proven', at); state = proven.state;
  if (proven.count >= PER_HOUR) return { name, state, ...(proven.count === PER_HOUR ? { reply: `${PER_HOUR} commands in an hour: nothing was done, wait a little.` } : {}) };
  const { code: gone, ...act } = said;
  if (verb !== 'yes') return { name, state, act, log: verb };
  // An offer serves once, whatever comes of it.
  const offer = Object.hasOwn(state.offers, name) ? state.offers[name] : undefined; state = { ...state, offers: without(state.offers, name) };
  const good = offer && at < offer.until && offer.word === act.word && offer.id === act.id && (act.project ?? offer.project) === offer.project;
  return good ? { name, state, log: verb, act: { ...act, project: offer.project, head: offer.head } } : { name, state, log: 'refused yes', reply: 'This does not match what I offered, or it is too late. Start again: approve <id> <code>' };
};

// --- what goes out ----------------------------------------------------------------------------------
// A long word with letters and digits. Each word is read once: a model may write a line of 60,000 characters, and a search
// that starts again at each of them would hold the loop for seconds.
const tokenIn = (line) => (line.match(/[\w+=]{32,}/g) ?? []).some((w) => /\d/.test(w) && /[A-Za-z]/.test(w));
const PLACE = /(^|[\s"'`(=:,[])(?:~|\/(?:Users|home|root|private|tmp|var\/folders|Volumes))\/[^\s"'`,;)\]]+|\b[A-Za-z]:\\[^\s"'`]+/g;
// Every word that leaves goes through here. What was held back is said, and nobody agrees to a text with a hole in it.
export const outgoing = (text, { places = [] } = {}) => {
  let held = false;
  const lines = String(text).split('\n').map((line) => {
    // A secret cut by characters nobody sees is still a secret.
    const bare = cleaned(line.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, ''));
    if (secretIn(bare) || tokenIn(bare)) { held = true; return '(hidden)'; }
    const shown = places.reduce((l, p) => l.replaceAll(p, '~/.peer'), exact(line.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '')).replace(/[\u{e0000}-\u{e0fff}\u{fe00}-\u{fe0f}]/gu, '')).replace(PLACE, (_, before = '') => { held = true; return `${before}(a file)`; });
    return shown.trimEnd();
  });
  return { text: lines.join('\n').trim(), held };
};
export const cut = (text, most = LONGEST) => { const all = [...text]; return all.length > most ? `${all.slice(0, most - 1).join('')}…` : text; };
const PAGE = 480;
export const pages = (text, size = PAGE) => { const all = [...text]; return Array.from({ length: Math.max(1, Math.ceil(all.length / size)) }, (_, i) => all.slice(i * size, (i + 1) * size).join('')); };
// What is written around a page names the project three times: it leaves room for the page in one message.
const roomFor = (project) => Math.max(100, Math.min(PAGE, LONGEST - 104 - 3 * project.length));
// Nobody reads more than this on a phone. The rest is not sent, and counts as held back. Whole lines: a secret cut in two
// no longer looks like one.
export const LONGEST_TEXT = 20_000;
const start = (text) => (text.length <= LONGEST_TEXT ? { text } : { text: `${text.slice(0, text.lastIndexOf('\n', LONGEST_TEXT) + 1)}(the rest is too long for a phone)`, rest: true });

// What a person reads of a request: → { text, revision, page, of, held }. All of it went through `say`, whole, before it was
// cut into pages: it is sent as it is. Read again page by page, a piece of a word could be held back without being said.
export const conversationPage = (r, page, say) => {
  const { project, number: id, status, proposal } = r;
  if (status === 'proposed') {
    const whole = start(`# ${proposal.title}\n\n${proposal.body}`); const { text, held: hole } = say(whole.text); const held = hole || Boolean(whole.rest);
    const all = pages(text, roomFor(project)); const of = all.length;
    if (page > of) return { text: `${project} ${id} has ${of} page(s).` };
    const next = page < of ? `read ${project} ${id} ${page + 1}` : held ? 'Part of it was held back: accept it at the machine.' : `go ${project} ${id} <code>, or answer ${project} ${id} <text> <code>`;
    return { text: `${project} ${id}, proposal ${proposal.revision}, page ${page} of ${of}\n${all[page - 1]}\n--\n${next}`, revision: proposal.revision, page, of, held };
  }
  if (status === 'asks') {
    const all = pages(say(start(r.asked).text).text, roomFor(project));
    return page > all.length ? { text: `${project} ${id} has ${all.length} page(s).` } : { text: `${project} ${id} asks${all.length > 1 ? `, page ${page} of ${all.length}` : ''}\n${all[page - 1]}\n--\n${page < all.length ? `read ${project} ${id} ${page + 1}` : `answer ${project} ${id} <text> <code>`}` };
  }
  return { text: say(`${project} ${id}: ${{ failed: `no answer: ${r.why}`, thinking: 'Peer has not answered yet', accepted: `accepted: ${proposal?.title}${r.stand ? `, ${r.stand}` : ''}`, cancelled: 'given up' }[status]}`).text };
};
// Kept once it is sent. `go` asks for every page of this very revision.
export const hasRead = (state, name, key, { revision, page, of, held }) => {
  const mine = state.read[name] ?? {}; const known = mine[key]?.revision === revision ? mine[key] : { pages: [] };
  return { ...state, read: { ...state.read, [name]: { ...mine, [key]: { revision, of, held: Boolean(held || known.held), pages: [...new Set([...known.pages, page])] } } } };
};
export const unread = (state, name, key, revision) => {
  const mine = state.read[name]?.[key];
  if (mine?.revision !== revision) return 'read it first';
  if (mine.held) return 'part of it was held back, so accept it at the machine';
  return mine.pages.length < mine.of ? `${mine.of - mine.pages.length} page(s) of it are still to read` : null;
};

export const statusLine = ({ now, paused, waits }, at) => [
  paused ? `Paused${typeof paused === 'string' ? `: ${paused}` : ''}` : null,
  now?.number ? `${now.project} ${nameOf(now.number)} "${cut(String(now.title ?? ''), 100)}"\n${now.stage}, for ${spent(at - now.stageSince)}` : now ? 'A command is using the model' : 'Nothing is running',
  waits > 0 ? `${waits} thing(s) wait for you. Send: waiting` : 'Nothing waits for you',
].filter(Boolean).join('\n');

// What the native gate has recorded is all that counts: → { offer, text } or { text }.
export const offerFor = (task, { project, id, files, word, at }) => {
  const native = task.stopped?.native; const there = `${project} ${nameOf(id)}: read it at the machine`;
  if (!native) return { text: `${project} ${nameOf(id)} waits for no native approval` };
  if (native.suspect.length > 0 || native.more > 0) return { text: `${there}. ${native.suspect.length + native.more} line(s) reach outside an app, and that is never approved from a phone.` };
  return { offer: { project, id, head: native.head, word, until: at + OFFER }, text: `${project} ${nameOf(id)}: run native code of ${files} file(s) outside the sandbox, head ${native.head.slice(0, 8)}. You have not read it here.\nReply within 5 min, with the NEXT code: yes ${id} ${word} <code>` };
};
// WhatsApp lets a business write freely for 24 hours after the person's last message. SMS otherwise.
export const routeTo = (name, { remote, state, at, prefer }) => {
  const person = remote.people[name] ?? {};
  const open = Object.entries(remote.channels).filter(([, c]) => { const m = mediumOf(c); return isPaired(state, name, m, person[m]) && (m === 'sms' || at - (state.heard[name]?.whatsapp ?? 0) < DAY - 10 * MINUTE); });
  const [found] = [...open.filter(([n]) => n === prefer), ...open.filter(([, c]) => c.whatsapp), ...open];
  return found && { channel: found[0], to: person[mediumOf(found[1])] };
};
