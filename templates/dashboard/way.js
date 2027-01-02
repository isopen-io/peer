// The graph of a task: what is done, where it is, each way back with how often it was taken, and the box that sends it back.
// The graph of a project's issues: what holds what.
import { open, toast, wrongLine } from './boxes.js';
import { h, out } from './dom.js';
import { layout, limitsOf, saidOf } from './graph.js';
import { icon } from './icons.js';
import { exact, loading, presser } from './pieces.js';
import { call, change, GIVEN_UP, redraw, wrong } from './store.js';
import { legOf, stepName, turnLine } from './mind-words.js';
import { drawMind, drawTell } from './mind.js';
import { many, sentence, spent } from './words.js';

const enc = encodeURIComponent; const times = (n) => many(n, 'time');

// --- the drawing ------------------------------------------------------------------------------------
const tip = ([x, y, way]) => (way === 'up' ? `${x},${y} ${x - 4},${y + 7} ${x + 4},${y + 7}` : `${x},${y} ${x + 7},${y - 4} ${x + 7},${y + 4}`);
const taken = (a) => (a.times === 0 ? 'open' : a.person === a.times ? 'taken yours' : a.mind === a.times ? 'taken minds' : 'taken');
// `id`: where it stands, measured to fit; `again` draws it once more as soon as that is known. Null for an instance that
// does not give its graph, or a task that left it.
// `foreseen`: the steps of the flow, when its mind took others: those are then drawn apart.
export const drawGraph = ({ graph, walk, stage, stopped, attempt, tries, foreseen = [] }, id, again = redraw) => {
  if (!graph?.nodes.some((n) => n.name === stage)) return null;
  const width = document.getElementById(id)?.clientWidth || 320; const g = layout(graph, walk, Math.max(240, width)); const at = g.nodes.findIndex((n) => n.name === stage);
  const under = (n, i) => {
    const s = walk?.steps[n.name]; const most = n.asked && (s ? ` of ${n.tries}` : g.tight ? `≤ ${n.tries}` : `up to ${n.tries}`);
    // What a production makes is counted by thing, not by time.
    if (n.count > 0) return i === at && stopped ? 'stopped' : `${s?.ready ?? 0} of ${n.count}`;
    if (i === at && stopped) return n.w < 60 ? 'halted' : 'stopped'; if (i === at && attempt) return `${g.tight ? '' : 'try '}${attempt} of ${tries}`; if (n.does === 'approve' || n.name === 'open') return i === at && !g.tight ? 'your turn' : 'you';
    if (most) return s ? `${s.times}${most}` : most; if (g.tight && s?.times > 1) return `${s.times}×`; return s ? `${s.times > 1 ? `${s.times}× · ` : ''}${spent(s.seconds * 1000)}` : !n.sometimes ? '' : i < at ? (g.tight ? 'unused' : 'not needed') : g.tight ? 'maybe' : 'if needed';
  };
  // A sign before every name, or before none: some of them would look as if they had not been done. One that was not needed was not done.
  const signs = g.nodes.every((n) => n.w >= (n.name.length + 2) * 8 + 8); const passed = (n, i) => n.done ?? (i < at && !(n.sometimes && walk && !walk.steps[n.name]));
  const node = (n, i) => {
    const low = under(n, i); const x = n.x + n.w / 2; const done = passed(n, i); const sign = i === at ? (stopped ? '■ ' : '') : done ? '✓ ' : ''; const own = foreseen.length > 0 && !foreseen.includes(n.name);
    return h('g', { key: n.name, class: `${i === at ? (stopped ? 'halt' : 'now') : done ? 'done' : 'ahead'}${own ? ' own' : ''}` }, h('rect', { x: n.x, y: n.y, width: n.w, height: n.h, rx: 10 }), h('text', { key: 'name', x, y: n.y + (low ? 21 : 30) }, `${signs ? sign : ''}${n.name}`), low && h('text', { key: 'under', class: 'sub', x, y: n.y + 40 }, low));
  };
  // What was never taken is drawn first, under the rest.
  const arcs = [...g.arcs].sort((a, b) => a.times - b.times); const name = (a) => `${a.from} ${a.to}`;
  return h('div', { class: 'graph', id, key: id, born: () => queueMicrotask(again) }, h('svg', { width: g.width, height: g.height, viewBox: `0 0 ${g.width} ${g.height}`, role: 'img', 'aria-label': saidOf(graph, walk, stage) },
    g.lines.map((l) => h(l.d ? 'path' : 'line', l)), g.groups.map((r) => h('rect', { class: 'group', x: r.x, y: r.y, width: r.w, height: r.h, rx: 12 })),
    arcs.map((a) => h('g', { key: `arc ${name(a)}` }, h('path', { d: a.d, class: taken(a) }), h('polygon', { points: tip(a.tip), class: a.times ? taken(a) : undefined }))),
    g.nodes.map(node), arcs.filter((a) => a.label).map((a) => h('text', { key: `count ${name(a)}`, class: `count ${taken(a)}`, x: a.lx, y: a.ly }, a.label))));
};

