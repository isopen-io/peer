// WHAT THIS MACHINE ANSWERS, for the tests: every question Sonde asks on macOS or Windows, with the answer and the time
// it took. "node test/machines/record.mjs > mac.json". Read it before you keep it: it names the machine and its programs.
import { ASKS as MAC } from '../../src/mac/asks.mjs';
import { PROGRAMS as OF_MAC } from '../../src/mac/system.mjs';
import { runner } from '../../src/run.mjs';
import { ASKS as WINDOWS } from '../../src/windows/asks.mjs';
import { PROGRAMS as OF_WINDOWS } from '../../src/windows/system.mjs';

const mac = process.platform === 'darwin'; const run = runner({ programs: mac ? OF_MAC : OF_WINDOWS });
const all = {};
for (const { words } of mac ? MAC : WINDOWS) { const from = performance.now(); const r = await run.later(words); all[words.join(' ')] = { ...r, ms: Math.round(performance.now() - from) }; }
process.stdout.write(`${JSON.stringify(all)}\n`);
