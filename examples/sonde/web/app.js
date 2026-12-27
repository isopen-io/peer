// The page: it asks for the state every two seconds, and draws again only what changed. What it shows comes from the
// hardware, so it is written as text, never as markup.

const $ = (id) => document.getElementById(id);
const SVG = 'http://www.w3.org/2000/svg';
const put = (node, props, children) => {
  for (const [k, v] of Object.entries(props ?? {})) if (v !== undefined && v !== null && v !== false) { if (k.startsWith('on')) node.addEventListener(k.slice(2), v); else node.setAttribute(k, v === true ? '' : v); }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false)); return node;
};
const h = (tag, props, ...children) => put(document.createElement(tag), props, children);
const s = (tag, props, ...children) => put(document.createElementNS(SVG, tag), props, children);
const icon = (d) => s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, s('path', { d }));
const DRAW = { serious: 'M12 3 2 20h20zM12 10v4m0 3v.1', warning: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8v5m0 3v.1', note: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 11v5m0-8v.1', lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3' };
const LEVEL = { serious: 'Act soon', warning: 'Could work better', note: 'Good to know' };
const BUS = { pci: 'PCI', usb: 'USB', virtio: 'virtio', platform: 'Platform' };

const size = (bytes) => { const units = ['B', 'kB', 'MB', 'GB', 'TB']; let n = bytes ?? 0; let i = 0; while (n >= 1000 && i < 4) { n /= 1000; i += 1; } return `${n >= 100 || i === 0 ? n.toFixed(0) : n.toFixed(1)} ${units[i]}`; };
const gib = (bytes) => `${(bytes / 1024 ** 3).toFixed(1)} GiB`;
const lasting = (t) => { const d = Math.floor(t / 86400); const o = Math.floor((t % 86400) / 3600); const m = Math.floor((t % 3600) / 60); return d ? `${d} d ${o} h` : o ? `${o} h ${m} min` : `${m} min`; };

// --- the token, taken out of the address so that it is not shown nor copied with it ------------------------
// A browser may keep no storage: the token then lasts as long as the page.
const store = { get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* kept in memory only */ } } };
let token = store.get('token') ?? '';
const takeToken = () => { if (/^#[\w-]{20,}$/.test(location.hash)) { token = location.hash.slice(1); store.set('token', token); history.replaceState(null, '', location.pathname); } };
takeToken(); addEventListener('hashchange', takeToken);

// --- the colours ------------------------------------------------------------------------------------------
const dark = matchMedia('(prefers-color-scheme: dark)');
const theme = () => document.documentElement.dataset.theme ?? (dark.matches ? 'dark' : 'light');
const showTheme = () => { $('theme').textContent = theme() === 'dark' ? 'Light' : 'Dark'; $('theme').setAttribute('aria-label', `Use the ${theme() === 'dark' ? 'light' : 'dark'} colours`); };
if (store.get('theme')) document.documentElement.dataset.theme = store.get('theme');
$('theme').addEventListener('click', () => { document.documentElement.dataset.theme = theme() === 'dark' ? 'light' : 'dark'; store.set('theme', theme()); showTheme(); });
dark.addEventListener('change', showTheme); showTheme();

// --- drawing, only when it changed: the place, the focus and the choice of a person stay -------------------
let now = null;
const drawn = {};
const draw = (id, data, make) => {
  const key = JSON.stringify(data); if (drawn[id] === key) return;
  const box = $(id); const held = box.contains(document.activeElement) ? document.activeElement.dataset.key : undefined;
  box.replaceChildren(...[make()].flat()); drawn[id] = key;
  if (held) box.querySelector(`[data-key="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
};
const say = (id, text, kind) => { const e = $(id); if (e.textContent !== text) e.textContent = text; e.className = `tag ${kind ?? ''}`; e.hidden = false; };
const keyOf = (d) => `${d.bus} ${d.id}`;

const finding = (f) => {
  const known = f.device && now.devices.find((d) => keyOf(d) === f.device);
  return h('li', { class: `finding ${f.level}` }, icon(DRAW[f.level]), h('span', { class: 'level' }, LEVEL[f.level]), h('strong', {}, f.about), h('p', {}, `${f.says}.`), h('p', { class: 'try' }, f.try),
    known && h('button', { type: 'button', 'data-key': `f ${f.level} ${f.device}`, 'aria-label': `See the device ${f.about}`, onclick: () => openSheet(f.device) }, 'See the device'));
};

const meter = (part, label, text) => { const bar = h('i'); bar.style.setProperty('--part', Math.max(0, Math.min(1, part)).toFixed(3)); return h('div', { class: 'meter', role: 'meter', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': Math.round(Math.max(0, Math.min(1, part)) * 100), 'aria-valuetext': text }, bar); };
const past = new Map(); const KEPT = 90;
const remember = (t) => { const list = past.get(t.id) ?? []; list.push(t.now); if (list.length > KEPT) list.shift(); past.set(t.id, list); return list; };
const line = (list) => {
  const [low, high] = [Math.min(...list), Math.max(...list)]; const middle = (low + high) / 2; const half = Math.max(4, (high - low) / 2 + 1);
  const at = (v, i) => `${(list.length > 1 ? i / (list.length - 1) : 1) * 100},${(15 - ((v - middle) / half) * 13).toFixed(1)}`;
  return s('svg', { viewBox: '0 0 100 30', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, s('polyline', { points: list.map(at).join(' ') }));
};
const heat = (t, list) => {
  const hot = t.limit && t.now >= t.limit - 10; const [low, high] = [Math.min(...list), Math.max(...list)].map((x) => x.toFixed(0));
  return h('li', { class: `gauge ${hot ? 'hot' : ''}` }, h('span', { class: 'what' }, t.name), h('span', { class: 'value' }, `${t.now.toFixed(0)} °C`), line(list),
    t.limit && meter(t.now / t.limit, t.name, `${t.now.toFixed(0)} of ${t.limit.toFixed(0)} °C`),
    h('span', { class: 'note' }, hot && h('b', {}, 'Close to its limit. '), t.limit ? `Limit ${t.limit.toFixed(0)} °C` : 'No limit given', list.length > 1 ? ` · ${low === high ? low : `${low} to ${high}`} °C ${list.length === KEPT ? 'in 3 min' : 'so far'}` : ''));
};

let rates = new Map();
const speeds = (nets, at) => { const next = new Map(nets.map((n) => { const b = rates.get(n.id); const t = b ? (at - b.at) / 1000 : 0; const per = (k) => (b && t > 0.5 && n[k] >= b[k] ? (n[k] - b[k]) / t : null); return [n.id, { at, received: n.received, sent: n.sent, in: per('received'), out: per('sent') }]; })); rates = next; return next; };

const matching = () => {
  const words = $('find').value.toLowerCase().split(/\s+/).filter(Boolean); const bus = $('bus').value; const free = $('free').checked;
  return now.devices.filter((d) => (!bus || d.bus === bus) && (!free || !d.driver) && words.every((w) => [d.name, d.maker, d.what, d.id, d.driver, d.module, d.numbers, d.bus].some((t) => t?.toLowerCase().includes(w))));
};
const wanting = (d) => !d.driver && now.findings.some((f) => f.device === keyOf(d));
const row = (d) => h('li', {}, h('button', { type: 'button', 'data-key': keyOf(d), 'aria-haspopup': 'dialog', onclick: () => openSheet(keyOf(d)) },
  h('span', { class: 'name' }, d.name, h('span', { class: 'what' }, d.maker ?? d.what)), h('span', { class: 'place mono' }, `${BUS[d.bus]} ${d.id}`),
  h('span', { class: 'held' }, d.driver ? h('span', { class: 'mono' }, d.driver) : h('span', { class: wanting(d) ? 'none' : 'rest' }, 'No driver'), d.keeps.length > 0 && h('span', { class: 'keep' }, icon(DRAW.lock), 'In use'))));
const drawDevices = () => {
  const list = matching(); const text = `${list.length === now.devices.length ? '' : `${list.length} of `}${now.devices.length} devices`;
  if ($('count').textContent !== text) $('count').textContent = text;
  draw('device-list', [list, now.findings.map((f) => f.device)], () => (list.length > 0 ? list.map(row) : h('li', { class: 'empty' }, 'No device matches. Clear the search to see them all.')));
};

const grid = (label, head, rows, none) => (rows.length === 0 ? h('p', { class: 'empty' }, none) : h('div', { class: 'scroll', tabindex: '0', role: 'region', 'aria-label': label }, h('table', {}, h('thead', {}, h('tr', {}, head.map(([t, c]) => h('th', { scope: 'col', class: c }, t)))), h('tbody', {}, rows))));
const cell = (...c) => h('td', {}, ...c); const mono = (t) => h('span', { class: 'mono' }, t);
const named = (list) => (list.length === 0 ? '—' : list.map((x) => mono(x)));
// An action on a device, a setting or a service, in the same three cells.
const onWhat = (a) => (a.device ? `${BUS[a.bus] ?? a.bus} ${a.device}` : a.unit ?? a.setting);
const value = (v) => (v === true ? 'on' : v === false ? 'off' : v === null || v === undefined ? 'several values' : String(v));
const toWhat = (a) => a.driver ?? `${value(a.was)} to ${value(a.now)}`;
const drawLists = () => {
  draw('drivers', now.drivers, () => grid('Drivers', [['Driver'], ['Module'], ['Holds'], ['Could take']], now.drivers.map((d) => h('tr', {}, cell(mono(d.name), h('div', { class: 'calm' }, BUS[d.bus])), cell(d.module ? mono(d.module) : h('span', { class: 'calm' }, 'in the kernel')), cell(named(d.holds)), cell(named(d.could)))), 'No driver is there.'));
  draw('modules', now.modules, () => grid('Modules', [['Module'], ['Size', 'num'], ['Uses', 'num'], ['Used by'], ['Remark']], now.modules.map((m) => h('tr', {}, cell(mono(m.name)), h('td', { class: 'num' }, size(m.bytes)), h('td', { class: 'num' }, m.uses), cell(named(m.by)), cell([m.outside && 'from outside the kernel', m.closed && 'closed licence'].filter(Boolean).join(', ') || '—'))), 'No module is loaded: this kernel holds all its drivers.'));
  draw('actions', [now.actions, now.may], () => {
    const last = now.actions.find((a) => a.state !== 'failed' && !a.undoes && !a.undone);
    return [last && h('div', { class: 'panel-act' }, h('button', { type: 'button', 'data-key': 'undo', onclick: () => openUndo(last) }, 'Undo the last one…'), h('span', {}, `${last.do ?? last.verb} ${onWhat(last)} (${toWhat(last)})`)),
      grid('Actions', [['When'], ['Action'], ['On'], ['What'], ['Result']], now.actions.map((a) => h('tr', {}, cell(new Date(a.at).toLocaleString()), cell(`${a.undoes ? 'undo: ' : ''}${a.do ?? a.verb}`), cell(mono(onWhat(a))), cell(mono(toWhat(a))), cell([a.state, a.undone && 'undone since', a.why].filter(Boolean).join(', ')))), 'Nothing was changed with Sonde yet.')].filter(Boolean);
  });
};

const show = () => {
  const m = now.machine; document.querySelector('main').hidden = false; document.title = `${m.name ?? 'This machine'}, Sonde`;
  $('name').textContent = m.name ?? 'This machine';
  $('about').textContent = [m.model, m.processor && `${m.processor}, ${m.cores} threads`, m.kernel && `Linux ${m.kernel}`, m.up !== null && `up ${lasting(m.up)}`].filter(Boolean).join(' · ');
  $('demo').hidden = !now.demo; $('demo').className = 'tag plain';
  say('mode', !now.may ? 'Read-only' : token ? 'Can bind' : 'Read-only here', 'plain');
  draw('findings', now.findings, () => (now.findings.length > 0 ? now.findings.map(finding) : h('li', { class: 'calm' }, 'Nothing. Every device that needs a driver has one, and nothing runs hot.')));
  $('heat').replaceChildren(...(now.temperatures.length > 0 ? now.temperatures.map((t) => heat(t, remember(t))) : [h('li', { class: 'calm' }, 'This machine gives none. A virtual machine rarely does.')]));
  const used = m.memory && m.memory.total - m.memory.free;
  draw('memory', [m.memory, m.load], () => [
    m.memory && h('li', { class: 'gauge' }, h('span', { class: 'what' }, 'Memory used'), h('span', { class: 'value' }, gib(used)), meter(used / m.memory.total, 'Memory used', `${gib(used)} of ${gib(m.memory.total)}`), h('span', { class: 'note' }, `of ${gib(m.memory.total)}`)),
    m.load !== null && h('li', { class: 'gauge' }, h('span', { class: 'what' }, 'Load in the last minute'), h('span', { class: 'value' }, m.load.toFixed(2)), m.cores > 0 && meter(m.load / m.cores, 'Load', `${m.load} for ${m.cores} threads`), m.cores > 0 && h('span', { class: 'note' }, `${m.cores} is all the threads at work`)),
  ].filter(Boolean));
  draw('disks', now.disks, () => (now.disks.length > 0 ? now.disks.map((d) => h('li', {}, h('strong', {}, h('span', { class: 'mono' }, d.id), h('span', {}, size(d.bytes))), h('p', {}, [d.name, d.turns ? 'spinning disk' : null, d.driver && `driver ${d.driver}`].filter(Boolean).join(' · ')))) : h('li', { class: 'calm' }, 'No disk.')));
  const pace = speeds(now.networks, performance.now());
  $('nets').replaceChildren(...now.networks.map((n) => { const p = pace.get(n.id); return h('li', {}, h('strong', {}, h('span', { class: 'mono' }, n.id), h('span', {}, n.state)), h('p', {}, [n.wireless ? 'wireless' : null, n.megabits && `${n.megabits} Mb/s`, n.driver && `driver ${n.driver}`].filter(Boolean).join(' · ') || 'virtual'), n.state !== 'down' && h('p', {}, `In ${p.in === null ? size(n.received) : `${size(p.in)}/s`} · out ${p.out === null ? size(n.sent) : `${size(p.out)}/s`}${n.errors ? ` · ${n.errors} errors` : ''}`)); }));
  drawDevices(); drawLists();
  if ($('sheet').open && looking) drawSheet();
};

// --- one device --------------------------------------------------------------------------------------------
let looking = null; const sheet = $('sheet');
const deviceNow = () => now.devices.find((d) => keyOf(d) === looking);
const drawSheet = () => {
  const d = deviceNow(); if (!d) { $('sheet-body').replaceChildren(h('p', { class: 'empty' }, 'This device is gone.')); drawn['sheet-body'] = null; return; }
  if ($('sheet-title').textContent !== d.name) $('sheet-title').textContent = d.name;
  const l = d.link;
  draw('sheet-body', d, () => h('dl', {}, [['Maker', d.maker], ['Kind', d.what], ['Place', mono(`${BUS[d.bus]} ${d.id}`)], ['Numbers', d.numbers && mono(d.numbers)], ['Driver', d.driver ? mono(d.driver) : 'none'], ['Module', d.module && d.module !== d.driver && mono(d.module)],
    ['Could be held by', !d.driver && (d.takers.length > 0 ? named(d.takers) : 'no module of this kernel')], ['Power', d.power === 'suspended' ? 'asleep' : d.power === 'active' ? 'awake' : null],
    ['PCI Express', l && `${l.width} of ${l.widest} lanes${l.speed ? `, ${l.speed.replace(' PCIe', '')}` : ''}${l.fastest && l.fastest !== l.speed ? ` (up to ${l.fastest.replace(' PCIe', '')})` : ''}`],
    ['In use for', d.keeps.length > 0 && d.keeps.map((k) => h('div', {}, k))]].filter(([, v]) => v).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])));
};
const act = (...nodes) => { $('sheet-act').replaceChildren(...nodes.filter(Boolean)); };
const command = (verb, d, driver) => h('div', { class: 'box' }, h('p', {}, !now.may ? 'This page only reads. In a terminal, this shows what would be written, and --apply does it:' : 'This page has no token: open the address that "sonde serve" printed. Or, in a terminal:'), h('code', {}, `sudo sonde ${[verb, d.bus, d.id, driver].filter(Boolean).join(' ')}`));
const offer = () => {
  const d = deviceNow(); if (!d) { act(); return; }
  const verb = d.driver ? 'unbind' : 'bind'; const could = now.drivers.filter((x) => x.bus === d.bus && x.could.includes(d.id)).map((x) => x.name);
  if (!d.driver && could.length === 0) { act(d.takers.length > 0 && h('div', { class: 'box' }, h('p', {}, 'Its driver is not in memory. As root, in a terminal:'), h('code', {}, `modprobe ${d.takers[0]}`))); return; }
  if (d.driver && now.drivers.some((x) => x.bus === d.bus && x.name === d.driver && !x.free)) { act(h('div', { class: 'box' }, h('p', {}, `${d.driver} lets nobody unbind a device by hand.`))); return; }
  if (!now.may || !token) { act(command(verb, d, could.length > 1 ? could[0] : null)); return; }
  act(h('div', { class: 'box' }, h('p', {}, d.driver ? 'Unbinding takes the device away from its driver at once. Programs that use it lose it.' : `${could.join(' or ')} can take this device.`),
    h('div', { class: 'buttons' }, (d.driver ? [null] : could).map((driver) => h('button', { type: 'button', class: 'main', onclick: () => ask({ verb, bus: d.bus, device: d.id, ...(driver ? { driver } : {}) }) }, d.driver ? `Unbind from ${d.driver}…` : `Bind to ${driver}…`)))));
};
const send = async (body) => {
  try { const r = await fetch('/api/action', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body) }); return await r.json(); } catch { return { refused: ['Sonde does not answer: is it still running?'] }; }
};
// First what would be written, then the write: two answers of the machine, two clicks of the person.
const ask = async (want) => {
  const r = await send({ ...want, apply: false });
  const back = h('button', { type: 'button', onclick: () => (looking ? offer() : sheet.close()) }, 'Cancel');
  if (r.refused && !r.risky) { act(h('div', { class: 'box risk' }, h('strong', {}, 'Refused'), r.refused.map((x) => h('p', {}, `${x}.`)), h('div', { class: 'buttons' }, back))); return; }
  const go = async (e) => { e.currentTarget.disabled = true; done(want, await send({ ...want, knows: r.risky ? $('knows').value.trim() : undefined, apply: true })); };
  const button = h('button', { type: 'button', class: r.risky ? 'danger' : 'main', disabled: r.risky, onclick: go }, r.risky ? 'Do it all the same' : 'Do it now');
  const typed = r.risky && h('input', { id: 'knows', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', oninput: (e) => { button.disabled = e.target.value.trim() !== r.confirm; } });
  act(h('div', { class: `box ${r.risky ? 'risk' : ''}` }, ...(r.risky
    ? [h('strong', {}, 'The machine leans on it'), ...r.refused.map((x) => h('p', {}, `${x[0].toUpperCase()}${x.slice(1)}.`)), h('p', {}, 'You may lose this page, your files or your screen, and have to restart.'), h('label', {}, `Type ${r.confirm} to go on`, typed)]
    : [...r.writes.flatMap((w) => [h('p', {}, 'This will be written:'), h('code', {}, w.text), h('p', {}, 'in'), h('code', {}, w.file)]), r.command && h('p', {}, 'This will be run:'), r.command && h('code', {}, r.command.join(' '))]), h('div', { class: 'buttons' }, button, back)));
  (typed || button).focus();
};
const done = async (want, r) => {
  const next = h('button', { type: 'button', onclick: () => (looking ? offer() : sheet.close()) }, 'OK');
  act(h('div', { class: `box ${r.refused ? 'risk' : ''}` }, h('strong', {}, r.refused ? 'Not done' : 'Done'), r.refused ? r.refused.map((x) => h('p', {}, `${x}.`)) : h('p', {}, !r.device ? `${r.name}: ${value(r.now)} now.` : r.now ? `${r.now} holds ${r.device.id} now.` : `No driver holds ${r.device.id} now.`), !r.refused && want.verb !== 'undo' && h('p', {}, 'The Actions list can undo it.'), r.held && h('p', {}, 'Keep it? Without an answer in a minute, what was there comes back.'), h('div', { class: 'buttons' }, r.held && h('button', { type: 'button', class: 'main', onclick: async () => done({ verb: 'undo' }, await send({ verb: 'keep', action: r.held.action, apply: true })) }, 'Keep it'), next)));
  next.focus(); await refresh();
};
const openSheet = (key) => { looking = key; drawn['sheet-body'] = null; drawSheet(); offer(); sheet.showModal(); $('sheet-title').focus(); };
const openUndo = (a) => {
  looking = null; $('sheet-title').textContent = 'Undo the last action'; drawn['sheet-body'] = null;
  $('sheet-body').replaceChildren(h('p', {}, `${a.do ?? a.verb}, on ${new Date(a.at).toLocaleString()}: `, mono(onWhat(a)), ', ', mono(toWhat(a))));
  if (token && now.domains.some((d) => d.id === a.domain && d.may)) ask({ verb: 'undo', action: a.id }); else act(h('div', { class: 'box' }, h('p', {}, 'This page only reads. In a terminal:'), h('code', {}, 'sudo sonde undo')));
  sheet.showModal(); $('sheet-title').focus();
};
$('sheet-close').addEventListener('click', () => sheet.close());
sheet.addEventListener('click', (e) => { if (e.target === sheet) { const b = sheet.getBoundingClientRect(); if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) sheet.close(); } });
sheet.addEventListener('close', () => { looking = null; act(); });

// --- the tabs and the filters --------------------------------------------------------------------------------
const tabs = [...document.querySelectorAll('[role="tab"]')];
const choose = (tab) => { tabs.forEach((t) => { const on = t === tab; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; $(t.getAttribute('aria-controls')).hidden = !on; }); };
tabs.forEach((t, i) => { t.addEventListener('click', () => choose(t)); t.addEventListener('keydown', (e) => { const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key]; if (to === undefined) return; e.preventDefault(); const next = tabs.at(to % tabs.length); choose(next); next.focus(); }); });
document.querySelector('.filters').addEventListener('submit', (e) => e.preventDefault());
['find', 'bus', 'free'].forEach((id) => $(id).addEventListener('input', () => { if (now) drawDevices(); }));

// --- the beat --------------------------------------------------------------------------------------------------
let heard = null;
const refresh = async () => {
  try {
    const r = await fetch('/api/state', { headers: token ? { authorization: `Bearer ${token}` } : {}, signal: AbortSignal.timeout(8000) });
    if (r.status === 401) { say('live', 'Open the address that "sonde serve" printed: it holds the token', 'bad'); return; }
    if (!r.ok) throw new Error(String(r.status));
    now = await r.json(); heard = new Date();
  } catch { say('live', heard ? `No answer since ${heard.toLocaleTimeString()}` : 'Sonde does not answer', 'bad'); return; }
  say('live', 'Live', 'good'); show();
};
const beat = async () => { if (!document.hidden) await refresh(); setTimeout(beat, 2000); };
beat(); document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
