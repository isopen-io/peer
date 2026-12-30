// WHAT YOU SEE of the work, as text. No input or output here: the loop gathers the facts, this file words them.

import { exact, KIND_WORDS, nameOf } from './rules.mjs';

// Logs hold what a model or a program printed: nothing in them may drive the terminal.
export const plain = (text) => text.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(\u0007|\u001b\\)?/g, '').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim();
export const spent = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
};

// A pull request that may merge by itself says why it has not. Peer goes on with other work meanwhile.
export const redSince = (t) => `merged by itself, and the CI of ${t.merged.base} is red since: ${t.merged.red}`;
const pull = (t) => (t.merged ? redSince(t) : [`pull request to read: ${t.url}`, ...(t.merging?.holds ?? []).map((h) => `    not merged by itself: ${plain(h)}`), ...(t.elsewhere?.says ?? []).map((l) => `    not judged here: ${plain(l)}`)].join('\n'));
export const mergesLater = (t) => t.stage === 'open' && !t.stopped && Boolean((t.merged && !t.merged.red) || (t.merging?.waits && !(t.merging.holds?.length > 0)));

const working = (now, at) => {
  if (!now) return ['NOW', '  nothing is running'];
  if (!now.number) return ['NOW', '  a command is using the model'];
  const attempt = now.attempt ? `, attempt ${now.attempt} of ${now.tries}` : '';
  const usual = now.usual ? ` (${spent(now.usual * 1000)} last time)` : '';
  return ['NOW',
    `  ${now.project} ${nameOf(now.number)}  ${plain(now.title ?? '')}`,
    `  ${now.stage}${attempt}, for ${spent(at - now.stageSince)}`,
    `  ▸ ${now.doing}, for ${spent(at - now.since)}${usual}`,
    ...(now.last ? [`    ${now.last}`] : [])];
};
// The approval comes from what the native gate recorded, never from words found in a reason, and it says what is known.
const why = (task) => {
  const { reason = '', native, assets } = task.stopped;
  if (assets) return [`your approval, to make ${assets.list.length} file(s) with the generators you installed:`, ...assets.list.map((l) => `    + ${exact(l)}`), '    if you accept:', `    peer run ${task.number} -p ${task.project} --assets ${assets.hash}`, `    to change the list: ${assets.file}`].join('\n');
  if (!native) return `stopped at ${task.stage}: ${plain(reason.split('\n')[0])}`;
  return [
    native.suspect.length > 0 ? 'your approval, WITH CARE: these lines reach outside an app' : 'your approval, to run its native suite outside the sandbox',
    ...native.suspect.map((l) => `    ! ${exact(l)}`),
    ...(native.more > 0 ? [`    ! … and ${native.more} more lines like these, not shown: read the whole change`] : []),
    '    read:', `    git -C ${task.clone} diff --text --no-ext-diff ${native.base.slice(0, 10)} ${native.head.slice(0, 10)}`,
    '    then, if you accept:', `    peer run ${task.number} -p ${task.project} --native ${native.head}`,
  ].join('\n');
};

const already = ({ number, project, stopped: { delivered: d } }) => [
  plain(d.reason),
  `    ${[d.commits.map((c) => c.slice(0, 10)).join(', '), `${d.witnesses.length} test file(s) pass`, ...(d.named ? [] : ['no commit names this issue'])].join(' · ')}`,
  ...d.left.map((l) => `    left: ${plain(l)}`),
  `    peer close ${number} -p ${project}`,
].join('\n');

const going = (deliver, p) => Boolean(deliver) && deliver.sha256 === p.sha256;
const coming = (r) => r.production?.step === 'approved' && going(r.deliver, r.production);
// A film or a track, from its folder: who has the next move, and how.
export const yours = (p) => Boolean(p.stopped) || ['changed', 'finished'].includes(p.step);
export const productionText = ({ number, kind, deliver }, p, project) => {
  if (p.stopped) return `${KIND_WORDS[kind]} stopped: ${plain(p.stopped.split('\n')[0])}; correct ${p.folder}/production.yaml and peer approve ${number} -p ${project}, or peer retry ${number} -p ${project}`;
  return exact({
    changed: () => `${plain(p.why.split('\n')[0])}: read ${p.folder}/production.yaml, then peer approve ${number} -p ${project}`,
    finished: () => `${KIND_WORDS[kind]} to ${kind === 'film' ? 'watch' : 'listen to'}: ${p.file}, then peer approve ${number} -p ${project}${p.takes?.length > 1 ? ` [--take ${p.takes.join('|')}]` : ''}`,
    approved: () => `${KIND_WORDS[kind]}: ${p.file}${going(deliver, p) ? `, goes to ${deliver.to} by a pull request` : ''}`,
    studio: () => `${KIND_WORDS[kind]}${p.hours ? `, made from ${p.hours.replace('-', ' to ')} h` : ''}`,
  }[p.step]());
};

