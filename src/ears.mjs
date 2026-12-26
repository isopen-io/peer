// WHAT A LISTENER'S ANSWERS SAY. Pure functions, no input or output.

import { rate } from './rules.mjs';

export const VERDICTS = ['keep', 'redo', 'unusable'];

// The share of different words that best parts the songs whose words were understood from the others. Each group weighs
// the same, however few songs it holds. Of several equal limits, the middle of the widest gap.
export const calibrateWords = (songs) => {
  const known = songs.filter((s) => Number.isFinite(s.wordRate) && typeof s.understood === 'boolean').sort((a, b) => a.wordRate - b.wordRate);
  const yes = known.filter((s) => s.understood).length; const no = known.length - yes;
  if (yes === 0 || no === 0) return { songs: known.length, limit: null };
  const sides = (limit) => ({ kept: known.filter((s) => s.understood && s.wordRate <= limit).length, refused: known.filter((s) => !s.understood && s.wordRate > limit).length });
  const limits = known.slice(1).map((s, i) => ({ gap: s.wordRate - known[i].wordRate, limit: (s.wordRate + known[i].wordRate) / 2 })).filter((l) => l.gap > 0)
    .map((l) => { const { kept, refused } = sides(l.limit); return { ...l, right: kept + refused, score: kept / yes + refused / no }; })
    .sort((a, b) => b.score - a.score || b.gap - a.gap);
  // No limit does better than a coin: the measure does not hear what the person hears.
  if (limits.length === 0 || limits[0].score <= 1) return { songs: known.length, limit: null };
  return { songs: known.length, understood: yes, limit: Math.min(1, Number(limits[0].limit.toFixed(3))), right: limits[0].right };
};

// One line for each setup: every track it was asked for counts, also the one it could not make.
export const earReport = (tracks, answers) => [...new Set(tracks.map((t) => t.setup))].map((setup) => {
  const mine = tracks.filter((t) => t.setup === setup); const count = (v) => mine.filter((t) => answers[t.id]?.verdict === v).length;
  const agrees = (k) => { const known = mine.filter((t) => typeof t[k] === 'boolean'); return known.length === 0 ? null : { yes: known.filter((t) => t[k]).length, of: known.length }; };
  return { setup, label: mine.at(-1).label, tracks: mine.length, failed: mine.filter((t) => t.failed).length, ...Object.fromEntries(VERDICTS.map((v) => [v, count(v)])), ...rate(count('keep'), mine.length), tempo: agrees('tempo'), key: agrees('key') };
});

// Two setups on the same briefs: only the briefs where one is kept and the other is not tell them apart. `chance` is how
// often two equal setups would differ at least this much.
export const compareEars = (tracks, answers, a, b) => {
  const kept = (setup, brief) => { const t = tracks.find((x) => x.setup === setup && x.brief === brief); return t && answers[t.id]?.verdict === 'keep'; };
  const briefs = [...new Set(tracks.map((t) => t.brief))].filter((x) => [a, b].every((s) => tracks.some((t) => t.setup === s && t.brief === x)));
  const onlyA = briefs.filter((x) => kept(a, x) && !kept(b, x)).length; const onlyB = briefs.filter((x) => kept(b, x) && !kept(a, x)).length;
  const n = onlyA + onlyB; let ways = 1; let tail = 0;
  for (let k = 0; k <= Math.min(onlyA, onlyB); k += 1) { tail += ways; ways = (ways * (n - k)) / (k + 1); }
  return { briefs: briefs.length, onlyA, onlyB, chance: Math.min(1, (2 * tail) / 2 ** n) };
};
