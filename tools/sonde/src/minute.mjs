// THE PROCESS THAT HOLDS A CHANGE: it looks every second, and ends when its own change is answered or put back.
//
// It keeps in memory what it read of that change when it started. If the actions file goes away since, that is a look
// that failed and not an answer: it goes on, and puts back at its time from what it remembers.

import { fateOf } from './journal.mjs';
import { settle } from './settings.mjs';

const later = (ms) => new Promise((done) => setTimeout(done, ms));
// A service may take long to stop before it can be started again: an hour at most.
const LOOKS = 3600;
// How many looks it takes for an action it never saw.
const FIRST = 5;
const ENDS = { answered: 'answered', undone: 'put back', over: 'not put back', failed: 'nothing to hold' };

// → 'answered', 'put back', 'not put back', 'nothing to hold' or 'gave up'. `sign` says that it holds the action.
export const minute = async (ctx, action, { sleep = later, looks = LOOKS, sign } = {}) => {
  let held = null; let signs = sign;
  for (let n = 0; n < looks; n += 1) {
    // One look that fails is not the end of it: nobody else may be there.
    try {
      const { is, entry } = fateOf(ctx.m, action); if (ENDS[is]) return ENDS[is];
      held = entry ?? held; if (!held && n >= FIRST) return 'nothing to hold';
      if (held) { signs?.(); signs = null; const r = settle(ctx, { action, held }); if (r && !r.later) return r.refused && !r.asWas ? 'not put back' : 'put back'; }
    } catch { /* the next look tries again */ }
    await sleep(1000);
  }
  return 'gave up';
};
