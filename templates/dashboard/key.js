// How the page asks Peer. A key, a session or a code goes to nobody who has not just proved that he already knows it: when
// Peer stops, any program of the machine may take its port, and this page would go on asking.
export class Failed extends Error { constructor(code, message) { super(message); this.code = code; } }
const text = new TextEncoder();
const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
const half = (pair) => { const i = pair.indexOf('.'); return [pair.slice(0, i), pair.slice(i + 1)]; };

// What the page holds: the machine's key (a string), a person's address { person: '<name>.<key>' }, or a session
// { session: '<id>.<secret>' }. The server keeps only the SHA-256 of the last two: that is what it proves to know.
const kindOf = (held) => {
  // The invented fleet has a key for each role, and is told which one it must prove.
  if (typeof held === 'string') return { scheme: 'Bearer', value: held, asks: held.startsWith('demo=') ? `&${held}` : '', secret: async () => held };
  const [as, value] = held.session ? ['session', held.session] : ['as', held.person]; const [name, secret] = half(value);
  return { scheme: held.session ? 'Session' : 'Person', value, asks: `&${as}=${encodeURIComponent(name)}`, secret: async () => hex(await crypto.subtle.digest('SHA-256', text.encode(secret))) };
};

// `at` is the host this page was opened at: a proof given for another port is worth nothing here, so a program that
// passes the question on to Peer gains nothing either.
const proven = async (held, { at, ask, signal }) => {
  if (!globalThis.crypto?.subtle) throw new Failed('unsafe', 'a browser proves nothing here: open this page by https, or by 127.0.0.1');
  const n = hex(crypto.getRandomValues(new Uint8Array(16))); const { asks, secret } = kindOf(held);
  const r = await ask(`/who?n=${n}&at=${encodeURIComponent(at)}${asks}`, { signal, cache: 'no-store' });
  const { proof, error } = await r.json();
  // Not Peer, or a relay that says Peer is away: no answer, and no key.
  if (!r.ok || typeof proof !== 'string') throw new Failed('silent', typeof error === 'string' ? error : `the answer was ${r.status}`);
  const key = await crypto.subtle.importKey('raw', text.encode(await secret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  if (hex(await crypto.subtle.sign('HMAC', key, text.encode(`peer dashboard ${JSON.stringify([at, n])}`))) !== proof) throw new Failed('stranger', 'what answers at this address does not know your key, so it was not sent');
};

// Readings that leave together share one proof. A change always asks for its own, and a failure ends the one in hand:
// between two requests the server may have changed, and nothing tells the page.
const FRESH = 1000;
export const asking = ({ key, at, ask, clock = Date.now }) => {
  let last = null;
  const known = (held, signal) => {
    if (last?.held === JSON.stringify(held) && clock() - last.at < FRESH) return last.proof;
    const mine = { held: JSON.stringify(held), at: clock(), proof: proven(held, { at, ask, signal }) };
    last = mine; mine.proof.catch(() => { if (last === mine) last = null; });
    return mine.proof;
  };
  // `bytes`: a file, as it is, with its `name`.
  return async (path, { method, body, bytes, name = '', code, held = key(), signal = AbortSignal.timeout(20_000) } = {}) => {
    const verb = method ?? (body || bytes ? 'POST' : 'GET'); const what = bytes ? { 'content-type': 'application/octet-stream', 'x-peer-name': encodeURIComponent(name.toWellFormed?.() ?? name) } : body ? { 'content-type': 'application/json' } : {};
    if (verb !== 'GET') last = null;
    await known(held, signal);
    const { scheme, value } = kindOf(held);
    let r; try {
      r = await ask(path, {
        method: verb, signal, body: bytes ?? (body && JSON.stringify(body)), cache: 'no-store',
        headers: { authorization: `${scheme} ${value}`, ...what, ...(code ? { 'x-peer-code': code } : {}) },
      });
    } catch (e) { last = null; throw e; }
    const read = await r.json().catch(() => ({}));
    if (!r.ok) { last = null; throw new Failed(r.status, read.error ?? `the answer was ${r.status}`); }
    return read;
  };
};
