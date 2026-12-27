// THE PROCESS THAT HOLDS A CHANGE: it looks every second, and ends when the change is answered or put back.

import { heldId, settle } from './settings.mjs';

const later = (ms) => new Promise((done) => setTimeout(done, ms));
// A service may take long to stop before it can be started again: an hour at most.
const LOOKS = 3600;

// → 'answered', 'put back', 'not put back' or 'gave up'.
export const minute = async (ctx, action, { sleep = later, looks = LOOKS } = {}) => {
  for (let n = 0; n < looks; n += 1) {
    // One look that fails is not the end of it: nobody else may be there.
    try {
      if (heldId(ctx) !== action) return 'answered';
      const r = settle(ctx); if (r && !r.later) return r.refused ? 'not put back' : 'put back';
    } catch { /* the next look tries again */ }
    await sleep(1000);
  }
  return 'gave up';
};
