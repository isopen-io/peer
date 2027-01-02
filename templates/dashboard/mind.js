// The mind of a work, drawn: its decisions as they come, the words that go each way, the box that says something to it, and what it
// remembers of the project.
import { open, sure, toast, wrongLine } from './boxes.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { age, empty, loading, presser } from './pieces.js';
import { call, change, GIVEN_UP, wrong } from './store.js';
import { awaits, choiceOf, costLine, deafLine, hears, refusalOf, saidBy, sawOf, stepName, sumLine, usedLine } from './mind-words.js';
import { many, sentence } from './words.js';

const enc = encodeURIComponent; const LAST = 5;
// What the page keeps of each work that it shows: the words being typed, the answer picked, and what was just sent.
const kept = {}; const keepOf = (w) => kept[`${w.instance}/${w.project}/${w.number}`] ??= { words: '', pick: null, all: false, sent: null };

// --- what it decided ----------------------------------------------------------------------------------
const said = (m, open) => h('div', { class: `said told${m.by === 'person' ? ' mine' : ''}` }, h('p', { class: 'said-who soft small' }, h('strong', {}, saidBy(m)), ' ', age(m.at, { after: ' ago' })),
  h('div', { class: 'words' }, h('p', { class: 'lines' }, m.words), m.options.length > 0 && !open && h('ul', {}, m.options.map((o, i) => h('li', { key: i }, o)))));
