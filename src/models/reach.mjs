// WHETHER A PROVIDER ANSWERS, and takes the key, without buying a word of it: its list of models is free. The answer is
// remembered for a while by every program of Peer, so that looking again costs nothing.

import { createHash } from 'node:crypto';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BadSettings, HOME } from '../config.mjs';
import { keyMissing, without } from './keys.mjs';
import { verdictOf } from './talk.mjs';
import { send, whole } from './wire.mjs';

const FILE = join(HOME, 'providers.json'); const WELL = 10 * 60_000; const ILL = 60_000;
const read = () => { try { return JSON.parse(readFileSync(FILE, 'utf8')) ?? {}; } catch { return {}; } };
// It only informs: the next look asks again.
const note = (name, found) => { try { writeFileSync(`${FILE}.${process.pid}`, JSON.stringify({ ...read(), [name]: { ...found, at: Date.now() } })); renameSync(`${FILE}.${process.pid}`, FILE); } catch { /* asked again, then */ } };
export const forgetReach = (name) => { const { [name]: gone, ...rest } = read(); if (gone) try { writeFileSync(FILE, JSON.stringify(rest)); } catch { /* it ends by itself */ } };

// → { status, models: [{ id, context }] } of a provider, for one of its languages. `models` is null when it gives no list.
export const listOf = async (provider, speaks, { seconds = 20 } = {}) => {
  const r = await send(provider, '/models', { method: 'GET', speaks, signal: AbortSignal.timeout(seconds * 1000) }); const text = await whole(r, 16 * 1024 * 1024); let j; try { j = JSON.parse(text); } catch { /* no list */ }
  const all = Array.isArray(j) ? j : j?.data ?? j?.models;
  return { status: r.statusCode, said: without(text.slice(0, 300), r.key), models: r.statusCode === 200 && Array.isArray(all) ? all.filter((m) => typeof m?.id === 'string').map((m) => ({ id: m.id, ...(Number.isInteger(m.context_length ?? m.max_input_tokens ?? m.context_window) && { context: m.context_length ?? m.max_input_tokens ?? m.context_window }) })) : null };
};
const look = async ({ provider, speaks }, seconds) => {
  try {
    const { status, said } = await listOf(provider, speaks, { seconds }); const then = verdictOf(status, said);
    if (then === 'key') return { ok: false, why: `the provider "${provider.name}" refuses the key (${status}): "peer keys add ${provider.name}" replaces it` };
    // Some have no such list, and some do not read the key for it: that somebody answers is all that can be known for nothing.
    return { ok: status < 500 };
  } catch (e) { if (e instanceof BadSettings) return { ok: false, why: e.message }; return { ok: false }; }
};
// Whether its model may be asked now. What a person has to settle is thrown, in words that say what to do.
export const reachable = async (agent, { seconds = 20 } = {}) => {
  const { provider } = agent; const missing = keyMissing(provider); if (missing) throw new BadSettings(missing);
  // Another address or another place for the key is another question.
  const mark = createHash('sha256').update(JSON.stringify([provider.at, provider.key, provider.header])).digest('hex').slice(0, 16); const before = read()[provider.name];
  let found = before?.mark === mark && Date.now() - before.at < (before.ok ? WELL : ILL) ? before : null;
  if (!found) { found = { ...(await look(agent, seconds)), mark }; note(provider.name, found); }
  if (found.why) throw new BadSettings(found.why); return found.ok;
};
