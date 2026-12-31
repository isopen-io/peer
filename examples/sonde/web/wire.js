// HOW THE PAGE REACHES ITS MACHINE. Here, through the server of "sonde serve" and its key. Peer gives its own file under
// this name (templates/dashboard/sonde-wire.js), and every other file of the page is the same.
import { h } from './dom.js';

const kept = (f) => { try { return f(); } catch { return null; } };
// The key is taken out of the address, so that it is not shown nor copied with it.
let token = kept(() => sessionStorage.getItem('token')) ?? '';
export const takeKey = () => { if (!/^#[\w-]{20,}$/.test(location.hash)) return false; token = location.hash.slice(1); kept(() => sessionStorage.setItem('token', token)); history.replaceState(null, '', `${location.pathname}#/overview`); return true; };
const headers = () => (token ? { authorization: `Bearer ${token}` } : {});

// → the state, or null when the page needs its key. It throws when nothing answers.
export const readState = async () => { const r = await fetch('/api/state', { headers: headers(), signal: AbortSignal.timeout(8000) }); if (r.status === 401) return null; if (!r.ok) throw new Error(String(r.status)); return r.json(); };
export const readObject = async (key) => { const r = await fetch(`/api/object?key=${encodeURIComponent(key)}`, { headers: headers(), signal: AbortSignal.timeout(20_000) }); const o = await r.json(); if (!r.ok) throw Object.assign(new Error(o.refused?.[0] ?? 'Sonde could not read it'), { told: true }); return o; };
// What a change would do, or the change itself with `apply`. `what` says it to a person, where a code is asked.
export const send = async (body, what) => { try { const r = await fetch('/api/action', { method: 'POST', headers: { 'content-type': 'application/json', ...headers() }, body: JSON.stringify(body), signal: AbortSignal.timeout(40_000) }); return await r.json(); } catch { return { refused: ['Sonde does not answer: is it still running?'] }; } };

const code = (text) => h('code', {}, text);
export const TELLS = {
  door: ['This page needs its key', 'Open the whole address that “sonde serve” printed in the terminal: what follows the # is the key, and nobody reads this machine without it.', () => code('http://127.0.0.1:7333/#…')],
  absent: ['Sonde does not answer', 'Is it still running in its terminal? This page tries again by itself.', () => code('sonde serve')],
  explore: ['It names your files, your programs and your connections. So it is off until you ask for it, and the page then has a key.', () => code('sonde serve --explore')],
  silent: 'Sonde does not answer: is it still running?',
  // What opens a part of the machine to changes, from this page: `parts` are those already open, and this one.
  allow: (parts) => ['start it again with ', `sonde serve --allow ${parts}`],
};
// Inside the page of Peer, what that page already has is not shown twice, and it is the one that keeps the way walked. Alone,
// Sonde has its own name, its own colours and its own address, and no way to a terminal.
export const inside = false;
export const turnTo = (hash) => { location.hash = hash; };
export const toTerminal = null;
