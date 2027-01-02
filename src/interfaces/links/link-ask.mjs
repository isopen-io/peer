// A SIGNED REQUEST TO A FOLLOWED INSTANCE, and its proven answer. What was last seen of each one lives here, in memory.

import { randomBytes } from 'node:crypto';
import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { machine } from '../../config.mjs';
import { ANSWER_LIMIT, addressProblem, fingerprint, isLoopback, learned, NEW_HEALTH, own, PROVED_FOR, readAnswer, REQUEST_LIMIT, signedHeaders, TEAM_LIMIT, WAITS } from './link-rules.mjs';
import { linksNow } from './link-store.mjs';

// The name of an invitation is somebody's word: when it leads to this machine, whoever holds the port here is not called. It
// is judged on the very addresses the connection is about to use.
const HERE = 'ELOOPBACK';
const elsewhere = (lookup) => (name, options, done) => lookup(name, options, (e, found, family) => {
  if (!e && (Array.isArray(found) ? found.map((f) => f.address) : [found]).some(isLoopback)) return done(Object.assign(new Error(HERE), { code: HERE }));
  return done(e, found, family);
});
const FAILED = { ECONNREFUSED: 'nothing answers there', [HERE]: 'that name leads to this machine: if it is right, its owner gives the address here with peer link add --at' };
// `given`: the owner of this machine gave the address, with --at.
// `large`: what is said between the teams of two Peers, where commits travel.
// One request, one answer, no redirect, no cookie, nothing kept open. → { state, status?, body?, error?, ms }
export const exchange = ({ address, key, me, given = false }, { method = 'GET', path, body, person = null, wait = WAITS.usual, signal, clock = Date.now, random = randomBytes, lookup = dns.lookup, large = false }) => new Promise((done) => {
  const began = performance.now(); const end = (answer) => done({ ...answer, ms: Math.round(performance.now() - began) });
  const to = new URL(path, address); const text = body === undefined ? '' : JSON.stringify(body);
  // A path such as "//elsewhere" names another machine.
  if (to.origin !== new URL(address).origin) return end({ state: 'refused', error: 'this is not an address of that instance', here: true });
  if (Buffer.byteLength(text) > (large ? TEAM_LIMIT : REQUEST_LIMIT)) return end({ state: 'refused', error: 'the message is too long', here: true });
  const target = `${to.pathname}${to.search}`; const nonce = random(16).toString('hex'); let over = false; let timer;
  const finish = (answer) => { if (over) return; over = true; clearTimeout(timer); signal?.removeEventListener('abort', left); end(answer); };
  const headers = { ...signedHeaders(key, { hub: me, method, target, at: clock(), nonce, person, body: text }), ...(body === undefined ? {} : { 'content-type': 'application/json' }), 'content-length': Buffer.byteLength(text) };
  const r = (to.protocol === 'https:' ? https : http).request(to, { method, path: target, headers, agent: false, lookup: given ? lookup : elsewhere(lookup) }, (a) => {
    const parts = []; let size = 0;
    a.on('data', (b) => { size += b.length; if (size > (large ? TEAM_LIMIT : ANSWER_LIMIT)) { finish({ state: 'unknown', error: `the answer is longer than ${(large ? TEAM_LIMIT : ANSWER_LIMIT) / 1e6} MB: nothing of it is read` }); r.destroy(); } else parts.push(b); });
    a.on('end', () => finish(readAnswer(key, { nonce, status: a.statusCode, proof: a.headers['x-peer-proof'], body: Buffer.concat(parts) })));
    a.on('error', () => finish({ state: 'unreachable', error: 'the answer was cut' }));
  });
  const left = () => { finish({ state: 'late', error: 'nobody waits for this answer any more', here: true }); r.destroy(); };
  r.on('error', (e) => finish({ state: 'unreachable', error: FAILED[e.code] ?? `it cannot be reached (${e.code ?? 'no answer'})` }));
  const most = Math.min(wait, large ? WAITS.team : WAITS.most);
  timer = setTimeout(() => { finish({ state: 'late', error: `no answer in ${Math.round(most / 1000)} seconds` }); r.destroy(); }, most);
  if (signal?.aborted) return left();
  signal?.addEventListener('abort', left, { once: true });
  return r.end(text);
});

// By the link's key too: a link made again under the same name starts afresh.
const health = new Map();
const kept = (name, link) => { const h = health.get(name); return h && h.of === fingerprint(link.key) ? h : { ...NEW_HEALTH, of: fingerprint(link.key) }; };
export const forgotten = (name) => { health.delete(name); };
// What was last seen of an instance, without asking it. → the shape `health`; `state` is null before the first question.
export const healthOf = (name) => { const link = own(linksNow().out, name); const { state, seen, ms, error } = link ? kept(name, link) : { ...NEW_HEALTH, state: 'none' }; return { state, seen, ms, error, may: link?.may ?? [] }; };

const here = () => { const { dashboard, api, engine } = machine(); return { ports: [dashboard.port, api.port, engine.port], hosts: dashboard.hosts }; };
// One signed request to a followed instance, and its proven answer. `signal` ends a wait when the page leaves.
// → { state: 'ok', status, body, ms } | { state: 'late' | 'unreachable' | 'refused' | 'unknown' | 'clock', error }
//   'ok' is any proven answer but a 401, which is 'clock', and a 403, which is 'refused' and has its status and body too.
export const ask = async (name, { method = 'GET', path, body, person = null, wait = WAITS.usual, signal, clock = Date.now, large = false } = {}) => {
  const link = own(linksNow().out, name);
  if (!link) return { state: 'unknown', error: `${name} is not followed from here` };
  // The settings may have given that port to this machine since.
  const wrong = addressProblem(link.address, here()); if (wrong) return { state: 'unreachable', error: wrong };
  const reading = method === 'GET' && body === undefined; const before = kept(name, link);
  // Who fails is asked less often. Somebody who presses a button is answered all the same.
  if (reading && !large && clock() < before.again && before.last) return before.last;
  const send = async (what) => {
    const answer = await exchange(link, { ...what, signal, clock });
    // What was decided on this side says nothing of the instance.
    if (!answer.here) health.set(name, learned(kept(name, link), answer, { at: clock(), hello: what.path === '/own/hello', reading: (what.method ?? 'GET') === 'GET', quick: (what.wait ?? 0) <= WAITS.usual }));
    return answer;
  };
  // Words go only to an address that has just proved to hold the key.
  if (!reading && !(before.proved !== null && Math.abs(clock() - before.proved) <= PROVED_FOR)) { const first = await send({ path: '/own/hello' }); if (first.state !== 'ok') return first; }
  return send({ method, path, body, person, wait, large });
};
