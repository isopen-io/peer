// THE WAYS ALREADY TRIED for one piece of work. A fresh session knows nothing of those before it: without this list, it
// comes back to the idea that has just failed. Pure functions, no input or output.
//
// How many ways a task has is counted elsewhere: `restarts` in the flow, or the effort "sama" (src/shape.mjs).

const LAST = 4000; const EACH = 1200;
const cut = (text, most) => { const t = String(text ?? '').trim(); return t.length > most ? `${t.slice(0, most)}…` : t; };
const FIRST = {
  code: 'A first version of this code was abandoned. Do not write it again: take another way. What it could not solve:',
  plan: 'A first plan was followed to its end and abandoned. Do not write it again: look for what it misunderstood. What its code could not solve:',
};
// `what`: code or plan; `did`: what it was, when that is told; `why`: what it could not solve. A plan that is abandoned takes
// the versions of its code with it.
export const withWay = (ways = [], { what, did = '', why }) => [...(what === 'plan' ? ways.filter((w) => w.what === 'plan') : ways), { what, ...(did ? { did: cut(did, 2 * EACH) } : {}), why: cut(why, LAST) }];
const itself = ({ did }, most) => (did ? `What it was:\n${cut(did, most)}` : '');
// What the next session is told: the last way in full, then the others.
export const lessonOf = (ways = []) => {
  const last = ways.at(-1); if (!last) return ''; const others = ways.slice(0, -1);
  return [
    `${FIRST[last.what]}\n${last.why}`, itself(last, 2 * EACH),
    others.length > 0 && `Abandoned before it too. Yours is none of these, nor one of them with a few lines moved:\n${others.map((w, i) => `${i + 1}. ${w.what === 'plan' ? 'a plan' : 'a version of the code'}. ${[itself(w, EACH), `What it could not solve:\n${cut(w.why, EACH)}`].filter(Boolean).join('\n')}`).join('\n')}`,
    ways.length > 1 && 'Before you write anything, say in one sentence what all of them had in common, and what yours does otherwise.',
  ].filter(Boolean).join('\n\n');
};
// A test that fails twice does not take the same time, nor work in the same folder: that is still the same failure.
const bare = (text) => String(text ?? '').replace(/\/[\w./-]+/g, '/').replace(/\b[0-9a-f]{7,40}\b/gi, '').replace(/\d+(\.\d+)?/g, '').replace(/\s+/g, ' ').trim();
export const sameFailure = (a, b) => bare(a) !== '' && bare(a) === bare(b);
// What is kept of a failure to know it again months later, when its text is long gone.
export const markOf = (text) => bare(text).slice(0, 600);
