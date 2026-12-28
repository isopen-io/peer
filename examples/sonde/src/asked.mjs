// WHAT PROGRAMS SAY, kept for a while: a Mac and a Windows machine are read through their own programs, and some of
// them take seconds.
//
// An answer that is old is given at once, and the program is asked again beside: a page never waits for it. What was
// never asked is waited for. When nobody looks, nothing runs.

const keyOf = (words) => words.join('\0');

// `asks` names what is only a question: [{ words, every, tells, sure }], `every` in milliseconds. Anything else is a
// change: it runs now, and what its program says, or `tells` of, is then asked anew. `sure` marks what a change is judged
// on: `forget` drops those answers, so that a plan never leans on what was true a while ago.
const LONG = 60_000; const SOON = 10_000;
export const keeping = (run, asks, { now = Date.now } = {}) => {
  const known = new Map(asks.map((a) => [keyOf(a.words), a])); const said = new Map();
  // The clock may have been set back, and it goes on while the machine sleeps.
  const age = (had) => Math.abs(now() - had.at);
  // A question without an answer is asked again soon, even one whose answer never changes.
  const old = (key, had) => age(had) >= Math.min(known.get(key).every, had.r.code === 0 ? Infinity : SOON);
  const ask = (words, key = keyOf(words)) => {
    const mine = { ...said.get(key) }; said.set(key, mine);
    mine.busy = run.later(words).then((r) => {
      // A change was made meanwhile: this answer may speak of before.
      if (said.get(key) !== mine) return;
      // One question that fails does not take away what is known; the next one tries again.
      said.set(key, { r: r.code === null && mine.r ? mine.r : r, at: now() });
    });
    return mine.busy;
  };
  const changed = (program) => { for (const [key, a] of known) if (a.words[0] === program || a.tells?.includes(program)) said.delete(key); };
  const tell = (words) => {
    const key = keyOf(words); if (!known.has(key)) { try { return run(words); } finally { changed(words[0]); } }
    const had = said.get(key); if (!had?.r) { const r = run(words); said.set(key, { r, at: now() }); return r; }
    if (!had.busy && old(key, had)) ask(words, key);
    return had.r;
  };
  // Everything asked at once, before the first look, or the first one after a long while: the machine answers together
  // what it would answer in a row, and nobody is shown the hour before.
  const warm = () => Promise.all(asks.map(({ words, every }) => {
    const key = keyOf(words); const had = said.get(key); if (had?.r && age(had) <= Math.max(every, LONG)) return null;
    return had?.busy ?? ask(words, key);
  }));
  const forget = () => { for (const [key, a] of known) if (a.sure) said.delete(key); };
  return Object.assign(tell, { warm, forget });
};
