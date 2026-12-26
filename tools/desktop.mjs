#!/usr/bin/env node
// THE DESKTOP of an acceptance test, on Linux: a window program on a screen of its own, in the same language as a browser.
// Started IN the sandbox: the screen (Xvfb), the program and what drives it (xdotool) stay locked in there.
//
//   node desktop.mjs '{"work","port","start","viewport"}'
//
// The names of the windows can be read, not what they hold: the rest is for a model that looks at the picture.
import { execFile, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { answer, ENDED, rest } from './screen.mjs';

const play = promisify(execFile);
const whole = (text, count) => { const all = text.trim().split(/\s+/).map(Number); return all.length >= count && all.every((n) => Number.isFinite(n) && n >= 0) ? all.map((n) => (Number.isInteger(n) ? n : Math.round(n))) : null; };
const KEYS = { enter: 'Return', escape: 'Escape', esc: 'Escape', backspace: 'BackSpace', delete: 'Delete', pageup: 'Prior', pagedown: 'Next', arrowup: 'Up', arrowdown: 'Down', arrowleft: 'Left', arrowright: 'Right', space: 'space', tab: 'Tab', home: 'Home', end: 'End' };
// "ctrl-s", "Enter", "F5": the names that xdotool knows. null for anything else.
export const keyName = (name) => {
  const parts = name.trim().split(/[+-](?=.)/);
  if (!parts.every((p) => /^\w{1,20}$/.test(p))) return null;
  return parts.map((p, i) => (i < parts.length - 1 ? p.toLowerCase() : KEYS[p.toLowerCase()] ?? (p.length === 1 ? p : p[0].toUpperCase() + p.slice(1)))).join('+');
};

export const desktop = ({ display, work, xdotool = 'xdotool', xwd = 'xwd' }) => {
  const env = { ...process.env, DISPLAY: display };
  const x = async (...args) => (await play(xdotool, args, { env, timeout: 30_000 })).stdout;
  const windows = async () => {
    const ids = await x('search', '--onlyvisible', '--name', '.').then((t) => t.split('\n').filter(Boolean), () => []);
    const all = [];
    for (const id of ids.slice(0, 40)) {
      const title = (await x('getwindowname', id).catch(() => '')).trim(); const at = await x('getwindowgeometry', '--shell', id).catch(() => '');
      const get = (k) => Number(at.match(new RegExp(`^${k}=(-?\\d+)`, 'm'))?.[1] ?? 0);
      if (title) all.push({ id, title, x: Math.round(get('X') + get('WIDTH') / 2), y: Math.round(get('Y') + get('HEIGHT') / 2), size: `${get('WIDTH')}x${get('HEIGHT')}` });
    }
    return all;
  };
  const did = async (...args) => { await x(...args); await rest(0.2); return 'ok'; };
  const tap = async (text, exact) => { const w = (await windows()).find(({ title }) => (exact ? title === text : title.toLowerCase().includes(text.toLowerCase()))); return w ? did('mousemove', String(w.x), String(w.y), 'click', '1') : `absent: no window is named ${text}; for what a window holds, take a picture and use xy`; };
  return {
    windows, point: (w) => did('mousemove', String(w.x), String(w.y)),
    actions: {
      tree: async () => `${(await windows()).map((w) => `window (${w.x},${w.y}) "${w.title.slice(0, 160)}" ${w.size}`).join('\n') || 'no window is open'}\nOnly the windows have names here: look at the picture (shot) for what they hold.`,
      tap: (t) => tap(t, true), tapc: (t) => tap(t, false),
      xy: (r) => { const at = whole(r, 2); return at ? did('mousemove', String(at[0]), String(at[1]), 'click', '1') : 'absent: xy <x> <y>'; },
      press: async (r) => { const at = whole(r, 3); if (!at) return 'absent: press <x> <y> <seconds>'; await x('mousemove', String(at[0]), String(at[1]), 'mousedown', '1'); await rest(at[2]); return did('mouseup', '1'); },
      drag: async (r) => { const at = whole(r, 4); if (!at) return 'absent: drag <x1> <y1> <x2> <y2>'; await x('mousemove', String(at[0]), String(at[1]), 'mousedown', '1'); await rest(0.1); await x('mousemove', String(at[2]), String(at[3])); await rest(0.1); return did('mouseup', '1'); },
      type: (t) => (t === '' ? 'absent: which text?' : did('type', '--delay', '20', '--', t)),
      key: (k) => { const name = keyName(k); return name ? did('key', '--', name) : `absent: unknown key ${k}`; },
      sleep: async (s) => { await rest(s); return 'ok'; },
      // The picture as the screen gives it. Peer reads it outside, and never trusts what it says of itself.
      shot: async (file) => { await play(xwd, ['-root', '-silent', '-display', display, '-out', file], { cwd: work, env, timeout: 30_000 }); return 'ok'; },
    },
  };
};

// Any number that is free. Its socket goes where the X programs look for it, which the sandbox may not have made yet.
const openScreen = (width, height) => new Promise((ok, ko) => {
  try { mkdirSync('/tmp/.X11-unix', { recursive: true, mode: 0o1777 }); } catch { /* Xvfb says why it cannot start */ }
  const p = spawn('Xvfb', ['-displayfd', '3', '-screen', '0', `${width}x${height}x24`, '-nolisten', 'tcp', '-noreset'], { stdio: ['ignore', 'inherit', 'inherit', 'pipe'] });
  let said = '';
  p.stdio[3].on('data', (b) => { said += b; if (said.includes('\n')) ok({ display: `:${said.trim()}`, close: () => p.kill() }); });
  p.on('error', ko); p.on('exit', (code) => ko(new Error(`Xvfb ended with code ${code}`)));
});

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { work, port, start, viewport: [width, height] = [1280, 800] } = JSON.parse(process.argv[2]);
  const screen = await openScreen(Number(width), Number(height)).catch((e) => { console.error(e.message); process.exit(1); });
  const child = spawn('/bin/sh', ['-c', start], { cwd: work, stdio: 'inherit', detached: true, env: { ...process.env, DISPLAY: screen.display } });
  process.on('exit', () => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ } screen.close(); });
  for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => process.exit(0));
  let over = false; child.on('exit', () => { over = true; });
  const { windows, point, actions } = desktop({ display: screen.display, work });
  let open = [];
  for (const end = Date.now() + 120_000; open.length === 0;) {
    open = await windows();
    if (open.length > 0) break;
    if (over || Date.now() > end) { console.error(over ? 'the program ended without a window' : 'the program opens no window'); process.exit(ENDED); }
    await rest(0.3);
  }
  // Without a window manager the keyboard goes to the window under the pointer.
  await point(open[0]).catch(() => {});
  answer(port, actions, 'DESKTOP READY');
}