const saw = (seen) => { const all = sawOf(seen); return all.length > 0 && h('p', { class: 'soft small saw' }, all.flatMap(({ did, what }, i) => [i > 0 && ' · ', `${did} `, what.flatMap((w, k) => [k > 0 && ', ', h('code', {}, w.text), w.none && ' (nothing there)'])])); };
const decided = (m) => {
  const c = choiceOf(m); const used = usedLine(m);
  return h('div', { class: 'choice', 'data-tone': c.tone }, h('span', { class: 'choice-sign' }, icon(c.icon)), h('div', { class: 'choice-in' },
    h('p', { class: 'choice-head' }, h('strong', {}, c.text), ' ', h('span', { class: 'soft small' }, m.after && `after ${stepName(m.after)}, `, age(m.at, { after: ' ago' }))),
    m.steps.length > 0 && h('ol', { class: 'plan-line', role: 'list', 'aria-label': 'The steps it wrote' }, m.steps.map((s, i) => h('li', { key: `${s} ${i}` }, s))),
    m.why && h('p', {}, sentence(m.why)), saw(m.seen),
    m.refused.map((r, i) => { const { title, why } = refusalOf(r); return h('div', { class: 'law', key: `law ${i}` }, icon('lock'), h('div', {}, h('p', {}, title), why && h('p', { class: 'soft small' }, why))); }), used && h('p', { class: 'soft small' }, used)));
};
export const drawMind = (w, mind, again) => {
  if (!mind || (mind.moments.length === 0 && (!mind.led || mind.deaf))) return null; const k = keepOf(w); const shown = k.all ? mind.moments : mind.moments.slice(-LAST); const before = mind.moments.length - shown.length; const first = mind.earlier + before;
  return h('section', { class: 'mind', key: 'mind', 'aria-label': 'What it decided' },
    h('header', {}, icon('choose'), h('div', {}, h('h3', {}, 'What it decided'), h('p', { class: 'soft small' }, sumLine(mind.sum), mind.cost?.in > 0 && `. ${sentence(costLine(mind.cost))}.`))),
    before > 0 && h('button', { type: 'button', class: 'quiet', key: 'more', onclick: () => { k.all = true; again(); } }, icon('up'), `Show the ${before} before`),
    k.all && mind.earlier > 0 && h('p', { class: 'soft small' }, `${many(mind.earlier, 'earlier one')}: "peer mind ${mind.number}" shows them, on the machine.`),
    shown.length > 0 && h('ol', { class: 'moments', role: 'list' }, shown.map((m, i) => h('li', { key: first + i }, m.after === undefined ? said(m, awaits(mind) && m.asks && m === shown.at(-1)) : decided(m)))),
    mind.unread && (k.sent ? h('div', { class: 'said told mine', key: 'sent' }, h('p', { class: 'said-who soft small' }, h('strong', {}, 'Said to it'), ', not read yet'), h('p', { class: 'words lines' }, k.sent)) : h('p', { class: 'mark-line', key: 'sent' }, icon('clock'), h('span', {}, 'What was said to it is not read yet'))),
    mind.deciding && h('p', { class: 'thinking', key: 'deciding' }, h('span', { class: 'dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), `It decides what comes after ${stepName(mind.deciding)}`));
};

// --- saying something to it -----------------------------------------------------------------------------
// As `peer tell` does. `may`: whether this person may control that machine; `stopped`: whether the work is;
// `look`: the class of the form, where it stands.
export const drawTell = (w, mind, { may, press, again, stopped = false, done = () => {}, look = 'reply' }) => {
  if (!mind) return null; const deaf = deafLine(mind); if (mind.deaf) return deaf && h('p', { class: `soft ${look === 'reply' ? 'reply' : ''}`, key: 'tell' }, deaf);
  if (!may) return awaits(mind) && h('p', { class: `soft ${look === 'reply' ? 'reply' : ''}`, key: 'tell' }, icon('lock'), ' Whoever runs this platform gives it the answer.');
  const k = keepOf(w); const waits = awaits(mind); const options = waits ? mind.waits.options : []; const busy = press.busy !== null;
  const send = (e) => {
    e.preventDefault(); const box = e.target.querySelector('textarea'); const words = [options[k.pick], box.value.trim()].filter(Boolean).join('\n');
    if (words === '') { press.error = options.length > 0 ? 'Pick an answer, or write yours first.' : 'Say something first.'; again(); box.focus(); return; }
    press.run('tell', async () => {
      if (await change('tell', `/instances/${enc(w.instance)}/tell/${enc(w.project)}/${enc(w.number)}`, { body: { words }, what: `Tell ${w.project} ${w.name}` }) === GIVEN_UP) return;
      Object.assign(k, { words: '', pick: null, sent: words }); box.value = ''; toast(waits ? 'It goes on with your answer' : 'It reads this before its next decision'); done();
    }, ['#tell']);
  };
  return h('form', { class: look, key: 'tell', onsubmit: send }, press.error && wrongLine(press.error, 'tell-wrong'),
    options.length > 0 && h('fieldset', { class: 'tell-picks' }, h('legend', {}, mind.waits.words), h('div', { class: 'options' }, options.map((o, i) => h('label', { class: 'option', key: i }, h('input', { type: 'radio', name: 'tell-pick', checked: k.pick === i, onchange: () => { k.pick = i; again(); } }), h('span', {}, o, i === 0 && options.length > 1 && h('span', { class: 'soft' }, ', the one it would take')))))),
    h('label', { for: 'tell', class: options.length > 0 ? 'small soft' : '' }, options.length > 0 ? 'Or in your own words' : waits ? 'Your answer' : 'Say something to it'),
    h('div', { class: 'reply-in' }, h('textarea', { id: 'tell', key: 'tell', rows: 1, maxlength: 4000, value: k.words, 'aria-describedby': 'tell-what', oninput: (e) => { k.words = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.target.form.requestSubmit(); } } }), h('button', { class: 'main round', 'aria-label': 'Say it', disabled: busy }, icon('send'))),
    h('p', { class: 'soft small', id: 'tell-what' }, hears(mind, stopped)));
};

// --- what it remembers of a project ------------------------------------------------------------------------
export const openMemory = async (instance, project, may) => {
  let all = null; let error = ''; let box = null; const again = () => box?.redraw(); const press = presser(again); const place = `/instances/${enc(instance)}`;
  const read = async () => { try { all = await call(`${place}/memory/${enc(project)}`); error = ''; } catch (e) { error = wrong(e); } again(); };
  const forget = async (f) => {
    if (!await sure({ title: 'Forget this?', text: `“${f.fact}” The works that come will not know it, and the same fact does not come back by itself.`, yes: 'Forget it' })) return;
    press.run('forget', async () => { if (await change('forget', `${place}/forget/${enc(project)}/${f.n}`, { what: `Forget fact ${f.n} of ${project}` }) === GIVEN_UP) return; toast('Forgotten'); await read(); });
  };
  const fact = (f) => h('li', { key: f.n }, h('div', { class: 'grow' }, h('p', {}, f.fact), h('p', { class: 'soft small' }, 'From ', h('code', {}, f.from), ', ', age(f.at, { after: ' ago' }), f.used ? [', last used ', age(f.used, { after: ' ago' })] : ', not used yet'), f.outside && h('p', { class: 'small outside' }, icon('out'), 'It comes from outside this project: nobody here wrote it')),
    may && h('button', { type: 'button', class: 'quiet round', 'aria-label': `Forget: ${f.fact}`, title: 'Forget this', disabled: press.busy !== null, onclick: () => forget(f) }, icon('trash')));
  const closed = open((b) => {
    box = b; if (!all) return error ? wrongLine(error, 'memory-lost') : loading(3);
    return [press.error && wrongLine(press.error, 'memory-wrong'), error && wrongLine(error, 'memory-lost'), all.facts.length === 0 ? empty('choose', 'Nothing yet', all.led ? 'What one work learns that would serve the next ones is kept here.' : 'No model leads the works of this project, so none keeps anything here.')
      : [h('p', { class: 'soft' }, 'What one work left for the next ones. It is read as a fact, and gives no order.'), h('ul', { class: 'facts-kept', role: 'list' }, all.facts.map(fact))]];
  }, { title: `${project}: what it remembers`, wide: true });
  await read(); return closed;
};
