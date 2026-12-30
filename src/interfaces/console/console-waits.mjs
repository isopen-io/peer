// THE WAITS OF A CONVERSATION (`?wait=`): each holds a request open and reads the disk twice a second, so they are counted,
// four for a caller and sixty-four for the server, whatever the address.

import { refuse } from '../api.mjs';

const WAIT = 30; const WAITS = 4; const ALL_WAITS = 64;
export const waiting = () => {
  const all = new Map(); let held = 0;
  return async (caller, seconds, work) => {
    if (!(seconds > 0)) return work();
    // The person a hub names is the hub's own word: a link has the same places, however many it names.
    const key = JSON.stringify([caller.kind, caller.hub, caller.kind === 'link' ? null : caller.person]); const now = all.get(key) ?? 0;
    if (now >= WAITS) refuse(429, `${WAITS} conversations are already being waited for: close one`);
    if (held >= ALL_WAITS) refuse(429, 'too many conversations are being waited for on this instance: ask again in a moment');
    all.set(key, now + 1); held += 1;
    try { return await work(); } finally { held -= 1; if (all.get(key) === 1) all.delete(key); else all.set(key, all.get(key) - 1); }
  };
};
export const waitOf = (url) => {
  const [after, wait] = ['after', 'wait'].map((k) => Number(url.searchParams.get(k) ?? 0));
  if (!(after >= 0) || !(wait >= 0)) refuse(400, 'after and wait are numbers');
  return { after, wait: Math.min(wait, WAIT) };
};
// Those of this server: every address that can wait counts here.
export const waits = waiting();
