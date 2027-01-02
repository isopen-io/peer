// What the page holds, what it asks for and how often, and what it does when Peer stops answering.
import { asking, Failed } from './key.js';
import { minded } from './mind-words.js';
import { hashFor, mayRead, news, needsCode, placesFor, routeOf, runsIt } from './words.js';

// --- who is asking ----------------------------------------------------------------------------------
// The key comes after the #, which no request carries. It is taken out of the address bar, and lives as long as this tab.
const PLACES = { key: 'peer-key', person: 'peer-person', session: 'peer-session' };
const kept = (k) => sessionStorage.getItem(PLACES[k]); const keep = (k, v) => (v ? sessionStorage.setItem(PLACES[k], v) : sessionStorage.removeItem(PLACES[k]));
export const holdings = () => (kept('session') ? { session: kept('session') } : kept('person') ? { person: kept('person') } : kept('key'));
export const personHere = () => kept('person')?.split('.')[0] ?? null;
// → whether these words hold a key. `demo=owner` and the like only open the invented fleet: a real Peer does not know them.
export const take = (words) => {
  const given = words.trim().replace(/^.*#/, '');
  if (/^p=[^.]+\..{16,}$/.test(given)) { forget(); keep('person', given.slice(2)); return true; }
  if (given.startsWith('/') || !(given.length >= 32 || /^demo=[a-z]+$/.test(given))) return false;
  forget(); keep('key', given); return true;
};
export const forget = () => { for (const k of Object.keys(PLACES)) keep(k, null); for (const k of ['peer-asked', 'peer-typed']) sessionStorage.removeItem(k); S.got = {}; S.me = null; };

export const S = { me: null, route: { place: 'none' }, got: {}, skew: 0, lost: null, locked: null, said: '' };
export const call = asking({ key: holdings, at: location.host, ask: (...a) => fetch(...a) });
export const got = (path) => S.got[path]?.value ?? null;
export const troubleWith = (path) => S.got[path]?.error ?? null;
export const now = () => Date.now() - S.skew;
const enc = encodeURIComponent;
export const at = { state: (n) => `/instances/${enc(n)}/state.json`, doctor: (n) => `/instances/${enc(n)}/doctor.json`, talk: (s) => `/instances/${enc(s.instance)}/requests/${enc(s.project)}/${enc(s.id)}`, mind: (s) => `/instances/${enc(s.instance)}/mind/${enc(s.project)}/${enc(s.id ?? s.number)}`, models: (n) => `/instances/${enc(n)}/models.json`, team: (n) => `/instances/${enc(n)}/team.json` };

let draw = () => {}; let speak = () => {};
export const drawnBy = (render, say) => { draw = render; speak = say; };
export const redraw = () => draw();
export const announce = (text) => { if (text) speak(text); };

// --- what a place needs, and how often ----------------------------------------------------------------
const needs = ({ me, route }) => {
  const reads = me.may.includes('read'); const { place, instance } = route; const s = 1000; const asks = reads || me.may.includes('talk'); const mine = place === 'sessions' && route.id && minded(got('/sessions.json')?.sessions, route);
  return [
    ['/me', 30 * s], ['/sessions.json', 2.5 * s], ...(reads ? [['/fleet.json', 2.5 * s]] : []),
    ...(place === 'sessions' || place === 'admin' ? [['/repos.json', 30 * s]] : []),
    ...(place === 'papers' ? [['/papers.json', 3 * s], ['/repos.json', 30 * s]] : asks ? [['/papers.json', (place === 'sessions' ? 10 : 60) * s]] : []), // elsewhere, for the search only
    ...(place === 'instance' && mayRead(got('/fleet.json')?.instances, instance) ? [[at.state(instance), 2 * s], [at.doctor(instance), 60 * s], ...(['models', 'team'].includes(route.view) ? [[at[route.view](instance), 5 * s]] : [])] : []),
    ...(mine ? [[at.mind(route), (mine.turn === 'over' ? 60 : 3) * s]] : []),
    ...(runsIt(me) ? [['/projects.json', (place === 'projects' ? 5 : 60) * s]] : []),
    ...(place === 'projects' && route.project ? [[`/projects/${enc(route.project)}`, 4 * s], ...(route.id ? [[`/projects/${enc(route.project)}/${route.id}`, 20 * s]] : [])] : []),
    ...(place === 'admin' ? [['/links.json', 4 * s], ['/people.json', 15 * s], ['/journal.json', 5 * s]] : []),
  ];
};
const lock = (why) => { S.locked = { why, person: personHere() }; S.lost = null; };
const asked = async (path) => {
  const before = S.got[path]; const mine = { ...before, asked: Date.now() }; S.got[path] = mine;
  try {
    const value = await call(path);
    if (typeof value.at === 'number' && ['/fleet.json', '/sessions.json'].includes(path)) S.skew = Date.now() - value.at;
    if (path === '/me') S.me = value; else announce(news(before?.value, value, got('/fleet.json')?.instances));
    if (S.got[path] === mine) S.got[path] = { value, asked: mine.asked, read: Date.now() };
  } catch (e) { mine.error = e instanceof Failed ? e : new Failed('away', 'no answer'); throw mine.error; }
};
// A key that is refused, or a stranger at this address: nothing more is sent.
const ended = (e) => {
  // Sessions live in the server's memory: after a restart it can prove none. The address of the person is asked about next.
  if (kept('session') && (e.code === 401 || e.code === 'stranger')) { keep('session', null); if (!kept('person')) forget(); S.me = null; lock('This session is over: it lasts 12 hours, and ends when Peer restarts there.'); return true; }
  if (e.code === 'stranger') { forget(); lock('What answers here does not know your key: it was not sent, and this page has forgotten it. Open the address that Peer printed on the machine again.'); return true; }
  if (e.code === 'unsafe') { lock(`This page cannot work here: ${e.message}.`); return true; }
  if (e.code !== 401) return false;
  forget(); lock('This key is not the one of this machine any more. Run "peer dashboard" there again, and open the address it prints.'); return true;
};

// The place the address asks for, or the first this caller has: the address then says that one.
export const steer = () => { S.route = routeOf(location.hash, S.me); const is = hashFor(S.route); if (location.hash.startsWith('#/') && location.hash !== is) history.replaceState(null, '', is); };

let timer; let busy = false; let again = false;
export const refresh = async ({ all = false } = {}) => {
  clearTimeout(timer);
  const held = holdings();
  if (!held || (held.person && !held.session)) { lock(S.locked?.why ?? null); return draw(); }
  if (busy) { again ||= all; return undefined; }
  busy = true;
  try {
    if (!S.me) { await asked('/me'); steer(); }
    const due = needs(S).filter(([p, every]) => all || !S.got[p]?.asked || Date.now() - S.got[p].asked >= every - 100);
    const done = await Promise.allSettled(due.map(([p]) => asked(p)));
    const failed = done.flatMap((d) => (d.status === 'rejected' ? [d.reason] : [])); const end = failed.find((e) => e.code === 'stranger' || e.code === 'unsafe' || e.code === 401);
    if (end) throw end;
    // One place that fails says so where it is; when nothing at all answers, Peer is away.
    if (failed.length > 0 && failed.length === done.length && failed.every((e) => ['away', 'silent'].includes(e.code))) throw failed[0];
    if (done.length > failed.length) { if (S.lost) announce('Peer answers again.'); S.lost = null; }
    S.locked = null;
  } catch (e) {
    if (!ended(e)) { if (!S.lost) { S.lost = { since: Date.now(), why: e.code === 'away' || e.code === 'silent' ? '' : e.message }; announce('Peer does not answer any more.'); } }
  } finally {
    busy = false; draw();
    if (!document.hidden && !S.locked) timer = setTimeout(refresh, again ? 0 : S.lost ? 4000 : 1000, { all: again });
    again = false;
  }
  return undefined;
};
document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(timer); else refresh(); });

