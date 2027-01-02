// THE PICTURES of the documentation, made again from what runs: node docs/images/make.mjs [<name>...]
//
// Needs Playwright with its Chromium, reachable from this folder or installed globally, and ffmpeg to make the files small.
// The console shows its invented fleet (peer dashboard --demo). The terminal shows a real run of the backend on a small
// project, where scripts answer in place of a model: the first one cheats, and Peer catches it. Sonde shows the machine
// you are on, and its made-up laptop: look at the pictures of your machine before you publish them.

import { agents, ACCEPT, CHEAT, examiner, file, home, origin, put, RIGHT, VISIBLE } from '../../test/scene.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, renameSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url)); const sonde = join(root, 'examples/sonde'); const asked = process.argv.slice(2);
const { chromium } = (() => { for (const at of [import.meta.url, join(dirname(process.execPath), '../lib/node_modules/x'), '/']) { try { return createRequire(at)('playwright'); } catch { /* the next place */ } } throw new Error('Playwright is not here: npm install --global playwright'); })();
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const programs = [];
const serve = (cwd, args, env = {}) => new Promise((done, fail) => {
  const p = spawn(process.execPath, args, { cwd, env: { ...process.env, ...env } }); programs.push(p); let text = '';
  p.stdout.on('data', (b) => { text += b; if (/127\.0\.0\.1:\d+\S*\s/.test(text)) wait(300).then(() => done(text)); }); p.on('close', () => fail(new Error(text)));
});
const said = (cwd, ...args) => { const r = spawnSync(process.execPath, args, { cwd, encoding: 'utf8' }); return `${r.stdout}${r.stderr}`.trimEnd(); };

// --- a terminal --------------------------------------------------------------------------------------
const safe = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const line = (t) => {
  if (t.startsWith('$ ')) return `<b class="p">$</b> <b>${safe(t.slice(2))}</b>`;
  return safe(t).replace(/^(\d\d:\d\d:\d\d)/, '<i>$1</i>').replace(/(✓)/g, '<b class="ok">$1</b>').replace(/(✗|the hidden checks find .*)/g, '<b class="no">$1</b>').replace(/^([A-Z][A-Z ,]{2,})$/, '<b class="t">$1</b>');
};
const terminal = (title, text, wide = 980) => `<!doctype html><meta charset="utf-8"><style>
body{margin:0;background:#e9efed;padding:28px;font:14px/1.55 "DejaVu Sans Mono",Menlo,Consolas,monospace;width:${wide}px}
.w{background:#10201d;color:#d7e4e0;border-radius:12px;overflow:hidden;box-shadow:0 10px 30px #0003}.b{background:#1a2f2b;padding:10px 14px;display:flex;gap:8px;align-items:center;color:#9db5af;font-size:13px}
.b s{width:11px;height:11px;border-radius:50%;background:#3b5650;display:block}.b span{margin-left:8px}pre{margin:0;padding:18px 20px 22px;font:inherit;white-space:pre-wrap;overflow-wrap:anywhere}
i{font-style:normal;color:#7d9891}.p,.ok{color:#5fd3a6}.no{color:#ff9d8a}.t{color:#f1c77b}</style><div class="w"><div class="b"><s></s><s></s><s></s><span>${safe(title)}</span></div><pre>${text.split('\n').map(line).join('\n')}</pre></div>`;

