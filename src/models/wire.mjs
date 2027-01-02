// THE WIRE: one request to a provider with its key, and what its answer says was used. For Peer itself (src/models/talk.mjs) and
// for the door (src/models/door.mjs).
//
// Not `fetch`: it gives up when a model thinks for five minutes before its first word, and it follows a redirection with the key.

import http from 'node:http';
import https from 'node:https';
import { keyOf } from './keys.mjs';
import { isPrivate, LANGUAGES } from './providers.mjs';

// Longer than any answer of a model: a server that never stops is not one.
export const MOST = 64 * 1024 * 1024;
const CONNECT = 30_000;
const VERSION = '2023-06-01';

export const pathOf = (speaks) => LANGUAGES[speaks];
// The key goes in the header that the provider reads; a server without one gets the word that it always had.
const signed = ({ header = 'authorization' }, key) => ({ [header]: header.toLowerCase() === 'authorization' ? `Bearer ${key ?? 'local'}` : key ?? 'local' });
// → the answer, as it comes. Never kept open for the next one: a connection that was closed at the other end would pass for a
// dead server. What is outside goes through the proxy of this network, when its environment names one.
export const send = async (provider, path, { method = 'POST', speaks = 'openai', headers = {}, body, signal, silence, forget } = {}) => {
  const key = provider.key ? await keyOf(provider, { forget }) : null; const url = new URL(`${provider.at}${path}`); const web = url.protocol === 'https:' ? https : http;
  return new Promise((done, fail) => {
    const agent = new web.Agent({ keepAlive: false, ...(isPrivate(url) ? {} : { proxyEnv: process.env }) });
    const req = web.request(url, { method, agent, signal, headers: { accept: 'application/json, text/event-stream', 'accept-encoding': 'identity', 'user-agent': 'peer', ...(speaks === 'anthropic' ? { 'anthropic-version': VERSION } : {}), ...headers, ...signed(provider, key), ...(body === undefined ? {} : { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) }) } });
    const slow = setTimeout(() => req.destroy(Object.assign(new Error('no connection within 30 seconds'), { code: 'ETIMEDOUT' })), CONNECT);
    req.on('socket', (s) => { s.setKeepAlive(true, 30_000); s.once(web === https ? 'secureConnect' : 'connect', () => clearTimeout(slow)); if (!s.connecting) clearTimeout(slow); if (silence) s.setTimeout(silence, () => req.destroy(Object.assign(new Error(`silent for ${Math.round(silence / 60_000)} minutes`), { code: 'ETIMEDOUT' }))); });
    req.on('error', (e) => { clearTimeout(slow); fail(e); });
    req.on('response', (r) => { clearTimeout(slow); r.key = key; done(r); });
    req.end(body);
  });
};
// The whole answer, or nothing: a part of one proves nothing.
export const whole = async (stream, most = MOST) => {
  const parts = []; let size = 0;
  for await (const b of stream) { size += b.length; if (size > most) { stream.destroy(); throw Object.assign(new Error(`an answer of more than ${Math.round(most / 1024 / 1024)} MB`), { code: 'TOO_LARGE' }); } parts.push(b); }
  return Buffer.concat(parts).toString('utf8');
};

// --- what a server streams --------------------------------------------------------------------------
// The events of a stream, each as the object it holds. A line too long to be one is dropped: it says nothing any more.
export const reader = (each, most = MOST) => {
  let left = Buffer.alloc(0); let lost = false;
  const line = (b) => { const s = b.toString('utf8').replace(/\r$/, ''); if (!s.startsWith('data:')) return; const text = s.slice(5).trim(); if (text === '' ) return; if (text === '[DONE]') return each(null); let json; try { json = JSON.parse(text); } catch { return; } if (json !== null && typeof json === 'object') each(json); };
  return (chunk) => {
    let from = 0;
    for (let at = chunk.indexOf(10); at !== -1; at = chunk.indexOf(10, from)) { if (!lost) line(Buffer.concat([left, chunk.subarray(from, at)])); left = Buffer.alloc(0); lost = false; from = at + 1; }
    if (lost) return; left = Buffer.concat([left, chunk.subarray(from)]); if (left.length > most) { left = Buffer.alloc(0); lost = true; }
  };
};

// --- what was used ----------------------------------------------------------------------------------
// → { in, out, cached, written }, in tokens: `in` is all that was read, of which `cached` came from the memory of the provider and
// `written` was put there. Null when the answer does not say.
const n = (...values) => values.find((v) => Number.isFinite(v) && v >= 0) ?? 0;
const USED = {
  // Some count the thoughts in the total alone.
  openai: (u) => { const read = n(u.prompt_tokens); return { in: read, out: Math.max(n(u.completion_tokens), n(u.total_tokens) - read), cached: n(u.prompt_tokens_details?.cached_tokens, u.prompt_cache_hit_tokens, u.cached_tokens, u.num_cached_tokens), written: n(u.prompt_tokens_details?.cache_write_tokens, u.cache_created_input_tokens) }; },
  responses: (u) => ({ in: n(u.input_tokens), out: n(u.output_tokens), cached: n(u.input_tokens_details?.cached_tokens), written: n(u.input_tokens_details?.cache_write_tokens) }),
  // What came from the cache is not in its first number.
  anthropic: (u) => { const turns = Array.isArray(u.iterations) && u.iterations.length > 0 ? u.iterations : [u]; const sum = (k) => turns.reduce((all, t) => all + n(t?.[k]), 0); const cached = sum('cache_read_input_tokens'); const written = sum('cache_creation_input_tokens'); return { in: sum('input_tokens') + cached + written, out: sum('output_tokens'), cached, written }; },
};
const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const usedIn = (speaks, usage) => (isMap(usage) ? USED[speaks](usage) : null);
// Where each language says it, in an answer or in one event of a stream.
const USAGE = { openai: (j) => j.usage ?? j.choices?.[0]?.usage, responses: (j) => j.response?.usage ?? j.usage, anthropic: (j) => j.message?.usage ?? j.usage };
// What a model said, in characters: a guess for a server that counts nothing.
const SAID = ['content', 'text', 'thinking', 'partial_json', 'reasoning', 'reasoning_content', 'arguments'];
const lengthOf = (v, depth = 0) => (Array.isArray(v) ? v.reduce((all, x) => all + lengthOf(x, depth + 1), 0) : isMap(v) && depth < 8 ? Object.entries(v).reduce((all, [k, x]) => all + (typeof x === 'string' ? (SAID.includes(k) || (k === 'delta') ? x.length : 0) : lengthOf(x, depth + 1)), 0) : 0);
const PICTURE = /data:[\w/+.-]+;base64,[A-Za-z0-9+/=]+|"data":\s*"[A-Za-z0-9+/=]{200,}"/g;
export const guessed = (asked, said) => ({ in: Math.ceil(asked.replace(PICTURE, '').length / 4), out: Math.ceil(said / 4), cached: 0, written: 0, guessed: true });
// Listens to one answer, streamed or not, and says at the end what it used.
export const counter = (speaks, asked) => {
  let usage = null; let said = 0;
  const event = (j) => { if (!j) return; const u = USAGE[speaks](j); if (isMap(u)) usage = { ...usage, ...Object.fromEntries(Object.entries(u).filter(([, v]) => v !== null)) }; if (speaks !== 'responses' || /\.delta$/.test(j.type ?? '') || !j.type) said += lengthOf(j); };
  return { event, hear: reader(event), used: () => usedIn(speaks, usage) ?? guessed(asked, said) };
};
