// THE LANES: what each slot is doing, who may go on beside whom, and the programs that do it.
//
// Each slot writes one record, its own, and reads the others'. Whether a task may go on is asked before each of its
// steps, in one piece with writing the record: two slots cannot both be told yes. Slot 0 is the main task: it waits where
// it is, and the others let go between two steps to leave it the place.

import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME, HostFailure, machine, Stop, stop } from './config.mjs';
import { textAgent } from './ask.mjs';
import { mayClaim } from './fleet.mjs';
import { noted } from './hindrance.mjs';
import { agentNamed, baseRef, cloneGit, doingIn, git, inTree, lives, localEntry, modelChanging, now, P, policy, project, readTask, replaceWorkTree, say, sleep, taskFolder, tryGit, underContract, wanted, writeTask } from './host.mjs';
import { runTask, setAside } from './pipeline.mjs';
import { closesPorts, OS } from './platform.mjs';
import { flowFor } from './proven.mjs';
import { kindOf, nameOf, partOf, stripJournalSection } from './rules.mjs';
import { seer } from './sight.mjs';
import { termsOf } from './team/taken.mjs';
import { announced, crowded, exclusively, mayStart, nameIn, SLOT, take, taken, WRITERS } from './slots.mjs';

// The task goes on later, from where it is: nothing failed.
export class Waits extends HostFailure {}

// --- the records ------------------------------------------------------------------------------------
const recordOf = (slot) => join(HOME, nameIn('slot.json', slot));
const readRecord = (slot) => { try { const r = JSON.parse(readFileSync(recordOf(slot), 'utf8')); return lives(r.pid) ? { ...r, slot } : null; } catch { return null; } };
const writeRecord = (record) => { const f = recordOf(SLOT); writeFileSync(`${f}.new`, JSON.stringify({ ...record, pid: process.pid })); renameSync(`${f}.new`, f); };
export const letGo = () => { try { if (JSON.parse(readFileSync(recordOf(SLOT), 'utf8')).pid === process.pid) rmSync(recordOf(SLOT), { force: true }); } catch { /* there is none */ } };
// Choosing what to do next takes nothing yet.
export const choosing = () => writeRecord({ project: P.name, models: [], since: Date.now() });
export const records = () => WRITERS.map(readRecord).filter(Boolean);
// A slot that works without a record: a command typed by hand, or a task begun when it was the only one.
const others = () => WRITERS.filter((s) => s !== SLOT).flatMap((slot) => readRecord(slot) ?? (doingIn(slot) ? { slot, unknown: true } : []));
export const heldElsewhere = (number) => others().find((o) => o.project === P.name && String(o.number) === String(number));

// --- what a task takes ------------------------------------------------------------------------------
const READS = ['plan', 'spec'];
const list = (...args) => cloneGit(...args).split('\0').filter(Boolean);
// Read from the clone, the plan and the pushed or local commits: the task may not be in any tree now.
export const footprint = (number, part) => {
  const task = readTask(number); const { part: before, contract } = P; P.part = part; underContract(termsOf(number));
  try {
    const flow = flowFor(task); const p = project(); const step = flow.find((s) => s.step === task.stage);
    const models = [...new Set(flow.filter((s) => kindOf(s) !== 'assets').map((s) => localEntry(agentNamed(s.agent, s.model))).filter(Boolean))];
    // One that sees looks for those that do not: that is another model to bring in.
    const eyes = flow.some((s) => s.agent && !agentNamed(s.agent, s.model).vision) ? seer() : null; const also = eyes && localEntry(textAgent(policy(), eyes)); if (also && !models.includes(also)) models.push(also);
    const base = { project: P.name, number, stage: task.stage, models, screen: Object.keys(p.acceptance?.targets ?? {}).length > 0 };
    if (task.stage === 'ready' || (step && READS.includes(kindOf(step)))) return base;
    const read = (name) => { const f = join(taskFolder(number), name); return existsSync(f) ? readFileSync(f, 'utf8') : ''; };
    const mine = task.branch && list('for-each-ref', `refs/heads/${task.branch}`).length > 0;
    const changed = mine ? list('diff', '--name-only', '-z', '--no-renames', `${baseRef()}...refs/heads/${task.branch}`, '--') : [];
    return { ...base, writes: taken(announced(`${stripJournalSection(read('plan.md'))}\n${read('assets.json')}\n${task.wants ? read('asked.json') : ''}`, list('ls-tree', '-r', '-z', '--name-only', baseRef()), changed), p) };
  } finally { P.part = before; underContract(contract); }
};

