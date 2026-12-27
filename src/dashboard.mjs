// THE DASHBOARD: what `peer status` says, in a page that this machine serves to itself.
//
// It reads. With `dashboard.write` a person also pauses, talks and accepts, through the functions of the command line. It
// listens on the loopback address and nowhere else: whoever wants it on a phone brings a tunnel and names its host.
// `picture()` changes the current project of its process: beside the loop, all of this lives in a thread of its own, with
// its own copy of every module, so that a page never moves the ground under the work, and never holds the loop up.

import { createHmac, randomBytes } from 'node:crypto';
import { closeSync, existsSync, openSync, readFileSync, readSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { bodyOf, Refused, refuse, route, same, token } from './api.mjs';
import { HOME, machine, policyFor, Stop, stop } from './config.mjs';
import { APP, P, readTask, say, useProject } from './host.mjs';
import { waitingFor } from './notify.mjs';
import { requestOf, wake } from './requests.mjs';
import { platform } from './platform.mjs';
import { graphOf, moveWords } from './graph.mjs';
import { flowNow } from './proven.mjs';
import { exact, isRequest, nameOf, sequence } from './rules.mjs';
import { issuesHere, sendBack, walkHere, waysBack } from './steer.mjs';
import { mergesLater, plain } from './status.mjs';
import { memoryHere, tierOf } from './tiers.mjs';
import { verify } from './totp.mjs';
import { secretIn } from './trust.mjs';

// --- what the page shows ----------------------------------------------------------------------------
// One line of what a program or a model said, with nothing in it that looks like a secret.
const oneLine = (text, most = 400) => { const l = plain(String(text ?? '')); return secretIn(l) ? '(hidden: it looks like a secret)' : l.slice(0, most); };
const link = (url) => (/^https:\/\//.test(url ?? '') ? url : null);
const FACTS = {
  'step-done': (f) => (f.by && !['next', 'skip', 'unknown'].includes(f.by) ? `"${f.step}": ${moveWords(f)}` : f.refused ? `"${f.step}" refused, the next judge reads the same version` : `finished "${f.step}"`),
  'step-stopped': (f) => `stopped at "${f.step}"`, 'sent-back': (f) => moveWords({ ...f, by: 'person' }), cut: (f) => `was cut at "${f.step}" and goes on from there`,
  'stage-notes': (f) => `noted ${f.notes?.length ?? 0} fact(s) at "${f.step}"`, 'auto-merge': () => 'merged by itself',
};
export const viewOf = (seen, { at = Date.now(), flows = {}, graphs = {}, issues = {}, walk = null, journal = [], ...more } = {}) => {
  const { engine, loop, paused, hindrances, now, projects } = seen;
  // Peer will merge some by itself: those wait for the CI, not for a person.
  const waits = waitingFor({ projects: projects.filter((p) => p.enabled).map((p) => ({ ...p, tasks: p.tasks.filter((t) => !mergesLater(t)) })), hindrances: {}, paused: false }, at);
  const requestAt = (project, number) => projects.find((p) => p.name === project)?.requests.some((r) => r.number === number);
  const urlOf = ({ project, number }) => projects.find((p) => p.name === project)?.tasks.find((t) => t.number === number)?.url;
  return {
    at, engine, loop, paused: typeof paused === 'string' ? oneLine(paused) : paused, ...more,
    // A loop that is off has seen nothing lately: its old words would mislead.
    held: loop === 'off' ? [] : hindrances.map((h) => ({ text: oneLine(h.text), remedy: oneLine(h.remedy), since: h.since })),
    now: !now ? [] : [{
      project: now.project ?? null, number: now.number ?? null, name: now.number ? nameOf(now.number) : null, title: oneLine(now.title), stage: now.stage ?? null, stages: flows[now.project] ?? [], graph: graphs[now.project] ?? null, walk, attempt: now.attempt ?? null, tries: now.tries ?? null,
      stageSince: now.stageSince ?? null, doing: oneLine(now.doing), since: now.since ?? null, usual: now.usual ?? null, last: oneLine(now.last),
    }],
    // The page has a button where the text names a command or an address.
    waiting: waits.map((w) => ({ project: w.project, number: w.number, name: nameOf(w.number), text: oneLine(w.text.slice(w.key.length).replace(/: (peer talk \S+|https:\/\/\S+)$/, '')), url: link(urlOf(w)), task: projects.some((p) => p.name === w.project && p.tasks.some((t) => t.number === w.number)), talk: requestAt(w.project, w.number), quiet: Boolean(w.silent) })),
    projects: projects.map((p) => ({
      name: p.name, repo: p.repo, base: p.base, enabled: p.enabled, stages: flows[p.name] ?? [], issues: issues[p.name] ?? 0,
      tasks: p.tasks.map((t) => ({ number: t.number, name: nameOf(t.number), branch: oneLine(t.branch), stage: t.stage, url: link(t.url), stopped: t.stopped ? oneLine(String(t.stopped.reason ?? '').split('\n')[0]) || 'stopped' : null, refused: Boolean(t.refused), later: mergesLater(t) })),
      requests: p.requests.map((r) => ({ number: r.number, kind: r.kind ?? null, status: r.status, title: oneLine(r.proposal?.title ?? r.events.find((e) => e.type === 'said')?.text, 160) })),
    })),
    journal: journal.map(({ project, number, at: when, type, facts }) => ({ project, name: nameOf(number), at: when, text: oneLine(FACTS[type]?.(facts ?? {}) ?? type) })),
  };
};

// The last facts of the tasks that moved last.
const tail = (file, most = 8192) => {
  const { size } = statSync(file); const length = Math.min(size, most); const bytes = Buffer.alloc(length); const fd = openSync(file, 'r');
  try { readSync(fd, bytes, 0, length, size - length); } finally { closeSync(fd); }
  return bytes.toString('utf8').split('\n').flatMap((l) => { try { const e = JSON.parse(l); return e?.at && e.type ? [e] : []; } catch { return []; } });
};
export const recent = (projects, most = 10) => projects.flatMap(({ name, tasks }) => tasks.map((t) => ({ project: name, number: t.number, file: join(HOME, 'projects', name, 'state', String(t.number), 'journal.jsonl') })))
  .filter((t) => existsSync(t.file)).map((t) => ({ ...t, moved: statSync(t.file).mtimeMs })).sort((a, b) => b.moved - a.moved).slice(0, most)
  .flatMap(({ file, project, number }) => tail(file).map((e) => ({ ...e, project, number }))).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, most);

const profile = () => { const { tier } = machine(); const memory = memoryHere(); return { tier: tierOf(memory, tier), memory, sandbox: platform().sandbox?.kind ?? null }; };
export const stateNow = async () => {
  const { picture } = await import('./loop.mjs');
  const seen = picture(); const flows = {}; const graphs = {}; const issues = {}; let walk = null;
  for (const { name } of seen.projects) {
    const flow = flowOf(name); flows[name] = sequence(flow); graphs[name] = graphOf(flow); issues[name] = issuesHere()?.issues.length ?? 0;
    if (seen.now?.project === name && seen.now.number) walk = walkHere(seen.now.number);
  }
  return viewOf(seen, { machine: profile(), flows, graphs, issues, walk, journal: recent(seen.projects) });
};
// With the security review that the project's zones add. A project file that cannot be read is said elsewhere.
const flowOf = (name) => { useProject(name); try { return flowNow(); } catch { return policyFor(name).flow; } };

// One task on its graph, and the open issues of a project on theirs.
const TASK = /^[1-9]\d{0,9}$/;
const titleOf = (number) => {
  const f = join(P.state, String(number), 'issue.json');
  try { return isRequest(number) ? requestOf(P.name, number).proposal?.title ?? '' : JSON.parse(readFileSync(f, 'utf8')).title ?? ''; } catch { return ''; }
};
const pathOf = (url) => { const [, , project, number, action, ...rest] = url.pathname.split('/').map((s) => { try { return decodeURIComponent(s); } catch { return refuse(400, 'unreadable address'); } }); return { project, number, action, rest }; };
const taskAt = ({ project, number }) => {
  if (!Object.hasOwn(machine().projects, project)) refuse(404, `unknown project "${project}"`);
  useProject(project);
  if (number === undefined) return null;
  if (!(TASK.test(number) || isRequest(number)) || !existsSync(join(P.state, number, 'task.json'))) refuse(404, `no task "${number}"`);
  return readTask(number);
};
// A review that refused left its findings as a list: they are read one by one, not as JSON.
const whyOf = (reason = '') => {
  const from = reason.indexOf('\n['); let found; try { found = JSON.parse(reason.slice(from)); } catch { /* cut, or not a list */ }
  const lines = from >= 0 && Array.isArray(found) ? [reason.slice(0, from), ...found.map((f) => `${f?.where ?? ''} ${f?.text ?? f?.criterion ?? JSON.stringify(f)}`)] : reason.split('\n');
  return lines.map((l) => oneLine(l)).filter(Boolean).slice(0, 20);
};
export const graphAt = (url) => {
  const at = pathOf(url); const t = taskAt(at); const { number } = at;
  if (at.action !== undefined) refuse(404, 'no such address');
  if (t === null) { const g = issuesHere(); return g ? { ...g, issues: g.issues.map((i) => ({ ...i, title: oneLine(i.title, 200) })) } : { at: null, issues: [], longest: [], circles: [] }; }
  // What waits for an approval is approved on the machine, after reading it there.
  const approval = Boolean(t.stopped?.native || t.stopped?.assets);
  return {
    project: at.project, number, name: nameOf(number), title: oneLine(titleOf(number)), stage: t.stage, url: link(t.url), stopped: t.stopped ? [...whyOf(t.stopped.reason), ...(t.stopped.reason ? [] : ['stopped'])] : null,
    graph: graphOf(flowOf(at.project)), walk: walkHere(number), ways: waysBack(number), retry: Boolean(t.stopped) && !t.stopped.delivered && !approval, approval, sent: existsSync(join(P.state, number, 'sent-back.json')),
  };
};
const steer = async (request, url) => {
  const at = pathOf(url); const body = await bodyOf(request); const t = taskAt(at);
  if (at.action === 'back') sendBack(at.number, body.to, body.words);
  else { if (!t.stopped || t.stopped.native || t.stopped.assets) refuse(409, `${nameOf(at.number)} is not stopped, or waits for an approval on the machine`); (await import('./loop.mjs')).retry(at.number); wake(); }
  return [200, { done: true }];
};
// Several pages open at once ask the machine once.
const kept = (work, ms = 1000) => { let last; return () => { if (!last || Date.now() - last.at > ms) { const mine = { at: Date.now(), value: work() }; last = mine; mine.value.catch(() => { if (last === mine) last = undefined; }); } return last.value; }; };

// --- who may change something -----------------------------------------------------------------------
const LOCAL = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;
// Headers a relay adds: a request that carries one did not start on this machine, whatever name it gives.
const RELAYED = ['forwarded', 'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'x-real-ip', 'via', 'cf-connecting-ip', 'tailscale-user-login'];
// → 'here', 'tunnel', or null for a name that is not ours: a page elsewhere that makes its own name point here.
export const cameFrom = (headers, hosts) => {
  const host = String(headers.host ?? '').toLowerCase();
  if (LOCAL.test(host)) return RELAYED.some((h) => headers[h] !== undefined) ? 'tunnel' : 'here';
  return hosts.includes(host.replace(/:\d+$/, '')) ? 'tunnel' : null;
};
// The people paired by "peer remote pair", and what peer.yaml still allows them. A number changed there since ends the pairing.
const PAIRED = join(HOME, 'remote/state.json');
export const pairedPeople = () => {
  if (!existsSync(PAIRED)) return [];
  const { paired = {} } = JSON.parse(readFileSync(PAIRED, 'utf8')); const { people = {} } = machine().remote ?? {};
  return Object.entries(paired).filter(([name, p]) => Object.hasOwn(people, name) && typeof p?.secret === 'string' && (!p.numbers || Object.entries(p.numbers).some(([medium, n]) => people[name][medium] === n)))
    .map(([name, p]) => ({ name, secret: p.secret, lastStep: p.lastStep ?? -1, may: people[name].may ?? [] }));
};
// The codes used here, kept apart: that file belongs to the remote control, which may be writing it.
const STEPS = join(HOME, 'dashboard-codes.json');
const usedHere = () => { try { return JSON.parse(readFileSync(STEPS, 'utf8')) ?? {}; } catch { return {}; } };
const noteUsed = (all) => { writeFileSync(`${STEPS}.${process.pid}`, JSON.stringify(all), { mode: 0o600 }); renameSync(`${STEPS}.${process.pid}`, STEPS); };
const WRONG = 5; const REST = 15 * 60_000;
export const codeKeeper = ({ people = pairedPeople, clock = Date.now } = {}) => {
  let wrong = []; const steps = {};
  return (code, right) => {
    const at = clock(); wrong = wrong.filter((t) => at - t < REST);
    if (wrong.length >= WRONG) refuse(429, 'too many wrong codes: wait a quarter of an hour, or use the machine itself');
    if (code === undefined) refuse(401, 'from here, each change asks for the 6-digit code of your authenticator app');
    const all = people(); const used = usedHere();
    if (all.length === 0) refuse(403, 'nobody is paired: "peer remote pair <person>" on the machine, first');
    for (const p of all) {
      const step = verify(p.secret, code, at, Math.max(p.lastStep, used[p.name] ?? -1, steps[p.name] ?? -1));
      if (step === null) continue;
      steps[p.name] = step; noteUsed({ ...used, [p.name]: step });
      return p.may.includes(right) ? p.name : refuse(403, `peer.yaml does not let ${p.name} do this (remote.people.${p.name}.may)`);
    }
    wrong.push(at);
    return refuse(401, 'this code is wrong, or was already used: wait for the next one');
  };
};

// --- the server -------------------------------------------------------------------------------------
const PAGE = join(APP, 'templates/dashboard');
const FILES = { '/': ['index.html', 'text/html'], '/app.css': ['app.css', 'text/css'], '/app.js': ['app.js', 'text/javascript'], '/key.js': ['key.js', 'text/javascript'], '/graph.js': ['graph.js', 'text/javascript'] };
const HEADERS = {
  'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cross-origin-resource-policy': 'same-origin', 'cross-origin-opener-policy': 'same-origin',
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types 'none'",
};
const GRAPH = /^\/graphs\/[^/]+(\/[^/]+)?$/; const STEER = /^\/tasks\/[^/]+\/[^/]+\/(back|retry)$/;
const TALK = /^\/requests\/[^/]+(\/[^/]+(\/(messages|accept|cancel))?)?$/;
const proof = (at, nonce) => createHmac('sha256', token()).update(`peer dashboard ${JSON.stringify([at, nonce])}`).digest('hex');
// Never for another port of this machine: who holds that one could ask here, and pass for Peer there.
const who = (url, port) => {
  const [at, n] = ['at', 'n'].map((k) => url.searchParams.get(k) ?? '');
  if (at === '' || n === '') refuse(400, 'give "at", the host of the page, and "n"');
  if (LOCAL.test(at.toLowerCase()) && Number(at.match(/:(\d+)$/)?.[1] ?? 80) !== port) refuse(409, `Peer serves this page on port ${port}: open it there, and give a tunnel the same number at both ends`);
  return { proof: proof(at, n) };
};
// What a person or a model wrote, with its hidden characters shown: a proposal is accepted from what is read here.
const shown = (v) => (typeof v === 'string' ? exact(v) : Array.isArray(v) ? v.map(shown) : v !== null && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shown(x)])) : v);

