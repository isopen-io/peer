// The page of the dashboard. Everything it shows was written by a project, a model or a person: it only ever becomes text.
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const { data = {}, ...rest } = props; const made = Object.assign(document.createElement(tag), rest);
  Object.assign(made.dataset, data); made.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false)); return made;
};
const out = (url, text) => el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', textContent: text });

// The key comes after the #, which no request carries. It is taken out of the address bar, and lives as long as this tab.
const KEY = 'peer-key';
const takeKey = () => { const k = location.hash.slice(1); if (k.length < 32) return; sessionStorage.setItem(KEY, k); history.replaceState(null, '', location.pathname); };
takeKey();
addEventListener('hashchange', () => { takeKey(); refresh(); });

class Failed extends Error { constructor(code, message) { super(message); this.code = code; } }
const call = async (path, { body, code, signal } = {}) => {
  const r = await fetch(path, {
    method: body ? 'POST' : 'GET', signal: signal ?? AbortSignal.timeout(20_000), body: body && JSON.stringify(body),
    headers: { authorization: `Bearer ${sessionStorage.getItem(KEY)}`, ...(body ? { 'content-type': 'application/json' } : {}), ...(code ? { 'x-peer-code': code } : {}) },
  });
  const read = await r.json().catch(() => ({}));
  if (!r.ok) throw new Failed(r.status, read.error ?? `the answer was ${r.status}`);
  return read;
};

// --- time -------------------------------------------------------------------------------------------
let ahead = 0; // this clock, against the machine's
const spent = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); if (s < 60) return `${s} s`; const m = Math.floor(s / 60); if (m < 60) return `${m} min`; const h = Math.floor(m / 60); return h < 48 ? `${h} h ${String(m % 60).padStart(2, '0')}` : `${Math.floor(h / 24)} days`; };
const age = (since) => el('span', { data: { since } });
const tick = () => document.querySelectorAll('[data-since]').forEach((e) => { const t = spent(Date.now() - ahead - Number(e.dataset.since)); if (e.textContent !== t) e.textContent = t; });
setInterval(tick, 1000);

// --- the panels -------------------------------------------------------------------------------------
// A panel is drawn again only when what it says has changed: a selection, an open list and the focus stay.
const drawn = {};
const paint = (id, data, draw) => {
  const key = JSON.stringify(data); if (drawn[id] === key) return;
  drawn[id] = key; const box = $(id);
  const focus = box.contains(document.activeElement) ? document.activeElement.dataset.key : undefined;
  const opened = [...box.querySelectorAll('details[open]')].map((d) => d.dataset.key);
  box.replaceChildren(...[draw(data)].flat());
  box.querySelectorAll('details').forEach((d) => { d.open = opened.includes(d.dataset.key); });
  if (focus) [...box.querySelectorAll('[data-key]')].find((e) => e.dataset.key === focus)?.focus();
};
const soft = (...text) => el('p', { className: 'soft' }, ...text);
const list = (items, draw) => el('ul', { className: 'list' }, items.map((i) => el('li', {}, draw(i))));

const stages = ({ stage, stages: all }) => {
  const at = all.indexOf(stage); if (at < 0) return null;
  return el('ol', { className: 'stages', ariaLabel: 'Steps' }, all.map((s, i) => { const li = el('li', { className: i < at ? 'done' : '', textContent: s }); if (i === at) li.setAttribute('aria-current', 'step'); return li; }));
};
const working = (t) => (t.number === null ? [soft('A command is using the model.')] : [
  el('h3', {}, el('span', { className: 'id', textContent: `${t.project} ${t.name}` }), ' ', el('span', { className: 'text', textContent: t.title })),
  stages(t),
  el('p', {}, el('strong', { textContent: t.stage }), t.attempt ? `, attempt ${t.attempt} of ${t.tries}` : '', t.stageSince ? [', for ', age(t.stageSince)] : ''),
  t.doing && soft(el('span', { className: 'text', textContent: t.doing }), t.since ? [', for ', age(t.since)] : '', t.usual ? ` (${spent(t.usual * 1000)} last time)` : ''),
  t.last && el('p', { className: 'last text', textContent: t.last }),
]);
const drawNow = ({ now, loop, paused }) => (now.length > 0 ? now.map((t) => el('div', {}, working(t))) : [soft(loop === 'off' ? 'Nothing is running: the loop is off.' : paused ? 'Nothing is running: Peer is paused.' : 'Nothing is running. Peer looks for work again by itself.')]);
const drawHeld = ({ held, paused, loop, engine }) => list([
  ...(paused ? [{ text: typeof paused === 'string' && paused ? `Paused: ${paused}` : 'Paused', remedy: 'Resume, or "peer resume"' }] : []),
  ...(loop === 'off' ? [{ text: 'The loop is off', remedy: 'on the machine: "peer start"' }] : []),
  ...(engine === 'off' ? [{ text: 'The model server is off', remedy: 'on the machine: "peer start"' }] : []),
  ...held,
], (h) => [el('p', { className: 'text' }, el('strong', { textContent: h.text }), h.since ? [', for ', age(h.since)] : ''), soft(el('span', { className: 'text', textContent: h.remedy }))]);
const drawWaiting = (items) => (items.length === 0 ? soft('Nothing. Peer tells you when it needs you.') : list(items, (w) => el('div', { className: 'item' },
  el('div', {}, el('p', { className: 'id', textContent: `${w.project} ${w.name}` }), el('p', { className: 'text', textContent: w.text })),
  w.talk ? el('button', { type: 'button', textContent: 'Read', ariaLabel: `Read ${w.name}`, data: { key: `w ${w.project} ${w.number}` }, onclick: () => openTalk(w.project, w.number) }) : w.url ? out(w.url, 'Pull request') : null)));
