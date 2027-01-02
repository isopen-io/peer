// WHAT YOU SEE of the work in the terminal: `statusText` words the facts that the loop gathers, `status` shows them.

import { machine, stop } from '../../config.mjs';
import { sleep } from '../../host.mjs';
import { picture } from '../../loop.mjs';
import { standWords } from '../../pieces.mjs';
import { exact, nameOf } from '../../rules.mjs';
import { going, mergesLater, plain, productionText, readNextLine, redSince, specialistLine, spent, yours } from '../../status.mjs';

const pull = (t) => (t.merged ? redSince(t) : [`pull request to read: ${t.url}`, ...(specialistLine(t) ? [`    ${specialistLine(t)}`] : []), ...(t.merging?.holds ?? []).map((h) => `    not merged by itself: ${plain(h)}`), ...(t.elsewhere?.says ?? []).map((l) => `    not judged here: ${plain(l)}`)].join('\n'));
// Who chose where it goes: the model that leads the work, or the flow when nobody answered (src/mind/).
const chose = ({ chosen, undecided, last }) => (undecided ? [`its mind decides what comes after "${plain(last?.step ?? '')}"`] : chosen?.to ? [chosen.by === 'mind' ? `"${plain(chosen.to)}" was chosen by its mind: ${plain(chosen.why)}` : `"${plain(chosen.to)}" follows by the flow: ${plain(chosen.why)}`] : []);
const working = (now, at, task) => {
  if (!now) return ['NOW', '  nothing is running'];
  if (!now.number) return ['NOW', '  a command is using the model'];
  const attempt = now.attempt ? `, attempt ${now.attempt} of ${now.tries}` : '';
  const usual = now.usual ? ` (${spent(now.usual * 1000)} last time)` : '';
  return ['NOW',
    `  ${now.project} ${nameOf(now.number)}  ${plain(now.title ?? '')}`,
    `  ${now.stage}${attempt}, for ${spent(at - now.stageSince)}`,
    `  ▸ ${now.doing}, for ${spent(at - now.since)}${usual}`,
    ...(task?.chosen && !task.undecided ? chose(task).map((l) => `    ${l}`) : []),
    ...(now.last ? [`    ${now.last}`] : [])];
};
// The approval comes from what the native gate recorded, never from words found in a reason, and it says what is known.
const why = (task) => {
  const { reason = '', native, assets, script } = task.stopped;
  if (script) return ['your approval, to run a program on this computer, outside the sandbox:', `    $ ${exact(script.run)}`, `    to: ${exact(script.why)}`, `    read it: ${script.folder}  (${script.files.slice(0, 8).map(exact).join(', ')})`, '    if you accept that run:', `    peer run ${task.number} -p ${task.project} --script ${script.hash}`, '    if you do not, the work goes on without it:', `    peer run ${task.number} -p ${task.project} --script no`].join('\n');
  if (assets) return [`your approval, to make ${assets.list.length} file(s) with the generators you installed:`, ...assets.list.map((l) => `    + ${exact(l)}`), '    if you accept:', `    peer run ${task.number} -p ${task.project} --assets ${assets.hash}`, `    to change the list: ${assets.file}`].join('\n');
  if (task.stopped.question) return ['it asks you:', `    ${exact(task.stopped.question)}`, ...task.stopped.options.map((o, i) => `    ${i + 1}. ${exact(o)}`), `    peer tell ${task.number} -p ${task.project} "<your answer>"`].join('\n');
  if (!native) return `stopped at ${task.stage}: ${plain(reason.split('\n')[0])}`;
  return [
    native.suspect.length > 0 ? 'your approval, WITH CARE: these lines reach outside an app' : 'your approval, to run its native suite outside the sandbox',
    ...native.suspect.map((l) => `    ! ${exact(l)}`),
    ...(native.more > 0 ? [`    ! … and ${native.more} more lines like these, not shown: read the whole change`] : []),
    '    read:', `    git -C ${task.clone} diff --text --no-ext-diff ${native.base.slice(0, 10)} ${native.head.slice(0, 10)}`,
    '    then, if you accept:', `    peer run ${task.number} -p ${task.project} --native ${native.head}`,
  ].join('\n');
};