// --- one task ---------------------------------------------------------------------------------------
const WAYS = { plan: 'The plan, the tests and the code are written again from the issue. What was written stays in the history of the branch.', test: 'The plan stays. The tests and the code are written again.', code: 'The tests stay. The code is corrected, and every check and review judges it again.' };
const BY = { back: 'sent back to', restart: 'started again from', replan: 'planned again from', again: 'judged again from', person: 'sent back by you to', mind: 'sent back by its mind to', turn: 'its mind chose what comes next,', amend: 'its text was rewritten, back to', round: 'seen again, and another way from', try: 'made again' };
const facts = ({ graph, walk, url, trail: legs = [] }) => [
  limitsOf(graph).length > 0 && h('p', { key: 'limits', class: 'soft' }, `Loops: ${limitsOf(graph).join('; ')}.`),
  h('p', { key: 'time' }, h('strong', {}, spent(walk.seconds * 1000)), ' of work', walk.returns > 0 ? `, ${times(walk.returns)} back` : ', without going back', walk.seconds > 0 && walk.returns > 0 && `: ${Math.round((100 * walk.again) / walk.seconds)} % of the time went into steps played again`, url && [' · ', out(url, 'Pull request')]),
  // Move by move, the list below says more.
  legs.length === 0 && walk.moves.some((m) => BY[m.by]) && h('ul', { class: 'soft', role: 'list' }, walk.moves.filter((m) => BY[m.by]).map((m) => h('li', { key: `${m.from} ${m.to} ${m.by}` }, m.by === 'try' ? `${m.from}: made again ${times(m.times)}` : `${m.from}: ${BY[m.by]} ${m.to}, ${times(m.times)}`))),
];
// Each move, and who chose it. The last ones are enough to follow it: the older ones come when they are asked for.
const LAST = 6;
const trail = (t, all, more) => {
  const legs = t.trail ?? []; if (legs.length === 0) return null; const turn = turnLine(t.foreseen ?? [], t.graph.nodes); const shown = all ? legs : legs.slice(-LAST); const before = legs.length - shown.length;
  return [turn && h('p', { key: 'turn', class: 'turned' }, icon('choose'), h('span', {}, `${turn}.`)), before > 0 && h('button', { type: 'button', class: 'quiet', key: 'more', onclick: more }, icon('up'), `Show the ${before} before`),
    h('ol', { class: 'trail', role: 'list', key: 'trail', 'aria-label': 'The way it went' }, shown.map((leg, i) => { const l = legOf(leg); return h('li', { key: before + i, 'data-who': l.who }, icon(l.icon), h('div', {}, h('p', {}, h('strong', {}, sentence(leg.to ? stepName(leg.to) : `After ${stepName(leg.from)}`)), h('span', { class: 'soft' }, ` · ${l.text}`)), leg.why && h('p', { class: 'soft small' }, sentence(leg.why)))); }))];
};
// `may`: whether this person may send it back or try it again.
export const openWay = async ({ instance, project, number, name, may }) => {
  const place = `/instances/${enc(instance)}`; const task = `${enc(project)}/${enc(number)}`; const what = `${project} ${name}`;
  let t = null; let error = ''; let box = null; let there = true; let wake = () => {}; let mind = null; let look = null; let all = false; const work = { instance, project, number, name };
  const again = () => { if (there) box?.redraw(); };
  const press = presser(again); const field = (id) => box.node.querySelector(id);
  const act = (action, body, said, after) => press.run(action, async () => { if (await change(action, `${place}/${action}/${task}`, { body, what: `${{ back: 'Send back', hold: 'Stop' }[action] ?? 'Retry'} ${what}` }) === GIVEN_UP) return; toast(said); after?.(); wake(); });
  const send = (e) => {
    e.preventDefault(); const words = field('#way-words');
    if (words.value.trim() === '') { press.error = 'Say what is wrong first: the next session gets nothing else from you.'; again(); words.focus(); return; }
    act('back', { to: field('#way-to').value, words: words.value }, `${what} goes back between two steps`, () => { words.value = ''; });
  };
  // Not once its pull request is open: there, closing it is the answer.
  const works = () => !t.stopped && t.ways.length > 0 && t.stage !== 'open';
  const halt = () => act('hold', { words: field('#way-words').value }, `${what} stops within seconds, or once the check under way has ended`, () => { field('#way-words').value = ''; });
  const form = () => {
    const ways = [...t.ways].reverse(); const kinds = Object.fromEntries(t.graph.nodes.map((n) => [n.name, n.kind])); const to = field('#way-to')?.value; const busy = press.busy !== null;
    return [ways.length > 0 && h('form', { class: 'way-form', key: 'back', onsubmit: send }, h('h2', {}, 'Send it back'),
      h('label', { for: 'way-to' }, 'To which step'), h('select', { id: 'way-to', onchange: again, 'aria-describedby': 'way-what' }, ways.map((w) => h('option', { key: w, value: w }, w))), h('p', { class: 'soft small', id: 'way-what' }, WAYS[kinds[ways.includes(to) ? to : ways[0]]]),
      h('label', { for: 'way-words' }, 'What is wrong, in your words'), h('textarea', { id: 'way-words', rows: 3, maxlength: 4000, 'aria-describedby': 'way-wrong' }), wrongLine(press.error, 'way-wrong'),
      h('div', { class: 'row end' }, works() && h('button', { type: 'button', disabled: busy, onclick: halt }, icon('stopped'), 'Stop this task'), t.retry && h('button', { type: 'button', disabled: busy, onclick: () => act('retry', {}, 'It will be taken again at the same step') }, icon('retry'), 'Try again as it is'), h('button', { class: 'main', disabled: busy }, icon('back'), press.busy === 'back' ? 'One moment' : 'Send back'))),
    ways.length === 0 && t.retry && h('div', { class: 'row end', key: 'retry' }, wrongLine(press.error, 'way-wrong'), h('button', { type: 'button', class: 'main', disabled: busy, onclick: () => act('retry', {}, 'It will be taken again at the same step') }, icon('retry'), 'Try again as it is'))];
  };
  // Two looks at the same work: the steps it went through, and what its mind thought of each.
  const looks = () => {
    if (!mind || (mind.moments.length === 0 && !mind.led)) return null; look ??= mind.waits ? 'mind' : 'way';
    return h('div', { class: 'segments', key: 'looks', role: 'group', 'aria-label': 'What to look at' }, [['way', 'The way it went'], ['mind', mind.waits ? 'It asks you' : 'What it decided']].map(([id, word]) => h('button', { type: 'button', key: id, 'aria-pressed': String(look === id), onclick: () => { look = id; press.error = ''; again(); } }, word)));
  };
  const inside = (b) => {
    box = b;
    if (!t) return error ? wrongLine(error, 'way-lost') : loading(2);
    return [t.title && h('p', { class: 'way-title', key: 'title' }, t.title), error && wrongLine(error, 'way-lost'),
      t.stopped && !mind?.waits && h('div', { class: 'note', 'data-tone': 'bad', key: 'why' }, icon('stopped'), h('div', {}, t.stopped.map((l, i) => h('p', { key: i }, sentence(l))))),
      t.approval && h('p', { class: 'soft', key: 'approval' }, 'It waits for your approval, on the machine: "peer status" shows what to read, then the command.'), t.sent && h('p', { class: 'soft', key: 'sent' }, 'It goes back as soon as the step under way ends.'),
      looks(), look === 'mind' && mind ? [drawMind(work, mind, again) ?? h('p', { class: 'soft', key: 'quiet' }, 'Nothing was decided yet.'), drawTell(work, mind, { may, press, again, stopped: Boolean(t.stopped), done: () => wake(), look: 'way-form' })] : [drawGraph(t, 'way-graph', again), facts(t), trail(t, all, () => { all = true; again(); }), may && form()]];
  };
  const closed = open(inside, { title: what, wide: 'roomy', firm: may }).then(() => { there = false; wake(); });
  while (there) {
    // A machine whose Peer is older than this page, or a large request, has no mind to show: the way is enough.
    const [way, thought] = await Promise.allSettled([call(`${place}/graphs/${task}`), call(`${place}/mind/${task}`)]);
    if (way.status === 'fulfilled') { t = way.value; error = ''; } else error = wrong(way.reason); if (thought.status === 'fulfilled') mind = thought.value;
    again(); await new Promise((done) => { const timer = setTimeout(done, 3000); wake = () => { clearTimeout(timer); done(); }; });
  }
  return closed;
};
addEventListener('resize', () => redraw());

