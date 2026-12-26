// THE BROWSER of a web acceptance test: the same language as a simulator's remote control.
// Started IN the sandbox: the task's code, its development server and Chrome stay locked in there.
//
//   node browser.mjs '{"work","port","start","profile","viewport","locale"}'
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import { join } from 'node:path';
import { ENDED } from './screen.mjs';

const { work, port, start, profile, viewport: [width, height], locale } = JSON.parse(process.argv[2]);
const load = createRequire(join(work, 'package.json'));
const chromium = ['@playwright/test', 'playwright', 'playwright-core'].reduce((found, name) => { try { return found ?? load(name).chromium; } catch { return found; } }, undefined);
if (!chromium) { console.error('the project has no Playwright: add @playwright/test to its development dependencies'); process.exit(1); }
const address = `http://localhost:${port + 1}`;
const server = spawn('/bin/sh', ['-c', start], { cwd: work, stdio: 'inherit' });
let failed = false; server.on('exit', (code) => { failed = code !== 0; });
process.on('exit', () => server.kill());
for (let i = 0; i < 120 && !failed; i += 1) { if (await fetch(address).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 1000)); }

const chrome = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/opt/google/chrome/chrome'].find(existsSync);
// The profile is kept from one test to the next: servers refuse repeated sign-ins.
const browser = await chromium.launchPersistentContext(profile, {
  ...(chrome ? { executablePath: chrome } : {}), args: ['--no-sandbox', '--disable-gpu', '--disable-crash-reporter'],
  viewport: { width, height }, locale, hasTouch: width < 700, handleSIGTERM: false,
});
// Asked to leave, it closes its Chrome and goes at once: the next test needs the profile and the ports.
process.on('SIGTERM', () => browser.close().catch(() => {}).finally(() => process.exit(0)));
const page = browser.pages()[0] ?? await browser.newPage();
// The session is kept, never what another version of the application left behind: a service worker or a cached file
// would show that version instead of this one.
const memory = await browser.newCDPSession(page);
await memory.send('Network.clearBrowserCache');
await memory.send('Storage.clearDataForOrigin', { origin: address, storageTypes: 'service_workers,cache_storage' });
await memory.detach();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
await page.goto(address).catch(async (e) => { console.error(`the application does not answer: ${e.message.split('\n')[0]}`); await browser.close().catch(() => {}); process.exit(ENDED); });

const read = () => page.evaluate(() => {
  const roles = 'a,button,input,textarea,select,img,h1,h2,h3,p,span,li,label,[role],[aria-label],[data-testid]';
  const seen = new Set();
  return [...document.querySelectorAll(roles)].flatMap((e) => {
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth || getComputedStyle(e).visibility === 'hidden') return [];
    const own = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim();
    const name = e.getAttribute('aria-label') || e.getAttribute('alt') || own || (e.matches('a,button') ? e.textContent.trim() : '');
    const id = e.getAttribute('data-testid') || e.id;
    if (!name && !id && !e.matches('input,textarea,select')) return [];
    const line = [`${e.getAttribute('role') || e.tagName.toLowerCase()} (${Math.round(r.x + r.width / 2)},${Math.round(r.y + r.height / 2)})`, name && `"${name.slice(0, 160)}"`, id && `[${id}]`,
      'value' in e && e.type !== 'password' && e.value ? `= ${e.value}` : '', e.placeholder ? `hint "${e.placeholder}"` : '', e.disabled ? 'disabled' : ''].filter(Boolean).join(' ');
    if (seen.has(line)) return [];
    seen.add(line);
    return [line];
  }).join('\n');
});
const escaped = (t) => t.replace(/["\\]/g, '\\$&');
const find = async (text, exact) => {
  const tries = [page.getByLabel(text, { exact }), page.getByRole('button', { name: text, exact }), page.getByText(text, { exact }), page.getByPlaceholder(text, { exact }), page.locator(`[id="${escaped(text)}"],[data-testid="${escaped(text)}"]`)];
  for (const t of tries) if (await t.first().isVisible().catch(() => false)) return t.first();
  return null;
};
const tap = async (text, exact) => { const e = await find(text, exact); if (!e) return `absent: ${text}`; await e.click({ timeout: 5000 }); return 'ok'; };
const n = (r) => r.split(' ').map(Number);
const actions = {
  tree: async () => `${page.url().replace(address, '')}\n${await read()}${errors.length ? `\nPAGE ERRORS:\n${errors.splice(0).join('\n')}` : ''}`,
  tap: (r) => tap(r, true), tapc: (r) => tap(r, false),
  xy: async (r) => { const [x, y] = n(r); await page.mouse.click(x, y); return 'ok'; },
  press: async (r) => { const [x, y, s] = n(r); await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(s * 1000); await page.mouse.up(); return 'ok'; },
  drag: async (r) => { const [a, b, c, d] = n(r); await page.mouse.move(a, b); await page.mouse.down(); await page.mouse.move(c, d, { steps: 12 }); await page.mouse.up(); return 'ok'; },
  type: async (r) => { await page.keyboard.type(r); return 'ok'; },
  key: async (r) => { await page.keyboard.press(r); return 'ok'; },
  url: async (r) => { if (!r.startsWith('/')) return 'address: a path of the application, for example /home'; await page.goto(address + r); return 'ok'; },
  sleep: async (r) => { await page.waitForTimeout(Math.min(Number(r) || 1, 30) * 1000); return 'ok'; },
  shot: async (r) => { await page.screenshot({ path: r }); return 'ok'; },
};
let queue = Promise.resolve();
net.createServer((c) => {
  c.setEncoding('utf8');
  c.on('error', () => {});
  c.once('data', (d) => {
    const [verb, ...rest] = d.trim().split(' ');
    queue = queue.then(async () => { const f = actions[verb]; c.end(`${f ? await f(rest.join(' ')).catch((e) => `absent: ${e.message.split('\n')[0]}`) : `unknown command: ${verb}`}\n<<END>>\n`); });
  });
}).listen(port, '127.0.0.1', () => console.log('BROWSER READY'));