// What the mind of a goal asks, and what a neighbour at work asks: the rest goes on meanwhile.
const goalAsks = ({ number, project, goal: { asks: { question, options } } }) => ['its mind asks you:', `    ${exact(question)}`, ...options.map((o, i) => `    ${i + 1}. ${exact(o)}`), `    peer tell ${number}${project ? ` -p ${project}` : ''} "<your answer>"`].join('\n');
const neighbourAsks = (q) => [`${plain(q.to)}, which makes it, asks you:`, ...exact(q.as ?? q.words).split('\n').slice(0, 12).map((l) => `    ${l}`), ...(q.as ? [`    its own words: peer team`] : []), `    peer team answer ${q.offer} ${q.number} "<your answer>"`].join('\n');
const already = ({ number, project, stopped: { delivered: d } }) => [
  plain(d.reason),
  `    ${[d.commits.map((c) => c.slice(0, 10)).join(', '), `${d.witnesses.length} test file(s) pass`, ...(d.named ? [] : ['no commit names this issue'])].join(' · ')}`,
  ...d.left.map((l) => `    left: ${plain(l)}`),
  `    peer close ${number} -p ${project}`,
].join('\n');

const coming = (r) => r.production?.step === 'approved' && going(r.deliver, r.production);

// Several tasks at the same minute: where each works, and what nobody else may touch meanwhile.
const takes = ({ writes: w }) => (!w ? 'reads and plans' : w.all ? 'takes the whole project' : `takes ${[...w.zones, ...w.files].slice(0, 6).map(plain).join(', ')}`);
const slotLine = (s) => `  slot ${s.slot}  ${s.project} ${nameOf(s.number)}  at ${s.stage}, ${takes(s)}${s.waiting ? `, ${plain(s.waiting)}` : s.doing ? `  ▸ ${plain(s.doing)}` : ''}`;
export const statusText = ({ engine, loop, paused, hindrances = [], now, projects, slots = [] }, { at = Date.now(), width = 160 } = {}) => {
  const all = projects.flatMap((p) => p.tasks.map((t) => ({ ...t, project: p.name, clone: p.clone })));
  const mine = (t) => [now, ...slots].some((n) => n?.number === t.number && n?.project === t.project);
  const there = all.filter((t) => t.stopped?.delivered);
  const waiting = all.filter((t) => !there.includes(t) && !t.stopped?.with && (t.stopped || (t.stage === 'open' && !mergesLater(t))));
  const queue = all.filter((t) => !t.stopped && !['open', 'closed'].includes(t.stage) && !mine(t));
  const closed = all.filter((t) => t.stage === 'closed' && !t.stopped);
  const said = projects.flatMap((p) => (p.requests ?? []).filter((r) => !r.production && !p.tasks.some((t) => t.number === r.number)).map((r) => ({ ...r, project: p.name })));
  const stands = ({ goal, piece }) => (goal ? (goal.pieces.length > 0 ? standWords(goal.pieces) : 'accepted, its pieces are opened next') : piece?.held ? `waits for ${piece.of}, which is stopped` : piece?.state === 'blocked' ? 'cannot start, what it needs will not come' : piece?.state === 'left behind' ? 'left out, what it needs could not be done: another way is taken' : piece?.waits.length > 0 ? `starts after ${piece.waits.join(', ')}` : 'accepted, goes next');
  const talk = (r) => `peer talk ${r.number} -p ${r.project}`;
  const answers = { asks: (r) => `asks you ${r.questions.length} question(s): ${talk(r)}`, proposed: (r) => `proposes "${plain(r.proposal.title)}": ${talk(r)}`, failed: (r) => `could not be answered: ${talk(r)}` };
  const later = { thinking: () => 'your message, answered between two steps', accepted: (r) => `${stands(r)}: ${plain(r.proposal.title)}` };
  const those = (words) => said.filter((r) => words[r.status] && !mine(r) && !r.goal?.over).map((r) => line(r, words[r.status](r)));
  const made = projects.flatMap((p) => (p.requests ?? []).filter((r) => r.production && !mine({ ...r, project: p.name }) && !(coming(r) && p.tasks.some((t) => t.number === r.number))).map((r) => ({ ...r, project: p.name })));
  // Approved, and asked for in the repository: its task tells the rest once it has started.
  const productions = (test) => made.filter((r) => test(r.production, r)).map((r) => line(r, `${plain(r.proposal.title)}  ${productionText(r, r.production, r.project)}`));
  const line = (t, text) => `  ${t.project} ${nameOf(t.number)}  ${text}`;
  const group = (title, list) => (list.length > 0 ? ['', title, ...list] : []);
  // Why it waits, since when, and what ends it. A loop that is off has seen nothing lately.
  const held = [
    ...(typeof paused === 'string' ? [`  paused: ${plain(paused)}; "peer resume" to go on`] : []),
    ...(loop === 'off' ? [] : hindrances.map((h) => `  ${plain(h.text)}, for ${spent(at - h.since)}: ${plain(h.remedy)}`)),
  ];
  return [
    `engine ${engine} · loop ${loop}${paused ? ' (paused)' : ''}`, ...held, '',
    ...working(now, at, all.find((t) => t.number === now?.number && t.project === now?.project)),
    ...group('AT THE SAME TIME', slots.map(slotLine)),
    ...group('WAITING FOR YOU', [...projects.flatMap((p) => [...(p.requests ?? []).filter((r) => r.goal?.asks).map((r) => line({ ...r, project: p.name }, goalAsks(r))), ...(p.asked ?? []).filter((q) => q.up).map((q) => line({ number: q.piece, project: p.name }, neighbourAsks(q)))]), ...those(answers), ...productions(yours), ...waiting.map((t) => line(t, t.stopped ? why(t) : pull(t)))]),
    ...group('ALREADY DELIVERED, TO CLOSE', there.map((t) => line(t, already(t)))),
    ...group('UNDER WAY, WAITING FOR ITS TURN', [...those(later), ...productions((p, r) => !yours(p) && (p.step === 'studio' || coming(r))), ...all.filter(mergesLater).map((t) => line(t, t.merged ? `merged by itself, closes once the CI is green on ${t.merged.base}: ${t.url}` : `${readNextLine(t) ?? `merges by itself once its CI is green: ${t.url}`}\n    waits: ${plain(t.merging.waits)}`)), ...queue.map((t) => line(t, `at ${t.stage}  ${t.branch ?? ''}${t.waits ? `\n    ${plain(t.waits)}` : ''}${chose(t).map((l) => `\n    ${l}`).join('')}${t.hard ? `\n    all its tries are used: what holds it is seen again${t.again?.length > 0 ? `, round ${t.again.length + 1}` : ''}` : t.again?.length > 0 ? `\n    round ${t.again.length}, held by: ${plain(t.again.at(-1).difficulty).slice(0, 200)}` : ''}`))]),
    ...group('DONE', [...productions((p, r) => p.step === 'approved' && !coming(r)), ...said.filter((r) => r.goal?.over && r.status === 'accepted').map((r) => line(r, `${plain(r.proposal.title)}  ${standWords(r.goal.pieces)}`)), ...closed.map((t) => line(t, t.url ?? ''))]),
    ...projects.flatMap((p) => ['', `${p.name}  ${p.repo}@${p.base}${p.enabled ? '' : '  (disabled)'}`, `  ${p.settings}`]),
    '', 'peer logs <issue> shows a task in detail; peer status --watch stays up to date.',
  ].flatMap((l) => l.split('\n')).map((l) => ([...l].length > width && !/^    (peer run|git -C|!|\+) /.test(l) ? `${[...l].slice(0, width - 1).join('')}…` : l)).join('\n');
};

export const status = async ({ watch = false } = {}) => {
  if (Object.keys(machine().projects).length === 0) stop('no project yet: peer init "My project", or peer init owner/name');
  if (!watch || !process.stdout.isTTY) return console.log(statusText(picture()));
  for (;;) {
    let text; try { text = statusText(picture(), { width: process.stdout.columns }); } catch (e) { text = e.message; }
    process.stdout.write(`\u001b[H\u001b[2J${text}\n\nCtrl-C to leave; Peer goes on.\n`);
    await sleep(2000);
  }
};
