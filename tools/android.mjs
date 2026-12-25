#!/usr/bin/env node
// THE ANDROID of an acceptance test: the same language as a browser or a simulator's remote control.
// Started ON THE HOST, beside the app it shows: adb, the emulator and Gradle do not run in the sandbox.
// The screen is read with uiautomator, driven with `input`, and captured with screencap.
//
//   node android.mjs '{"device","port","adb"}'
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import net from 'node:net';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';

const run = promisify(execFile);
const unescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

// One node of a uiautomator dump, as a line the model can read: role, centre, text, identifier.
export const parseTree = (xml) => {
  const nodes = [];
  for (const tag of xml.matchAll(/<node\s+([^>]*?)\/?>/g)) {
    const attrs = Object.fromEntries([...tag[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(([_, k, v]) => [k, unescape(v)]));
    const m = attrs.bounds?.match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
    if (!m) continue;
    const [x1, y1, x2, y2] = m.slice(1).map(Number);
    const node = { class: attrs.class ?? '', text: attrs.text ?? '', id: attrs['resource-id'] ?? '', desc: attrs['content-desc'] ?? '', password: attrs.password === 'true', clickable: attrs.clickable === 'true' };
    node.x = Math.round((x1 + x2) / 2); node.y = Math.round((y1 + y2) / 2);
    nodes.push(node);
  }
  const seen = new Set();
  return nodes.flatMap((n) => {
    if (!n.text && !n.id && !n.desc && !n.password) return [];
    const role = n.password ? 'SecureTextField' : (n.class.split('.').pop() || 'View');
    const line = [`${role} (${n.x},${n.y})`, n.text && `"${n.text.slice(0, 160)}"`, n.id && n.id !== n.text && `[${n.id}]`,
      n.desc && n.desc !== n.text && `hint "${n.desc.slice(0, 160)}"`].filter(Boolean).join(' ');
    if (seen.has(line)) return [];
    seen.add(line);
    return [line];
  }).join('\n') || 'no named element on screen';
};

// The nodes behind the lines, for tap: text, identifier or description, exact or a part of it.
export const treeNodes = (xml) => {
  const nodes = [];
  for (const tag of xml.matchAll(/<node\s+([^>]*?)\/?>/g)) {
    const attrs = Object.fromEntries([...tag[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(([_, k, v]) => [k, unescape(v)]));
    const m = attrs.bounds?.match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
    if (!m) continue;
    const [x1, y1, x2, y2] = m.slice(1).map(Number);
    nodes.push({ text: attrs.text ?? '', id: attrs['resource-id'] ?? '', desc: attrs['content-desc'] ?? '', password: attrs.password === 'true', x: Math.round((x1 + x2) / 2), y: Math.round((y1 + y2) / 2) });
  }
  return nodes;
};

export const findNode = (nodes, text, exact = true) => nodes.find((n) => [n.text, n.id, n.desc].some((v) => v && (exact ? v === text : v.includes(text) || v.toLowerCase().includes(text.toLowerCase())))) ?? null;

export const KEY_CODES = { Enter: 66, Back: 4, Tab: 61, Escape: 111, Home: 3, Delete: 67, Space: 62, ArrowUp: 19, ArrowDown: 20, ArrowLeft: 21, ArrowRight: 22, DPAD_UP: 19, DPAD_DOWN: 20, DPAD_LEFT: 21, DPAD_RIGHT: 22, VolumeUp: 24, VolumeDown: 25, Power: 26, Search: 84 };
export const keyCode = (name) => /^\d+$/.test(name) ? name : KEY_CODES[name] ?? null;

// `adb input text` takes spaces as %s; quotes and backslashes are escaped for it, not for a shell.
export const escapeText = (text) => text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/ /g, '%s');

// The devices adb sees, in the state "device" only: a daemon line or an offline one is not a screen.
export const parseDevices = (output) => output.split('\n').slice(1).flatMap((l) => { const [id, state] = l.trim().split(/\s+/); return id && state === 'device' ? [id] : []; });

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { device, port, adb: adbPath = 'adb' } = JSON.parse(process.argv[2]);
  const adb = async (...args) => { const { stdout } = await run(adbPath, ['-s', device, ...args]); return stdout; };
  const shell = (...args) => adb('shell', ...args);
  const pull = async (remote, local) => { await adb('pull', remote, local); return readFileSync(local, 'utf8'); };
  const tree = async () => {
    await shell('uiautomator', 'dump', '/sdcard/peer-window.xml');
    const folder = mkdtempSync(join(tmpdir(), 'peer-android-'));
    try { return parseTree(await pull('/sdcard/peer-window.xml', join(folder, 'window.xml'))); }
    finally { rmSync(folder, { recursive: true, force: true }); }
  };
  const nodes = async () => {
    await shell('uiautomator', 'dump', '/sdcard/peer-window.xml');
    const folder = mkdtempSync(join(tmpdir(), 'peer-android-'));
    try { return treeNodes(await pull('/sdcard/peer-window.xml', join(folder, 'window.xml'))); }
    finally { rmSync(folder, { recursive: true, force: true }); }
  };
  const tapNode = async (text, exact) => { const n = findNode(await nodes(), text, exact); if (!n) return `absent: ${text}`; await shell('input', 'tap', String(n.x), String(n.y)); return 'ok'; };
  const n = (r) => r.split(' ').map(Number);
  const actions = {
    tree,
    tap: (r) => tapNode(r, true), tapc: (r) => tapNode(r, false),
    xy: async (r) => { const [x, y] = n(r); await shell('input', 'tap', String(x), String(y)); return 'ok'; },
    press: async (r) => { const [x, y, s] = n(r); await shell('input', 'swipe', String(x), String(y), String(x), String(y), String(Math.round((s || 1) * 1000))); return 'ok'; },
    drag: async (r) => { const [a, b, c, d] = n(r); await shell('input', 'swipe', String(a), String(b), String(c), String(d), '300'); return 'ok'; },
    type: async (r) => { if (r.includes('\n')) return 'absent: a single line at a time'; await shell('input', 'text', escapeText(r)); return 'ok'; },
    key: async (r) => { const code = keyCode(r); if (code === null) return `absent: unknown key ${r}`; await shell('input', 'keyevent', String(code)); return 'ok'; },
    url: async (r) => { if (!r.includes('://')) return 'address: a deep link, for example meeshy://home'; await shell('am', 'start', '-W', '-a', 'android.intent.action.VIEW', '-d', r); return 'ok'; },
    sleep: async (r) => { await new Promise((ok) => setTimeout(ok, Math.min(Number(r) || 1, 30) * 1000)); return 'ok'; },
    shot: async (r) => { await mkdir(dirname(r), { recursive: true }); await shell('screencap', '-p', '/sdcard/peer-screen.png'); await adb('pull', '/sdcard/peer-screen.png', r); return 'ok'; },
  };
  try { await run(adbPath, ['-s', device, 'get-state']); }
  catch { console.error(`adb cannot reach device ${device}: start the emulator or attach a phone, then run "peer setup"`); process.exit(1); }
  let queue = Promise.resolve();
  net.createServer((c) => {
    c.setEncoding('utf8');
    c.on('error', () => {});
    c.once('data', (d) => {
      const [verb, ...rest] = d.trim().split(' ');
      queue = queue.then(async () => { const f = actions[verb]; c.end(`${f ? await f(rest.join(' ')).catch((e) => `absent: ${String(e.message ?? e).split('\n')[0]}`) : `unknown command: ${verb}`}\n<<END>>\n`); });
    });
  }).listen(port, '127.0.0.1', () => console.log('ANDROID READY'));
}
