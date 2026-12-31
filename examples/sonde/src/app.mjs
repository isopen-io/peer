// THE APPLICATION: an icon in the bar of the system, a small widget, and the page one press away. The server is that of
// "sonde serve", on this machine only. The icon is drawn by a program of each system (app/), which needs nothing to be built.
//
// They speak by lines. This one says what to show, one JSON object a line; the icon answers with one word: "open",
// "explore" or "quit". It is given no key and no address, so it can neither read nor change anything.

import { spawn } from 'node:child_process';
import { accessSync, constants } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';
import { deskOf, main } from './tool.mjs';

const at = (f) => fileURLToPath(new URL(`../app/${f}`, import.meta.url)); const BEAT = 2000;
const there = (f) => { try { accessSync(f, constants.X_OK); return true; } catch { return false; } };
const SYSTEM = process.env.SystemRoot ?? 'C:\\Windows'; const POWERSHELL = `${SYSTEM}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`;
// What draws the icon, and what opens an address, on each system: whole paths, and never a shell.
export const HOSTS = {
  darwin: { icon: () => ['/usr/bin/osascript', '-l', 'JavaScript', at('mac.js')], browser: (url) => ['/usr/bin/open', url] },
  win32: { icon: () => [POWERSHELL, '-NoLogo', '-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', at('windows.ps1')], browser: (url) => [`${SYSTEM}\\System32\\rundll32.exe`, 'url.dll,FileProtocolHandler', url] },
  linux: { icon: () => [process.env.SONDE_PYTHON ?? '/usr/bin/python3', at('linux.py'), fileURLToPath(new URL('../web/icon.svg', import.meta.url))], browser: (url) => ['/usr/bin/xdg-open', url] },
};

// The few things worth a glance, from the state that the page shows whole.
const text = (f) => `${typeof f.value === 'number' ? Math.round(f.value * 10) / 10 : f.value}${f.unit ? ` ${f.unit}` : ''}`;
export const glanceOf = (s) => {
  const overview = s.domains.find((d) => d.id === 'overview'); const live = overview?.groups.find((g) => g.id === 'live')?.facts ?? []; const looks = overview?.attention ?? [];
  return {
    name: s.machine.name ?? 'This machine', gauges: live.filter((f) => typeof f.value === 'number').map((f) => ({ name: f.name, text: text(f), part: f.max > 0 ? Math.max(0, Math.min(1, f.value / f.max)) : null, tone: f.state ?? 'calm', detail: f.detail ?? '' })),
    looks: looks.slice(0, 5).map((l) => l.text), more: Math.max(0, looks.length - 5), waits: Boolean(s.held),
  };
};
const started = (words, options) => new Promise((done) => { const p = spawn(words[0], words.slice(1), { shell: false, windowsHide: true, ...options }); p.once('spawn', () => done(p)); p.once('error', () => done(null)); });
// → the page, opened by a word that serves once: the key of the page is never among the words of a program, where others
// of this machine could read it.
const show = async (host, { ticket, print, start }, part) => { const p = await start(host.browser(ticket(part)), { stdio: 'ignore', detached: true }); if (p) p.unref(); else print('No browser could be opened.'); };

const withIcon = (host, { print, start, widget }) => (m, given) => {
  const desk = deskOf(m, given); let icon = null; let timer; let over = false; let first = widget; const leave = () => { over = true; clearTimeout(timer); icon?.stdin.end(); icon?.kill(); };
  // The first look at some systems takes seconds: the icon is there before.
  const say = async () => { if (over) return; try { await desk.warm(); icon.stdin.write(`${JSON.stringify({ ...glanceOf(desk.state([])), ...(first && { widget: true }) })}\n`); first = false; } catch { /* the next look */ } if (!over) timer = setTimeout(say, BEAT); };
  const ready = async ({ ticket, end }) => {
    icon = await start(host.icon(), { stdio: ['pipe', 'pipe', 'pipe'] }); if (!icon) { print('The icon cannot be shown here: its program is not installed. The page works without it: sonde serve'); end(); return; }
    let why = ''; icon.stderr.on('data', (d) => { why = `${why}${d}`.slice(-2000); }); icon.stdin.on('error', () => { /* it is gone: "exit" says so */ });
    icon.once('exit', (code) => { if (!over && code !== 0) print(why.trim().split('\n').at(-1) || `The icon ended with ${code}`); if (!over) end(); });
    createInterface({ input: icon.stdout }).on('line', (word) => { if (word === 'open' || word === 'explore') show(host, { ticket, print, start }, word === 'explore' ? 'explore' : 'overview'); else if (word === 'quit') end(); });
    print('Sonde is in the bar of the system. "Quit" in its menu, or Ctrl+C here, ends it.'); say();
  };
  return serve(m, { ...given, print: (line) => { if (!/^http|^Ctrl|^Whoever/.test(line)) print(line); }, ready }).finally(leave);
};
// "sonde app [--widget] [--demo] [--allow …]": the words of "sonde serve", and the widget shown from the start.
export const app = async (words, { print = console.log, platform = process.platform, hosts = HOSTS, start = started } = {}) => {
  const host = hosts[platform]; if (!host || (hosts === HOSTS && !there(host.icon()[0]))) { print('The icon cannot be shown on this system. The page works without it: sonde serve'); return 1; }
  return main(['serve', ...(words.includes('--demo') ? [] : ['--explore']), '--port', '0', ...words.filter((w) => w !== '--widget')], { page: withIcon(host, { print, start, widget: words.includes('--widget') }), print });
};