// --- may it go on? ----------------------------------------------------------------------------------
// One sandbox of macOS shuts single ports; the network of the others is shared as a whole.
const closes = OS === 'macos';
const pressure = () => ['thermal', 'battery', 'disk'].map((c) => noted()[c]).find(Boolean);
// → true, or why not. Yes, and the record that says so, are one gesture.
const enter = (mine) => {
  if (SLOT > 0) {
    // A generator takes the place of the model, and only slot 0 may ask for that.
    if (mine.stage === 'assets') return 'waits for the main slot, which makes the media';
    if (modelChanging()) return 'waits for the memory: the model is about to change';
    const p = pressure(); if (p) return `waits for this machine: ${p.text}`;
    const [model] = mine.models; if (model !== undefined && wanted() !== model) return `waits for its model: "${model}" is not in memory`;
  }
  return exclusively('slots', () => {
    const all = others();
    if (all.some((o) => o.project === mine.project && String(o.number) === String(mine.number))) return 'is under way in another slot';
    // Slot 0 does not stand aside for one that waits for it.
    const may = mayStart(mine, all, { closes });
    if (may === true || SLOT === 0) writeRecord({ ...mine, since: Date.now(), ...(may === true ? {} : { waiting: may }) });
    return may;
  });
};
const partHere = (number) => { const f = join(taskFolder(number), 'issue.json'); try { return partOf(JSON.parse(readFileSync(f, 'utf8')), policy().parts); } catch { return undefined; } };
// Slot 0 takes a task out of the tree of a slot that was cut, never of one that is at work, even for another project.
const treeHeld = (at) => {
  const slot = SLOT === 0 && at ? WRITERS.slice(1).find((s) => join(P.root, nameIn('work', s)) === at) : undefined;
  let pid = 0; try { pid = slot === undefined ? 0 : Number(readFileSync(join(HOME, nameIn('busy.pid', slot)), 'utf8')); } catch { /* it is free */ }
  return pid && lives(pid) ? `waits for slot ${slot}, which holds its tree` : null;
};
// Before anything is prepared for it: → true, or why this task cannot be taken by this slot now.
export const reserve = (number, issue) => {
  const state = JSON.stringify(readTask(number));
  const mine = footprint(number, issue ? issue.part ?? partOf(issue, policy().parts) : partHere(number));
  const at = treeOf(readTask(number).branch);
  // Its work is in the tree of slot 0, which takes it up again itself.
  if (SLOT > 0 && at && at !== P.work) return 'is in the tree of another slot';
  const held = treeHeld(at); if (held) return held;
  const may = enter(mine);
  if (may !== true && (SLOT > 0 || heldElsewhere(number))) return may;
  // Another slot may have carried it further since its state was read.
  if (JSON.stringify(readTask(number)) !== state) { letGo(); return 'has just moved on in another slot'; }
  return true;
};
const gate = async (number, mine = () => footprint(number, P.part)) => {
  for (let said = ''; ;) {
    const why = enter(mine());
    if (why === true) return;
    if (SLOT > 0) throw new Waits(`${nameOf(number)} ${why}`);
    if (why !== said) { say(`${nameOf(number)} ${why}`); now({ project: P.name, number, stage: readTask(number).stage, doing: why }); said = why; }
    await sleep(5000);
  }
};
// Work that only reads has no files to take: what it needs is its model, and nobody testing an application beside it.
export const readsHere = async (number, { agent, model }) => { if (crowded()) await gate(number, () => ({ project: P.name, number, stage: 'specialist', models: [localEntry(agentNamed(agent, model))].filter(Boolean), screen: Object.keys(project().acceptance?.targets ?? {}).length > 0 })); };

