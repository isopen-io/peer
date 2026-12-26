#!/usr/bin/env node
// THE TERMINAL of an acceptance test: the same language as a browser, for a program that lives in a terminal.
// Started IN the sandbox: whatever it plays stays locked in there with the task's code.
//
//   node terminal.mjs '{"work","port","start","screen"}'
//
// By default a program talks through pipes: `run` plays a command line, and says how it ended. With "screen": true it
// lives in tmux, for programs that draw the whole screen: `start` is that program.
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { answer, rest } from './screen.mjs';

const MOST = 20_000; const LINES = 200;
const KEYS = {
  enter: ['Enter', '\n'], tab: ['Tab', '\t'], escape: ['Escape', '\u001b'], space: ['Space', ' '], backspace: ['BSpace', '\u007f'],
  up: ['Up', '\u001b[A'], down: ['Down', '\u001b[B'], right: ['Right', '\u001b[C'], left: ['Left', '\u001b[D'],
  home: ['Home', '\u001b[H'], end: ['End', '\u001b[F'], pageup: ['PageUp', '\u001b[5~'], pagedown: ['PageDown', '\u001b[6~'],
};
// "Enter", "ArrowUp", "ctrl-c", "F5": what a person would write. → { tmux, bytes }, or null.
export const keyOf = (name) => {
  const k = name.trim().toLowerCase().replace(/^arrow/, '').replace('+', '-');
  const ctrl = k.match(/^ctrl-([a-z])$/)?.[1];
  if (ctrl) return { tmux: `C-${ctrl}`, bytes: String.fromCharCode(ctrl.charCodeAt(0) - 96) };
  if (/^f([1-9]|1[0-2])$/.test(k)) return { tmux: k.toUpperCase(), bytes: null };
  return Object.hasOwn(KEYS, k) ? { tmux: KEYS[k][0], bytes: KEYS[k][1] } : /^\S$/.test(name.trim()) ? { tmux: name.trim(), bytes: name.trim() } : null;
};
// The beginning says what was asked, the end how it ended: a long middle is left out, and that is said.
export const cut = (text, most = MOST) => (text.length <= most ? text : `${text.slice(0, most / 4)}\n[… ${text.length - most} characters left out …]\n${text.slice(-(most * 3) / 4)}`);
const plain = (text) => text.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(\u0007|\u001b\\)?/g, '').replace(/\r\n/g, '\n');

// Through pipes. One program at a time.
export const pipes = ({ work, start, quiet = 8000, most = 60_000 }) => {
  let now = null;
  const state = () => (now.code === undefined ? `still running: ${now.line}` : `${now.signal ? `ended by ${now.signal}` : `exit code ${now.code}`}: ${now.line}`);
  const end = () => { if (now && now.code === undefined) try { process.kill(-now.child.pid, 'SIGKILL'); } catch { /* already gone */ } };
  const settled = async () => {
    const began = Date.now(); const from = now.heard;
    while (now.code === undefined && Date.now() - began < most && Date.now() - Math.max(began, now.heard) < quiet) await new Promise((r) => setTimeout(r, 50));
    return from;
  };
  const run = async (line) => {
    if (line === '') return 'absent: which command line?';
    if (now && now.code === undefined) return `absent: ${state()}. End it first: key ctrl-c`;
    const child = spawn('/bin/sh', ['-c', line], { cwd: work, detached: true, stdio: ['pipe', 'pipe', 'pipe'] });
    now = { line, child, output: '', heard: Date.now(), code: undefined };
    const mine = now;
    const hear = (b) => { mine.heard = Date.now(); mine.output = `${mine.output}${b}`; if (mine.output.length > 4_000_000) mine.output = mine.output.slice(-2_000_000); };
    child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
    child.stdout.on('data', hear); child.stderr.on('data', hear); child.stdin.on('error', () => {});
    child.on('error', (e) => { hear(e.message); mine.code = 127; });
    // Its own children may hold the output open: its death is enough, once what it wrote has arrived.
    child.on('exit', (code, signal) => { setTimeout(() => { mine.code ??= code ?? 1; mine.signal = signal; }, 200); });
    child.on('close', (code, signal) => { mine.code ??= code ?? 1; mine.signal = signal; });
    await settled();
    return `${state()}\n${cut(plain(mine.output))}`;
  };
  const write = async (bytes) => { if (!now || now.code !== undefined) return 'absent: no program is running'; now.child.stdin.write(bytes); await new Promise((r) => setTimeout(r, 300)); return 'ok'; };
  return {
    begin: () => (start ? run(start) : undefined), end,
    actions: {
      run, tree: async () => (now ? `${state()}\n${cut(plain(now.output).split('\n').slice(-LINES).join('\n'))}` : 'a terminal, nothing was run yet'),
      type: write,
      key: async (name) => {
        const key = keyOf(name);
        if (!key?.bytes) return `absent: unknown key ${name}`;
        if (!now || now.code !== undefined) return 'absent: no program is running';
        // Nothing turns these into signals without a terminal.
        if (key.tmux === 'C-c') { try { process.kill(-now.child.pid, 'SIGINT'); } catch { /* already gone */ } await new Promise((r) => setTimeout(r, 500)); return 'ok'; }
        if (key.tmux === 'C-d') { now.child.stdin.end(); await new Promise((r) => setTimeout(r, 300)); return 'ok'; }
        return write(key.bytes);
      },
      sleep: async (s) => { await rest(s); return 'ok'; },
    },
  };
};

