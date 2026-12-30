// THE DASHBOARD'S SERVER: this machine only, and it changes nothing without the token.
//
// A page of another site can send requests to 127.0.0.1 from the same browser: the Host header must be a loopback name,
// nothing allows another origin to read an answer, and an action needs a header that such a page cannot send.

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { settledText } from './print.mjs';
import { apply, contextOf, domainOf, plan, settle, told } from './settings.mjs';
import { stateOf } from './state.mjs';

const WEB = new URL('../web/', import.meta.url);
// The page's own files, and nothing else of the folder.
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
const FILES = ['app.js', 'atlas-icons.js', 'atlas-view.js', 'atlas-walk.js', 'atlas-words.js', 'devices.js', 'dom.js', 'explore.js', 'find.js', 'icons.js', 'palette.js', 'parts.js', 'places.js', 'plan.js', 'rows.js', 'services.js', 'sheet.js', 'shell.js', 'store.js', 'territory.js', 'trail.js', 'watch.js', 'words.js', 'style.css', 'parts.css', 'places.css', 'explore.css', 'icon.svg'];
const PAGES = { '/': ['index.html', TYPES.html], ...Object.fromEntries(FILES.map((f) => [`/${f}`, [f, TYPES[f.split('.').at(-1)]]])) };
const HEADERS = {
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store', 'cross-origin-resource-policy': 'same-origin',
};
const LOOPBACK = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i;
const same = (a, b) => timingSafeEqual(...[a, b].map((t) => createHash('sha256').update(t).digest()));
const VERBS = ['bind', 'unbind', 'set', 'service', 'keep', 'undo'];
const bodyOf = async (q) => { let text = ''; for await (const piece of q) { text += piece; if (text.length > 4096) throw new Error('too long'); } const o = JSON.parse(text); if (o === null || typeof o !== 'object' || Array.isArray(o)) throw new Error('not a map'); return o; };