export const dashboardServer = ({ settings = () => machine().dashboard, state = stateNow, people = pairedPeople, clock = Date.now } = {}) => {
  const look = kept(state); const allowed = codeKeeper({ people, clock });
  const act = async (request, url, from) => {
    const loop = ['/pause', '/resume'].includes(url.pathname); const steering = STEER.test(url.pathname);
    // Off, these addresses do not exist.
    if (!settings().write || !(loop || steering || TALK.test(url.pathname))) refuse(404, 'no such address');
    if (request.method !== 'POST') refuse(405, 'POST');
    if (from === 'tunnel') allowed(request.headers['x-peer-code'], loop || url.pathname.endsWith('/retry') ? 'control' : 'talk');
    if (steering) return steer(request, url);
    if (!loop) return route(request, url, () => false);
    const { why } = await bodyOf(request);
    const { pause, resume } = await import('./loop.mjs');
    if (url.pathname === '/pause') pause(typeof why === 'string' ? plain(why).slice(0, 200) : ''); else resume();
    return [200, { done: true }];
  };
  return createServer(async (request, response) => {
    const send = (code, type, body) => { if (response.destroyed) return; response.writeHead(code, { ...HEADERS, 'content-type': `${type}; charset=utf-8`, ...(code === 413 ? { connection: 'close' } : {}) }); response.end(body); };
    const json = (code, body) => send(code, 'application/json', `${JSON.stringify(body)}\n`);
    try {
      const { hosts, write } = settings();
      const from = cameFrom(request.headers, hosts);
      if (from === null) refuse(403, 'this name is not in dashboard.hosts');
      const url = new URL(request.url, 'http://localhost'); const reading = request.method === 'GET';
      if (reading && Object.hasOwn(FILES, url.pathname)) { const [file, type] = FILES[url.pathname]; return send(200, type, readFileSync(join(PAGE, file))); }
      // Proves to the page and to `peer dashboard` that Peer holds the port, before anybody shows the key there.
      if (reading && url.pathname === '/who') return json(200, who(url, request.socket.localPort));
      const given = /^Bearer (.+)$/.exec(request.headers.authorization ?? '')?.[1];
      if (given === undefined || !same(given, token())) refuse(401, 'show the key: "peer dashboard" prints the address that holds it');
      if (reading && url.pathname === '/state.json') return json(200, { ...await look(), write, code: write && from === 'tunnel' });
      if (reading && GRAPH.test(url.pathname)) return json(200, shown(graphAt(url)));
      const [code, body] = reading && TALK.test(url.pathname) ? await route(request, url, () => response.destroyed) : await act(request, url, from);
      return json(code, shown(body));
    } catch (e) {
      if (e instanceof Refused) return json(e.code, { error: e.message });
      if (e instanceof Stop) return json(409, { error: e.message });
      console.error(e);
      return json(500, { error: 'Peer itself failed: see "peer logs loop"' });
    }
  });
};
// No setting and no argument gives another address: nobody opens this to a network by mistake.
export const listen = (server, port) => new Promise((done, fail) => { server.once('error', fail); server.listen(port, '127.0.0.1', () => { server.off('error', fail); done(server.address().port); }); });

