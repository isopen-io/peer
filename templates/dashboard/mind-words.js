// What the page says of the agent that decides: what it chose and why, which law refused it, the way it walked, the models behind it and
// its neighbours. No screen here, as in words.js: each sentence is tested without a browser.
import { keyOf, many, sentence, spent, STEP } from './words.js';

// --- its decisions ------------------------------------------------------------------------------------
const STEPS = { ...STEP, ready: 'the reading of the request', merge: 'the merge', acceptance: 'the last look at what was asked', open: 'your reading' };
export const stepName = (step) => STEPS[step] ?? `“${step}”`;
// A decision, as a title. → { icon, tone, text }
export const choiceOf = (m) => {
  const it = (icon, tone, text) => ({ icon, tone, text }); const to = m.to ? stepName(m.to) : null;
  if (m.nobody) return it('silent', 'calm', to ? `Nobody decided: the flow went on with ${to}` : 'Nobody decided, and the work ended there');
  return {
    next: it('next', 'work', to ? `Go on with ${to}` : 'End here'), steps: it('diagram', 'think', 'Take another way'), back: it('undo', 'you', `Go back to ${to ?? 'an earlier step'}`),
    give: it('team', 'think', `Give ${to ?? 'this step'} to another Peer`), ask: it('question', 'you', 'Ask you before going on'), stop: it('stopped', 'bad', 'Stop the work here'),
  }[m.act];
};
// The laws of src/mind/laws.mjs, for somebody who does not write programs.
const LAWS = ['nobody judges their own work', 'no step ahead is skipped', 'what a judge refused stays refused', 'only proofs open the way to the pull request', 'what belongs to a person stays theirs', 'its choices are counted', 'what others say is not an order'];
const WANTED = { next: 'go on', steps: 'take another way', back: 'go back', give: 'give this to another Peer', ask: 'ask you', stop: 'stop here', tell: 'tell you something', consult: 'ask another Peer', remember: 'keep a fact', recall: 'look in its memory', try: 'run a command', read: 'read a file', look_up: 'look on the web' };
export const refusalOf = ({ act, why, law }) => ({ title: law ? `It wanted to ${WANTED[act] ?? `do “${act}”`}. The rule: ${LAWS[law - 1] ?? `law ${law}`}.` : `It wanted to ${WANTED[act] ?? `do “${act}”`}, and that could not be done.`, why: sentence(why) });
// What it looked at: each act once, with what it was done to. What it told is in the conversation already.
const SAW = { read: 'Read', find: 'Searched for', change: 'Looked at the change of', report: 'Read the report of', try: 'Ran', look_up: 'Searched the web for', consult: 'Asked', remember: 'Keeps in mind', recall: 'Searched its memory for' };
export const sawOf = (seen) => {
  const all = [];
  for (const line of seen) {
    const [, act, rest] = /^(\S+) ?([^]*)$/.exec(line) ?? []; if (!act || act === 'tell') continue;
    const none = / \(gave nothing\)$/.test(rest); const did = SAW[act] ?? sentence(act); const bare = rest.replace(/ \(gave nothing\)$/, ''); const what = act === 'remember' ? bare.replace(/([.!?]), [^,]+$/, '$1') : bare; let one = all.find((x) => x.did === did); if (!one) all.push(one = { did, what: [] }); if (what) one.what.push({ text: what, none });
  }
  return all;
};
// "21k", "1.2M": how much was read or written, at a glance.
export const amount = (n) => (n < 1000 ? String(n) : n < 999_500 ? `${n < 9950 ? (n / 1000).toFixed(1).replace(/\.0$/, '') : Math.round(n / 1000)}k` : `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M`);
export const money = (n, currency) => (n > 0 && n < 0.01 ? `less than 0.01 ${currency}` : `${n.toFixed(2)} ${currency}`);
export const usedLine = ({ seconds, used, nobody }) => [seconds > 0 && `${spent(seconds * 1000)} ${nobody ? 'of waiting' : 'of thought'}`, used && `${amount(used.in)} tokens read, ${amount(used.out)} written`, used && `by ${used.model}`].filter(Boolean).join(' · ');
export const sumLine = ({ decisions, nobody, refused }) => (decisions === 0 ? 'Nothing was decided yet: it is asked after each step.' : [many(decisions, 'decision'), refused > 0 && `${refused} refused by a rule`, nobody > 0 && `${nobody} taken by nobody`].filter(Boolean).join(', '));
export const costLine = (c) => (!c ? '' : [`${amount(c.in)} tokens read and ${amount(c.out)} written to decide`, c.money > 0 && `${money(c.money, c.currency)} spent on this whole work${c.limit ? `, of ${money(c.limit, c.currency)} at most` : ''}`].filter(Boolean).join('. '));
const SAID = { person: 'Said to it', mind: 'It tells you', peer: 'Peer told it' };
export const saidBy = (m) => (m.by === 'mind' && m.asks ? 'It asks you' : SAID[m.by]);

