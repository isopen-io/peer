// THE MEMORY of a project: facts that one work leaves to the next, in one file, one fact a line. A person reads and forgets them.
//
//   memory.jsonl   {"n":12,"fact":"…","from":"src/prices.mjs","at":"2027-01-02T…","used":"…"}, and "outside":true when it came from the
//                  web or from another agent. {"n":11,"gone":"<hash>"}: a person had it forgotten. Its words are no longer there, its
//                  number is not given again, and the same fact does not come back
//
//   remember(file, { fact, from, outside })  → { n } or { refused }, in words that a model can act on
//   recall(file, words, { most })            → [{ n, fact, from, outside, at }], the nearest first; those are used, so they stay longer
//   factsOf(file)                            → all of them, in the order of their numbers
//   forget(file, n)                          → the fact that was there, or null
//   memoryOf(file)                           → { remember, recall }: what `decide` of src/mind/mind.mjs takes
//
// The rest is pure: `withFact`, `near`, `without`, over the lines already read. A file that two programs write at the same moment
// keeps one of the two: a fact may be lost, never the file.

import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { simple } from '../orders.mjs';
import { twins } from '../pieces.mjs';
import { secretIn } from '../trust.mjs';

export const MEMORY = { fact: [10, 300], from: 200, facts: 200, recalled: 8 };

// --- without input or output ------------------------------------------------------------------------
const words = (v) => String(v ?? '').toWellFormed().replace(/[\p{C}\s]+/gu, ' ').trim();
const hashOf = (fact) => createHash('sha256').update(simple(words(fact)).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()).digest('hex').slice(0, 16);
const isFact = (f) => Number.isInteger(f?.n) && f.n > 0 && (typeof f.fact === 'string' || typeof f.gone === 'string');
// A line that cannot be read holds no fact, and does not take the others with it.
export const readFacts = (text) => String(text ?? '').split('\n').flatMap((l) => { if (l.trim() === '') return []; try { const f = JSON.parse(l); return isFact(f) ? [f] : []; } catch { return []; } }).sort((a, b) => a.n - b.n);
const held = (lines) => lines.filter((f) => f.fact !== undefined);
const usedAt = (f) => [f.used ? 1 : 0, f.used ?? f.at ?? ''];
// Those that nobody ever asked for leave first, then those asked for the longest ago.
const oldest = (facts) => [...facts].sort((a, b) => { const [x, s] = usedAt(a); const [y, t] = usedAt(b); return x - y || (s < t ? -1 : s > t ? 1 : 0) || a.n - b.n; })[0];
export const withFact = (lines, { fact, from, outside = false, at }) => {
  const said = words(fact); const source = words(from).slice(0, MEMORY.from); const [least, most] = MEMORY.fact;
  if (said.length < least || said.length > most) return { refused: `a fact has ${least} to ${most} characters, and this one has ${said.length}` };
  if (source === '') return { refused: 'say where it comes from: a file, a command, a page, a step' };
  const secret = secretIn(said) ?? secretIn(source); if (secret) return { refused: `it holds what looks like ${secret}: nothing like that is kept` };
  if (lines.some((f) => f.gone === hashOf(said))) return { refused: 'a person had this very fact forgotten: it does not come back' };
  const twin = held(lines).find((f) => hashOf(f.fact) === hashOf(said) || twins(f.fact, said)); if (twin) return { refused: `it is remembered already, as ${twin.n}: "${twin.fact}"` };
  const n = Math.max(0, ...lines.map((f) => f.n)) + 1; let kept = [...lines, { n, fact: said, from: source, at, ...(outside && { outside: true }) }];
  while (held(kept).length > MEMORY.facts) { const gone = oldest(held(kept).filter((f) => f.n !== n)); kept = kept.filter((f) => f !== gone); }
  const gone = kept.filter((f) => f.gone !== undefined).slice(-MEMORY.facts); return { lines: kept.filter((f) => f.fact !== undefined || gone.includes(f)), n };
};
const SMALL = new Set('the and for with from into what when where which each every that this are was were has have not its their them how why who does les des une pour avec dans sur par est sont que qui quoi comment cette ces'.split(' '));
const wordsIn = (text) => new Set(simple(words(text)).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !SMALL.has(w)));
// One word holds the other when they begin alike: "price" finds "prices", and "export" finds "exporter".
const alike = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));
export const near = (lines, about, { most = MEMORY.recalled } = {}) => {
  const asked = [...wordsIn(about)]; if (asked.length === 0) return [];
  return held(lines).map((f) => { const own = [...wordsIn(`${f.fact} ${f.from}`)]; return [asked.filter((w) => own.some((o) => alike(o, w))).length, f]; }).filter(([n]) => n > 0).sort(([a, f], [b, g]) => b - a || g.n - f.n).slice(0, most).map(([, f]) => f);
};
export const without = (lines, n) => { const found = held(lines).find((f) => f.n === Number(n)); return { found: found ?? null, lines: found ? lines.map((f) => (f === found ? { n: f.n, gone: hashOf(f.fact) } : f)) : lines }; };

// --- the file ---------------------------------------------------------------------------------------
const linesIn = (file) => (existsSync(file) ? readFacts(readFileSync(file, 'utf8')) : []);
const write = (file, lines) => { mkdirSync(dirname(file), { recursive: true }); const next = `${file}.${randomUUID()}`; writeFileSync(next, lines.map((f) => `${JSON.stringify(f)}\n`).join(''), { mode: 0o600 }); renameSync(next, file); };
export const factsOf = (file) => held(linesIn(file));
export const remember = (file, { fact, from, outside }, { now = Date.now } = {}) => { const r = withFact(linesIn(file), { fact, from, outside, at: new Date(now()).toISOString() }); if (r.refused) return r; write(file, r.lines); return { n: r.n }; };
export const recall = (file, about, { most, now = Date.now } = {}) => {
  const lines = linesIn(file); const found = near(lines, about, { most }); if (found.length === 0) return []; const at = new Date(now()).toISOString();
  write(file, lines.map((f) => (found.includes(f) ? { ...f, used: at } : f))); return found.map(({ used, ...f }) => ({ outside: false, ...f }));
};
export const forget = (file, n) => { const { found, lines } = without(linesIn(file), n); if (found) write(file, lines); return found; };
export const memoryOf = (file, more) => ({ remember: (fact) => remember(file, fact, more), recall: (about) => recall(file, about, more) });
