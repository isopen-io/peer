// One conversation: what was said, the questions, the proposal, then the work and its pull request. It waits for what comes
// next with one long request, and never moves what is being read or typed.
import { addTo, bag, catching, chips, choose, idsOf } from './attach.js';
import { sure, toast } from './boxes.js';
import { placed } from './compose.js';
import { h, out } from './dom.js';
import { icon } from './icons.js';
import { Failed } from './key.js';
import { drawMind, drawTell } from './mind.js';
import { awaits } from './mind-words.js';
import { age, exact, loading, note, pill, presser, steps, title, trouble } from './pieces.js';
import { at, call, change, GIVEN_UP, got, redraw, S, wrong } from './store.js';
import { kindOfGiven, lookOf, shelfFound, shelfOf } from './shelf.js';
import { placeNote } from './projects.js';
import { openWay } from './way.js';
import { answerText, blocksOf, hashOf, keyOf, kindWord, lookLine, many, mayGoOn, merged, nameLine, pieceStand, placeName, runsIt, sentence, standing, upTo, waitLine, whoOpened, whoSaid, whyLine } from './words.js';

let T = null; const drafts = {}; const bags = {}; const press = presser(() => redraw());

// --- following ----------------------------------------------------------------------------------------
const log = () => document.getElementById('log');
// New words bring the bottom into view only for who was already there.
const settle = (first) => {
  const box = log(); if (!box) return; const last = box.querySelector('.proposal:not(.old)');
  if (first && T.read.status === 'proposed' && last) box.scrollTop = Math.max(0, last.offsetTop - 12); else if (first || T.low) box.scrollTop = box.scrollHeight;
};
// What a mind decides comes by itself, below what was said: in view for who was at the bottom.
const stay = (mind) => { const n = mind ? mind.earlier + mind.moments.length + (mind.unread ? 0.5 : 0) : 0; if (T.told === n) return; T.told = n; const box = log(); const low = T.low || !box || box.scrollHeight - box.scrollTop - box.clientHeight < 80; if (low) requestAnimationFrame(() => { const b = log(); if (b) b.scrollTop = b.scrollHeight; }); };
const show = (read) => { const first = T.read === null; const more = first || T.read.count !== read.count; const box = log(); T.low = box ? box.scrollHeight - box.scrollTop - box.clientHeight < 80 : true; T.read = read; T.error = null; redraw(); if (more) settle(first); };
const follow = async (mine) => {
  while (T === mine) {
    try {
      const signal = AbortSignal.any ? AbortSignal.any([mine.gone.signal, AbortSignal.timeout(45_000)]) : mine.gone.signal;
      const read = await call(`${at.talk(mine)}${mine.read ? `?after=${mine.read.count}&wait=30` : ''}`, { signal });
      if (T !== mine) return; show(read);
      if (['accepted', 'cancelled'].includes(read.status)) await new Promise((d) => { setTimeout(d, 5000); });
    } catch (e) {
      if (T !== mine) return;
      mine.error = e instanceof Failed ? e : new Failed('away', 'Peer does not answer.'); redraw();
      if ([401, 403, 404].includes(e.code)) return;
      await new Promise((d) => { setTimeout(d, 4000); });
    }
  }
};
export const openTalk = ({ instance, project, id }) => { if (T && keyOf(T) === keyOf({ instance, project, id })) return; T?.gone.abort(); T = { instance, project, id, read: null, error: null, picks: {}, low: true, gone: new AbortController() }; press.error = ''; follow(T); };
export const closeTalk = () => { T?.gone.abort(); T = null; };

// --- its documents ---------------------------------------------------------------------------------------
// They are on the machine that has them: only there can one be given, and opened.
const isHere = (t) => t.instance === S.me.instance.name;
const given = (e) => h('ul', { class: 'given', role: 'list', 'aria-label': 'Given with these words' }, e.given.map((g) => { const inside = [icon(lookOf(kindOfGiven(g)).icon), h('span', { class: 'gift-name' }, g.name)]; return h('li', { key: g.id, class: 'gift' }, isHere(T) ? h('a', { href: hashOf('papers', T.project, g.id) }, inside) : h('span', {}, inside)); }));
const madeIt = (s) => { const all = isHere(s) ? shelfFound(shelfOf(got('/papers.json')), { what: 'made', project: s.project, session: s.id }, S.me) : []; return all.length > 0 && h('div', { class: 'made', key: 'made' }, h('h4', {}, 'What it made'), h('ul', { role: 'list' }, all.map((it) => h('li', { key: it.id }, h('a', { href: it.to }, icon(lookOf(it.kind).icon), h('span', {}, h('strong', {}, it.title), it.words && h('span', { class: 'soft small' }, it.words))))))); };