// The providers that this instance uses and that have no key here. → { names, waits }, or null. `waits`: whether something has no other
// model to go to; only a mind may have several.
export const noKey = ({ uses, models, keys }) => {
  const names = keys.filter((k) => k.used && k.needed && !k.here).map((k) => k.provider); const mute = new Set(models.filter((m) => m.place === 'provider' && names.includes(m.at)).map((m) => m.name));
  return names.length === 0 ? null : { names, waits: uses.some((u) => u.roles.some((r) => r.models.every((m) => mute.has(m)))) };
};

// A work of the list that a mind may lead: a large request has none of its own, and a film is made in the studio.
export const minded = (sessions, route) => { const s = sessions?.find((x) => keyOf(x) === keyOf(route)); return s?.status === 'accepted' && Boolean(s.task?.stage) && s.task.stage !== 'goal' && !s.production ? s : null; };
// Why nothing can be said to it now, in a sentence. Null when it can, or when there is nothing to say of it.
export const deafLine = (m) => ({ flow: 'No model leads this work: its steps follow each other, and nobody would read you. Send it back to a step instead.', new: 'It has not started: there is nothing to speak about yet.', unread: 'It stopped before anything was made: send it back to a step, with what is wrong.', made: 'It only delivers what was approved.' })[m.deaf] ?? null;
// Whether its question still has no answer: one that was given is read when its loop looks at this work again.
export const awaits = (m) => Boolean(m?.waits && !m.unread);
export const hears = (m, stopped = false) => (awaits(m) ? 'It goes on as soon as it has your answer.' : m.waits ? 'It has your answer, and goes on when its loop looks at this work again. What you add goes with it.' : stopped ? 'Your words start it again, unless a person stopped it: it then reads them once somebody tries again.' : 'It reads this before its next decision. What is under way is not cut short.');

// --- the way that was walked ------------------------------------------------------------------------------
const WHO = { mind: 'its mind', flow: 'the flow', person: 'a person', judge: 'a judge' };
// One move: who chose it, and what was foreseen in its place. → { who, icon, text }
export const legOf = (leg) => {
  const other = leg.foreseen && leg.foreseen !== leg.to ? `, instead of ${stepName(leg.foreseen)}` : '';
  if (leg.act === 'ask') return { who: 'mind', icon: 'question', text: 'its mind asked you first' }; if (leg.act === 'stop') return { who: leg.who, icon: 'stopped', text: `${WHO[leg.who]} stopped it` };
  const back = ['back', 'mind', 'person', 'restart', 'replan', 'amend', 'round', 'again'].includes(leg.by);
  return { who: leg.who, icon: { mind: 'choose', flow: 'next', person: 'person', judge: 'check' }[leg.who], text: leg.who === 'flow' ? (back ? 'the flow went back' : 'as the flow goes') : back && leg.who !== 'mind' ? `${WHO[leg.who]} sent it back${other}` : `${WHO[leg.who]} ${other ? 'chose it' : back ? 'went back' : 'agreed with the flow'}${other}` };
};
// What its mind made of the steps that were foreseen. → '' when they are the same.
export const turnLine = (foreseen, nodes) => {
  const real = nodes.map((n) => n.name); const added = real.filter((n) => !foreseen.includes(n)); const left = foreseen.filter((n) => !real.includes(n)); const names = (all) => all.map(stepName).join(', ');
  return foreseen.length === 0 || (added.length === 0 && left.length === 0) ? '' : sentence([added.length > 0 && `its mind added ${names(added)}`, left.length > 0 && `${added.length > 0 ? 'and ' : 'its mind '}left out ${names(left)}`].filter(Boolean).join(', '));
};