// --- peer dashboard ---------------------------------------------------------------------------------
const holdsPeer = async (port) => {
  const n = randomBytes(16).toString('hex'); const at = `127.0.0.1:${port}`;
  try { return same((await (await fetch(`http://${at}/who?n=${n}&at=${at}`, { signal: AbortSignal.timeout(5000) })).json()).proof, proof(at, n)); } catch { return false; }
};
// The part after # stays in the browser: it is in no request and in no log.
export const addresses = (port, { hosts }, key) => [`http://127.0.0.1:${port}/#${key}`, ...hosts.map((h) => `https://${h}/#${key}`)];
export const dashboard = async () => {
  const { dashboard: mine } = machine(); let { port } = mine; let there = false;
  try { port = await listen(dashboardServer(), port); } catch (e) {
    if (e.code !== 'EADDRINUSE') throw e;
    there = await holdsPeer(port) || stop(`port ${port} is held by another program: peer config set dashboard.port <another>`);
  }
  const [here, ...away] = addresses(port, mine, token());
  console.log(`${here}\n${away.map((a) => `through your tunnel   ${a}\n`).join('')}\nOpen it in a browser. It holds your key: whoever has this address sees your work${mine.write ? ' and can ask for more' : ''}.\n${mine.write ? '' : 'Read-only. To pause, talk and accept from the page: peer config set dashboard.write true\n'}${there ? 'The loop serves it already.' : 'Ctrl-C to close it; Peer goes on.'}`);
};