// --- the issues of a project ------------------------------------------------------------------------
const id = (n) => `#${n}`; const MOST = 60;
const drawMap = (g) => {
  const waves = [...new Set(g.issues.map((i) => i.wave))].filter((w) => w !== null).sort((a, b) => a - b); const long = g.longest.length > 1 ? g.longest : [];
  const card = (i) => h('li', { key: i.number, 'data-long': long.includes(i.number) ? '' : undefined }, h('p', {}, h('span', { class: 'id' }, id(i.number)), ' ', i.title),
    i.needs.length + i.behind > 0 && h('p', { class: 'soft small' }, [i.needs.length > 0 && `waits for ${i.needs.map(id).join(', ')}`, i.behind > 0 && `holds up ${many(i.behind, 'other')}`].filter(Boolean).join(' · ')));
  const group = (title, items) => items.length > 0 && h('section', { key: title }, h('h2', {}, `${title} (${items.length})`), h('ul', { role: 'list' }, items.slice(0, MOST).map(card)), items.length > MOST && h('p', { class: 'soft' }, `and ${items.length - MOST} more`));
  return h('div', { class: 'waves' }, g.circles.length > 0 && h('div', { class: 'note', 'data-tone': 'bad' }, icon('alert'), h('p', {}, `${g.circles.map(id).join(', ')} wait for each other, so none will ever start. Correct their "Depends on".`)),
    long.length > 0 && h('p', {}, h('strong', {}, 'Longest row: '), long.map(id).join(' → '), '. Peer takes its first issue before others of the same rank.'),
    waves.map((w) => group(w === 0 ? 'Wait for nobody' : w === 1 ? 'After one other' : `After ${w} others in a row`, g.issues.filter((i) => i.wave === w).sort((a, b) => b.chain - a.chain || a.number - b.number))),
    group('Held by a circle', g.issues.filter((i) => i.wave === null)), g.at && h('p', { class: 'soft small' }, `Read on ${exact(g.at)}, from the lines "Depends on" of the open issues.`));
};
export const openMap = async (instance, project) => {
  let g = null; let error = ''; let box = null;
  const closed = open((b) => { box = b; return g ? drawMap(g) : error ? wrongLine(error, 'map-lost') : loading(3); }, { title: `${project}: what holds what`, wide: true });
  try { g = await call(`/instances/${enc(instance)}/graphs/${enc(project)}`); } catch (e) { error = wrong(e); }
  box.redraw(); return closed;
};
