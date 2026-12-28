// WHAT PROGRAMS SAY, kept for a while: a Mac and a Windows machine are read through their own programs, and some of
// them take seconds.
//
// An answer that is old is given at once, and the program is asked again beside: a page never waits for it. What was
// never asked is waited for. When nobody looks, nothing runs.

const keyOf = (words) => words.join('\0');

// `asks` names what is only a question: [{ words, every, tells }], `every` in milliseconds. Anything else is a change: it
// runs now, and what its program says, or `tells` of, is then asked anew.
export const keeping = (run, asks, { now = () => performance.now() } = {}) => {
  const known = new Map(asks.map((a) => [keyOf(a.words), a])); const said = new Map();
  const ask = async (words, key = keyOf(words)) => {
    const mine = { ...said.get(key), busy: true }; said.set(key, mine); const r = await run.later(words);
    // A change was made meanwhile: this answer may speak of before.
    if (said.get(key) !== mine) return;
    // One question that fails does not take away what is known; the next one tries again.
    said.set(key, { r: r.code === null && mine.r ? mine.r : r, at: now() });
  };
  const changed = (program) => { for (const [key, a] of known) if (a.words[0] === program || a.tells?.includes(program)) said.delete(key); };
  const tell = (words) => {
    const key = keyOf(words); if (!known.has(key)) { try { return run(words); } finally { changed(words[0]); } }
    const had = said.get(key); if (!had?.r) { const r = run(words); said.set(key, { r, at: now() }); return r; }
    if (!had.busy && now() - had.at >= known.get(key).every) ask(words, key);
    return had.r;
  };
  // Everything asked at once, before the first look: the machine answers together what it would answer in a row.
  const warm = () => Promise.all(asks.filter((a) => !said.has(keyOf(a.words))).map((a) => ask(a.words)));
  return Object.assign(tell, { warm });
};
