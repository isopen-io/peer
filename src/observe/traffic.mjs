// AN EXCHANGE AT REST: a capture that somebody made of their own traffic. Two kinds are read: what a browser or mitmproxy saves (HAR),
// where everything is readable, and what tcpdump or Wireshark saves (pcap, pcapng), where an encrypted exchange only says with whom,
// when and how much. Peer breaks no encryption: for an application of yours, export a HAR.
//
// Every packet is hostile: each length is checked, and what is put together again has an end.

import { brotliDecompressSync, gunzipSync, inflateSync } from 'node:zlib';
import { contractOf } from './contract.mjs';

const STREAM = 4 * 1024 ** 2; const BODY = 2 * 1024 ** 2; const FLOWS = 5000; const CALLS = 5000; const NAMES = 500; const clean = (t) => String(t).replace(/[^\x21-\x7e]/g, '').slice(0, 255);

// --- what a stream says -----------------------------------------------------------------------------
// The name that a client gives in clear before the encryption starts (SNI).
export const nameInHello = (b) => {
  if (b.length < 50 || b[0] !== 0x16 || b[1] !== 3 || b[5] !== 1) return null; let at = 43; const u16 = (i) => (i + 2 <= b.length ? b.readUInt16BE(i) : 0);
  at += 1 + (b[at] ?? 0); at += 2 + u16(at); at += 1 + (b[at] ?? 0); const end = Math.min(b.length, at + 2 + u16(at)); at += 2;
  while (at + 4 <= end) { const [kind, size] = [u16(at), u16(at + 2)]; if (kind === 0) return clean(b.toString('latin1', at + 9, Math.min(at + 9 + u16(at + 7), b.length))) || null; at += 4 + size; } return null;
};
// The names that a DNS message asks for, and whether it is an answer.
export const namesAsked = (b) => {
  if (b.length < 17) return null; const count = b.readUInt16BE(4); const flags = b.readUInt16BE(2); if (count < 1 || count > 20 || (flags & 0x7800) !== 0) return null; let at = 12; const names = [];
  for (let i = 0; i < count; i += 1) { const parts = []; for (;;) { const n = b[at]; if (n === undefined || n > 63) return null; at += 1; if (n === 0) break; if (at + n > b.length || parts.length > 40) return null; const part = b.toString('latin1', at, at + n); if (!/^[\x21-\x7e]+$/.test(part)) return null; parts.push(part); at += n; } at += 4; if (at > b.length) return null; if (parts.length > 0) names.push(parts.join('.').slice(0, 255)); }
  return { names, answer: (flags & 0x8000) !== 0 };
};
const headersIn = (lines) => Object.fromEntries(lines.flatMap((l) => { const i = l.indexOf(':'); return i > 0 ? [[l.slice(0, i).trim().toLowerCase(), l.slice(i + 1).trim()]] : []; }).slice(0, 200));
const unpacked = (b, how = '') => { const most = { maxOutputLength: BODY * 2 }; try { return /gzip/.test(how) ? gunzipSync(b, most) : /br/.test(how) ? brotliDecompressSync(b, most) : /deflate/.test(how) ? inflateSync(b, most) : b; } catch { return null; } };
const FIRST = /^(?:([A-Z]{3,10}) (\S{1,8000}) HTTP\/1\.[01]|HTTP\/1\.[01] (\d{3})[^\r\n]*)\r?\n/;
// One after the other, the messages of one side of HTTP/1. What is cut is told by its first lines.
const messages = (b, { bare = () => false } = {}) => {
  const out = []; let at = 0;
  while (at < b.length && out.length < CALLS) {
    const head = b.toString('latin1', at, Math.min(b.length, at + 64_000)); const m = FIRST.exec(head); if (!m) break; const stop = /\r?\n\r?\n/.exec(head); const headers = headersIn(head.slice(m[0].length, stop?.index ?? head.length).split(/\r?\n/)); const status = m[3] ? Number(m[3]) : undefined;
    const it = { method: m[1], url: m[2], status, headers, type: headers['content-type'], body: null }; out.push(it); if (!stop) break; at += stop.index + stop[0].length; if (status >= 100 && status < 200) { out.pop(); continue; } if (status === 204 || status === 304 || (status && bare(out.length - 1))) continue;
    if (/chunked/i.test(headers['transfer-encoding'] ?? '')) {
      const pieces = []; let all = 0; for (;;) { const line = b.toString('latin1', at, Math.min(b.length, at + 40)); const c = /^([0-9a-f]{1,8})[^\r\n]*\r?\n/i.exec(line); if (!c) { at = b.length; break; } const n = parseInt(c[1], 16); at += c[0].length; if (n === 0) { const e = b.indexOf('\r\n', at); at = e < 0 ? b.length : e + 2; break; } if (all < BODY) pieces.push(b.subarray(at, at + n)); all += n; at += n + 2; if (at > b.length) break; }
      it.body = Buffer.concat(pieces);
    } else { const n = Number(headers['content-length'] ?? (status ? b.length - at : 0)); const size = Number.isFinite(n) && n >= 0 ? n : 0; it.body = b.subarray(at, at + Math.min(size, BODY)); it.cut = at + size > b.length || size > BODY; at += size; }
    if (it.body && headers['content-encoding']) it.body = it.cut ? null : unpacked(it.body, headers['content-encoding']);
  }
  return out;
};
// `out`: what the one who called sent; `back`: what came back. → { speaks, name, calls }
export const streamSays = ({ to, port, out, back }) => {
  const hello = nameInHello(out); if (hello !== null || (out[0] === 0x16 && out[1] === 3)) return { speaks: 'encrypted (TLS)', name: hello, calls: [] };
  const first = out.toString('latin1', 0, 400); if (first.startsWith('PRI * HTTP/2.0')) return { speaks: 'HTTP/2 in clear, which is not read', name: null, calls: [] };
  const asked = messages(out).filter((m) => m.method); if (asked.length === 0) return { speaks: /^SSH-/.test(first) || /^SSH-/.test(back.toString('latin1', 0, 4)) ? 'SSH' : /^HTTP\/1/.test(back.toString('latin1', 0, 8)) ? 'HTTP' : null, name: null, calls: [] };
  const answers = messages(back, { bare: (i) => asked[i]?.method === 'HEAD' }); const calls = asked.map((a, i) => { const host = clean(a.headers.host ?? ''); return { ...a, to: host ? (host.includes(':') || port === 80 ? host : `${host}:${port}`) : `${to}:${port}`, answer: answers[i] }; });
  return { speaks: /websocket/i.test(asked.at(-1).headers.upgrade ?? '') ? 'HTTP, then WebSocket' : 'HTTP', name: clean(asked[0].headers.host ?? '').replace(/:\d+$/, '') || null, calls };
};
// Who talked to whom, put together by the other end.
export const talksOf = (flows) => {
  const all = new Map(); for (const f of flows) { const key = `${f.protocol} ${f.name ?? f.to} ${f.port}`; const t = all.get(key) ?? { to: f.to, name: f.name ?? null, port: f.port, protocol: f.protocol, speaks: null, times: 0, sent: 0, received: 0 }; t.times += 1; t.sent += f.sent; t.received += f.received; t.speaks ??= f.speaks; if (f.refused) t.refused = (t.refused ?? 0) + 1; all.set(key, t); }
  return [...all.values()].sort((a, b) => b.sent + b.received - a.sent - a.received).slice(0, 300);
};