// What the token may change is a list of domains. A state that was saved is only shown. `atlas` answers what an object of
// the machine is: it names files and connections, so it is only ever given behind the token.
export const handler = (m, { token, system, allow = token ? ['devices'] : [], played, demo = false, run, room, now, up, guard, saved, atlas = null }) => {
  // Several servers may run on one machine, and each ends for its own page alone.
  const server = randomBytes(6).toString('hex'); const ctx = saved ? null : contextOf(m, { system, demo, played, run, room, now, up, guard, by: 'page', server });
  // Every page that is open asks at its own time: they share one reading for a second.
  let kept = { at: -Infinity };
  const state = () => { if (saved) return saved; if (performance.now() - kept.at > 1000) kept = { value: { ...stateOf(ctx, { allow }), explore: Boolean(atlas && token) }, at: performance.now() }; return kept.value; };
  const known = (q) => same(q.headers.authorization ?? '', `Bearer ${token}`);
  const act = async (q, say) => {
    if (saved) return say(403, { refused: ['this is a saved state: it can only be read'] });
    if (!token || allow.length === 0) return say(403, { refused: ['read-only: start it again with --allow and what may change, such as --allow kernel,power'] });
    if (!known(q)) return say(401, { refused: ['open the address that "sonde serve" printed: it holds the token'] });
    if (!/^application\/json\b/.test(q.headers['content-type'] ?? '')) return say(415, { refused: ['send JSON'] });
    let b; try { b = await bodyOf(q); } catch { return say(400, { refused: ['the request cannot be read'] }); }
    if (!VERBS.includes(b.verb)) return say(400, { refused: [`verb: ${VERBS.slice(0, -1).join(', ')} or ${VERBS.at(-1)}`] });
    const text = (x) => (typeof x === 'string' && x !== '' ? x : undefined);
    if (b.verb === 'keep' && !text(b.action)) return say(400, { refused: ['name the action to keep'] });
    // An action that is named in a form Sonde never gave is not "the last one".
    if (b.verb === 'undo' && b.action !== undefined && b.action !== null && !text(b.action)) return say(400, { refused: ['action: the name of one, or nothing for the last'] });
    const asked = { verb: b.verb, bus: text(b.bus), id: text(b.device), driver: text(b.driver), setting: text(b.setting), value: b.value, keep: b.keep === true, unit: text(b.unit), do: text(b.do), action: text(b.action), knows: text(b.knows) };
    tick(); const domain = domainOf(ctx, asked);
    if (domain !== null && !allow.includes(domain)) return say(403, { refused: [`this page may change ${allow.join(', ')}, not ${domain.slice(0, 40)}: start it again with --allow`] });
    const r = (b.apply === true ? apply : plan)(ctx, asked);
    if (b.apply === true) kept = { at: -Infinity };
    // Asked what it would do, a refusal is the answer; asked to do it, it is a failure.
    return say(r.refused && (b.apply === true || r.none) ? 409 : 200, told(r, m.base));
  };
  // A look that fails does not end the server: the next one tries again, and the change has its own guard.
  const tick = (more) => { let r = null; try { r = ctx && token ? settle(ctx, more) : null; } catch { return null; } if (r) kept = { at: -Infinity }; return r; };
  const answers = async (q, r) => {
    const send = (code, type, body, more = {}) => { r.writeHead(code, { ...HEADERS, 'content-type': `${type}; charset=utf-8`, ...more }); r.end(q.method === 'HEAD' ? undefined : body); };
    const say = (code, value, more) => send(code, 'application/json', JSON.stringify(value), more);
    try {
      if (!LOOPBACK.test(q.headers.host ?? '')) return say(403, { refused: ['this page answers on this machine only'] });
      const path = (q.url ?? '/').split('?')[0]; const reads = ['GET', 'HEAD'].includes(q.method);
      if (path === '/api/action') return q.method === 'POST' ? await act(q, say) : say(405, { refused: ['send a POST'] }, { allow: 'POST' });
      if (!reads) return say(405, { refused: ['this only reads'] }, { allow: 'GET, HEAD' });
      if (Object.hasOwn(PAGES, path)) { const [file, type] = PAGES[path]; return send(200, type, readFileSync(new URL(file, WEB))); }
      if (token && !known(q)) return say(401, { refused: ['open the address that "sonde serve" printed: it holds the token'] });
      if (path === '/api/object') {
        if (!atlas || !token) return say(403, { refused: ['start it again with --explore: the page then has a key, because this names files and connections'] });
        return say(200, await atlas(new URL(q.url, 'http://127.0.0.1').searchParams.get('key') ?? 'machine'));
      }
      // Nobody looked for a while: the first look waits for the answers of now.
      if (path.startsWith('/api/')) await run?.warm?.();
      if (path === '/api/state') return say(200, state());
      const part = path.match(/^\/api\/(\w+)$/)?.[1]; const all = part ? state() : {};
      return part && Object.hasOwn(all, part) ? say(200, all[part]) : say(404, { refused: [`nothing at ${path.slice(0, 80)}`] });
    } catch (e) { return r.headersSent ? r.end() : say(500, { refused: [`Sonde failed: ${e.message}`] }); }
  };
  return Object.assign(answers, { tick, leave: () => tick({ now: true, by: 'page', server }) });
};

// A terminal that is closed, or a session that is cut, ends it as a person does.
const ENDS = ['SIGINT', 'SIGTERM', 'SIGHUP'];
export const serve = (m, { port, system, allow = [], played, demo, run, room, guard, saved, atlas, print, close }) => new Promise((done) => {
  const token = allow.length > 0 || atlas ? randomBytes(18).toString('base64url') : null;
  const answers = handler(m, { token, system, allow, played, demo, run, room, guard, saved, atlas }); const server = createServer(answers);
  let code = 0; let beat;
  // Whoever ends it can no longer answer "Keep it?" from its page: what that page asked comes back now. What a terminal
  // or the page of another server asked still has them to answer it.
  const end = () => { clearInterval(beat); const r = answers.leave(); server.close(); server.closeAllConnections(); if (r) print(settledText(r)); };
  server.on('error', (e) => { clearInterval(beat); print(e.code === 'EADDRINUSE' ? `Port ${port} is taken: choose another one with --port` : e.message); code = 1; close(); done(code); });
  server.on('close', () => { ENDS.forEach((s) => process.off(s, end)); close(); done(code); });
  server.listen(port, '127.0.0.1', () => {
    print(`http://127.0.0.1:${server.address().port}/${token ? `#${token}` : ''}`);
    if (atlas) print('Whoever has this address sees the names of your files, your programs and your connections. Keep it to yourself.');
    print(allow.length > 0 ? `Whoever has this address may change: ${allow.join(', ')}. Keep it to yourself.` : saved ? 'A saved state: it can only be read.' : 'Read-only. To change things from the page: --allow and what may change, such as --allow kernel,power');
    print('Ctrl+C ends it.');
    const over = answers.tick(); if (over) print(settledText(over)); beat = setInterval(() => answers.tick(), 1000);
    ENDS.forEach((s) => process.on(s, end));
  });
});
