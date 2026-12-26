// THE DASHBOARD'S SERVER: this machine only, and it changes nothing without the token.
//
// A page of another site can send requests to 127.0.0.1 from the same browser: the Host header must be a loopback name,
// nothing allows another origin to read an answer, and an action needs a header that such a page cannot send.

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { actionsOf, apply, plan, reverse, VERBS } from './control.mjs';
import { scan } from './scan.mjs';

const WEB = new URL('../web/', import.meta.url);
const PAGES = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'], '/icon.svg': ['icon.svg', 'image/svg+xml'] };
const HEADERS = {
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store', 'cross-origin-resource-policy': 'same-origin',
};
const LOOPBACK = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i;
const same = (a, b) => timingSafeEqual(...[a, b].map((t) => createHash('sha256').update(t).digest()));
const short = (r) => ({ refused: r.refused, risky: r.risky, device: r.device && { bus: r.device.bus, id: r.device.id, name: r.device.name, keeps: r.device.keeps }, verb: r.verb, driver: r.driver, write: r.write, risks: r.risks, now: r.now, action: r.action });
const bodyOf = async (q) => { let text = ''; for await (const piece of q) { text += piece; if (text.length > 4096) throw new Error('too long'); } const o = JSON.parse(text); if (o === null || typeof o !== 'object' || Array.isArray(o)) throw new Error('not a map'); return o; };

export const handler = (m, { token, played, demo = false }) => {
  // Every page that is open asks at its own time: they share one reading for a second.
  let kept = { at: -Infinity };
  const state = () => { if (performance.now() - kept.at > 1000) kept = { at: performance.now(), value: { ...scan(m), actions: actionsOf(m).slice(-50).reverse(), may: Boolean(token), demo } }; return kept.value; };
  const act = async (q, say) => {
    if (!token) return say(403, { refused: ['read-only: start it again with --allow-bind'] });
    if (!same(q.headers.authorization ?? '', `Bearer ${token}`)) return say(401, { refused: ['open the address that "sonde serve" printed: it holds the token'] });
    if (!/^application\/json\b/.test(q.headers['content-type'] ?? '')) return say(415, { refused: ['send JSON'] });
    let b; try { b = await bodyOf(q); } catch { return say(400, { refused: ['the request cannot be read'] }); }
    const text = (x) => (typeof x === 'string' && x !== '' ? x : undefined); const knows = text(b.knows);
    if (b.verb !== 'undo' && !VERBS.includes(b.verb)) return say(400, { refused: ['verb: bind, unbind or undo'] });
    const back = b.verb === 'undo' ? reverse(m, { knows }) : null;
    if (b.verb === 'undo' && !back) return say(409, { refused: ['nothing to undo'] });
    const asked = back?.asked ?? { verb: b.verb, bus: text(b.bus), id: text(b.device), driver: text(b.driver), knows };
    const r = (b.apply === true ? apply : plan)(m, asked, { undoes: back?.undoes, played });
    if (b.apply === true) kept = { at: -Infinity };
    // Asked what it would do, a refusal is the answer; asked to do it, it is a failure.
    return say(r.refused && b.apply === true ? 409 : 200, short(r));
  };
  return async (q, r) => {
    const send = (code, type, body, more = {}) => { r.writeHead(code, { ...HEADERS, 'content-type': `${type}; charset=utf-8`, ...more }); r.end(q.method === 'HEAD' ? undefined : body); };
    const say = (code, value, more) => send(code, 'application/json', JSON.stringify(value), more);
    try {
      if (!LOOPBACK.test(q.headers.host ?? '')) return say(403, { refused: ['this page answers on this machine only'] });
      const path = (q.url ?? '/').split('?')[0]; const reads = ['GET', 'HEAD'].includes(q.method);
      if (path === '/api/action') return q.method === 'POST' ? await act(q, say) : say(405, { refused: ['send a POST'] }, { allow: 'POST' });
      if (!reads) return say(405, { refused: ['this only reads'] }, { allow: 'GET, HEAD' });
      if (Object.hasOwn(PAGES, path)) { const [file, type] = PAGES[path]; return send(200, type, readFileSync(new URL(file, WEB))); }
      if (path === '/api/state') return say(200, state());
      const part = path.match(/^\/api\/(\w+)$/)?.[1]; const all = part ? state() : {};
      return part && Object.hasOwn(all, part) ? say(200, all[part]) : say(404, { refused: [`nothing at ${path.slice(0, 80)}`] });
    } catch (e) { return r.headersSent ? r.end() : say(500, { refused: [`Sonde failed: ${e.message}`] }); }
  };
};

export const serve = (m, { port, allow, played, demo, print, close }) => new Promise((done) => {
  const token = allow ? randomBytes(18).toString('base64url') : null;
  const server = createServer(handler(m, { token, played, demo }));
  let code = 0;
  const end = () => { server.close(); server.closeAllConnections(); };
  server.on('error', (e) => { print(e.code === 'EADDRINUSE' ? `Port ${port} is taken: choose another one with --port` : e.message); code = 1; close(); done(code); });
  server.on('close', () => { process.off('SIGINT', end); process.off('SIGTERM', end); close(); done(code); });
  server.listen(port, '127.0.0.1', () => {
    print(`http://127.0.0.1:${server.address().port}/${token ? `#${token}` : ''}`);
    print(token ? 'Whoever has this address may bind and unbind. Keep it to yourself.' : 'Read-only. To bind and unbind from the page: --allow-bind');
    print('Ctrl+C ends it.');
    process.on('SIGINT', end); process.on('SIGTERM', end);
  });
});