// --- the backend at work, on a small project -----------------------------------------------------------
const work = async () => {
  const [{ runTask }, { clarify }, { accept, openRequest }, { picture }, { statusText }] = await Promise.all(['pipeline', 'clarify', 'requests', 'loop', 'interfaces/cli/status'].map((m) => import(`../../src/${m}.mjs`)));
  const lines = []; const log = console.log; console.log = (...a) => lines.push(a.join(' '));
  try {
    origin('pictures'); put(home, 'fake/bin/gh', `#!/bin/sh\ncase "$1 $2" in "pr list") echo '[]';; "pr create") echo https://github.com/acme/demo/pull/7;; "api repos/me/demo/issues?state=open"*) echo '[]';; *) exit 1;; esac\n`);
    chmodSync(join(home, 'fake/bin/gh'), 0o755); process.env.PATH = `${home}/fake/bin:${process.env.PATH}`;
    const request = (title, what) => file('.peer-task/request.md', `# ${title}\n\n## Context\n\`double\` answers 0.\n\n## Done when\n- [ ] ${what}`);
    const scripts = { plan: file('.peer-task/plan.md', 'Change src/double.mjs'), test: file('test/double.test.mjs', VISIBLE), code: file('src/double.mjs', CHEAT), fix: file('src/double.mjs', RIGHT), examiner, fair: ACCEPT, review: ACCEPT };
    agents({ ...scripts, clarify: request('Any number is doubled', 'double(x) is twice x, for any number') });
    const { number } = openRequest('demo', 'doubling a number answers 0'); accept('demo', number, (await clarify(number)).proposal.revision); lines.length = 0;
    await runTask(number); const did = lines.join('\n');
    agents({ ...scripts, clarify: request('A text that is not a number is refused', 'double("a") says what is wrong') });
    await clarify(openRequest('demo', 'and if it is not a number?').number);
    const shown = (t) => t.replaceAll(home, '~/.peer').replace(/\bme\/demo/g, 'acme/demo').replace(/ is working with fake, \S+/g, ' is working').replaceAll('(fake)', '');
    return { did: shown(did), state: shown(statusText(picture(), { width: 116 })), graph: shown(said(root, 'src/cli.mjs', 'graph', number, '-p', 'demo')) };
  } finally { console.log = log; }
};