// In tmux: what a person would see, 120 columns by 40 lines.
export const inTmux = ({ work, port, start }) => {
  // Its socket stays in the sandbox's own folder.
  const env = { ...process.env, ...(process.env.TMPDIR ? { TMUX_TMPDIR: process.env.TMPDIR } : {}) };
  const tmux = (...args) => execFileSync('tmux', ['-L', `peer-${port}`, '-f', '/dev/null', ...args], { cwd: work, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 20_000 });
  // tmux itself sometimes forgets how a program ended: a shell around it writes that down before it leaves.
  const ended = join(process.env.TMPDIR ?? tmpdir(), `peer-${port}.code`);
  const kept = (line) => { rmSync(ended, { force: true }); return ['/bin/sh', '-c', 'trap : INT QUIT; /bin/sh -c "$1"; echo $? > "$2"', 'sh', line, ended]; };
  const codeOf = () => { try { return readFileSync(ended, 'utf8').trim(); } catch { return ''; } };
  const pane = () => (tmux('display-message', '-p', '-t', 'peer', '#{pane_dead}').trim() === '1' ? `the program ended with code ${codeOf() || 'unknown'}` : null);
  const put = async (...args) => { const over = pane(); if (over) return `absent: ${over}`; tmux('send-keys', '-t', 'peer', ...args); await new Promise((r) => setTimeout(r, 300)); return 'ok'; };
  const read = () => { const over = pane(); return `${tmux('capture-pane', '-p', '-t', 'peer').trimEnd()}${over ? `\n[${over}]` : ''}`; };
  // A program just started has drawn nothing yet: an empty screen would be taken for its own.
  let since = 0;
  const drawn = async () => { while (Date.now() - since < 5000 && read().trim() === '') await new Promise((r) => setTimeout(r, 100)); return read(); };
  return {
    begin: () => {
      since = Date.now();
      // The setting comes first, and in the same call: a program that ends at once still leaves its last screen.
      // Its own "Pane is dead" would push the first line away; an old tmux has no such setting.
      tmux('set-option', '-g', 'remain-on-exit', 'on', ';', 'set-option', '-gq', 'remain-on-exit-format', '', ';', 'new-session', '-d', '-s', 'peer', '-x', '120', '-y', '40', ...kept(start));
    },
    end: () => { try { tmux('kill-server'); } catch { /* already gone */ } rmSync(ended, { force: true }); },
    actions: {
      run: async (line) => { if (line === '') return 'absent: which command line?'; tmux('respawn-pane', '-k', '-t', 'peer', ...kept(line)); since = Date.now(); await new Promise((r) => setTimeout(r, 1000)); return drawn(); },
      tree: drawn,
      type: (text) => put('-l', '--', text),
      key: (name) => { const key = keyOf(name); return key ? put(key.tmux) : `absent: unknown key ${name}`; },
      sleep: async (s) => { await rest(s); return 'ok'; },
    },
  };
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const options = JSON.parse(process.argv[2]);
  const terminal = options.screen ? inTmux(options) : pipes(options);
  process.on('exit', terminal.end);
  for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => process.exit(0));
  await terminal.begin();
  answer(options.port, terminal.actions, 'TERMINAL READY');
}
