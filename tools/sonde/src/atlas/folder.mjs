// A FOLDER AND A FILE, as every system tells them: how much a folder holds, counted a little at each look, and what is
// known of a file without opening it.

import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { known } from './object.mjs';

export const quietly = (read, otherwise = null) => { try { return read(); } catch { return otherwise; } };

export const KIND = (s) => (s.isDirectory() ? 'folder' : s.isSymbolicLink() ? 'link' : s.isFile() ? 'file' : 'device-file'); export const WORD = { folder: 'Folder', link: 'Link', file: 'File', 'device-file': 'Not a file: a way to a device or a program' };
const bits = (mode) => 'rwxrwxrwx'.replace(/./g, (c, i) => ((mode >> (8 - i)) & 1 ? c : '-'));
export const factsOf = (s) => [known('modified', 'Changed', s.mtime.toISOString(), 'date'), known('made', 'Made', s.birthtimeMs > 0 ? s.birthtime.toISOString() : null, 'date'), known('mode', 'Rights', bits(s.mode)), known('owner', 'Owner', s.uid === 0 ? 'root' : s.uid === process.getuid?.() ? 'you' : `user ${s.uid}`)];

// --- how much a folder holds ---
// `on(path)`: where a path of the machine really is, when a copy of it is read. `joined`: how this system writes a path.
const SLICE = 12; const pause = () => new Promise((done) => { setImmediate(done); });
export const counter = ({ guarded, on = (path) => path, joined = join, now = () => performance.now(), most = 400 } = {}) => {
  const jobs = new Map();
  const start = (path) => ({ stack: [path], bytes: 0, files: 0, closed: 0, seen: new Set() });
  const step = (job) => {
    const folder = job.stack.pop(); const list = quietly(() => readdirSync(on(folder), { withFileTypes: true })); if (!list) { job.closed += 1; return; }
    for (const e of list) {
      const path = joined(folder, e.name); if (e.isDirectory()) { if (guarded(path)) job.closed += 1; else job.stack.push(path); }
      // A file with several names takes its room once.
      const s = quietly(() => lstatSync(on(path))); if (!s) continue; if (s.nlink > 1 && !s.isDirectory()) { if (job.seen.has(s.ino)) continue; job.seen.add(s.ino); } job.bytes += s.blocks * 512; if (!e.isDirectory()) job.files += 1;
    }
    if (job.stack.length === 0) job.seen.clear();
  };
  return {
    of: (path) => { const j = jobs.get(path); return j ? { bytes: j.bytes, files: j.files, closed: j.closed, done: j.stack.length === 0 } : null; },
    // Each folder gets its turn, so that all of them take shape together. The server goes on answering in between.
    work: async (paths, time) => {
      for (const p of paths) { const had = jobs.get(p); jobs.delete(p); jobs.set(p, had ?? start(p)); } for (const k of jobs.keys()) { if (jobs.size <= most) break; jobs.delete(k); }
      const until = now() + time; let left = paths.map((p) => jobs.get(p)).filter((j) => j.stack.length > 0);
      while (left.length > 0 && now() < until) { const stop = now() + SLICE; for (let i = 0; now() < stop && left.length > 0; i += 1) { const j = left[i % left.length]; step(j); if (j.stack.length === 0) left = left.filter((x) => x !== j); } await pause(); }
      return left.length === 0;
    },
    forget: (path) => { for (const k of jobs.keys()) if (k === path || k.startsWith(`${path}/`)) jobs.delete(k); },
  };
};
