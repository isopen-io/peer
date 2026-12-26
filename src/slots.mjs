// THE SLOTS: several tasks at the same minute on one machine, each with its own sandboxes, trees, ports and lock.
//
// Slot 0 is the machine as it always was: its names and ports carry no number. A process learns its slot when it starts
// (PEER_SLOT) and never changes it. What the slots share is written under a short lock, and the rules here say which
// tasks may run together. One writer is the default: more needs `limits.writers`.

import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME, HostFailure, machine } from './config.mjs';
import { filesNamed } from './impact.mjs';
import { matches, nameOf, zonesOf } from './rules.mjs';

export const WRITERS = [0, 1, 2, 3];
// The checks another machine asks for are played apart from every task.
export const HANDS = 4;
const readSlot = (text) => (text === undefined ? 0 : /^[0-4]$/.test(text) ? Number(text) : (() => { throw new Error(`PEER_SLOT: "${text}" is not a slot`); })());
export const SLOT = readSlot(process.env.PEER_SLOT);
// busy.pid → busy-1.pid, box/agent → box/agent-1.
export const nameIn = (name, slot = SLOT) => (slot === 0 ? name : name.replace(/(\.\w+)?$/, (end) => `-${slot}${end}`));
// A hundred apart: the drivers of one slot take less than that, whatever their number.
export const portsIn = (ports, slot = SLOT) => Object.fromEntries(Object.entries(ports).map(([k, p]) => [k, p + 100 * slot]));

// More than one task may be under way here. Settings that cannot be read say nothing: then it is prudent to believe so.
export const crowded = () => {
  if (SLOT > 0 || [...WRITERS.slice(1), HANDS].some((s) => existsSync(join(HOME, nameIn('busy.pid', s))))) return true;
  try { return machine().limits.writers > 1; } catch { return true; }
};

// --- what several processes write -------------------------------------------------------------------
const running = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const nap = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const create = (file) => { try { writeFileSync(file, String(process.pid), { flag: 'wx' }); return true; } catch (e) { if (e.code === 'EEXIST') return false; throw e; } };
const ageOf = (file) => { try { return Date.now() - statSync(file).mtimeMs; } catch { return 0; } };
const ownerOf = (file) => { try { return Number(readFileSync(file, 'utf8')); } catch { return 0; } };
// Created or refused in one gesture. A dead owner's file is removed by one process at a time, which looks again first:
// otherwise the second would remove the file that the first has just made.
export const take = (file, dead) => {
  if (create(file)) return true;
  // Just created, and not filled yet.
  const gone = () => { const pid = ownerOf(file); return pid ? pid === process.pid || dead(pid, ageOf(file)) : ageOf(file) > 10_000; };
  if (!existsSync(file) || !gone()) return false;
  const guard = `${file}.dead`;
  if (!create(guard)) { if (ageOf(guard) > 10_000) rmSync(guard, { force: true }); return false; }
  try { if (existsSync(file) && gone()) rmSync(file, { force: true }); } finally { rmSync(guard, { force: true }); }
  return create(file);
};
// Nothing done under this lock lasts longer than a fetch, which is cut after ten minutes.
const LONGEST = 12 * 60_000;
const holding = new Set();
// Reading, changing and writing in one piece, whoever else does the same. `work` does not wait for anything.
export const exclusively = (name, work, { always = false } = {}) => {
  if (holding.has(name) || (!always && !crowded())) return work();
  const file = join(HOME, `${name}.lock`);
  for (const start = Date.now(); !take(file, (pid, age) => !running(pid) || age > LONGEST);) {
    if (Date.now() - start > LONGEST + 60_000) throw new HostFailure(`${file} stays taken: look at which program holds it`);
    nap(10 + Math.random() * 40);
  }
  holding.add(name);
  try { return work(); } finally { holding.delete(name); if (ownerOf(file) === process.pid) rmSync(file, { force: true }); }
};

// --- which tasks may run together -------------------------------------------------------------------
// The files a plan announces, those that do not exist yet included, and those the task has already changed.
export const announced = (text, tracked, changed = []) => {
  const fresh = (text.slice(0, 200_000).match(/[\w@.+-]+(?:\/[\w@.+-]+)+/g) ?? []).map((w) => w.replace(/^\.\//, '').replace(/\.$/, ''))
    .filter((w) => /\.[A-Za-z]\w{0,9}$/.test(w) && !w.split('/').includes('..'));
  return [...new Set([...filesNamed(text, tracked), ...fresh, ...changed])];
};
// What these files take: whole zones, and by name the files that no zone holds. Nothing announced: the whole project.
export const taken = (paths, { zones = {}, checks = [], acceptance = {} }) => {
  const names = zonesOf(paths, zones); const all = paths.length === 0;
  const own = all ? Object.keys(zones) : names;
  const played = [...own.flatMap((z) => zones[z].checks ?? []), ...checks.filter((c) => all || !c.files || paths.some((p) => matches(p, c.files)))];
  const shown = Object.values(acceptance.targets ?? {}).filter((t) => all || paths.some((p) => matches(p, t.when)));
  return {
    all, zones: names, files: paths.filter((p) => !Object.values(zones).some((z) => matches(p, z.paths))),
    // One simulator, one emulator, one set of native build products.
    device: played.some((c) => c.host) || shown.some((t) => ['simulator', 'android'].includes(t.driver)),
  };
};
const both = (a = [], b = []) => a.find((x) => b.includes(x));
// What keeps two tasks from running at the same minute, or null. `writes` is absent while a task only reads and plans.
// `closes`: this system's sandbox can shut one port and leave the others.
export const clash = (mine, other, { closes = false } = {}) => {
  if (other.unknown) return 'what runs there does not say what it touches';
  if (new Set([...mine.models, ...other.models]).size > 1) return 'they need two different models, and this machine holds one at a time';
  if (!closes && (mine.screen || other.screen)) return 'here, nothing would keep one away from the application the other is testing';
  const [a, b] = [mine.writes, other.writes];
  if (!a || !b) return null;
  if (a.device && b.device) return 'both use the simulator, the emulator or native builds';
  if (mine.project !== other.project) return null;
  if (a.all || b.all) return `the plan of ${nameOf(a.all ? mine.number : other.number)} names no file`;
  const same = both(a.zones, b.zones) ?? both(a.files, b.files);
  return same === undefined ? null : `both touch ${same}`;
};
export const mayStart = (mine, others, options) => {
  for (const o of others) { const why = clash(mine, o, options); if (why) return `waits for ${o.number === undefined ? 'another command' : nameOf(o.number)}: ${why}`; }
  return true;
};