// --- beside the loop --------------------------------------------------------------------------------
// The port follows peer.yaml, even while a task runs for an hour. → what closes it.
export const keep = (settings, every = 3000) => {
  let open = null; let refused = '';
  const close = () => { const mine = open; open = null; return mine?.thread.terminate(); };
  const look = () => {
    let port; try { ({ port } = settings().dashboard); } catch { return; }
    if ((open?.port ?? 0) === port) return;
    close();
    if (port === 0) return;
    const mine = { port, thread: new Worker(new URL(import.meta.url), { workerData: { dashboardPort: port } }) };
    open = mine; mine.thread.unref();
    // It is tried again at the next look, and the loop goes on without it.
    const failed = (why) => { if (open !== mine) return; open = null; if (refused !== why) say(`the dashboard is not served on port ${port}: ${why}`); refused = why; };
    mine.thread.on('message', (m) => { if (m.error) failed(m.error); else { refused = ''; say(`dashboard: http://127.0.0.1:${port}, "peer dashboard" prints the address with its key`); } });
    mine.thread.on('error', (e) => failed(e.message)); mine.thread.on('exit', () => failed('its thread ended'));
  };
  look();
  const timer = setInterval(look, every); timer.unref();
  return () => { clearInterval(timer); return close(); };
};
if (!isMainThread && workerData?.dashboardPort) {
  listen(dashboardServer(), workerData.dashboardPort).then(() => parentPort.postMessage({ open: true }), (e) => { parentPort.postMessage({ error: e.message }); });
}

export const doctorLines = () => {
  const { port, write, hosts } = machine().dashboard;
  const text = `dashboard: ${port ? `port ${port} of this machine only` : 'only with "peer dashboard"'}, ${write ? 'a person can act from it' : 'read-only'}`;
  const unpaired = write && hosts.length > 0 && pairedPeople().length === 0;
  return [{ ok: !unpaired, good: text, bad: `${text}; from ${hosts.join(', ')} nothing can be changed until somebody is paired: "peer remote pair <person>"` }];
};