// Several tasks at the same minute: where each works, and what nobody else may touch meanwhile.
const takes = ({ writes: w }) => (!w ? 'reads and plans' : w.all ? 'takes the whole project' : `takes ${[...w.zones, ...w.files].slice(0, 6).map(plain).join(', ')}`);
const slotLine = (s) => `  slot ${s.slot}  ${s.project} ${nameOf(s.number)}  at ${s.stage}, ${takes(s)}${s.waiting ? `, ${plain(s.waiting)}` : s.doing ? `  ▸ ${plain(s.doing)}` : ''}`;
export const statusText = ({ engine, loop, paused, hindrances = [], now, projects, slots = [] }, { at = Date.now(), width = 160 } = {}) => {
  const all = projects.flatMap((p) => p.tasks.map((t) => ({ ...t, project: p.name, clone: p.clone })));
  const mine = (t) => [now, ...slots].some((n) => n?.number === t.number && n?.project === t.project);
  const there = all.filter((t) => t.stopped?.delivered);
  const waiting = all.filter((t) => !there.includes(t) && (t.stopped || (t.stage === 'open' && !mergesLater(t))));
  const queue = all.filter((t) => !t.stopped && !['open', 'closed'].includes(t.stage) && !mine(t));
  const closed = all.filter((t) => t.stage === 'closed' && !t.stopped);
  const said = projects.flatMap((p) => (p.requests ?? []).filter((r) => !r.production && !p.tasks.some((t) => t.number === r.number)).map((r) => ({ ...r, project: p.name })));
  const talk = (r) => `peer talk ${r.number} -p ${r.project}`;
  const answers = { asks: (r) => `asks you ${r.questions.length} question(s): ${talk(r)}`, proposed: (r) => `proposes "${plain(r.proposal.title)}": ${talk(r)}`, failed: (r) => `could not be answered: ${talk(r)}` };
  const later = { thinking: () => 'your message, answered between two steps', accepted: (r) => `accepted, goes next: ${plain(r.proposal.title)}` };
  const those = (words) => said.filter((r) => words[r.status] && !mine(r)).map((r) => line(r, words[r.status](r)));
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
    ...working(now, at),
    ...group('AT THE SAME TIME', slots.map(slotLine)),
    ...group('WAITING FOR YOU', [...those(answers), ...productions(yours), ...waiting.map((t) => line(t, t.stopped ? why(t) : pull(t)))]),
    ...group('ALREADY DELIVERED, TO CLOSE', there.map((t) => line(t, already(t)))),
    ...group('UNDER WAY, WAITING FOR ITS TURN', [...those(later), ...productions((p, r) => !yours(p) && (p.step === 'studio' || coming(r))), ...all.filter(mergesLater).map((t) => line(t, t.merged ? `merged by itself, closes once the CI is green on ${t.merged.base}: ${t.url}` : `merges by itself once its CI is green: ${t.url}\n    waits: ${plain(t.merging.waits)}`)), ...queue.map((t) => line(t, `at ${t.stage}  ${t.branch ?? ''}${t.waits ? `\n    ${plain(t.waits)}` : ''}`))]),
    ...group('DONE', [...productions((p, r) => p.step === 'approved' && !coming(r)), ...closed.map((t) => line(t, t.url ?? ''))]),
    ...projects.flatMap((p) => ['', `${p.name}  ${p.repo}@${p.base}${p.enabled ? '' : '  (disabled)'}`, `  ${p.settings}`]),
    '', 'peer logs <issue> shows a task in detail; peer status --watch stays up to date.',
  ].flatMap((l) => l.split('\n')).map((l) => ([...l].length > width && !/^    (peer run|git -C|!|\+) /.test(l) ? `${[...l].slice(0, width - 1).join('')}…` : l)).join('\n');
};
