// AN AGENT OF SOMEBODY ELSE, spoken to over HTTP as A2A 1.0 says. Its address is the one that peer.yaml gives, and no other: a card
// that sends elsewhere is not followed, so a key goes only to the place it was given for.

import { Stop, stop } from '../config.mjs';
import { CARD_PATH, EXTENSION, readCard, VERSION } from './a2a.mjs';
import { Away } from './away.mjs';

const MOST = 9_000_000; const WAIT = 60_000;
const cut = (e, wait) => { if (e instanceof Stop) throw e; throw new Away(e.name === 'TimeoutError' ? `no answer in ${Math.round(wait / 1000)} seconds` : `it cannot be reached (${e.cause?.code ?? e.name})`); };
// The answer, read up to a size, or why there is none.
const read = async (url, options, wait) => {
  const parts = []; let size = 0; let r;
  try {
    r = await fetch(url, { ...options, redirect: 'manual', signal: AbortSignal.timeout(wait) });
    if (r.status >= 300 && r.status < 400) stop('what answers there sends elsewhere: Peer follows no redirect'); if (r.status === 401 || r.status === 403) stop('it refuses the key, or asks for one');
    for await (const b of r.body ?? []) { size += b.length; if (size > MOST) stop('its answer is too long: nothing of it is read'); parts.push(b); }
  } catch (e) { cut(e, wait); }
  if (r.status >= 500 || r.status === 429) throw new Away(`it answers ${r.status}`);
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { return stop(r.ok ? 'its answer is not JSON' : `it answers ${r.status}`); }
};
// `key`: null, or what it gave for us. → { card, talk } as every carrier of neighbours gives them.
export const outsider = (address, key = null) => {
  const base = address.replace(/\/$/, ''); const headers = { 'a2a-version': VERSION, ...(key && { authorization: `Bearer ${key}` }) }; let known = null;
  const card = async () => { const body = await read(`${base}${CARD_PATH}`, { headers }, WAIT); const c = readCard(body); if (!URL.canParse(c.url) || new URL(c.url).origin !== new URL(base).origin) stop(`its card sends to another address than ${new URL(base).origin}: Peer does not follow it`); known = c; return body; };
  const talk = async (envelope, { wait = WAIT } = {}) => {
    if (!known) await card(); if (known.needsKey && !key) stop('it asks for a key, and none is kept for it');
    return read(known.url, { method: 'POST', headers: { ...headers, 'content-type': 'application/json', 'a2a-extensions': EXTENSION }, body: JSON.stringify(envelope) }, wait);
  };
  return { card, talk };
};
