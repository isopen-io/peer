// THE NEIGHBOURS, for who runs this instance: who is there and free, what was given to them, taken from them, asked and delivered. The
// same as `peer team`, which is also what changes any of it.

import { machine } from '../../config.mjs';
import { paused } from '../../hindrance.mjs';
import { nameOf } from '../../rules.mjs';
import { allGiven, allTaken, questions } from '../../team/desk.mjs';
import { myName, neighbours, reach } from '../../team/neighbours.mjs';
import { oneLine } from './console-rules.mjs';

const LAST = 20; const whole = (n) => (Number.isFinite(n) ? n : 0);
// One that answers says whether it is free. `card` is what src/team/a2a.mjs reads of it, and the words of a stranger.
const standing = (card) => {
  const t = card.team?.id ? card.team : null; const models = (Array.isArray(t?.models) ? t.models : []).slice(0, 5).map((m) => ({ name: oneLine(m?.name, 80), away: m?.where === 'elsewhere' }));
  return { state: !t ? 'there' : t.take === 'never' ? 'closed' : t.paused ? 'paused' : whole(t.ahead) > 0 ? 'busy' : 'free', ahead: whole(t?.ahead), os: t?.os ? oneLine(t.os, 20) : null, memory: Number.isFinite(t?.memory_gb) ? t.memory_gb : null, models, trouble: null };
};
const unknown = (state, trouble = null) => ({ state, ahead: 0, os: null, memory: null, models: [], trouble });
const gave = (g) => {
  const open = g.asked.filter((q) => q.answer === null).map((q) => ({ number: q.number, words: oneLine(q.words, 600), run: `peer team answer ${g.id} ${q.number} "<your answer>"` })); const number = g.serves === null || g.serves === undefined ? null : String(g.serves);
  return { id: g.id, project: g.project, number, name: number && nameOf(number), title: oneLine(g.offer.title, 160), to: g.award?.to ?? null, state: g.state === 'offered' && !Object.values(g.bids).some((b) => b.able) ? 'nobody' : g.state, at: whole(g.at), heard: g.heard ?? null, news: g.news ? oneLine(g.news, 400) : null, why: g.why ? oneLine([g.why].flat().join('; '), 400) : null, asks: open };
};
const took = (t) => ({ id: t.id, project: t.project, number: t.request ?? null, title: oneLine(t.offer.title, 160), by: oneLine(t.by, 60), state: t.state, at: whole(t.at), last: whole(t.last), news: t.news ? oneLine(t.news, 400) : null, why: t.why ? oneLine(t.why, 400) : null });
const wasAsked = (q) => ({ id: q.id, project: q.project, words: oneLine(q.words, 400), by: oneLine(q.by, 60), at: whole(q.at), state: q.state, why: q.why ? oneLine(q.why, 300) : null });

// What a test gives in place of the others. A card is asked again after `every`, and a page waits `patience` for it at most: a
// neighbour that is switched off holds nobody up.
export const teamWith = ({ mates = () => neighbours(), card = async (name) => (await reach(name)).card(), name = () => myName(), every = 30_000, patience = 1500 } = {}) => {
  const known = new Map();
  const look = async (mate, clock) => {
    let k = known.get(mate.name); if (!k) known.set(mate.name, k = { at: 0, said: unknown('asking'), asking: null });
    if (clock() - k.at >= every || clock() < k.at) k.asking ??= (async () => { try { k.said = standing(await card(mate.name)); } catch (e) { k.said = unknown('away', oneLine(e.message, 300)); } finally { k.at = clock(); k.asking = null; } })();
    if (k.asking) { let timer; await Promise.race([k.asking, new Promise((r) => { timer = setTimeout(r, patience); })]); clearTimeout(timer); }
    return { name: mate.name, circle: mate.circle, may: mate.may, give: Boolean(mate.give), projects: mate.projects, ...k.said };
  };
  // `projects`: the ones that the caller may see, by name; `all`: whether that is the whole of this instance. A link that names its
  // repositories reads the works of those, and not which other machines there are.
  return async ({ projects, all, clock = Date.now }) => {
    const { team } = machine(); const mine = (x) => all || projects.some((p) => p.name === x.project); const found = all ? await mates() : [];
    return {
      at: clock(), whole: all, name: await name(), take: team.take === 'linked', paused: Boolean(paused()), mates: await Promise.all(found.map((m) => look(m, clock))),
      given: allGiven().filter(mine).slice(-LAST).reverse().map(gave), taken: allTaken().filter((t) => t.number > 0 && mine(t)).slice(-LAST).reverse().map(took), asked: questions().filter(mine).slice(-LAST).reverse().map(wasAsked),
    };
  };
};
export const teamNow = teamWith();
