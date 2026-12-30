// When what is written goes to Peer: after a pause, one request at a time, and never over what somebody else wrote. No screen
// and no request of its own here, so each rule is tested without a browser.
//
// `send(revision, apart)` → the revision that was made (`apart`: the one before stays, whoever wrote it); it throws { code } as Peer answers: 412 when somebody else saved first.
// `state`: 'saved', 'waits' (to be sent), 'saving', 'away' (no answer, tried again), 'conflict', 'refused' (`why` says it).
export const saver = ({ revision, send, told = () => {}, auto = true, pause = 2000, later = 5000, timers = globalThis }) => {
  let timer = null; let count = 0; let kept = 0; let running = null; let apart = false; const s = { state: 'saved', revision, why: '' };
  const to = (state, why = '') => { s.state = state; s.why = why; told(); };
  const wait = (ms) => { timers.clearTimeout(timer); timer = timers.setTimeout(() => { s.flush(); }, ms); };
  const once = async () => {
    const mine = count; to('saving');
    try { const made = await send(s.revision, apart); if (made === null) { to('waits'); return; } s.revision = made; kept = mine; apart = false; if (count === kept) to('saved'); else { to('waits'); if (auto) wait(pause); } } catch (e) {
      if (e?.code === 412) to('conflict'); else if (typeof e?.code !== 'number' || e.code >= 500 || e.code === 429) { to('away', e?.message ?? ''); wait(later); } else to('refused', e.message);
    }
  };
  Object.assign(s, {
    // Something was written. In a conflict it waits for a person to choose.
    touched: () => { count += 1; if (s.state === 'conflict') return; if (s.state !== 'saving') to('waits', s.why); if (auto && s.state !== 'saving') wait(pause); },
    dirty: () => count !== kept,
    // Now, without waiting for the pause. → once nothing is on its way.
    flush: async () => { timers.clearTimeout(timer); if (running) { await running; if (s.dirty() && s.state === 'waits') return s.flush(); return s.state; } if (!s.dirty() || s.state === 'conflict') return s.state; running = once(); try { await running; } finally { running = null; } return s.state; },
    // What is on the screen is now this revision: read again, or chosen after a conflict.
    now: (n) => { timers.clearTimeout(timer); s.revision = n; apart = false; kept = count; to('saved'); },
    // Mine goes on top of what the other one wrote, which stays among the versions.
    over: (n) => { s.revision = n; apart = true; to('waits'); return s.flush(); },
    stop: () => timers.clearTimeout(timer),
  });
  return s;
};