const drawTask = (t) => el('p', { className: 'text' }, el('span', { className: 'id', textContent: `${t.name} ` }), t.stopped ? `stopped at ${t.stage}` : t.refused ? 'refused' : t.stage === 'closed' ? 'delivered' : t.stage === 'open' ? t.later ? 'merges by itself once its CI is green' : 'waits to be merged' : `at ${t.stage}`, t.url ? [' · ', out(t.url, 'pull request')] : '');
const WORDS = { thinking: 'Peer has not answered yet', asks: 'asks you', proposed: 'waits for your agreement', failed: 'could not be answered', accepted: 'accepted', cancelled: 'given up' };
const drawProjects = (projects) => (projects.length === 0 ? soft('No project yet. On the machine: peer init owner/name') : projects.map((p) => {
  const live = p.tasks.filter((t) => t.stage !== 'closed' || t.stopped); const done = p.tasks.filter((t) => !live.includes(t)).reverse();
  const talks = p.requests.filter((r) => r.status !== 'cancelled').reverse();
  const more = (key, title, items, draw) => items.length > 0 && el('details', { data: { key: `${key} ${p.name}` } }, el('summary', { textContent: `${title} (${items.length})`, data: { key: `${key}-s ${p.name}` } }), list(items.slice(0, 50), draw));
  return el('div', { className: 'project' }, el('h3', { textContent: p.name }), soft(el('span', { className: 'text', textContent: `${p.repo}@${p.base}${p.enabled ? '' : ', disabled'}` })),
    live.length > 0 ? list(live, drawTask) : null,
    more('talks', 'Requests', talks, (r) => el('button', { type: 'button', className: 'link', data: { key: `r ${p.name} ${r.number}` }, onclick: () => openTalk(p.name, r.number), textContent: `${r.number} ${r.title || 'no title'}: ${WORDS[r.status] ?? r.status}` })),
    more('done', 'Done', done, drawTask), live.length + done.length + talks.length === 0 ? soft('No task yet.') : null);
}));
const day = new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' });
const drawJournal = (all) => (all.length === 0 ? soft('Nothing yet.') : list(all, (j) => el('p', { className: 'text' }, el('span', { className: 'id', textContent: `${j.project} ${j.name} ` }), j.text, ' ', el('time', { className: 'soft', dateTime: j.at, textContent: day.format(new Date(j.at)) }))));