// --- the models -------------------------------------------------------------------------------------------
const ROLE = {
  mind: ['Decides', 'what comes next, after each step'], make: ['Makes', 'writes the plan, the tests and the code'], hand: ['Makes', ''], judge: ['Judges', 'in a session of its own, what was made'], ask: ['Answers', 'the questions that Peer asks for itself'],
  document: ['Documents', 'writes them'], diagram: ['Diagrams', 'draws them'], vision: ['Sees', 'looks at pictures, pages and films'], image: ['Pictures', 'makes them'], video: ['Films', 'makes them'], music: ['Music', 'makes it'], sound: ['Sounds', 'makes them'], voice: ['Voices', 'speaks'],
};
export const roleName = (role) => ROLE[role]?.[0] ?? sentence(role); export const roleDoes = (r) => (r.steps.length > 0 ? r.steps.join(', ') : ROLE[r.role]?.[1] ?? '');
// Where its answers come from, and whether what it reads leaves the machine. → { tone, icon, text }
export const placeOfModel = (m) => (m.away ? { tone: 'you', icon: 'out', text: `Leaves for ${m.at ?? 'elsewhere'}` } : { tone: 'good', icon: 'lock', text: m.place === 'here' ? 'Stays on this machine' : m.place === 'network' ? `On your network, ${m.at}` : `Yours, at ${m.at ?? 'its address'}` });
// Two projects that are served alike are said once. → [{ names, ...use }]
export const alike = (uses) => { const all = []; for (const u of uses) { const key = JSON.stringify([u.leads, u.refused, u.trouble, u.roles]); const one = all.find((x) => x.key === key); const name = u.part ? `${u.project}, its ${u.part}` : u.project; if (one) one.names.push(name); else all.push({ ...u, key, names: [name] }); } return all; };
// What leaves this machine for a project, in one sentence.
export const awayLine = (use, models) => {
  const gone = [...new Set(use.roles.flatMap((r) => r.models))].map((n) => models.find((m) => m.name === n)).filter((m) => m?.away); const at = [...new Set(gone.map((m) => m.at ?? m.name))];
  if (gone.length === 0) return use.refused ? 'Nothing leaves this machine, and nothing may.' : 'Nothing leaves this machine.';
  return use.refused ? `It lets nothing leave this machine, and is given ${at.join(' and ')}: its work stops until one of the two changes.` : `What its work needs leaves for ${at.join(' and ')}.`;
};
export const spentLine = ({ money: n, guessed, answers, in: read, out }, currency) => [n > 0 && `${guessed ? 'about ' : ''}${money(n, currency)}`, many(answers, 'answer'), `${amount(read)} tokens read, ${amount(out)} written`].filter(Boolean).join(' · ');
// How much of a limit is used, in hundredths; null without a limit.
export const share = (n, limit) => (limit ? Math.min(100, Math.round((100 * n) / limit)) : null);

// --- the neighbours ---------------------------------------------------------------------------------------
export const CIRCLE = { here: 'On this machine', fleet: 'In your fleet', outside: 'Outside' };
export const mateState = (m) => { const [tone, icon, text] = { free: ['good', 'check', 'Free'], busy: ['work', 'bolt', `Busy, ${m.ahead} ahead`], paused: ['you', 'pause', 'Paused'], closed: ['calm', 'lock', 'Takes no work'], there: ['good', 'check', 'Answers'], asking: ['calm', 'clock', 'Not heard yet'], away: ['bad', 'silent', 'Does not answer'] }[m.state]; return { tone, icon, text }; };
// What one may do for the other, in a sentence.
export const mateLine = (m) => {
  const which = m.projects.includes('all') ? 'every project' : m.projects.join(', '); const asks = m.may.includes('consult');
  return m.give && which ? `May be given work for ${which}${asks ? ', and be asked' : ''}.` : asks ? 'May be asked, and given no work.' : 'May be given nothing from here.';
};
const GIVEN = { offered: ['think', 'clock', 'Offered, waiting for who takes it'], nobody: ['you', 'alert', 'Nobody can take it'], given: ['work', 'bolt', 'At work there'], asks: ['you', 'question', 'Asks a question'], delivered: ['work', 'down', 'Delivered, being judged here'], refused: ['bad', 'close', 'Refused here'], accepted: ['good', 'done', 'Accepted'], back: ['calm', 'undo', 'Taken back: made here'], closed: ['calm', 'close', 'Over'] };
const TAKEN = { offered: ['calm', 'clock', 'Waits for its turn'], working: ['work', 'bolt', 'Under way here'], asks: ['you', 'question', 'Waits for an answer'], delivered: ['good', 'done', 'Delivered'], failed: ['bad', 'stopped', 'Did not work'], canceled: ['calm', 'close', 'Given up'] };
const ASKED = { waits: ['think', 'dots', 'Being answered'], answered: ['good', 'done', 'Answered'], failed: ['bad', 'alert', 'No answer found'], canceled: ['calm', 'close', 'Given up'] };
export const workState = (side, state) => { const [tone, icon, text] = { given: GIVEN, taken: TAKEN, asked: ASKED }[side][state]; return { tone, icon, text }; };
