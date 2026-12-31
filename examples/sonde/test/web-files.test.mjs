// The files the server gives: all of them and no other, nothing from elsewhere, nothing inline, no text made into markup.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { handler } from '../src/serve.mjs';
import { world } from '../../../tools/sonde/test/help.mjs';

const WEB = new URL('../web/', import.meta.url); const names = readdirSync(WEB); const read = (f) => readFileSync(new URL(f, WEB), 'utf8'); const scripts = names.filter((f) => f.endsWith('.js'));

test('every file of the page is served with its type, even without the token', async (t) => {
  const server = createServer(handler(world(t).m, { token: 'a-token-of-the-right-size' })); await new Promise((done) => server.listen(0, '127.0.0.1', done)); t.after(() => { server.close(); server.closeAllConnections(); });
  for (const f of names) { const r = await fetch(`http://127.0.0.1:${server.address().port}/${f === 'index.html' ? '' : f}`); assert.equal(r.status, 200, f); assert.equal(await r.text(), read(f), f); assert.match(r.headers.get('content-type'), { js: /javascript/, css: /css/, svg: /svg/, html: /html/ }[f.split('.').at(-1)]); assert.match(r.headers.get('content-security-policy'), /default-src 'none'/); }
});

test('nothing comes from elsewhere, and each module and sheet asked for is there', () => {
  for (const f of names) assert.deepEqual([...read(f).matchAll(/https?:\/\/[^\s'"`)]+/g)].map((m) => m[0]).filter((u) => u !== 'http://www.w3.org/2000/svg' && !u.startsWith('http://127.0.0.1:')), [], f);
  for (const f of scripts) for (const [, from] of read(f).matchAll(/from '([^']+)'/g)) { assert.match(from, /^\.\/[\w-]+\.js$/, `${f} asks for ${from}`); assert.ok(names.includes(from.slice(2)), `${f} asks for ${from}`); }
  for (const [, f] of read('index.html').matchAll(/(?:src|href)="\/([^"]+)"/g)) assert.ok(names.includes(f), f); for (const f of names.filter((x) => x.endsWith('.css'))) assert.doesNotMatch(read(f), /@import|url\(/, f);
});

test('no inline script or style, and no markup made from text', () => {
  const html = read('index.html'); assert.doesNotMatch(html, /<style|\sstyle=|\son\w+=/i); for (const [, inside] of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) assert.equal(inside, '');
  for (const f of scripts) assert.doesNotMatch(read(f), /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|DOMParser|setAttribute\('style'|style: ['"`]/, f);
});

test('no file grows past what the project allows', () => { for (const f of names) assert.ok(read(f).split('\n').length < 400, f); });