test('the pictures', { timeout: 240_000 }, async () => {
  const wants = (name) => asked.length === 0 || asked.includes(name); const made = [];
  const browser = await chromium.launch(); const { did, state, graph } = ['backend', 'cli'].some(wants) ? await work() : {};
  const page = async ({ width = 1280, height = 820, dark = false, touch = false } = {}) => (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: dark ? 'dark' : 'light', hasTouch: touch, isMobile: touch, locale: 'en-GB' })).newPage();
  const keep = async (p, folder, name, options = {}) => {
    const to = join(folder, `${name}.png`); const raw = `${to}.raw.png`; await p.screenshot({ path: raw, ...options });
    // 256 colours are enough for a page, and a repository keeps every version for ever.
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-vf', 'split[a][b];[a]palettegen=stats_mode=full[p];[b][p]paletteuse=dither=none', to]);
    if (r.status === 0) rmSync(raw); else renameSync(raw, to); made.push(`${basename(to)}, ${Math.round(statSync(to).size / 1024)} kB`); await p.context().close();
  };
  const show = async (folder, name, title, text, wide) => { if (!wants(name)) return; const p = await page({ width: (wide ?? 980) + 56, height: 300 }); await p.setContent(terminal(title, text, wide)); await keep(p, folder, name, { fullPage: true }); };
  const shoot = async (folder, name, url, act = async () => {}, options = {}) => { if (!wants(name)) return; const p = await page(options); await p.goto(url); await wait(1200); await act(p); await wait(700); await keep(p, folder, name); };
  try {
    const here = join(root, 'docs/images'); const there = join(sonde, 'docs/images');
    await show(here, 'backend', 'peer loop', `$ peer logs\n${did}`);
    await show(here, 'cli', 'acme/demo', `$ peer status\n${state}\n\n$ peer graph r1\n${graph}`);
    const demo = /(http\S+)#demo=owner/.exec(await serve(root, ['src/cli.mjs', 'dashboard', '--demo', '--port', '8791'], { PEER_HOME: join(home, 'pictures') }))[1];
    const at = (hash) => async (p) => { await p.goto(`${demo}#/${hash}`); }; const owner = `${demo}#demo=owner`;
    await shoot(here, 'front-end', owner, at('sessions/desk/shop/r8')); await shoot(here, 'nodes', owner, at('fleet')); await shoot(here, 'graph', owner, at('fleet/desk')); await shoot(here, 'administration', owner, at('admin'));
    await shoot(here, 'mind', owner, async (p) => { await at('sessions/desk/shop/r5')(p); await p.locator('.choice').first().evaluate((n) => n.scrollIntoView()); }, { height: 1000 }); await shoot(here, 'models', owner, at('fleet/desk/models'), { height: 1000 }); await shoot(here, 'team', owner, at('fleet/desk/team'), { height: 1000 });
    await shoot(here, 'phases', owner, async (p) => { await at('fleet/desk')(p); await p.getByRole('button', { name: 'Phases of shop' }).click(); }, { height: 1000 });
    await shoot(here, 'documents', owner, at('papers/shop/f1'), { width: 1640 });
    await shoot(here, 'projects', owner, at('projects/market-stall/4'), { width: 1640 });
    await shoot(here, 'given', owner, async (p) => { await at('papers/shop/f1')(p); await p.getByRole('button', { name: 'Start a session' }).click(); await p.getByRole('button', { name: 'Give another' }).click(); await p.getByText('empty-cart.png', { exact: true }).last().click(); await p.getByRole('button', { name: 'Give these' }).click(); await p.locator('#ask-text').fill('The empty cart shows what is in stock again, in the words of our guide'); }, { height: 940 });
    await shoot(here, 'document', owner, async (p) => { await at('papers/shop/d1')(p); await p.getByRole('button', { name: 'Versions' }).click(); });
    await shoot(here, 'slides', owner, async (p) => { await at('papers/shop/d2')(p); await p.locator('.thumb').nth(1).click(); });
    await shoot(here, 'workbook', owner, async (p) => { await at('papers/shop/d3')(p); await p.locator('td[data-v="1"][data-c="3"]').click(); for (const k of ['ArrowDown', 'ArrowDown']) await p.keyboard.press(`Shift+${k}`); });
    await shoot(here, 'sonde', owner, async (p) => { await at('fleet/tower/sonde')(p); await wait(1500); });
    await shoot(here, 'asked', owner, async (p) => { await at('papers/shop/d1')(p); await p.fill('#ask-change', 'Add that the first step is free for three months'); await p.keyboard.press('Enter'); await p.waitForSelector('.difference', { timeout: 15_000 }); });
    const real = /(http\S+)/.exec(await serve(sonde, ['bin/sonde.mjs', 'serve', '--port', '7341']))[1]; const laptop = /(http\S+)/.exec(await serve(sonde, ['bin/sonde.mjs', 'serve', '--demo', '--allow', 'power,kernel', '--port', '7342']))[1];
    // Explore names what runs on this machine: a folder of the system, then the very program that shows it.
    const walked = await serve(sonde, ['bin/sonde.mjs', 'serve', '--explore', '--port', '7343']); const explored = /(http\S+)/.exec(walked)[1]; const itself = programs.at(-1).pid;
    const place = (hash) => async (p) => { await p.evaluate((h) => { location.hash = h; }, `#/${hash}`); };
    await shoot(there, 'this-machine', real); await shoot(there, 'devices', real, place('devices')); await shoot(there, 'explore', explored, async (p) => { await place(`explore/${encodeURIComponent('path:/usr')}`)(p); await wait(6000); }, { height: 760 }); await shoot(there, 'explore-process', explored, place(`explore/process:${itself}`), { height: 1000 }); await shoot(there, 'laptop', laptop);
    await shoot(there, 'power', laptop, place('power')); await shoot(there, 'services', laptop, place('services')); await shoot(there, 'network', laptop, place('network'));
    await shoot(there, 'change', laptop, async (p) => { await place('power')(p); await wait(700); await p.getByText('performance', { exact: true }).last().click(); });
    await shoot(there, 'phone', laptop, async () => {}, { width: 390, height: 844, dark: true, touch: true });
    await show(there, 'terminal', 'sonde', `$ sonde scan\n${said(sonde, 'bin/sonde.mjs', 'scan').split('\n').slice(0, 16).join('\n')}\n  …\n\n$ sonde set kernel.swappiness 10\n${said(sonde, 'bin/sonde.mjs', 'set', 'kernel.swappiness', '10')}`, 1020);
  } finally { programs.forEach((p) => { p.removeAllListeners('close'); p.kill(); }); await browser.close(); }
  console.log(made.join('\n'));
});