// --- packets ----------------------------------------------------------------------------------------
const packetsIn = function* (b) {
  const first = b.readUInt32BE(0);
  if (first === 0x0a0d0d0a) {
    let little = true; let links = []; let at = 0;
    while (at + 12 <= b.length) {
      const u32 = (i) => (i + 4 > b.length ? 0 : little ? b.readUInt32LE(i) : b.readUInt32BE(i)); const u16 = (i) => (i + 2 > b.length ? 0 : little ? b.readUInt16LE(i) : b.readUInt16BE(i)); const kind = b.readUInt32BE(at); if (kind === 0x0a0d0d0a) { little = b.readUInt32LE(at + 8) === 0x1a2b3c4d; links = []; }
      const [type, size] = [u32(at), u32(at + 4)]; if (size < 12 || at + size > b.length) return;
      if (type === 1) links.push({ link: u16(at + 8), unit: unitOf(b.subarray(at + 16, at + size - 4), little) });
      if (type === 6) { const i = links[u32(at + 8)]; const n = u32(at + 20); if (i) yield { link: i.link, at: (u32(at + 12) * 2 ** 32 + u32(at + 16)) / i.unit, data: b.subarray(at + 28, Math.min(at + 28 + n, at + size)) }; }
      if (type === 3 && links[0]) yield { link: links[0].link, at: null, data: b.subarray(at + 12, at + size - 4) };
      at += size;
    } return;
  }
  const little = [0xd4c3b2a1, 0x4d3cb2a1].includes(first); const fine = [0xa1b23c4d, 0x4d3cb2a1].includes(first); const u32 = (i) => (little ? b.readUInt32LE(i) : b.readUInt32BE(i)); const link = u32(20) & 0xffff; let at = 24;
  while (at + 16 <= b.length) { const n = u32(at + 8); if (at + 16 + n > b.length) return; yield { link, at: u32(at) + u32(at + 4) / (fine ? 1e9 : 1e6), data: b.subarray(at + 16, at + 16 + n) }; at += 16 + n; }
};
const unitOf = (options, little) => { let at = 0; while (at + 4 <= options.length) { const u16 = (i) => (little ? options.readUInt16LE(i) : options.readUInt16BE(i)); const [code, n] = [u16(at), u16(at + 2)]; if (code === 0) break; if (code === 9 && n >= 1 && at + 4 < options.length) { const v = options[at + 4]; return v & 0x80 ? 2 ** (v & 0x7f) : 10 ** Math.min(v, 15); } at += 4 + n + ((4 - (n % 4)) % 4); } return 1e6; };
// Under what the link adds: where the address of the internet starts.
const within = ({ link, data }) => {
  if (link === 1) { let at = 12; while (at + 4 <= data.length && [0x8100, 0x88a8].includes(data.readUInt16BE(at))) at += 4; return data.subarray(at + 2); }
  return link === 113 ? data.subarray(16) : link === 276 ? data.subarray(20) : [0, 108].includes(link) ? data.subarray(4) : [12, 14, 101, 228, 229].includes(link) ? data : null;
};
const V6 = (b) => { const parts = Array.from({ length: 8 }, (_, i) => b.readUInt16BE(i * 2).toString(16)); return new URL(`http://[${parts.join(':')}]`).hostname.slice(1, -1); };
const packetIn = (p) => {
  const b = within(p); if (!b || b.length < 20) return null; let proto; let from; let to; let rest; const version = b[0] >> 4;
  if (version === 4) { const head = (b[0] & 15) * 4; const size = b.readUInt16BE(2) || b.length; if (head < 20 || b.length < head || (b.readUInt16BE(6) & 0x1fff) !== 0) return null; proto = b[9]; from = b.subarray(12, 16).join('.'); to = b.subarray(16, 20).join('.'); rest = b.subarray(head, size); }
  else if (version === 6 && b.length >= 40) { proto = b[6]; from = V6(b.subarray(8, 24)); to = V6(b.subarray(24, 40)); rest = b.subarray(40, 40 + b.readUInt16BE(4)); for (let n = 0; n < 6 && [0, 43, 60].includes(proto) && rest.length >= 8; n += 1) { proto = rest[0]; rest = rest.subarray((rest[1] + 1) * 8); } } else return null;
  if (proto === 17 && rest.length >= 8) return { protocol: 'udp', from, to, here: rest.readUInt16BE(0), there: rest.readUInt16BE(2), data: rest.subarray(8) };
  if (proto === 6 && rest.length >= 20) return { protocol: 'tcp', from, to, here: rest.readUInt16BE(0), there: rest.readUInt16BE(2), seq: rest.readUInt32BE(4), flags: rest[13], data: rest.subarray((rest[12] >> 4) * 4) }; return null;
};
// The pieces of one side, in their order, a piece sent twice once; it stops at the first hole.
const joined = (side) => {
  if (side.pieces.length === 0) return Buffer.alloc(0); const base = side.start ?? side.pieces[0].seq; const list = side.pieces.map((p) => ({ at: ((p.seq - base) << 0), data: p.data })).sort((a, b) => a.at - b.at); const out = []; let end = Math.max(0, list[0].at);
  for (const p of list) { const skip = end - p.at; if (skip < 0) break; if (skip >= p.data.length) continue; out.push(p.data.subarray(skip)); end += p.data.length - skip; } return Buffer.concat(out);
};
const capture = (b) => {
  const flows = new Map(); const names = new Map(); let packets = 0; let first = null; let last = null; let unread = 0;
  for (const p of packetsIn(b)) {
    packets += 1; if (p.at) { first = first === null ? p.at : Math.min(first, p.at); last = Math.max(last ?? 0, p.at); } const k = packetIn(p); if (!k) { unread += 1; continue; }
    if (k.protocol === 'udp' && [53, 5353, 5355].some((x) => x === k.here || x === k.there)) { const asked = namesAsked(k.data); if (asked && !asked.answer) asked.names.forEach((n) => { if (names.size < NAMES || names.has(n)) names.set(n, (names.get(n) ?? 0) + 1); }); }
    const [a, z] = [`${k.from}|${k.here}`, `${k.to}|${k.there}`]; const id = `${k.protocol}|${[a, z].sort().join('|')}`; let f = flows.get(id);
    // Who opened it is the one that called; seen from the middle, the one with the higher port.
    if (!f) { if (flows.size >= FLOWS) continue; const calls = k.protocol === 'tcp' && (k.flags & 0x12) === 0x02 ? a : k.protocol === 'tcp' && (k.flags & 0x12) === 0x12 ? z : k.here >= k.there ? a : z; const [to, port] = (calls === a ? z : a).split('|'); f = { protocol: k.protocol, caller: calls, to, port: Number(port), sent: 0, received: 0, sides: { out: { pieces: [], kept: 0 }, back: { pieces: [], kept: 0 } } }; flows.set(id, f); }
    const side = f.caller === a ? 'out' : 'back'; f[side === 'out' ? 'sent' : 'received'] += k.data.length; if (k.protocol !== 'tcp') continue; const s = f.sides[side]; if (k.flags & 0x02) s.start = (k.seq + 1) >>> 0; if (k.flags & 0x04 && f.received === 0) f.refused = true; if (k.data.length > 0 && s.kept < STREAM) { s.pieces.push(k); s.kept += k.data.length; }
  }
  const calls = []; const list = [...flows.values()].map((f) => { const said = f.protocol === 'tcp' ? streamSays({ to: f.to, port: f.port, out: joined(f.sides.out), back: joined(f.sides.back) }) : { speaks: [53, 5353, 5355].includes(f.port) ? 'names (DNS)' : f.port === 443 ? 'encrypted (QUIC)' : null, name: null, calls: [] }; if (calls.length < CALLS) calls.push(...said.calls); return { ...f, speaks: said.speaks, name: said.name }; });
  return { format: b.readUInt32BE(0) === 0x0a0d0d0a ? 'pcapng' : 'pcap', packets, seconds: first === null ? null : Math.round((last - first) * 10) / 10, names: [...names].map(([name, times]) => ({ name, times })), talks: talksOf(list), contract: contractOf(calls), notes: [unread > 0 && `${unread} packet${unread > 1 ? 's' : ''} of another kind, not read`, flows.size >= FLOWS && `only the first ${FLOWS} exchanges are read`].filter(Boolean) };
};

