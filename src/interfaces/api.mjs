// THE API: the conversation of `peer talk`, for your own programs. It listens on this machine only, inside the loop,
// and only files messages: the model's answers come from the loop, and accepted requests follow the usual pipeline.

import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { HOME, machine, Stop, stop } from '../config.mjs';
import { PAUSE_FILE, say, sleep } from '../host.mjs';
import { approveProduction, productionOf } from '../productions.mjs';
import { accept, answer, cancel, openRequest, requestOf, requests, standIn } from '../requests.mjs';

const TOKEN = join(HOME, 'api-token');
// The sandbox can reach this Mac's ports, and cannot read this file: what the model writes never speaks for you.
export const token = () => {
  try { writeFileSync(TOKEN, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
  if ((statSync(TOKEN).mode & 0o077) !== 0) stop(`${TOKEN} can be read by others: chmod 600 it, or delete it`);
  const read = readFileSync(TOKEN, 'utf8').trim();
  return read.length >= 32 ? read : stop(`${TOKEN} is too short: delete it, Peer writes another`);
};
export const same = (given, wanted) => { const [a, b] = [given, wanted].map((x) => Buffer.from(x)); return a.length === b.length && timingSafeEqual(a, b); };

export class Refused extends Error { constructor(code, message) { super(message); this.code = code; } }
export const refuse = (code, message) => { throw new Refused(code, message); };
const BODY = 100_000; const SPILL = 20_000_000;
// The bytes of a request are read once: whoever checks a signature over them reads them before the address is known. What goes
// over the limit is read too, up to a point, and thrown away: a program that is still sending when the line is cut never sees
// why it was refused, takes it for a failure of the network, and tries again for ever.
const RAW = new WeakMap();
export const rawOf = (request, most = BODY) => {
  if (!RAW.has(request)) RAW.set(request, (async () => { const parts = []; let size = 0; const long = () => refuse(413, 'the message is too long'); for await (const b of request) { size += b.length; if (size <= most) parts.push(b); else { parts.length = 0; if (size > most + SPILL) long(); } } return size > most ? long() : Buffer.concat(parts); })());
  return RAW.get(request);
};
export const bodyOf = async (request, most) => {
  if (!/^application\/json\b/.test(request.headers['content-type'] ?? '')) refuse(415, 'send JSON, with content-type: application/json');
  const bytes = await rawOf(request, most);
  let read; try { read = JSON.parse(bytes.toString('utf8')); } catch { refuse(400, 'this is not JSON'); }
  return read !== null && typeof read === 'object' && !Array.isArray(read) ? read : refuse(400, 'expected a JSON object');
};
const taskOf = (project, id) => { const f = join(HOME, 'projects', project, 'state', id, 'task.json'); if (!existsSync(f)) return null; const { stage, url, stopped } = JSON.parse(readFileSync(f, 'utf8')); return { stage, url: url ?? null, stopped: stopped?.reason ?? null, ...(stopped?.further ? { further: true } : {}), ...(stopped?.question ? { asks: true } : {}) }; };
// The text of a proposal says every piece of it: what a program reads of them stays here.
export const light = ({ goal, ...proposal }) => proposal;
export const lookOf = ({ answers, pieces, course, ...e }) => ({ ...e, reached: answers.filter((a) => a.reached).length, criteria: answers.length, pieces: pieces.length, ...(course ? { course: course.state } : {}) });
// `by` is null for a request opened in a terminal or by this API. `stand`: from `standIn`, once for a whole list.
export const told = (r, stand = standIn(r.project)) => { const { number, project, status, questions, proposal, why, events, kind, pictures, deliver } = r; return {
  id: number, project, repo: machine().projects[project]?.repo ?? null, by: events.find((e) => e.type === 'opened')?.by ?? null, kind: kind ?? 'software', status, questions, proposal: proposal && light(proposal), why: status === 'failed' ? why : null, ...(kind ? { production: productionOf(project, { number, kind, status, proposal, pictures }), ...(deliver ? { deliver, task: taskOf(project, number) } : {}) } : { task: taskOf(project, number) }), ...stand(r), count: events.length,
  events: events.map(({ key, read, link, ...e }) => (e.type === 'looked' ? lookOf(e) : light(e))),
}; };
const brief = ({ events, ...rest }) => rest;

const known = (project) => (Object.hasOwn(machine().projects, project) ? project : refuse(404, `unknown project "${project}"`));
// The dashboard answers these addresses too, behind its own checks; the console says who asks (`by`), and how it
// tells a request (`tell`).
export const route = async (request, url, gone, by, tell = told, { apart = false } = {}) => {
  const [head, project, id, action, ...rest] = url.pathname.split('/').slice(1).map((s) => { try { return decodeURIComponent(s); } catch { return refuse(400, 'unreadable address'); } });
  const { method } = request;
  if (head === 'projects' && project === undefined && method === 'GET') return [200, { paused: existsSync(PAUSE_FILE), projects: Object.entries(machine().projects).map(([name, p]) => ({ name, repo: p.repo, parts: (p.parts ?? []).map((x) => x.part), enabled: p.enabled !== false })) }];
  if (head !== 'requests' || project === undefined || rest.length > 0) return refuse(404, 'no such address: "peer api" lists them');
  known(project);
  if (id === undefined && method === 'GET') { const all = requests(project); const stand = standIn(project, all); return [200, { requests: all.map((r) => brief(tell(r, stand))) }]; }
  if (id === undefined && method === 'POST') { const { text, part, kind, about, given, effort } = await bodyOf(request); if (about !== undefined && apart) refuse(403, 'your rights do not allow a change to a task under way (control)'); return [201, tell(openRequest(project, text, part, { kind: kind === 'software' ? undefined : kind, by, about, apart, given, effort }))]; }
  if (id === undefined) return refuse(405, 'GET or POST');
  if (!requests(project).some((r) => r.number === id)) refuse(404, `no request "${id}"`);
  if (action === undefined && method === 'GET') {
    // `?after=4&wait=30` answers as soon as there are more than 4 events, or after 30 seconds.
    const [after, wait] = ['after', 'wait'].map((k) => Number(url.searchParams.get(k) ?? 0));
    if (!(after >= 0) || !(wait >= 0)) refuse(400, 'after and wait are numbers');
    for (const end = Date.now() + Math.min(wait, 60) * 1000; Date.now() < end && !gone() && requestOf(project, id).events.length <= after;) await sleep(500);
    return [200, tell(requestOf(project, id))];
  }
  if (method !== 'POST') return refuse(405, 'POST');
  const body = await bodyOf(request);
  if (action === 'messages') return [200, tell(answer(project, id, body.text, { person: by?.person, apart: body.apart === true, given: body.given }))];
  if (action === 'accept') return [200, tell(accept(project, id, Number.isInteger(body.revision) ? body.revision : refuse(400, 'give the "revision" of the proposal you have read')))];
  if (action === 'approve') {
    // Like a proposal, the file is named: what was finished since is another one.
    const { step, sha256 } = productionOf(project, requestOf(project, id)) ?? refuse(409, `${id} is not an accepted film or piece of music`);
    if (step !== 'finished' && step !== 'approved') refuse(409, `${id} is not finished`);
    if (body.sha256 !== sha256) refuse(409, `give the "sha256" of the finished file: it is ${sha256} now`);
    if (body.take !== undefined && !Number.isInteger(body.take)) refuse(400, '"take" is a number');
    if (body.to !== undefined && typeof body.to !== 'string') refuse(400, '"to" is a path in the repository');
    approveProduction(project, id, { take: body.take === undefined ? undefined : String(body.take), to: body.to });
    return [200, tell(requestOf(project, id))];
  }
  if (action === 'cancel') return [200, tell(cancel(project, id))];
  return refuse(404, 'no such address: "peer api" lists them');
};

export const apiServer = () => {
  const server = createServer(async (request, response) => {
    const send = (code, body) => { if (response.destroyed) return; response.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...(code === 413 ? { connection: 'close' } : {}) }); response.end(`${JSON.stringify(body)}\n`); };
    try {
      // A web page that makes its own name point here is recognised by that name.
      const { port } = server.address();
      if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(request.headers.host)) refuse(403, 'only by the address of this machine');
      const given = /^Bearer (.+)$/.exec(request.headers.authorization ?? '')?.[1];
      if (given === undefined || !same(given, token())) refuse(401, `show the token kept in ${TOKEN}: "authorization: Bearer …"`);
      send(...await route(request, new URL(request.url, 'http://localhost'), () => response.destroyed));
    } catch (e) {
      if (e instanceof Refused) return send(e.code, { error: e.message });
      if (e instanceof Stop) return send(409, { error: e.message });
      console.error(e);
      return send(500, { error: 'Peer itself failed: see "peer logs loop"' });
    }
    return undefined;
  });
  return server;
};

