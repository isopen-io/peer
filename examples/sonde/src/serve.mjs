// THE DASHBOARD'S SERVER: this machine only, and it changes nothing without the token.
//
// A page of another site can send requests to 127.0.0.1 from the same browser: the Host header must be a loopback name,
// nothing allows another origin to read an answer, and an action needs a header that such a page cannot send.

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { deskOf, settledText } from './tool.mjs';

const WEB = new URL('../web/', import.meta.url);
// The page's own files, and nothing else of the folder.
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
const FILES = ['app.js', 'atlas-icons.js', 'atlas-view.js', 'atlas-walk.js', 'atlas-words.js', 'devices.js', 'dom.js', 'explore.js', 'find.js', 'icons.js', 'palette.js', 'parts.js', 'places.js', 'plan.js', 'rows.js', 'services.js', 'sheet.js', 'shell.js', 'store.js', 'territory.js', 'trail.js', 'watch.js', 'wire.js', 'words.js', 'style.css', 'parts.css', 'places.css', 'explore.css', 'icon.svg'];
const PAGES = { '/': ['index.html', TYPES.html], ...Object.fromEntries(FILES.map((f) => [`/${f}`, [f, TYPES[f.split('.').at(-1)]]])) };
const HEADERS = {
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store', 'cross-origin-resource-policy': 'same-origin',
};
const LOOPBACK = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i;
const same = (a, b) => timingSafeEqual(...[a, b].map((t) => createHash('sha256').update(t).digest()));
const bodyOf = async (q) => { let text = ''; for await (const piece of q) { text += piece; if (text.length > 4096) throw new Error('too long'); } const o = JSON.parse(text); if (o === null || typeof o !== 'object' || Array.isArray(o)) throw new Error('not a map'); return o; };

// What the token may change is a list of domains. A state that was saved is only shown. `atlas` answers what an object of
// the machine is: it names files and connections, so it is only ever given behind the token. `entry` answers a word that
// serves once with the address to go to (tickets, below).
export const handler = (m, { token, system, allow = token ? ['devices'] : [], played, demo = false, run, room, now, up, guard, saved, atlas = null, entry = null }) => {
  const desk = saved ? null : deskOf(m, { system, demo, played, run, room, now, up, guard, explores: Boolean(atlas && token) });
  const state = () => saved ?? desk.state(allow);
  const known = (q) => same(q.headers.authorization ?? '', `Bearer ${token}`);
  const act = async (q, say) => {
    if (saved) return say(403, { refused: ['this is a saved state: it can only be read'] });
    // Without a token, nothing changes: the desk says what opens it.
    if (!token || allow.length === 0) return say(...desk.act({}, { allow: [] }));
    if (!known(q)) return say(401, { refused: ['open the address that "sonde serve" printed: it holds the token'] });
    if (!/^application\/json\b/.test(q.headers['content-type'] ?? '')) return say(415, { refused: ['send JSON'] });
    let b; try { b = await bodyOf(q); } catch { return say(400, { refused: ['the request cannot be read'] }); }
    return say(...desk.act(b, { allow }));
  };
  const tick = () => (desk && token ? desk.tick() : null);
  const answers = async (q, r) => {
    const send = (code, type, body, more = {}) => { r.writeHead(code, { ...HEADERS, 'content-type': `${type}; charset=utf-8`, ...more }); r.end(q.method === 'HEAD' ? undefined : body); };
    const say = (code, value, more) => send(code, 'application/json', JSON.stringify(value), more);
    try {
      if (!LOOPBACK.test(q.headers.host ?? '')) return say(403, { refused: ['this page answers on this machine only'] });
      const path = (q.url ?? '/').split('?')[0]; const reads = ['GET', 'HEAD'].includes(q.method);
      if (path === '/api/action') return q.method === 'POST' ? await act(q, say) : say(405, { refused: ['send a POST'] }, { allow: 'POST' });
      if (!reads) return say(405, { refused: ['this only reads'] }, { allow: 'GET, HEAD' });
      if (Object.hasOwn(PAGES, path)) { const [file, type] = PAGES[path]; return send(200, type, readFileSync(new URL(file, WEB))); }
      if (path === '/enter') { const to = entry?.(new URL(q.url, 'http://127.0.0.1').searchParams.get('once')); return to ? send(302, 'text/plain', '', { location: to }) : say(404, { refused: ['this word was used, or is too old: open the page again from the icon'] }); }
      if (token && !known(q)) return say(401, { refused: ['open the address that "sonde serve" printed: it holds the token'] });
      if (path === '/api/object') {
        if (!atlas || !token) return say(403, { refused: ['start it again with --explore: the page then has a key, because this names files and connections'] });
        return say(200, await atlas(new URL(q.url, 'http://127.0.0.1').searchParams.get('key') ?? 'machine'));
      }
      if (path.startsWith('/api/')) await desk?.warm();
      if (path === '/api/state') return say(200, state());
      const part = path.match(/^\/api\/(\w+)$/)?.[1]; const all = part ? state() : {};
      return part && Object.hasOwn(all, part) ? say(200, all[part]) : say(404, { refused: [`nothing at ${path.slice(0, 80)}`] });
    } catch (e) { return r.headersSent ? r.end() : say(500, { refused: [`Sonde failed: ${e.message}`] }); }
  };
  return Object.assign(answers, { tick, leave: () => (desk && token ? desk.leave() : null) });
};

// WORDS THAT SERVE ONCE, for a minute: what the icon gives to a browser in place of the key, which would be seen among the
// words of a program.
export const tickets = (token, clock = Date.now) => {
  const all = new Map(); const key = (once) => createHash('sha256').update(String(once)).digest('hex');
  return { give: (part) => { for (const [k, t] of all) if (t.until < clock()) all.delete(k); const once = randomBytes(18).toString('base64url'); all.set(key(once), { part, until: clock() + 60_000 }); return once; }, take: (once) => { const k = key(once); const t = all.get(k); all.delete(k); return t && t.until >= clock() ? `/?part=${t.part}#${token ?? ''}` : null; } };
};

// A terminal that is closed, or a session that is cut, ends it as a person does.
const ENDS = ['SIGINT', 'SIGTERM', 'SIGHUP'];
export const serve = (m, { port, system, allow = [], played, demo, run, room, guard, saved, atlas, print, close, ready }) => new Promise((done) => {
  const token = allow.length > 0 || atlas ? randomBytes(18).toString('base64url') : null;
  const words = tickets(token); const answers = handler(m, { entry: ready ? words.take : null, token, system, allow, played, demo, run, room, guard, saved, atlas }); const server = createServer(answers);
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
    ENDS.forEach((s) => process.on(s, end)); ready?.({ end, ticket: (part) => `http://127.0.0.1:${server.address().port}/enter?once=${words.give(part)}` });
  });
});