// --- the trees --------------------------------------------------------------------------------------
const treeOf = (branch) => (branch ? cloneGit('for-each-ref', '--format=%(worktreepath)', `refs/heads/${branch}`) : '');
const detach = () => git('checkout', '-q', '-f', '--detach');
// Git gives a branch to one tree at a time: a slot that lets a task go leaves its branch free, and its unfinished work
// in the task's folder.
export const leave = (number) => {
  try { if (treeOf(readTask(number).branch) === P.work) { if (tryGit('rev-parse', '-q', '--verify', 'MERGE_HEAD').code === 0) git('merge', '--abort'); setAside(number); detach(); } } catch (e) {
    say(`the tree cannot be cleaned (${e.message.slice(0, 200)}): it is set aside, a new one takes its place`); replaceWorkTree();
  }
};
// A slot that was cut keeps its branch. Slot 0 takes it back, with what was not committed.
const takeBack = async (number) => {
  const at = SLOT === 0 && WRITERS.slice(1).some((s) => existsSync(join(P.root, nameIn('work', s)))) ? treeOf(readTask(number).branch) : '';
  const slot = WRITERS.slice(1).find((s) => join(P.root, nameIn('work', s)) === at);
  if (slot === undefined) return;
  const lock = join(HOME, nameIn('busy.pid', slot));
  if (!take(lock, (pid) => !lives(pid))) throw new Waits(`${nameOf(number)} waits for slot ${slot}, which holds its tree`);
  try { await inTree(nameIn('work', slot), () => leave(number)); } finally { rmSync(lock, { force: true }); }
};

// One task in this slot, whoever asks for it. Alone, it is `runTask` and nothing else.
export const runHere = async (number, approved, { between, assets, script } = {}) => {
  if (!mayClaim(machine())) stop('this machine takes no task: fleet.machines in peer.yaml gives it another role');
  if (!crowded()) { await takeBack(number); return runTask(number, approved, { between, assets, script }); }
  try {
    const may = reserve(number); if (may !== true) throw new Waits(`${nameOf(number)} ${may}`);
    await takeBack(number);
    const { waits, ...task } = readTask(number); if (waits) writeTask(number, task);
    return await runTask(number, approved, { assets, script, between: async () => { await gate(number); await between?.(); } });
  } finally { letGo(); }
};
export const keepWaiting = (number, why) => { const task = readTask(number); if (task.branch) writeTask(number, { ...task, waits: why }); };

// --- the programs of the other slots ----------------------------------------------------------------
const PAUSE = { 0: 0, 10: 5 * 60_000 }; const RETRY = 60_000;
// `start(name, slot)` → { done, end }. `most`: how many tasks at once, now. Called again and again, it fills what is empty.
export const lanes = ({ start, most, names, held = () => false, busy = (slot) => Boolean(doingIn(slot)), at = Date.now }) => {
  const under = new Map(); const until = new Map(); let turn = 0; let closed = false;
  return {
    look: () => {
      const all = most();
      for (let slot = 1; slot < all && !closed; slot += 1) {
        if (under.has(slot) || (until.get(slot) ?? 0) > at() || busy(slot) || held()) continue;
        const projects = names(); if (projects.length === 0) return;
        const lane = start(projects[turn % projects.length], slot); turn += 1;
        under.set(slot, lane);
        lane.done.then((code) => { under.delete(slot); until.set(slot, at() + (PAUSE[code] ?? RETRY)); });
      }
    },
    // A new version of Peer: they stop where they are, and take up their task again with it.
    end: async () => { closed = true; const all = [...under.values()]; all.forEach((l) => l.end()); await Promise.all(all.map((l) => l.done)); },
    size: () => under.size,
  };
};
// The machine's profile caps what you ask for. A Peer that cannot tell the profile does one task at a time.
export const writersNow = async (settings, load = () => import('./tiers.mjs')) => {
  const { writers } = settings.limits;
  if (writers <= 1 || !closesPorts()) return 1;
  try { const { memoryHere, tierOf, writersFor } = await load(); return Math.min(writers, writersFor(tierOf(memoryHere(), settings.tier), writers)); } catch (e) { if (e instanceof Stop) throw e; return 1; }
};