// The port follows peer.yaml, even while a task runs for an hour.
let open = null; let refused = '';
export const apiFollows = (port) => {
  if ((open?.port ?? 0) === port) return;
  if (open) { open.server.close(); open.server.closeAllConnections(); open = null; }
  if (port === 0) return;
  const mine = { port, server: apiServer() };
  open = mine;
  // It is tried again at the next round. The work goes on without it.
  mine.server.on('error', (e) => { if (refused !== e.message) say(`the API cannot listen on port ${port}: ${e.message}`); refused = e.message; if (open === mine) open = null; });
  mine.server.listen(port, '127.0.0.1', () => { refused = ''; say(`API: http://127.0.0.1:${port}`); });
};
// A file being written may be unreadable for an instant: the next look will do.
export const keepApi = (port, every = 3000) => { const look = () => { try { apiFollows(port()); } catch { /* the loop says it */ } }; look(); return setInterval(look, every); };
export const keep = (settings) => keepApi(() => settings().api.port);

export const apiHelp = () => {
  token();
  const { port } = machine().api; const at = `http://127.0.0.1:${port || 8011}`;
  return `${port ? `The API listens on ${at} while the loop runs (peer start).` : 'The API is closed. To open it, on this machine only:\n  peer config set api.port 8011'}

  token="$(cat ${TOKEN})"
  curl -H "authorization: Bearer $token" ${at}/projects

  GET   /projects                              the projects and their parts
  GET   /requests/<project>                    the requests
  POST  /requests/<project>                    {"text":"…","part":"…","kind":"…"}   a new one ("part" is optional; "kind": film or music, software otherwise; "about": the task it changes; "effort": low, medium, high, max, or sama, which starts and merges by itself; "given": files and documents to start from, such as ["f3","d1"])
  GET   /requests/<project>/<id>               the conversation; ?after=<count>&wait=30 waits for what comes next
  POST  /requests/<project>/<id>/messages      {"text":"…"}              your answer; with "apart":true, it is not about the task Peer named; "given" as above
  POST  /requests/<project>/<id>/accept        {"revision":1}            the proposal you have read: the work starts
  POST  /requests/<project>/<id>/approve       {"sha256":"…"}         the finished film or track; with "take", another take of it; with "to", a path of the repository, a pull request brings it there
  POST  /requests/<project>/<id>/cancel        {}

  status   thinking (Peer's turn) · asks · proposed · failed (your turn) · accepted · cancelled
  task     once accepted: its stage, its pull request, and why it stopped
  production   for a film or a track: its step (studio, finished, approved, changed), its folder, its file, and why it stopped

Whoever holds the token can have code written in your repositories. Keep it on this machine.`;
};