// --- what a browser saves ---------------------------------------------------------------------------
const har = (raw) => {
  const all = raw.log.entries.slice(0, CALLS); const headers = (list) => Object.fromEntries((Array.isArray(list) ? list : []).filter((h) => typeof h?.name === 'string').slice(0, 200).map((h) => [h.name.toLowerCase(), String(h.value ?? '')])); const flows = []; const calls = []; const times = [];
  for (const e of all) {
    let u; try { u = new URL(e.request.url); } catch { continue; } const port = Number(u.port || (/^(https|wss):$/.test(u.protocol) ? 443 : 80)); const at = Date.parse(e.startedDateTime); if (at) times.push(at); const c = e.response?.content ?? {}; const text = typeof c.text === 'string' && c.text.length <= BODY * 2 ? (c.encoding === 'base64' ? Buffer.from(c.text, 'base64') : c.text) : null; const asked = headers(e.request.headers); const posted = e.request.postData;
    calls.push({ to: u.host, method: String(e.request.method ?? '').toUpperCase(), url: u.pathname + u.search, headers: asked, type: posted?.mimeType ?? asked['content-type'], body: typeof posted?.text === 'string' && posted.text.length <= BODY * 2 ? posted.text : null, answer: e.response?.status > 0 ? { status: e.response.status, headers: headers(e.response.headers), type: c.mimeType, body: text } : undefined });
    flows.push({ to: u.hostname, name: u.hostname, port, protocol: 'tcp', speaks: /^ws/.test(u.protocol) ? 'WebSocket' : port === 443 ? 'HTTP, encrypted on the way' : 'HTTP', sent: Math.max(0, e.request.bodySize || 0), received: Math.max(0, c.size || 0), refused: !(e.response?.status > 0) });
  }
  return { format: 'HAR', packets: null, seconds: times.length > 1 ? times.reduce((m, t) => Math.max(m, t), 0) / 1000 - times.reduce((m, t) => Math.min(m, t), Infinity) / 1000 : null, names: [], talks: talksOf(flows), contract: contractOf(calls), notes: raw.log.entries.length > CALLS ? [`only the first ${CALLS} calls are read`] : [] };
};
const harIn = (b) => { if (!/^\uFEFF?\s*\{/.test(b.toString('utf8', 0, 200))) return null; try { const raw = JSON.parse(b.toString('utf8').replace(/^\uFEFF/, '')); return Array.isArray(raw?.log?.entries) && raw.log.entries.every((e) => typeof e?.request === 'object' && e.request) ? raw : null; } catch { return null; } };
const PACKETS = [0x0a0d0d0a, 0xa1b2c3d4, 0xd4c3b2a1, 0xa1b23c4d, 0x4d3cb2a1];
// → what went through, or null when it is no capture
export const readCapture = (b) => {
  if (b.length >= 24 && PACKETS.includes(b.readUInt32BE(0))) { try { return { kind: 'capture', size: b.length, ...capture(b) }; } catch { return null; } }
  const raw = harIn(b); return raw ? { kind: 'capture', size: b.length, ...har(raw) } : null;
};
export const isCapture = (b) => (b.length >= 24 && PACKETS.includes(b.readUInt32BE(0))) || harIn(b) !== null;
