// THE TERMINALS OF THIS MACHINE, as the page opens them: a shell of the user who runs Peer, or the same one as administrator.
//
// Peer holds no password and gives no right of its own: "as administrator" is `sudo`, which asks in the terminal itself,
// and answers as it would anywhere else on this machine. What is typed and what is shown is kept in memory only, for as
// long as the terminal lives, and is never written down: the journal says who opened one, and when.

import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { accessSync, constants, realpathSync, statSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { basename, isAbsolute, join } from 'node:path';
import { refuse } from '../api.mjs';
import { APP } from '../../host.mjs';
import { which } from '../../platform/common.mjs';

const MOST = 8; const KEPT = 1_000_000; const ALONE = 15 * 60_000; const TYPED = 64_000;
// What a shell finds around it, and nothing of what Peer itself was given.
const AROUND = ['HOME', 'USER', 'LOGNAME', 'PATH', 'TMPDIR', 'SSH_AUTH_SOCK', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TZ', 'XDG_RUNTIME_DIR', 'DISPLAY', 'WAYLAND_DISPLAY'];
const around = (env, shell) => ({ ...Object.fromEntries(AROUND.filter((k) => env[k] !== undefined).map((k) => [k, env[k]])), ...(env.LANG || env.LC_ALL ? {} : { LANG: process.platform === 'darwin' ? 'en_US.UTF-8' : 'C.UTF-8' }), SHELL: shell, TERM: 'xterm-256color', COLORTERM: 'truecolor', TERM_PROGRAM: 'Peer' });
const runs = (f) => { try { accessSync(f, constants.X_OK); return true; } catch { return false; } };
const shellOf = () => [userInfo().shell, process.env.SHELL, '/bin/zsh', '/bin/bash', '/bin/sh'].find((s) => s && isAbsolute(s) && runs(s));
const frame = (kind, bytes) => { const head = Buffer.alloc(5); head.write(kind); head.writeUInt32BE(bytes.length, 1); return Buffer.concat([head, bytes]); };
const side = (n, most, otherwise) => (n === undefined ? otherwise : Number.isInteger(n) && n > 0 && n <= most ? n : refuse(400, 'columns and rows are numbers'));
const folderOf = (at) => {
  if (at === undefined || at === null) return homedir();
  if (typeof at !== 'string' || !isAbsolute(at) || at.includes('\0')) refuse(400, '"at" is the path of a folder');
  try { const real = realpathSync(at); if (statSync(real).isDirectory()) return at; } catch { /* said below */ }
  return refuse(409, 'this folder cannot be opened by the user who runs Peer');
};

// Why this machine has no terminal to give, null when it has one.
export const lacksTerminal = ({ find = which, system = process.platform } = {}) => (system === 'win32' ? 'this version opens no terminal on Windows' : find('python3') ? null : 'a terminal needs python3 on that machine');

// `words` → what runs in the terminal; the tests give their own.
export const terminalsWith = ({ clock = Date.now, words = null, python = () => which('python3'), alone = ALONE, on = () => true } = {}) => {
  const all = new Map();
  const end = (t) => { if (t.code === null) t.child.stdin.end(); all.delete(t.id); t.wake(); };
  // One that nobody looks at any more is closed: a page that went away cannot say so.
  const swept = () => { if (!on()) { closeAll(); return; } for (const t of all.values()) if (t.looking === 0 && clock() - t.seen > alone) end(t); };
  const timer = setInterval(swept, 30_000); timer.unref();
  const closeAll = () => { for (const t of [...all.values()]) end(t); };
  // Somebody else's and one that is over are the same answer.
  const of = (id, whose) => { const t = all.get(id); return t && t.whose === whose ? t : refuse(404, 'this terminal is over'); };

  const open = ({ whose, admin = false, at, columns, rows }) => {
    swept(); const lacks = words ? null : lacksTerminal(); if (lacks) refuse(409, lacks);
    if (all.size >= MOST) refuse(429, `${MOST} terminals are open on this machine: end one`);
    const user = userInfo().username; const root = process.getuid?.() === 0; const shell = shellOf(); const cwd = folderOf(at); const [w, h] = [side(columns, 1000, 80), side(rows, 1000, 24)];
    const raised = admin && !root; if (raised && !words && !which('sudo')) refuse(409, 'this machine has no "sudo": sign in there as its administrator');
    // A login shell reads the person's own settings, as a new window of their terminal does.
    const run = words ?? (raised ? ['sudo', '-s'] : [shell, '-l']);
    const child = spawn(python(), ['-I', join(APP, 'tools/shell.py'), String(w), String(h), ...run], { cwd, env: around(process.env, shell), stdio: ['pipe', 'pipe', 'pipe'] });
    const t = { id: randomBytes(16).toString('hex'), whose, child, parts: [], from: 0, to: 0, code: null, seen: clock(), looking: 0, waits: new Set(), admin: raised || root };
    t.wake = () => { for (const w of t.waits) w(); t.waits.clear(); };
    const hear = (b) => { t.parts.push(b); t.to += b.length; while (t.to - t.from > KEPT && t.parts.length > 1) t.from += t.parts.shift().length; t.wake(); };
    child.stdout.on('data', hear); child.stderr.on('data', hear); child.stdin.on('error', () => { /* it is over: its end says so */ });
    child.on('error', (e) => { hear(Buffer.from(`${e.message}\r\n`)); t.code = 127; t.wake(); });
    child.on('close', (code) => { t.code ??= code ?? 1; t.wake(); });
    all.set(t.id, t);
    return { id: t.id, user: t.admin ? 'root' : user, shell: basename(shell), folder: cwd, admin: t.admin };
  };
  const type = (id, whose, { text, columns, rows }) => {
    const t = of(id, whose); t.seen = clock(); if (t.code !== null) refuse(409, 'this terminal has ended');
    if (text !== undefined && (typeof text !== 'string' || text.length > TYPED)) refuse(400, `"text" is what is typed, ${TYPED} characters at most`);
    if (columns !== undefined || rows !== undefined) t.child.stdin.write(frame('S', Buffer.from(`${side(columns, 1000)} ${side(rows, 1000)}`)));
    if (text) t.child.stdin.write(frame('D', Buffer.from(text)));
    return { done: true };
  };
  // What was shown since `after`, a count of bytes; it waits for something new, or for the end.
  const read = async (id, whose, { after = 0, wait = 0, gone = () => false }) => {
    const t = of(id, whose); t.looking += 1; const until = clock() + wait * 1000;
    try {
      while (t.to <= after && t.code === null && all.has(id) && clock() < until && !gone()) await new Promise((done) => { const mine = () => { clearTimeout(late); t.waits.delete(mine); done(); }; const late = setTimeout(mine, Math.min(1000, Math.max(1, until - clock()))); t.waits.add(mine); });
    } finally { t.looking -= 1; t.seen = clock(); }
    const start = Math.max(after, t.from); const bytes = Buffer.concat(t.parts).subarray(start - t.from, start - t.from + 500_000);
    const last = start + bytes.length >= t.to;
    if (last && t.code !== null) all.delete(id);
    return { data: bytes.toString('base64'), count: start + bytes.length, lost: after < t.from, ended: last ? t.code : null };
  };
  return { open, type, read, end: (id, whose) => { end(of(id, whose)); return { done: true }; }, closeAll, size: () => all.size };
};
