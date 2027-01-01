// THE INTERFACE THAT CALLS REVEAL: from requests that were seen, each address with its method, its settings, its answers, and the
// shape of what goes through. Names and kinds only: no value of an exchange is kept, whether it looks like a secret or not. So an
// account, a message or a token that went past is nowhere in it.
//
// It tells what was seen, and not what exists: a route that nobody called is missing, and a field always there may be optional.

import { hide } from './hide.mjs';

const ROUTES = 300; const KEYS = 60; const DEEP = 8; const ITEMS = 20;
// A piece of an address that names one thing among many.
const ONE_OF = [['number', /^\d+$/], ['uuid', /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i], ['date', /^\d{4}-\d{2}(-\d{2})?([T ].*)?$/], ['address', /@|%40/], ['key', /^(?=.*\d)[0-9a-f]{8,}$/i], ['key', /^(?=.*\d)(?=.*[A-Za-z])[\w~.=-]{20,}$/], ['key', /^.{65,}$/s]];
const kindOf = (text) => ONE_OF.find(([, r]) => r.test(text))?.[0] ?? null;
const plain = (text) => { try { return decodeURIComponent(text); } catch { return text; } };
const own = (text) => { const k = kindOf(plain(text)); return k ? `{${k}}` : hide(plain(text)).text.replace(/[^\w.~:@!$&'()*+,;=%{}‹› -]/gu, '').slice(0, 80) || '{key}'; };

// --- shapes, as JSON Schema -------------------------------------------------------------------------
const TEXT = [['date-time', /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/], ['date', /^\d{4}-\d{2}-\d{2}$/], ['uuid', ONE_OF[1][1]], ['uri', /^https?:\/\//], ['email', /^[^\s@]{1,64}@[^\s@]+\.[a-z]{2,}$/i]];
export const shapeOf = (v, deep = 0) => {
  if (v === null) return { type: ['null'] }; if (deep > DEEP) return {};
  if (Array.isArray(v)) return { type: ['array'], items: v.slice(0, ITEMS).map((x) => shapeOf(x, deep + 1)).reduce(merged, null) ?? {} };
  if (typeof v === 'object') {
    const names = Object.keys(v); const many = names.length > KEYS || (names.length > 0 && names.every((n) => kindOf(n)));
    // Names that are themselves keys: a table, whose lines are alike.
    if (many) return { type: ['object'], additionalProperties: names.slice(0, ITEMS).map((n) => shapeOf(v[n], deep + 1)).reduce(merged, null) ?? {} };
    const mine = names.map((n) => [own(n), shapeOf(v[n], deep + 1)]); return { type: ['object'], properties: Object.fromEntries(mine), required: mine.map(([n]) => n) };
  }
  if (typeof v === 'string') { const format = TEXT.find(([, r]) => r.test(v))?.[0]; return { type: ['string'], ...(format && { format }) }; }
  return { type: [typeof v === 'number' ? (Number.isInteger(v) ? 'integer' : 'number') : 'boolean'] };
};
// Two of the same thing: what one lacks is not required, and a kind that changes is told as both.
export const merged = (a, b) => {
  if (!a || !b) return a ?? b; if (!a.type) return b; if (!b.type) return a; let type = [...new Set([...a.type, ...b.type])]; if (type.includes('number')) type = type.filter((t) => t !== 'integer'); const out = { type };
  if (a.format && a.format === b.format) out.format = a.format; if (a.type[0] === 'null' && b.format) out.format = b.format; if (b.type[0] === 'null' && a.format) out.format = a.format;
  if (a.items || b.items) out.items = merged(a.items, b.items) ?? {}; if (a.additionalProperties || b.additionalProperties) { const all = [a, b].flatMap((x) => [x.additionalProperties, ...Object.values(x.properties ?? {})]); out.additionalProperties = all.reduce(merged, null); return out; }
  if (a.properties && b.properties) { out.properties = Object.fromEntries([...new Set([...Object.keys(a.properties), ...Object.keys(b.properties)])].slice(0, KEYS * 2).map((n) => [n, merged(a.properties[n], b.properties[n])])); out.required = a.required.filter((n) => b.required.includes(n)); } else if (a.properties ?? b.properties) { const o = a.properties ? a : b; out.properties = o.properties; out.required = o.required; }
  return out;
};
const NAMES = { string: 'text', integer: 'whole number', number: 'number', boolean: 'yes or no', null: 'nothing' };
export const sayShape = (s, deep = 0) => {
  if (!s?.type) return 'anything'; return s.type.map((t) => {
    if (t === 'array') return `[${sayShape(s.items, deep + 1)}]`; if (t !== 'object') return s.format && t === 'string' ? s.format : NAMES[t]; if (deep > 5) return '{…}';
    if (s.additionalProperties) return `{ <key>: ${sayShape(s.additionalProperties, deep + 1)} }`; const all = Object.entries(s.properties ?? {}); return all.length === 0 ? '{}' : `{ ${all.map(([n, x]) => `${n}${s.required.includes(n) ? '' : '?'}: ${sayShape(x, deep + 1)}`).join(', ')} }`;
  }).join(' or ');
};

// A body, by what it holds: its shape, or its kind alone.
const bodyOf = ({ type = '', body = null } = {}) => {
  const kind = hide(type.split(';')[0].trim().toLowerCase()).text.slice(0, 80); if (body === null || body.length === 0) return kind ? { kind } : null; const text = Buffer.isBuffer(body) ? body.toString('utf8') : String(body);
  if (/json/.test(kind) || (kind === '' && /^\s*[[{]/.test(text))) { try { return { kind: kind || 'application/json', shape: shapeOf(JSON.parse(text)) }; } catch { return { kind, cut: true }; } }
  if (/x-www-form-urlencoded/.test(kind)) return { kind, shape: shapeOf(Object.fromEntries(new URLSearchParams(text))) };
  if (/multipart\/form-data/.test(kind)) return { kind, shape: shapeOf(Object.fromEntries([...text.matchAll(/content-disposition:[^\n]{0,200}?\bname="([^"\n]{1,80})"/gi)].map((m) => [m[1], '']))) };
  if (/xml/.test(kind)) return { kind, root: /<([A-Za-z][\w:.-]{0,80})/.exec(text)?.[1] }; return { kind };
};
const USUAL = /^(:.*|host|connection|content-.*|accept.*|user-agent|referer|origin|date|server|vary|etag|cache-control|expires|last-modified|transfer-encoding|keep-alive|age|via|pragma|upgrade.*|sec-.*|if-.*|te|trailer|priority|dnt|alt-svc|strict-transport-security|x-(?:content-type-options|frame-options|xss-protection|powered-by)|access-control-.*|cookie|set-cookie|authorization|location|nel|report-to|expect.*|proxy-.*|cf-.*|server-timing|timing-allow-origin|referrer-policy|permissions-policy|cross-origin-.*)$/i;
const proves = (headers) => { const a = headers.authorization; const names = Object.keys(headers); return [a && `${/^[A-Za-z][\w-]{1,20}(?=\s)/.exec(a)?.[0] ?? 'a value'} in authorization`, headers.cookie && `cookies: ${[...new Set(headers.cookie.split(';').map((c) => own(c.split('=')[0].trim())))].slice(0, 8).join(', ')}`, ...names.filter((n) => /(api-?key|token|auth|secret|session|csrf|xsrf)/i.test(n) && n !== 'authorization').map((n) => `a value in ${own(n)}`)].filter(Boolean); };
const PAGE = /^(text\/(html|css|javascript)|application\/(javascript|x-javascript|wasm|octet-stream|font.*)|image\/|font\/|video\/|audio\/)/;

// `calls`: [{ to, method, url, headers, type, body, answer: { status, headers, type, body } }], headers by their name in small letters.
// → { routes, files, seen }
export const contractOf = (calls) => {
  const read = calls.map((c) => { let u; try { u = new URL(c.url, `http://${c.to}`); } catch { return null; } const gives = bodyOf(c.answer); return { c, to: c.to, method: /^[A-Z]{3,10}$/.test(c.method) ? c.method : 'OTHER', pieces: u.pathname.split('/').slice(1).map(own), query: [...u.searchParams.entries()], gives }; }).filter(Boolean);
  const file = (r) => r.method === 'GET' && !r.gives?.shape && PAGE.test(r.gives?.kind ?? ''); const files = {}; read.filter(file).forEach((r) => { const k = `${r.to} · ${r.gives.kind}`; files[k] = (files[k] ?? 0) + 1; }); const asked = read.filter((r) => !file(r));
  // Five words or more at one place, the rest being the same: that place holds a name.
  const places = new Map(); asked.forEach((r) => r.pieces.forEach((p, i) => { const k = JSON.stringify([r.to, r.method, i, r.pieces.length, r.pieces.slice(0, i), r.pieces.slice(i + 1)]); if (i > 0) places.set(k, (places.get(k) ?? new Set()).add(p)); }));
  asked.forEach((r) => { r.pieces = r.pieces.map((p, i) => (i > 0 && !p.startsWith('{') && places.get(JSON.stringify([r.to, r.method, i, r.pieces.length, r.pieces.slice(0, i), r.pieces.slice(i + 1)])).size >= 5 ? '{name}' : p)); });
  const routes = new Map();
  for (const r of asked) {
    const path = `/${r.pieces.join('/')}`; const key = `${r.to} ${r.method} ${path}`; if (!routes.has(key)) { if (routes.size >= ROUTES) continue; routes.set(key, { to: r.to, method: r.method, path, times: 0, query: {}, proves: new Set(), headers: new Set(), asks: null, gives: {} }); } const it = routes.get(key); it.times += 1;
    const headers = r.c.headers ?? {}; proves(headers).forEach((p) => it.proves.add(p)); Object.keys(headers).filter((n) => !USUAL.test(n)).slice(0, 20).forEach((n) => it.headers.add(own(n)));
    const names = new Set(); r.query.forEach(([n, v]) => { const name = own(n); names.add(name); it.query[name] = { times: (it.query[name]?.times ?? 0) + (names.has(name) ? 1 : 0), kind: /^-?\d+$/.test(v) ? 'whole number' : /^(true|false)$/.test(v) ? 'yes or no' : 'text' }; });
    const asks = bodyOf(r.c); if (asks) it.asks = { ...it.asks, ...asks, ...(asks.shape && { shape: merged(it.asks?.shape, asks.shape) }) };
    const status = r.c.answer?.status ?? 'none'; const before = it.gives[status]; it.gives[status] = { ...before, ...r.gives, times: (before?.times ?? 0) + 1, ...((r.gives?.shape || before?.shape) && { shape: merged(before?.shape, r.gives?.shape) }) };
  }
  const list = [...routes.values()].map((r) => ({ ...r, proves: [...r.proves], headers: [...r.headers].slice(0, 20), query: Object.fromEntries(Object.entries(r.query).map(([n, q]) => [n, { kind: q.kind, always: q.times >= r.times }])) })).sort((a, b) => a.to.localeCompare(b.to) || a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
  return { routes: list, files, seen: read.length };
};

// The same, in the form that tools read.
export const openapi = ({ routes }, title) => {
  const many = new Set(routes.map((r) => r.to)).size > 1; const paths = {};
  for (const r of routes) {
    let n = 0; const names = []; const path = r.path.replace(/\{(\w+)\}/g, (all, kind) => { n += 1; const name = `${kind}${n > 1 ? n : ''}`; names.push(name); return `{${name}}`; }); const at = many ? `/${r.to}${path}` : path; paths[at] ??= {}; if (r.method === 'OTHER') continue;
    const content = (b) => (b?.kind ? { content: { [b.kind]: b.shape ? { schema: b.shape } : {} } } : {});
    paths[at][r.method.toLowerCase()] = { summary: `Seen ${r.times} time${r.times > 1 ? 's' : ''}`, parameters: [...names.map((name) => ({ name, in: 'path', required: true, schema: { type: 'string' } })), ...Object.entries(r.query).map(([name, q]) => ({ name, in: 'query', required: q.always, schema: { type: { 'whole number': 'integer', 'yes or no': 'boolean' }[q.kind] ?? 'string' } }))], ...(r.asks && { requestBody: content(r.asks) }), responses: Object.fromEntries(Object.entries(r.gives).map(([s, b]) => [s === 'none' ? 'default' : s, { description: s === 'none' ? 'No answer was seen' : `Seen ${b.times} time${b.times > 1 ? 's' : ''}`, ...content(b) }])) };
  }
  return { openapi: '3.1.0', info: { title, version: 'observed', description: 'What was seen of an exchange, by Peer. A route that nobody called is missing.' }, ...(!many && routes[0] && { servers: [{ url: `http${/:443$/.test(routes[0].to) || !/:\d+$/.test(routes[0].to) ? 's' : ''}://${routes[0].to.replace(/:(80|443)$/, '')}` }] }), paths };
};
