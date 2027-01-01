#!/usr/bin/env node
// What the graph changes, calculated: `node docs/engine/graph-gains.mjs` prints the tables of docs/engine/graph.md, and a test holds the
// page to them. No model runs here. Every probability is a hypothesis you may change, not a measure.

import { ceilingOf, issueGraph } from '../../src/graph.mjs';
import { MACHINE_DEFAULTS } from '../../src/config.mjs';

// Judges read the code after it was written. Each looks at one thing, sees every fault in it, and accepts otherwise.
//   wrong: how likely that thing is wrong in the first version
//   missed: how likely a correction leaves what was reported wrong
//   breaks: how likely a correction breaks a thing that was right
// → the calls to the model on average (the first writing, each reading, each correction), the corrections, and how likely the
// task stops on a judge that refused `tries` times. Exact: every way is followed, with its probability.
export const judged = ({ wrong, missed = 0.2, breaks = 0.05, tries = 3, together }) => {
  const n = wrong.length; const total = { calls: 0, corrections: 0, stopped: 0 };
  const each = (chances) => chances.reduce((all, p) => all.flatMap(([bad, q]) => [[[...bad, true], q * p], [[...bad, false], q * (1 - p)]]), [[[], 1]]).filter(([, q]) => q > 0);
  let versions = new Map(each(wrong).map(([bad, q]) => [JSON.stringify([bad, Array(n).fill(0)]), q])); total.calls = 1;
  // Each round is one version of the code. A refusal is counted, so the rounds end.
  while (versions.size > 0) {
    const next = new Map();
    for (const [key, p] of versions) {
      const [bad, refused] = JSON.parse(key); const first = bad.indexOf(true);
      const said = together ? bad : bad.map((_, i) => i === first);
      // A judge that refuses for the last time stops the task there: those after it do not read.
      const last = said.findIndex((s, i) => s && refused[i] + 1 >= tries); const upTo = last >= 0 ? last : together || first < 0 ? n - 1 : first;
      total.calls += p * (upTo + 1);
      if (last >= 0) { total.stopped += p; continue; }
      if (first < 0) continue;
      total.calls += p; total.corrections += p;
      const counts = refused.map((r, i) => r + (said[i] ? 1 : 0));
      // What nobody reported yet stays wrong.
      for (const [after, q] of each(bad.map((b, i) => (said[i] ? missed : b ? 1 : breaks)))) { const k = JSON.stringify([after, counts]); next.set(k, (next.get(k) ?? 0) + p * q); }
    }
    versions = next;
  }
  return total;
};

// The same number of tries, spent in one place or in several. `deadEnd`: how likely a start cannot succeed at all;
// `works`: how likely one try succeeds otherwise. The starts are taken as independent.
export const finishes = ({ deadEnd, works, tries, starts }) => 1 - (deadEnd + (1 - deadEnd) * (1 - works) ** tries) ** starts;

// Every issue takes one turn. → the turns until all are done.
export const turns = (issues, writers, order) => {
  const { nodes } = issueGraph(issues); const done = new Set(); let count = 0;
  while (done.size < nodes.length) { const now = nodes.filter((x) => !done.has(x.number) && x.needs.every((d) => done.has(d))).sort(order).slice(0, writers); if (now.length === 0) return Infinity; now.forEach((x) => done.add(x.number)); count += 1; }
  return count;
};
export const byNumber = (a, b) => a.number - b.number;
export const byChain = (a, b) => b.chain - a.chain || byNumber(a, b);
// Four issues that hold nobody, then four in a row.
export const EXAMPLE = [1, 2, 3, 4, 5, 6, 7, 8].map((number) => ({ number, body: number > 5 ? `Depends on: #${number - 1}` : '' }));

const table = (head, rows) => [head, head.map((_, i) => (i === 0 ? '---' : '---:')), ...rows].map((r) => `| ${r.join(' | ')} |`).join('\n');
const pc = (x) => `${(100 * x).toFixed(1)} %`;
export const tables = () => {
  const share = (a, b) => { const d = 100 * (b / a - 1); return `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d).toFixed(0)} %`; };
  const reads = (x) => x.calls - 1 - x.corrections;
  // Joined, more is read and less is corrected: from which price of a correction, counted in readings, does that pay?
  const from = (row, joined) => { const saved = row.corrections - joined.corrections; const more = reads(joined) - reads(row); return saved < 1e-9 ? 'never' : more <= 0 ? 'anything' : `more than ${(more / saved).toFixed(1)} readings`; };
  const judges = [['neither', [0, 0]], ['10 % each', [0.1, 0.1]], ['30 % each', [0.3, 0.3]], ['50 % each', [0.5, 0.5]], ['80 % each', [0.8, 0.8]], ['80 %, then 10 %', [0.8, 0.1]], ['three judges, 30 % each', [0.3, 0.3, 0.3]]].map(([name, wrong]) => {
    const row = judged({ wrong, together: false }); const joined = judged({ wrong, together: true });
    return [name, row.calls.toFixed(2), joined.calls.toFixed(2), share(row.calls, joined.calls), row.corrections.toFixed(2), joined.corrections.toFixed(2), from(row, joined)];
  });
  const levels = [0, 0.1, 0.3, 0.5].map((deadEnd) => [pc(deadEnd), ...[[8, 1], [4, 2], [2, 4]].map(([tries, starts]) => pc(finishes({ deadEnd, works: 0.4, tries, starts })))]);
  const order = [1, 2, 3].map((w) => [w, turns(EXAMPLE, w, byNumber), turns(EXAMPLE, w, byChain)]);
  const { visits, attempts, starts } = ceilingOf(MACHINE_DEFAULTS.flow);
  return [
    table(['First version wrong for', 'calls in a row', 'calls joined', 'change', 'corrections in a row', 'corrections joined', 'worth it when a correction costs'], judges),
    table(['A start is a dead end', '1 start of 8 tries', '2 starts of 4', '4 starts of 2'], levels),
    table(['Writers', 'turns, oldest first', 'turns, longest row first'], order),
    `At most ${attempts} attempts at the code, in ${visits} visits and ${starts} starts.`,
  ];
};
if (import.meta.main ?? process.argv[1]?.endsWith('graph-gains.mjs')) console.log(tables().join('\n\n'));
