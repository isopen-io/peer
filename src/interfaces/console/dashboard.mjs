// THE DASHBOARD: what `peer status` says, in a page that this machine serves to itself.
//
// It reads. With `dashboard.write` a person also pauses, talks and accepts, through the functions of the command line. It
// listens on the loopback address and nowhere else: whoever wants it on a phone brings a tunnel and names its host.
// `picture()` changes the current project of its process: beside the loop, all of this lives in a thread of its own, with
// its own copy of every module, so that a page never moves the ground under the work, and never holds the loop up.

import { createHmac, randomBytes } from 'node:crypto';
import { closeSync, existsSync, openSync, readFileSync, readSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { bodyOf, Refused, refuse, route, same, token } from '../api.mjs';
import { HOME, machine, Stop, stop } from '../../config.mjs';
import { consoleRoute, openable, openerOf } from './console.mjs';
import { flowOf, link, oneLine, productionWay, taskGraph } from './console-graph.mjs';
import { note } from './console-journal.mjs';
import { asked, codeRight } from './console-rules.mjs';
import { waits } from './console-waits.mjs';
import { HEADERS, movedTo, pageFile } from './console-page.mjs';
import { ENDS } from '../../again.mjs';
import { graphOf, moveWords } from '../../graph.mjs';
import { P, readTask, say } from '../../host.mjs';
import { doctorLines as linkLines, hello, linkCaller } from '../links/links.mjs';
import { waitingFor } from '../../notify.mjs';
import { forgetCommand, inviteCommand, personCaller, proofFor, signin } from './people.mjs';
import { teamRoute } from '../team/team.mjs';
import { platform } from '../../platform.mjs';
import { routed } from '../../route.mjs';
import { nameOf, partFor, rowOf, shown } from '../../rules.mjs';
import { shapedFlow } from '../../shape.mjs';
import { mergesLater, plain } from '../../status.mjs';
import { issuesHere, walkHere } from '../../steer.mjs';
import { memoryHere, tierOf } from '../../tiers.mjs';
import { codeKeeper, openAgain } from '../remote/tunnel-codes.mjs';

// --- what the page shows ----------------------------------------------------------------------------
const FACTS = {
  'step-done': (f) => (f.by && !['next', 'skip', 'made', 'unknown'].includes(f.by) ? `"${f.step}": ${moveWords(f)}` : f.refused ? `"${f.step}" refused, the next judge reads the same version` : `finished "${f.step}"`),
  'step-stopped': (f) => `stopped at "${f.step}"`, 'sent-back': (f) => moveWords({ ...f, by: 'person' }), amended: (f) => moveWords({ ...f, by: 'amend' }),
  again: (f) => (f.to ? `what holds it was seen again (round ${f.round}): ${f.difficulty}. ${moveWords({ ...f, by: 'round' })}` : `what holds it was seen again (round ${f.round}), and it stops: ${ENDS[f.course] ?? f.course}`), cut: (f) => `was cut at "${f.step}" and goes on from there`,
  'stage-notes': (f) => `noted ${f.notes?.length ?? 0} fact(s) at "${f.step}"`, 'auto-merge': () => 'merged by itself',
  decided: (f) => (f.reflex ? `nobody decided what comes after "${f.after}", and the flow went on: ${f.reflex}` : f.to ? `its mind chose "${f.to}" after "${f.after}": ${f.why}` : f.act === 'next' ? `its mind saw no other way after "${f.after}": ${f.why}` : `its mind ${f.act === 'ask' ? 'asks you' : 'stops'} after "${f.after}": ${f.why}`),
  said: (f) => `${{ person: 'you said', mind: f.asks ? 'its mind asks you' : 'its mind says', peer: 'its mind was told' }[f.by] ?? f.by}: ${f.words}`,
  ran: (f) => `"${f.step}" ran ${f.tool}${f.where === 'computer' ? ' on this computer' : ''}: ${f.code === 0 ? 'done' : f.code === 'refused' ? 'you refused it' : 'it failed'}`,
  used: (f) => `"${f.step}" used ${f.in} tokens read and ${f.out} written by ${f.model}${f.money > 0 ? `: ${f.money < 0.01 ? 'less than 0.01' : f.money.toFixed(2)} ${f.currency}` : ''}`,
  kept: (f) => `"${f.step}" left ${f.tools?.length ?? 0} tool(s) for the next sessions: ${(f.tools ?? []).join('; ')}`,
  observed: (f) => `had ${f.what?.length ?? 0} thing(s) observed for "${f.step}"`,
  looked: (f) => `had ${f.files?.length ?? 0} file(s) looked at for "${f.step}", by ${f.by}`,
  routed: (f) => `chose its steps: ${(f.steps ?? []).join(' → ')}`,
  research: (f) => (f.findings > 0 ? `read the web ${f.step === 'main' ? 'on the subject' : `for "${f.step}"`}: ${f.findings} finding(s) from ${f.sites} site(s)` : 'looked on the web, and found nothing to use'),
};
export const viewOf = (seen, { at = Date.now(), flows = {}, graphs = {}, issues = {}, walk = null, made = null, journal = [], ...more } = {}) => {
  const { engine, loop, paused, hindrances, now, projects } = seen;
  // Peer will merge some by itself: those wait for the CI, not for a person.
  const waits = waitingFor({ projects: projects.filter((p) => p.enabled).map((p) => ({ ...p, tasks: p.tasks.filter((t) => !mergesLater(t)) })), hindrances: {}, paused: false }, at);
  // A goal is looked at as a whole: the steps are those of its pieces.
  const whole = now?.stage === 'goal'; const [steps, drawn] = whole ? [{}, {}] : [flows, graphs];
  const requestAt = (project, number) => projects.find((p) => p.name === project)?.requests.some((r) => r.number === number);
  const urlOf = ({ project, number }) => projects.find((p) => p.name === project)?.tasks.find((t) => t.number === number)?.url;
  return {
    at, engine, loop, paused: typeof paused === 'string' ? oneLine(paused) : paused, ...more,
    // A loop that is off has seen nothing lately: its old words would mislead.
    held: loop === 'off' ? [] : hindrances.map((h) => ({ text: oneLine(h.text), remedy: oneLine(h.remedy), since: h.since })),
    now: !now ? [] : [{
      project: now.project ?? null, number: now.number ?? null, name: now.number ? nameOf(now.number) : null, title: oneLine(now.title), stage: made?.stage ?? now.stage ?? null, stages: made?.graph.nodes.map((n) => n.name) ?? steps[now.project] ?? [], graph: made?.graph ?? drawn[now.project] ?? null, walk: made?.walk ?? (whole ? null : walk), attempt: now.attempt ?? null, tries: now.tries ?? null,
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
  const { picture } = await import('../../loop.mjs');
  const seen = picture(); const flows = {}; const graphs = {}; const issues = {}; let walk = null;
  // A film or a piece of music has a graph of its own.
  const { now } = seen; const made = now?.stage === 'studio' && now.number ? productionWay(now.project, now.number) : null;
  for (const { name } of seen.projects) {
    // The task under way is drawn with its own limits.
    const own = seen.now?.project === name && seen.now.number && existsSync(join(P.state, String(seen.now.number), 'task.json')) ? readTask(seen.now.number) : {};
    const here = seen.now?.project === name ? { shape: own.shape, work: own.work, route: own.route, wants: own.wants, stage: seen.now.stage } : {};
    const flow = partFor(shapedFlow(routed(flowOf(name), here.route), here.shape), here.work); flows[name] = rowOf(flow, here); graphs[name] = taskGraph(name, here); issues[name] = issuesHere()?.issues.length ?? 0;
    if (seen.now?.project === name && seen.now.number) walk = walkHere(seen.now.number);
  }
  return viewOf(seen, { machine: profile(), flows, graphs, issues, walk, made, journal: recent(seen.projects) });
};
// Several pages open at once ask the machine once. What was just changed is asked again: `forget`.
const kept = (work, ms = 1000) => { let last; const ask = () => { if (!last || Date.now() - last.at > ms) { const mine = { at: Date.now(), value: work() }; last = mine; mine.value.catch(() => { if (last === mine) last = undefined; }); } return last.value; }; return Object.assign(ask, { forget: () => { last = undefined; } }); };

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
export { codeKeeper };

// --- the server -------------------------------------------------------------------------------------
// What the addresses of before the console did, as the journal says it.
const wordsOf = (pathname) => {
  const [head, project, id, action] = pathname.split('/').slice(1).map((p) => { try { return decodeURIComponent(p); } catch { return '?'; } });
  if (head !== 'requests') return head === 'pause' ? 'paused' : 'resumed';
  return id === undefined ? `opened a request in ${project}` : `${{ messages: 'answered', accept: 'accepted', cancel: 'gave up' }[action]} ${id} in ${project}`;
};
// → what is asked of a conversation at those addresses, and who opened it.
const toChange = async (request, url) => {
  const { method, what, project, id } = asked(request.method, url.pathname.split('/').slice(1).map((s) => { try { return decodeURIComponent(s); } catch { return refuse(400, 'unreadable address'); } }));
  if (method) refuse(405, method);
  if (!Object.hasOwn(machine().projects, project)) refuse(404, `unknown project "${project}"`);
  if (what === 'open') { const { part, kind } = await bodyOf(request); openable(project, part, kind); return { what }; }
  const by = openerOf(project, id); return by === undefined ? refuse(404, `no request "${id}"`) : { what, by };
};
const TALK = /^\/requests\/[^/]+(\/[^/]+(\/(messages|accept|cancel))?)?$/;
const proof = (at, nonce) => createHmac('sha256', token()).update(`peer dashboard ${JSON.stringify([at, nonce])}`).digest('hex');
// Never for another port of this machine: who holds that one could ask here, and pass for Peer there.
const who = (url, port) => {
  const [at, n] = ['at', 'n'].map((k) => url.searchParams.get(k) ?? '');
  if (at === '' || n === '') refuse(400, 'give "at", the host of the page, and "n"');
  if (LOCAL.test(at.toLowerCase()) && Number(at.match(/:(\d+)$/)?.[1] ?? 80) !== port) refuse(409, `Peer serves this page on port ${port}: open it there, and give a tunnel the same number at both ends`);
  // A person's page asks with what it holds: the machine's key is not theirs to check.
  return proofFor(url) ?? { proof: proof(at, n) };
};

// Who is calling: the owner with the machine's key, a person with their session, or a hub with its link.
// → the caller that src/interfaces/console/console.mjs describes.
const OWNER = ['read', 'talk', 'control', 'admin', 'machine', 'terminal'];
const callerOf = async (request, url, { from, allowed, clock, settings }) => {
  const [, scheme, given] = /^(\w+) (.+)$/.exec(request.headers.authorization ?? '') ?? [];
  if (scheme === 'PeerLink') return linkCaller(request, url, given, { write: settings().write });
  if (scheme === 'Session') return personCaller(request, url, { given, from, clock });
  if (scheme !== 'Bearer' || !same(given, token())) refuse(401, 'show the key: "peer dashboard" prints the address that holds it');
  // From a tunnel the key reads; a change asks for the code of a paired person who has the right.
  return { kind: 'owner', from, person: null, hub: null, may: OWNER, projects: null, code: (right) => (from === 'tunnel' ? allowed(request.headers['x-peer-code'], right) : null) };
};

export const dashboardServer = ({ settings = () => machine().dashboard, state = stateNow, people = pairedPeople, clock = Date.now } = {}) => {
  const look = kept(state); const allowed = codeKeeper({ people, clock });
  // The addresses of before the console: this instance, with the machine's key.
  const act = async (request, url, caller) => {
    const loop = ['/pause', '/resume'].includes(url.pathname);
    // Off, these addresses do not exist.
    if (!settings().write || !(loop || TALK.test(url.pathname))) refuse(404, 'no such address');
    if (request.method !== 'POST') refuse(405, 'POST');
    // What does not exist takes no code, and what somebody else opened takes the one of who administers.
    const { what, by } = loop ? { what: url.pathname.slice(1) } : await toChange(request, url);
    const person = caller.code(codeRight(caller, what, by));
    note({ who: person ?? 'owner', what: wordsOf(url.pathname) });
    if (!loop) return route(request, url, () => false).finally(look.forget);
    const { why } = await bodyOf(request);
    const { pause, resume } = await import('../../loop.mjs');
    if (url.pathname === '/pause') pause(typeof why === 'string' ? plain(why).slice(0, 200) : ''); else resume();
    look.forget(); return [200, { done: true }];
  };
  const before = async (request, response, url, caller) => {
    if (caller.kind !== 'owner') refuse(404, 'no such address');
    const reading = request.method === 'GET'; const { write } = settings();
    if (reading && url.pathname === '/state.json') return [200, { ...await look(), write, code: write && caller.from === 'tunnel' }];
    const [code, body] = reading && TALK.test(url.pathname) ? await waits(caller, Number(url.searchParams.get('wait')), () => route(request, url, () => response.destroyed)) : await act(request, url, caller);
    return [code, shown(body)];
  };
  return createServer(async (request, response) => {
    // A hub checks the proof of every answer: `seal` gives its headers once the link is known.
    let seal = null; let holds = () => true; let over = 'no such link';
    const send = (code, type, body, more = {}) => { if (response.destroyed) return; response.writeHead(code, { ...HEADERS, 'content-type': `${type}; charset=utf-8`, ...(code === 413 ? { connection: 'close' } : {}), ...more, ...(seal?.(code, body) ?? {}) }); response.end(body); };
    const write = (code, body, more) => send(code, 'application/json', `${JSON.stringify(body)}\n`, more);
    // A link that was removed while its answer was being made, or waited for, is told what any stranger is; a person, that
    // their session is over.
    const json = (...answer) => { if (holds()) return write(...answer); seal = null; return write(401, { error: over }); };
    try {
      const { hosts } = settings();
      const from = cameFrom(request.headers, hosts);
      if (from === null) refuse(403, 'this name is not in dashboard.hosts');
      const url = new URL(request.url, 'http://localhost'); const reading = request.method === 'GET';
      const file = reading ? pageFile(url.pathname) : null;
      if (file) return send(200, file.type, file.bytes);
      if (reading && movedTo(url)) return send(302, 'text/plain', '', { location: movedTo(url) });
      // Proves to the page and to `peer dashboard` that Peer holds the port, before anybody shows a key there.
      if (reading && url.pathname === '/who') return json(200, who(url, request.socket.localPort));
      if (url.pathname === '/signin') return json(...await signin(request, url, { from, clock }));
      if (url.pathname === '/link/hello') return json(...await hello(request, url));
      // Agents that are not linked, with a key of their own. Without one that was given, these addresses do not exist.
      const team = await teamRoute(request, url, { from, clock }); if (team) return json(...team);
      const caller = await callerOf(request, url, { from, allowed, clock, settings });
      seal = caller.seal ?? null; holds = caller.holds ?? holds; over = caller.over ?? over;
      // A hub is told why, with a proof: a refusal that comes after a good signature is thrown only once the answer can be sealed.
      if (caller.refused) refuse(caller.refused.code, caller.refused.words);
      const ground = { settings, look, gone: () => response.destroyed || !holds(), clock };
      return json(...await consoleRoute(request, url, caller, ground) ?? await before(request, response, url, caller));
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
export const dashboard = async (args = []) => {
  if (args.includes('--demo')) return (await import('./console-demo.mjs')).demo(args.filter((a) => a !== '--demo'));
  if (args[0] === 'invite') return inviteCommand(args.slice(1));
  if (args[0] === 'forget') return forgetCommand(args.slice(1));
  if (args.length > 0) stop('peer dashboard [--demo | invite <person> | forget <person>]');
  const { dashboard: mine } = machine(); let { port } = mine; let there = false;
  try { port = await listen(dashboardServer(), port); } catch (e) {
    if (e.code !== 'EADDRINUSE') throw e;
    there = await holdsPeer(port) || stop(`port ${port} is held by another program: peer config set dashboard.port <another>`);
  }
  const wrong = openAgain(); const [here, ...away] = addresses(port, mine, token());
  console.log(`${wrong ? `${wrong}\n\n` : ''}${here}\n${away.map((a) => `through your tunnel   ${a}\n`).join('')}\nOpen it in a browser. It holds your key: whoever has this address sees your work${mine.write ? ' and can ask for more' : ''}.\n${mine.write ? '' : 'Read-only. To pause, talk and accept from the page: peer config set dashboard.write true\n'}${there ? 'The loop serves it already.' : 'Ctrl-C to close it; Peer goes on.'}`);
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
  return [{ ok: !unpaired, good: text, bad: `${text}; from ${hosts.join(', ')} nothing can be changed until somebody is paired: "peer remote pair <person>"` }, ...linkLines()];
};
