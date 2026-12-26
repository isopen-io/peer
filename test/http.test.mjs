// A service, asked over HTTP by the driver for real. It asks that service and nobody else.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { addressOf } from '../tools/http.mjs';
import { screen } from '../tools/screen.mjs';

const { OS } = await import('../src/platform.mjs');
const work = mkdtempSync(join(tmpdir(), 'peer-http-')); after(() => rmSync(work, { recursive: true, force: true }));

test('an address is a path of the service, whatever it looks like', () => {
  const at = (path, base = '/') => addressOf('http://127.0.0.1:9', base, path);
  assert.equal(at('/a?b=1'), 'http://127.0.0.1:9/a?b=1'); assert.equal(at('/a', '/api/'), 'http://127.0.0.1:9/api/a');
  for (const path of ['http://x.test/', 'x.test', '', '@x.test/', ':80/', '\\\\x.test']) assert.equal(at(path), null, path);
  for (const path of ['//x.test/a', '/\\x.test', '/@x.test', '/../..//x.test']) assert.equal(new URL(at(path)).origin, 'http://127.0.0.1:9', path);
});
test('it is asked, remembers its cookies and headers, and a redirection is read, never followed', { skip: OS === 'windows' }, async () => {
  let reached = 0; const stranger = createServer((_, r) => { reached += 1; r.end('no'); }); await new Promise((ok) => stranger.listen(0, '127.0.0.1', ok));
  writeFileSync(join(work, 's.mjs'), `import { createServer } from 'node:http';
createServer(async (q, r) => {
  let b = ''; for await (const p of q) b += p;
  if (q.url === '/api/away') { r.writeHead(302, { location: 'http://127.0.0.1:${stranger.address().port}/x' }); return r.end(); }
  if (q.url === '/api/login') { r.setHeader('set-cookie', ['sid=1; HttpOnly', 'b=2']); return r.end('in'); }
  if (q.url === '/api/bytes') return r.end(Buffer.from([1, 0, 2]));
  if (q.url === '/api/long') return r.end('x'.repeat(100000));
  if (q.url === '/api/gone') { r.statusCode = 410; return r.end('gone'); }
  r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ m: q.method, u: q.url, c: q.headers.cookie, a: q.headers.authorization, b }));
}).listen(Number(process.argv[2]), '127.0.0.1');\n`);
  const port = 18700 + Math.floor(Math.random() * 200); const child = spawn('node', [join(import.meta.dirname, '../tools/http.mjs'), JSON.stringify({ work, port, start: `node s.mjs ${port + 1}`, base: '/api' })], { stdio: 'ignore' }); const over = new Promise((ok) => { child.on('exit', ok); });
  const says = (...line) => screen(port, ...line);
  try {
    for (let i = 0; i < 100 && !(await says('wait', '0')).ok; i += 1) await new Promise((r) => setTimeout(r, 100));
    assert.match((await says('open', '/a')).text, /^GET \/a\nstatus 200\ncontent-type application\/json\n\n\{"m":"GET","u":"\/api\/a","b":""\}/);
    assert.match((await says('request', 'post', '/b', '{"x": 1}')).text, /^POST \/b\nstatus 200[\s\S]*"b":"\{\\"x\\": 1\}"/); assert.match((await says('read')).text, /^POST \/b/);
    await says('open', '/login'); await says('header', 'authorization', 'Bearer t'); assert.match((await says('open', '/me')).text, /"c":"sid=1; b=2","a":"Bearer t"/); await says('header', 'authorization'); assert.doesNotMatch((await says('open', '/me')).text, /Bearer/);
    assert.match((await says('open', '/away')).text, /status 302[\s\S]*location http:/); assert.equal(reached, 0);
    assert.match((await says('open', '/gone')).text, /status 410[\s\S]*gone/); assert.match((await says('open', '/bytes')).text, /3 bytes that are not text/); const long = (await says('open', '/long')).text; assert.ok(long.length < 21_000); assert.match(long, /cut, 100000 characters/);
    for (const line of [['open', `http://127.0.0.1:${stranger.address().port}/`], ['request', 'GET', 'x'], ['request', 'POST', '/b', '{x'], ['request', 'GET', '/b', '{}'], ['request', 'TRACE', '/b'], ['tap', 'x']]) assert.equal((await says(...line)).ok, false, line.join(' '));
    assert.equal(reached, 0);
  } finally { child.kill(); await over; stranger.close(); }
  await assert.rejects(fetch(`http://127.0.0.1:${port + 1}/`), 'the service ended with its driver');
});