export const go = (hash) => { if (location.hash === hash) return; history.pushState(null, '', hash); dispatchEvent(new Event('peer-route')); };
export const canOpen = (place) => S.me && placesFor(S.me).some((p) => p.id === place);

// --- changes ----------------------------------------------------------------------------------------
let askCode = async () => null;
export const codesFrom = (ask) => { askCode = ask; };
export const GIVEN_UP = Symbol('the person closed the box where the code goes');
// One change. Where the role needs one, it asks for a fresh code, and again after a wrong one. → the answer, or GIVEN_UP.
export const change = async (action, path, { method, body = {}, what, ...more }) => {
  let error = ''; let wants = needsCode(S.me, action);
  for (;;) {
    let code; if (wants) { code = await askCode({ what, error }); if (code === null) return GIVEN_UP; }
    try { const answer = await call(path, { method: method ?? 'POST', body, code, ...more }); refresh({ all: true }); return answer; } catch (e) {
      if (e.code === 'stranger' || e.code === 'unsafe') { ended(e); draw(); }
      // Too many wrong codes: the box says what to do, and asks for no other.
      if (e.code === 429 && wants) { await askCode({ what, error: e.message, closed: true }); return GIVEN_UP; }
      if (e.code !== 401) throw e;
      // Is it the code, or the session itself? The server still says who we are in the first case.
      try { await call('/me'); } catch (own) { if (ended(own)) draw(); throw own; }
      error = wants ? e.message : ''; wants = true;
    }
  }
};
export const wrong = (e) => (e instanceof Failed ? e.message : 'Peer did not answer: look at the page before trying again.');

// --- in and out -------------------------------------------------------------------------------------
export const signIn = async (code) => {
  let session; try { ({ session } = await call('/signin', { method: 'POST', body: { code }, held: { person: kept('person') } })); } catch (e) { if (e.code === 'stranger') ended(e); throw e; }
  keep('session', session); S.locked = null; S.me = null; await refresh();
};
export const signOut = async () => { try { if (kept('session')) await call('/signin', { method: 'DELETE' }); } catch { /* it ends by itself */ } forget(); lock('You are signed out, and this page has forgotten your address.'); draw(); };
