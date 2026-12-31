// A MAC OR A WINDOWS MACHINE THAT ANSWERS FROM A FILE: "$ words" and what they said. What the test changes answers from
// then on, and every change it was asked is in `heard`.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { machineAt } from '../../src/root.mjs';
import { contextOf } from '../../src/settings.mjs';
import * as WINDOWS_ASKS from '../../src/windows/asks.mjs';
import { MACOS, WINDOWS } from '../../src/systems.mjs';

// The scripts of Windows are said by their name in the file.
export const nameOf = (words) => (words[0] === 'powershell' ? Object.entries(WINDOWS_ASKS).find(([, w]) => w === words)?.[0] ?? '?' : words.join(' '));
export const answers = (file) => new Map(readFileSync(new URL(file, import.meta.url), 'utf8').split(/^\$ /m).slice(1).map((x) => [x.slice(0, x.indexOf('\n')).trim(), x.slice(x.indexOf('\n') + 1)]));

const STARTED = Date.parse('2026-12-28T06:00:00Z');
export const play = async (t, file, { change = () => {}, does = {}, room = () => ({ total: 1000, free: 400, used: 600 }) } = {}) => {
  const system = file.startsWith('mac') ? MACOS : WINDOWS; const root = mkdtempSync(join(tmpdir(), 'sonde-asked-')); t.after(() => rmSync(root, { recursive: true, force: true }));
  const said = answers(file); change(said); const heard = []; const asked = []; const clock = { at: Date.parse('2026-12-28T10:00:00Z') }; const guarded = [];
  const run = (words) => {
    const name = nameOf(words); if (said.has(name)) { asked.push(name); return { code: 0, out: said.get(name), why: null }; }
    const what = does[words[0]]; if (!what) return { code: null, out: '', why: `${words[0]} is not installed here` };
    heard.push(name); const why = what(words, said); if (typeof why === 'object' && why !== null) return why; return why ? { code: 1, out: '', why } : { code: 0, out: '', why: null };
  };
  run.later = async (words) => run(words);
  const { m, run: kept } = system.open(machineAt(root), { run }); await kept.warm();
  const ctx = contextOf(m, { system, run: kept, room, now: () => clock.at, up: () => clock.at - STARTED, guard: (g) => { guarded.push(g); } });
  return { root, system, m, ctx, said, heard, asked, clock, guarded };
};
