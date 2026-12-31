// WHAT A PAGE ASKS OF A MACHINE: its whole state, what a change would do, and the change. No address and no key here: a
// server puts its own around it, that of Sonde (serve.mjs) or that of Peer, whose console shows a page for each machine.

import { randomBytes } from 'node:crypto';
import { apply, contextOf, domainOf, plan, settle, told } from './settings.mjs';
import { stateOf } from './state.mjs';

const VERBS = ['bind', 'unbind', 'set', 'service', 'keep', 'undo'];
const text = (x) => (typeof x === 'string' && x !== '' ? x : undefined);
const no = (code, ...refused) => [code, { refused }];
// How whoever runs the server opens a part of the machine: each server has its own words.
const WORDS = { closed: 'read-only: start it again with --allow and what may change, such as --allow kernel,power', part: 'start it again with --allow' };

// `m` and what goes with it: what here() of systems.mjs answers, or a made-up machine. `explores` says that the page can
// open Explore, `more` is added to what the page is told, and `allow` is the list of the domains that may change.
export const deskOf = (m, { system, played, demo = false, run, room, now, up, guard, words = WORDS, explores = false, more = {} } = {}) => {
  // Several servers may run on one machine, and each ends for its own page alone.
  const server = randomBytes(6).toString('hex'); const ctx = contextOf(m, { system, demo, played, run, room, now, up, guard, by: 'page', server });
  // Every page that is open asks at its own time: they share one reading for a second.
  const kept = new Map(); const forget = () => kept.clear();
  const state = (allow) => { const of = allow.join(); const k = kept.get(of); if (k && performance.now() - k.at <= 1000) return k.value; const value = { ...stateOf(ctx, { allow }), explore: explores, ...more }; kept.set(of, { value, at: performance.now() }); return value; };
  // A look that fails does not end the server: the next one tries again, and the change has its own guard.
  const tick = (asked) => { let r = null; try { r = settle(ctx, asked); } catch { return null; } if (r) forget(); return r; };
  // → [status, answer]. A plan writes nothing.
  const act = (b, { allow, does = b.apply === true }) => {
    if (allow.length === 0) return no(403, words.closed);
    if (!VERBS.includes(b.verb)) return no(400, `verb: ${VERBS.slice(0, -1).join(', ')} or ${VERBS.at(-1)}`);
    if (b.verb === 'keep' && !text(b.action)) return no(400, 'name the action to keep');
    // An action that is named in a form Sonde never gave is not "the last one".
    if (b.verb === 'undo' && b.action !== undefined && b.action !== null && !text(b.action)) return no(400, 'action: the name of one, or nothing for the last');
    const asked = { verb: b.verb, bus: text(b.bus), id: text(b.device), driver: text(b.driver), setting: text(b.setting), value: b.value, keep: b.keep === true, unit: text(b.unit), do: text(b.do), action: text(b.action), knows: text(b.knows) };
    tick(); const domain = domainOf(ctx, asked);
    if (domain !== null && !allow.includes(domain)) return no(403, `this page may change ${allow.join(', ')}, not ${domain.slice(0, 40)}: ${words.part}`);
    const r = (does ? apply : plan)(ctx, asked); if (does) forget();
    // Asked what it would do, a refusal is the answer; asked to do it, it is a failure.
    return [r.refused && (does || r.none) ? 409 : 200, told(r, m.base)];
  };
  // Nobody looked for a while: the first look waits for the answers of now.
  return { state, act, tick, warm: async () => { await run?.warm?.(); }, leave: () => tick({ now: true, by: 'page', server }) };
};