// --- the whole --------------------------------------------------------------------------------------
let state = null; let lostAt = null; let told = '';
const word = (kind, text) => { $('state').dataset.kind = kind; if ($('state-word').textContent !== text) $('state-word').textContent = text; };
const announce = (text) => { if (text !== told) $('announce').textContent = text; told = text; };
const show = () => {
  const s = state; const n = s.waiting.filter((w) => !w.quiet).length; const working = s.now.length > 0;
  $('lock').hidden = true; $('main').hidden = false; $('main').classList.remove('stale'); $('banner').hidden = true;
  if (s.loop === 'off' && !working) word('bad', 'Loop off'); else if (s.paused) word('warn', working ? 'Pausing' : 'Paused'); else if (s.held.length > 0 && !working) word('warn', 'Held back'); else word(working ? 'work' : 'idle', working ? 'Working' : 'Idle');
  $('where').textContent = `${s.machine.memory} GB, profile ${s.machine.tier}${s.machine.sandbox ? `, ${s.machine.sandbox}` : ''}`;
  document.title = n > 0 ? `(${n}) Peer` : 'Peer';
  $('actions').hidden = !s.write; $('hold').textContent = s.paused ? 'Resume' : 'Pause'; $('new').hidden = s.projects.length === 0;
  paint('now', { now: s.now, loop: s.loop, paused: Boolean(s.paused) }, drawNow);
  $('s-held').hidden = !(s.paused || s.held.length > 0 || s.loop === 'off' || s.engine === 'off');
  paint('held', { held: s.held, paused: s.paused, loop: s.loop, engine: s.engine }, drawHeld);
  paint('waiting', s.waiting, drawWaiting); paint('projects', s.projects, drawProjects); paint('journal', s.journal, drawJournal);
  tick();
  announce(`${$('state-word').textContent}${working && s.now[0].name ? `, ${s.now[0].project} ${s.now[0].name} at ${s.now[0].stage}` : ''}. ${n === 0 ? 'Nothing waits for you' : `${n} waiting for you`}.`);
};
const lock = (why) => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); $('main').hidden = true; $('actions').hidden = true; $('banner').hidden = true; $('lock').hidden = false; word('wait', 'Locked'); if (why) $('lock-why').textContent = why; };
let timer; let busy = false;
const refresh = async () => {
  clearTimeout(timer);
  if (!sessionStorage.getItem(KEY)) return lock();
  if (busy) return undefined;
  busy = true; let pause = 2000;
  try {
    const read = await call('/state.json');
    ahead = Date.now() - read.at; state = read; lostAt = null; show();
  } catch (e) {
    if (e.code === 401) { sessionStorage.removeItem(KEY); return lock('This key is not the one of this machine any more. Run "peer dashboard" there again, and open the address it prints.'); }
    pause = 5000; lostAt ??= new Date();
    word('bad', 'Disconnected'); $('main').classList.add('stale'); $('actions').hidden = true; $('banner').hidden = false;
    $('banner').textContent = e instanceof Failed ? `Peer answers, with a problem: ${e.message}` : `Peer has not answered since ${lostAt.toLocaleTimeString()}. ${state ? 'What you see is from before. ' : ''}This page tries again by itself; on the machine, "peer dashboard" opens it again.`;
    announce('Disconnected.');
  } finally { busy = false; if (!document.hidden && sessionStorage.getItem(KEY)) timer = setTimeout(refresh, pause); }
  return undefined;
};
document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(timer); else refresh(); });
$('lock-form').addEventListener('submit', (e) => { e.preventDefault(); const k = $('key').value.trim().replace(/^.*#/, ''); $('key').value = ''; if (k) sessionStorage.setItem(KEY, k); refresh(); });

// --- changes ----------------------------------------------------------------------------------------
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
let answerCode = null;
const askCode = (error) => new Promise((done) => {
  $('code-error').textContent = error ?? ''; $('digits').value = ''; answerCode = done;
  if (!$('code').open) $('code').showModal();
  $('digits').focus();
});
$('code-form').addEventListener('submit', (e) => { e.preventDefault(); const done = answerCode; answerCode = null; done?.($('digits').value); $('code').close(); });
$('code').addEventListener('close', () => { const done = answerCode; answerCode = null; done?.(null); });
// → what Peer answers, or null when the person gave up on the code.
const change = async (path, body) => {
  if (!state.code) return call(path, { body });
  for (let error; ;) {
    const code = await askCode(error); if (code === null) return null;
    try { return await call(path, { body, code }); } catch (e) { if (e.code !== 401) throw e; error = e.message; }
  }
};
// One press, one change: the button rests until the answer. An error is said beside it.
const press = async (button, say, work) => { if (button.disabled) return; button.disabled = true; say(''); try { await work(); } catch (e) { say(e instanceof Failed ? e.message : 'Peer did not answer: look at the page before trying again.'); } finally { button.disabled = false; } };
$('hold').addEventListener('click', () => press($('hold'), (t) => { $('banner').hidden = !t; $('banner').textContent = t; }, async () => { await change(state.paused ? '/resume' : '/pause', {}); refresh(); }));

$('new').addEventListener('click', () => { $('ask-project').replaceChildren(...state.projects.map((p) => el('option', { value: p.name, textContent: p.name }))); $('ask-error').textContent = ''; $('ask').showModal(); $('ask-text').focus(); });
$('ask-form').addEventListener('submit', (e) => {
  e.preventDefault(); const project = $('ask-project').value;
  press(e.submitter ?? e.target.querySelector('button.main'), (t) => { $('ask-error').textContent = t; }, async () => {
    const made = await change(`/requests/${encodeURIComponent(project)}`, { text: $('ask-text').value, kind: $('ask-kind').value });
    if (made === null) return;
    $('ask-text').value = ''; $('ask').close(); refresh(); openTalk(project, made.id);
  });
});

// --- a conversation ---------------------------------------------------------------------------------
let talking = null; const drafts = {};
const question = (q, i) => `${i + 1}. ${q.question}${(q.options ?? []).map((o, k) => `\n    ${'abcd'[k]}) ${o}`).join('')}`;
const drawEvent = (e, last) => ({
  said: () => el('p', { className: 'said', textContent: e.text }),
  asked: () => el('div', { className: 'told' }, (e.questions ?? []).map(question).join('\n')),
  proposed: () => el('article', { className: `proposal${last ? '' : ' old'}` }, el('h3', { textContent: `${last ? 'Proposal' : 'Earlier proposal'}: ${e.title}` }), el('div', { className: 'body', textContent: e.body })),
  accepted: () => soft('You accepted.'), cancelled: () => soft('Given up.'), failed: () => el('p', { className: 'error told', textContent: `No answer: ${e.text}` }),
}[e.type]?.() ?? null);
const showTalk = (r) => {
  const mine = talking; mine.request = r;
  const log = $('talk-log'); const low = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
  const last = r.events.findLastIndex((e) => e.type === 'proposed');
  $('talk-title').textContent = `${mine.project} ${mine.id}`;
  if (mine.count !== r.count) { log.replaceChildren(...r.events.map((e, i) => drawEvent(e, i === last)).filter(Boolean), ...(r.status === 'thinking' ? [soft('Peer reads your message. During a task, it answers between two steps.')] : [])); if (low || mine.count === undefined) log.scrollTop = r.status === 'proposed' ? Math.max(0, log.lastElementChild.offsetTop - log.offsetTop - 16) : log.scrollHeight; }
  mine.count = r.count;
  const open = !['accepted', 'cancelled'].includes(r.status);
  $('talk-form').hidden = !state.write || !open;
  $('accept').hidden = r.status !== 'proposed';
  $('answer-label').textContent = r.status === 'proposed' ? 'What to change, if anything' : 'Your answer';
};
const follow = async (mine) => {
  while (talking === mine) {
    try {
      const r = await call(`/requests/${encodeURIComponent(mine.project)}/${encodeURIComponent(mine.id)}${mine.count === undefined ? '' : `?after=${mine.count}&wait=30`}`, { signal: AbortSignal.any?.([mine.gone.signal, AbortSignal.timeout(45_000)]) ?? mine.gone.signal });
      if (talking === mine) showTalk(r);
      if (['accepted', 'cancelled'].includes(r.status)) return;
    } catch (e) {
      if (talking !== mine) return;
      if (mine.count === undefined) $('talk-log').replaceChildren(el('p', { className: 'error', textContent: e instanceof Failed ? e.message : 'Peer does not answer. Trying again.' }));
      if (e.code === 404) return;
      await new Promise((d) => setTimeout(d, 3000));
    }
  }
};
const openTalk = (project, id) => {
  const mine = { project, id, gone: new AbortController() }; talking = mine;
  $('talk-title').textContent = `${project} ${id}`; $('talk-log').replaceChildren(soft('Reading…')); $('talk-form').hidden = true; $('talk-error').textContent = ''; $('answer').value = drafts[`${project} ${id}`] ?? '';
  if (!$('talk').open) $('talk').showModal();
  follow(mine);
};
$('answer').addEventListener('input', () => { if (talking) drafts[`${talking.project} ${talking.id}`] = $('answer').value; });
$('talk').addEventListener('close', () => { talking?.gone.abort(); talking = null; });
const inTalk = (button, action, body) => { const mine = talking; return press(button, (t) => { $('talk-error').textContent = t; }, async () => {
  const r = await change(`/requests/${encodeURIComponent(mine.project)}/${encodeURIComponent(mine.id)}/${action}`, body()); if (r === null) return;
  if (action === 'messages') { delete drafts[`${mine.project} ${mine.id}`]; if (talking === mine) $('answer').value = ''; }
  if (talking === mine) showTalk(r); refresh();
}); };
$('talk-form').addEventListener('submit', (e) => { e.preventDefault(); if ($('answer').value.trim() === '') { $('talk-error').textContent = 'Write your answer first.'; $('answer').focus(); return; } inTalk($('answer-send'), 'messages', () => ({ text: $('answer').value })); });
// The proposal that is accepted is the one on the screen, never a later one.
$('accept').addEventListener('click', () => { const { revision } = talking.request.proposal; inTalk($('accept'), 'accept', () => ({ revision })); });
$('drop').addEventListener('click', () => { if (confirm('Give up this request?')) inTalk($('drop'), 'cancel', () => ({})); });

refresh();
