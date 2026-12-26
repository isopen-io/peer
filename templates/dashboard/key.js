// How the page asks Peer. The key goes to nobody who has not just proved that he already knows it: when Peer stops, any
// program of the machine may take its port, and this page would go on asking.
export class Failed extends Error { constructor(code, message) { super(message); this.code = code; } }
const text = new TextEncoder();
const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

// `at` is the host this page was opened at: a proof given for another port is worth nothing here, so a program that
// passes the question on to Peer gains nothing either.
const proven = async (key, { at, ask, signal }) => {
  if (!globalThis.crypto?.subtle) throw new Failed('unsafe', 'a browser proves nothing here: open this page by https, or by 127.0.0.1');
  const n = hex(crypto.getRandomValues(new Uint8Array(16)));
  const r = await ask(`/who?n=${n}&at=${encodeURIComponent(at)}`, { signal, cache: 'no-store' });
  const { proof, error } = await r.json();
  // Not Peer, or a relay that says Peer is away: no answer, and no key.
  if (!r.ok || typeof proof !== 'string') throw new Failed('silent', typeof error === 'string' ? error : `the answer was ${r.status}`);
  const secret = await crypto.subtle.importKey('raw', text.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  if (hex(await crypto.subtle.sign('HMAC', secret, text.encode(`peer dashboard ${JSON.stringify([at, n])}`))) !== proof) throw new Failed('stranger', 'what answers at this address does not know your key, so it was not sent');
};
// Before each request, not once: between two of them the server may have changed, and nothing tells the page.
export const asking = ({ key, at, ask }) => async (path, { body, code, signal = AbortSignal.timeout(20_000) } = {}) => {
  const mine = key();
  await proven(mine, { at, ask, signal });
  const r = await ask(path, {
    method: body ? 'POST' : 'GET', signal, body: body && JSON.stringify(body),
    headers: { authorization: `Bearer ${mine}`, ...(body ? { 'content-type': 'application/json' } : {}), ...(code ? { 'x-peer-code': code } : {}) },
  });
  const read = await r.json().catch(() => ({}));
  if (!r.ok) throw new Failed(r.status, read.error ?? `the answer was ${r.status}`);
  return read;
};