// --- what was said ------------------------------------------------------------------------------------
const inline = (text) => text.split(/(`[^`]+`|\*\*[^*]+\*\*)/).map((p) => (/^`.+`$/.test(p) ? h('code', {}, p.slice(1, -1)) : /^\*\*.+\*\*$/.test(p) ? h('strong', {}, p.slice(2, -2)) : p));
export const block = (b) => ({
  title: () => h('h4', {}, inline(b.text)), text: () => h('p', { class: 'lines' }, inline(b.text)), code: () => h('pre', { tabindex: 0 }, b.lines.join('\n')),
  list: () => h('ul', { class: b.items.some((i) => i.box) ? 'boxes' : '' }, b.items.map((i) => h('li', {}, i.box && icon('box'), h('span', {}, inline(i.text))))),
}[b.type]());

const questions = (e, live) => h('div', { class: 'questions' }, (e.questions ?? []).map((q, i) => h('fieldset', { key: i, disabled: !live }, h('legend', {}, (e.questions.length > 1 ? `${i + 1}. ` : '') + q.question),
  q.options?.length > 0 ? h('div', { class: 'options' }, q.options.map((o, k) => h('label', { class: 'option', key: k }, h('input', { type: 'radio', name: `q-${e.at}-${i}`, checked: live && T.picks[i] === k, onchange: () => { T.picks[i] = k; redraw(); } }), h('span', {}, o)))) : live && h('p', { class: 'soft small' }, 'In your own words, below.'))));
const bubble = (who, mine, when, ...inside) => h('div', { class: `said ${mine ? 'mine' : ''}` }, h('p', { class: 'said-who soft small' }, h('strong', {}, who), ' ', h('time', { title: exact(when) }, age(when, { after: ' ago' }))), inside);
const event = (e, i, read) => {
  const lastAsk = read.events.findLastIndex((x) => x.type === 'asked'); const lastPlan = read.events.findLastIndex((x) => x.type === 'proposed');
  const made = {
    said: () => { const { mine, who } = whoSaid(e, i === read.events.findIndex((x) => x.type === 'said'), { ...read, instance: T.instance }, S.me); return bubble(nameLine(who), mine, e.at, h('p', { class: 'words lines' }, e.text), e.given?.length > 0 && given(e), e.pictures?.length > 0 && h('p', { class: 'soft small' }, many(e.pictures.length, 'picture'))); },
    asked: () => bubble('Peer', false, e.at, questions(e, i === lastAsk && read.status === 'asks')),
    proposed: () => h('article', { class: `proposal${i === lastPlan && read.proposal ? '' : ' old'}`, 'aria-label': `Proposal, revision ${e.revision}` },
      i === lastPlan && read.proposal ? [h('header', {}, h('p', { class: 'soft small' }, `Proposal, revision ${e.revision} · `, age(e.at, { after: ' ago' })), h('h3', {}, e.title)), h('div', { class: 'proposal-body' }, blocksOf(e.body).map(block))]
        : h('details', {}, h('summary', {}, `Revision ${e.revision}, replaced since: ${e.title}`), h('div', { class: 'proposal-body' }, blocksOf(e.body).map(block)))),
    accepted: () => h('p', { class: 'mark-line' }, icon('done'), h('span', {}, e.alone ? `Started by itself, as "sama" does, ` : `Revision ${e.revision} accepted, `, age(e.at, { after: ' ago' }))),
    looked: () => h('p', { class: 'mark-line' }, icon('check'), h('span', {}, `${lookLine(e)}, `, age(e.at, { after: ' ago' }))),
    cancelled: () => h('p', { class: 'mark-line' }, icon('close'), h('span', {}, `${e.text ?? 'Given up'}, `, age(e.at, { after: ' ago' }))),
    failed: () => bubble('Peer', false, e.at, note('bad', 'alert', h('p', {}, 'No answer: ', e.text), h('p', { class: 'soft small' }, 'Say it in other words, or with an example.'))),
  }[e.type]?.();
  return made && h('li', { key: i }, made);
};

// --- the work -----------------------------------------------------------------------------------------
const retry = (s, effort) => press.run('retry', async () => { if (await change('retry', `/instances/${encodeURIComponent(s.instance)}/retry/${encodeURIComponent(s.project)}/${encodeURIComponent(s.id)}`, { ...(effort && { body: { effort } }), what: effort ? `Retry ${s.id}, effort ${effort}` : `Retry ${s.id}` }) !== GIVEN_UP) toast(`${s.id} will be taken again at the same step`); }, ['#standing']);
// A large request stops with what it has under way, and goes on from there.
const halt = (s) => press.run('hold', async () => { if (await change('hold', `/instances/${encodeURIComponent(s.instance)}/hold/${encodeURIComponent(s.project)}/${encodeURIComponent(s.id)}`, { body: { words: '' }, what: `Stop ${s.id}` }) !== GIVEN_UP) toast(`${s.id} stops, and nothing is lost`); }, ['#standing']);
const toSession = (s, id, ...words) => h('a', { href: hashOf('sessions', s.instance, s.project, id) }, words);
// A large request: its pieces in the order Peer takes them, then what is still missing of the goal.
const whole = (s, { pieces, criteria, looks }) => [
  pieces.length > 0 ? h('ol', { class: 'cut', 'aria-label': 'Its pieces' }, pieces.map((p) => h('li', { key: p.id }, h('span', { class: 'soft small' }, p.id), toSession(s, p.id, p.title), pill(pieceStand(p))))) : h('p', { class: 'soft' }, `${placeName(s.instance, S.me)} opens its pieces as soon as it is free.`),
  looks > 0 && criteria.some((c) => c.reached === false) && [h('h4', {}, 'Still missing'), h('ul', { class: 'lacks' }, criteria.filter((c) => c.reached === false).map((c, i) => h('li', { key: i }, h('strong', {}, c.text), h('span', { class: 'soft' }, c.left ? `You left ${c.left} out. ${sentence(c.missing)}` : sentence(c.missing)))))],
];
const work = (s, mind) => {
  if (!s || s.status !== 'accepted') return null; const waits = Boolean(mind?.waits); const { goal, piece } = T.read ?? {}; const { task: t, production: p } = s; const url = t?.url ?? null; const stopped = t?.stopped ?? p?.stopped;
  return h('section', { class: 'work', 'aria-label': 'The work' },
    h('header', {}, h('h3', {}, waits ? (awaits(mind) ? 'It waits for your answer' : 'It has your answer') : stopped ? 'The work stopped' : goal && !goal.over && goal.pieces.length > 0 ? merged(goal.pieces) : t?.stage === 'closed' ? 'Delivered' : url ? 'The pull request is ready' : t?.stage || p ? 'Under way' : 'Accepted, waiting for its turn'), url && h('span', { class: 'button main' }, icon('pull'), out(url, 'Pull request'))),
    url?.startsWith('peer:') && !runsIt(S.me) && t?.stage === 'open' && h('p', { class: 'soft', key: 'read' }, 'Whoever runs this platform reads it, then merges it.'),
    piece && h('p', { class: 'soft' }, 'One piece of ', toSession(s, piece.of, piece.of), piece.state === 'waits' && piece.waits.length > 0 ? [', it starts once ', piece.waits.flatMap((id, i) => [i > 0 && ' and ', toSession(s, id, id)]), ` ${piece.waits.length > 1 ? 'are' : 'is'} merged.`] : piece.state === 'blocked' ? '. It cannot start: what it needs will not come.' : '.'),
    goal && whole(s, goal), t?.stage && !goal && steps(waits ? { ...t, stopped: null } : t, { named: true }),
    stopped && [!waits && h('p', { class: 'lines' }, sentence(stopped)), S.me.write && S.me.may.includes('control') && t && waits === awaits(mind) && h('button', { type: 'button', key: 'retry', disabled: press.busy !== null, onclick: () => retry(s) }, icon('retry'), goal ? 'Go on' : waits ? 'Let it decide without an answer' : 'Try again from this step'),
      !goal && t?.further && S.me.write && S.me.may.includes('control') && h('button', { type: 'button', key: 'further', class: 'quiet', disabled: press.busy !== null, onclick: () => retry(s, 'max') }, icon('retry'), 'Go on until it is solved (effort max)')],
    !t?.stage && !p && !goal && !['blocked'].includes(piece?.state) && !(piece?.waits.length > 0) && h('p', { class: 'soft' }, s.ahead > 0 ? `${many(s.ahead, 'accepted session')} on ${placeName(s.instance, S.me)} ${s.ahead === 1 ? 'goes' : 'go'} first.` : `${placeName(s.instance, S.me)} takes it as soon as it is free.`),
    (p || t?.stage) && !goal && S.me.may.includes('read') && h('button', { type: 'button', key: 'way', onclick: () => openWay({ instance: s.instance, project: s.project, number: s.id, name: s.id, may: Boolean(t) && S.me.write && S.me.may.includes('control') }) }, 'See its steps and loops'),
    goal && !goal.over && !stopped && S.me.write && S.me.may.includes('control') && h('button', { type: 'button', key: 'hold', disabled: press.busy !== null, onclick: () => halt(s) }, icon('hold'), 'Stop for now'),
    goal && !goal.over && S.me.write && mayGoOn({ ...T.read, instance: T.instance }, S.me) && h('button', { type: 'button', class: 'quiet', disabled: press.busy !== null, onclick: () => drop({ title: 'Give up what is left?', text: 'The pieces that nobody has begun are given up. One at work, or whose pull request is open, goes on: stop it by its name.', yes: 'Give the rest up' }) }, icon('trash'), 'Give up what is left'),
    madeIt(s),
    p?.step === 'finished' && h('p', {}, 'It is ready. Watch or listen to it on the machine, then approve it there: ', h('code', {}, `peer approve ${s.id} -p ${s.project}`)),
    p?.step === 'studio' && !stopped && h('p', { class: 'soft' }, `The studio is making this ${kindWord(s.kind)}. It shares the machine with software, one asset at a time.`));
};

// --- answering ----------------------------------------------------------------------------------------
const send = (e) => {
  e.preventDefault(); const mine = T; const box = document.getElementById('answer'); const asks = mine.read.status === 'asks';
  const text = answerText(asks ? mine.read.questions : [], mine.picks, box.value); if (text === '') { press.error = bags[keyOf(mine)]?.items.length > 0 ? 'Say in a few words what to do with it.' : asks ? 'Pick an option or write your answer first.' : 'Write your answer first.'; redraw(); box.focus(); return; }
  const from = document.activeElement; const b = bags[keyOf(mine)]; press.run('send', async () => { const ids = b ? await idsOf(b, mine.project) : []; if (ids === null) return; const read = await change('answer', `${at.talk(mine)}/messages`, { body: { text, ...(ids.length > 0 ? { given: ids } : {}) }, what: 'Send your answer' }); if (read === GIVEN_UP) return; delete drafts[keyOf(mine)]; delete bags[keyOf(mine)]; box.value = ''; mine.picks = {}; if (T === mine) { T.low = true; show(read); log().scrollTop = log().scrollHeight; if ([document.body, from].includes(document.activeElement)) box.focus({ preventScroll: true }); } }, ['#answer']);
};
// The proposal that is accepted is the one on the screen, never a later one.
const agree = (revision) => { const mine = T; press.run('accept', async () => { const read = await change('accept', `${at.talk(mine)}/accept`, { body: { revision }, what: `Accept revision ${revision}${mine.read.proposal?.about ? '' : ': the work starts'}` }); if (read === GIVEN_UP) return; toast(read.proposal?.about ? 'Accepted. The task hears it within seconds.' : 'Accepted. The work starts on its own.'); if (T === mine) show(read); }, ['#standing']); };
// Peer took it for a change to a task: from here on, it is something new.
const apart = () => { const mine = T; press.run('apart', async () => { const read = await change('answer', `${at.talk(mine)}/messages`, { body: { text: 'It is not about that task: it is something new.', apart: true }, what: 'Say that it is something new' }); if (read !== GIVEN_UP && T === mine) show(read); }, ['#standing']); };
const drop = async (words = { title: 'Give up this session?', text: 'Peer stops here and develops nothing. The conversation stays readable. A new session can ask for it again.', yes: 'Give it up' }) => { const mine = T; if (!await sure(words)) return; press.run('drop', async () => { const read = await change('cancel', `${at.talk(mine)}/cancel`, { what: 'Give this session up' }); if (read !== GIVEN_UP && T === mine) show(read); }, ['#standing']); };
const LABELS = { asks: 'Your answer, or anything to add', proposed: 'What to change, if anything', thinking: 'Add something', failed: 'Say it another way' };
const reply = (read) => { const b = isHere(T) ? bags[keyOf(T)] ??= bag() : null; const busy = press.busy !== null; const mine = T; return h('form', { class: 'reply', onsubmit: send, key: 'reply', ...(b ? catching((files) => { addTo(b, files); redraw(); }) : {}) }, press.error && h('p', { class: 'wrong', role: 'alert' }, icon('alert'), h('span', {}, press.error)),
  h('label', { for: 'answer', class: 'small soft' }, LABELS[read.status]), b && chips(b, { redraw, busy }),
  h('div', { class: 'reply-in' }, b && h('button', { type: 'button', key: 'give', class: 'quiet round', 'aria-label': 'Give documents', title: 'Give documents', disabled: busy, onclick: async () => { await choose(b, mine.project); redraw(); } }, icon('clip')), h('textarea', { id: 'answer', key: 'answer', rows: 1, maxlength: 20000, value: drafts[keyOf(T)] ?? '', oninput: (e) => { drafts[keyOf(T)] = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.target.form.requestSubmit(); } } }), h('button', { key: 'send', class: read.status === 'proposed' ? 'round' : 'main round', 'aria-label': 'Send', disabled: busy }, icon('send'))),
  read.status === 'proposed' && read.proposal.about && h('button', { type: 'button', disabled: press.busy !== null, onclick: apart }, 'No, it is something new'),
  read.status === 'proposed' && h('button', { type: 'button', class: 'main big', disabled: press.busy !== null, onclick: () => agree(read.proposal.revision) }, icon('check'), press.busy === 'accept' ? 'Accepting' : `Accept revision ${read.proposal.revision}`)); };

export const drawTalk = (listed) => {
  if (!T) return loading(3); const { read, error } = T;
  // The conversation is waited for, the list is read now and then: what the first says is newer.
  const s = listed && read && listed.status !== read.status ? upTo(listed, read) : listed; const about = s ?? T; const mayAnswer = mayGoOn({ ...read, instance: T.instance }, S.me); const going = read && !['accepted', 'cancelled'].includes(read.status); const led = read?.status === 'accepted' && !read.goal && s?.task ? got(at.mind(s)) : null; const task = { instance: T.instance, project: T.project, number: T.id, name: T.id }; stay(led); const went = placed.key === keyOf(T) ? placed : null;
  const fleet = got('/fleet.json')?.instances; const waits = read && waitLine({ ...read, instance: T.instance, project: T.project }, fleet);
  return h('div', { class: 'talk', key: keyOf(T) },
    h('header', { class: 'talk-head' }, h('a', { class: 'back quiet round button', href: hashOf('sessions'), 'aria-label': 'Back to the sessions' }, icon('back')),
      h('div', { class: 'talk-title' }, title(s?.title || `${T.project} ${T.id}`), h('p', { class: 'soft small' }, [s?.repo, S.me.links > 0 && S.me.may.includes('read') && `on ${T.instance}`, T.id, read && whoOpened({ ...read, instance: T.instance }, S.me) !== 'you' && `opened by ${whoOpened({ ...read, instance: T.instance }, S.me)}`].filter(Boolean).join(' · '))), s && pill(standing(s, fleet), { id: 'standing', tabindex: -1 }),
      going && mayAnswer && h('button', { type: 'button', class: 'quiet round', 'aria-label': 'Give this session up', title: 'Give this session up', disabled: press.busy !== null, onclick: () => drop() }, icon('trash'))),
    h('div', { class: 'log', id: 'log', key: 'log', tabindex: 0, role: 'log', 'aria-label': 'Conversation' }, h('div', { class: 'log-in' },
      went && S.me.may.includes('read') && h('div', { class: 'note went', 'data-tone': 'work', key: 'went' }, icon('choose'), h('div', {}, h('p', {}, h('strong', {}, `${went.chosen ? 'The fleet chose' : 'Sent to'} ${went.instance}`)), whyLine(went) && h('p', { class: 'soft' }, whyLine(went)))),
      read ? h('ol', { class: 'events', role: 'list', key: 'events' }, read.events.map((e, i) => event(e, i, read)).filter(Boolean)) : error ? trouble(wrong(error), error.code === 404 ? 'It may have been removed on that machine.' : 'This page tries again by itself.') : loading(3),
      read?.status === 'thinking' && (waits ? h('p', { class: 'mark-line', key: 'waits' }, icon('clock'), h('span', {}, waits)) : h('p', { class: 'thinking', key: 'thinking' }, h('span', { class: 'dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), 'Peer reads the repository. Under a task, it answers between two steps.')),
      placeNote(about), read && error && h('p', { class: 'soft small', key: 'late' }, `${placeName(about.instance, S.me)} does not answer right now. This is what it said last.`), drawMind(task, led, redraw), work(s, led))),
    going && (mayAnswer ? reply(read) : h('p', { class: 'reply soft' }, icon('lock'), S.me.write ? ' You may read this session. Only who opened it, or the owner, goes on with it.' : ' This page is read-only: answer it on the machine, with "peer talk".')), !going && (drawTell(task, led, { may: S.me.write && S.me.may.includes('control'), press, again: redraw, stopped: Boolean(s?.task?.stopped), done: () => { T.low = true; } }) ?? (press.error && h('p', { class: 'reply wrong', role: 'alert' }, press.error))));
};
