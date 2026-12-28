// THE ONE WAY TO CHANGE: plan, apply, undo, and the hold.
//
// plan reads and changes nothing. apply notes the action, does it, reads back. undo is a new plan that every rule judges
// again, and it never writes an old value over a newer one. A change that could cut the person's own way in waits for
// "Keep it?": without an answer, what was there comes back.

import { accessSync, constants } from 'node:fs';
import { join } from 'node:path';
import { bootOf, survey } from './domains.mjs';
import { backText, readValue, spoken, textsOf, valueOf } from './facts.mjs';
import { guard as guarding, HOLD, leftOf, upNow } from './hold.mjs';
import { actionsOf, carry, lastAction, note, waitingIn, whyOf, writeIn } from './journal.mjs';
import { FILES, keptFor, linesOf, planKeep, writeKept } from './keep.mjs';
import { roomAt, runner, wordsOf } from './run.mjs';
import { LINUX } from './systems.mjs';

const refuse = (...reasons) => ({ refused: reasons });

// What Sonde works with: the machine and its system, the commands, the clocks, what a machine that is only files does by itself, and
// what stands guard over a change that waits; `by` is where a person asks from, `server` which one when it is a page. The demo lives in this process alone, and so does what guards it.
export const contextOf = (m, { system = LINUX, demo = false, played, run, room, now = Date.now, up = upNow, guard = demo ? null : guarding, by = 'terminal', server } = {}) => ({ m, system, demo, played, now, up, guard, by, server, first: new Map(), run: run ?? runner({ root: m.base, demo }), room: room ?? roomAt({ root: m.base, demo }) });

// --- the change that waits for an answer -----------------------------------------------------------------
// The domain a line speaks of is judged from what it does, never from what it says.
const actor = (ctx, verb) => ctx.system.domains.find((d) => d.acts && Object.hasOwn(d.acts, verb ?? '')) ?? null;
const domainIn = (ctx, a) => (a.verb === 'set' ? (typeof a.setting === 'string' ? a.setting.split('.')[0] : null) : actor(ctx, a.verb)?.id ?? null);
// Whether Sonde itself would ever hold it. A setting that is not there just now is not judged on that.
const holdable = (ctx, a) => {
  if (a.verb === 'service') return ['start', 'stop', 'enable', 'disable'].includes(a.do);
  const id = a.verb === 'set' ? domainIn(ctx, a) : null; const found = id && survey(ctx, { only: id }).defs.get(a.setting);
  return found ? Boolean(found.def.holds) : ctx.system.domains.some((d) => d.id === id);
};
// One waits at a time. Should two lines wait all the same, the oldest is asked about first, and each keeps its own time.
const waiting = (ctx) => waitingIn(ctx.m).find((a) => holdable(ctx, a)) ?? null;
const waits = (ctx, id) => waitingIn(ctx.m).some((a) => a.id === id);
export const heldId = (ctx) => waiting(ctx)?.id ?? null;
const leftFor = (ctx, a) => leftOf(a, { up: ctx.up(), now: ctx.now(), boot: bootOf(ctx.m) });
// `until` is told by the clock of now, whatever it said when the change was made.
export const heldOf = (ctx) => { const a = waitingIn(ctx.m).find((x) => leftFor(ctx, x) !== null && holdable(ctx, x)); return a ? { action: a.id, setting: a.setting, until: new Date(ctx.now() + leftFor(ctx, a)).toISOString(), by: a.by ?? null } : null; };
const stillWaits = (a) => `${a.about ?? a.unit ?? 'another change'} still waits for "Keep it?": answer it first`;
// Two commands may both have found that nothing waits. Lines are added one after the other, so their order settles it:
// the first one waits, and whoever finds another before its own does nothing.
const alone = (ctx, id) => {
  const all = waitingIn(ctx.m); const mine = all.findIndex((a) => a.id === id); if (mine < 0) throw Object.assign(new Error('its line in the actions file is gone'), { own: true });
  const first = all.slice(0, mine).find((a) => holdable(ctx, a)); if (first) throw Object.assign(new Error(stillWaits(first)), { own: 'said' });
};

// --- a setting -------------------------------------------------------------------------------------------
const quote = (x) => JSON.stringify(typeof x === 'string' ? x.slice(0, 80) : x ?? '');
// The kernel's own file: its folder may be reached through links, the file itself may not be one.
const elsewhere = (m, file) => { const at = file.lastIndexOf('/'); const real = m.real(file); return real !== null && real === `${m.real(file.slice(0, at))}${file.slice(at)}` && /^(sys|proc\/sys)\//.test(real) ? null : `${file} leads elsewhere${real ? `, to ${real}` : ''}`; };

// The line of a change that is undone goes, or the one it replaced comes back; not when another change wrote it since.
const keptBy = (m, def, how, first) => Boolean(first.keep) && !how.never && Boolean(keptFor(m, how)?.every((t, i) => t === first.texts[def.files[i]]?.now));
const unkeep = (m, def, how, first) => { if (keptBy(m, def, how, first)) writeKept(m, how, first.keptWas ?? null); };
// "Kept" is only said when nothing else has the last word.
const keptAs = (can) => ({ kept: can.file, ...(can.others.length > 0 ? { keptWhy: `${can.others[0]} has the last word when the machine starts` } : {}) });

const planSet = (ctx, { setting, value, keep, knows, back }) => {
  const { m } = ctx; const domain = typeof setting === 'string' ? ctx.system.domains.find((d) => d.id === setting.split('.')[0]) : null;
  const found = domain && survey(ctx, { only: domain.id }).defs.get(setting);
  // On the way back, a file that cannot be read for a moment is not the end of it: whoever counts the time looks again.
  if (!found) return { ...refuse(`no setting ${quote(setting)}: "sonde settings" lists them`), ...(back ? { later: true } : {}) };
  const { def, setting: s, how } = found; const no = (...reasons) => ({ ...refuse(...reasons), setting, name: s.name });
  const now = textsOf(m, def);
  if (back?.texts && def.moved && !def.files.some((f) => Object.hasOwn(back.texts, f))) return no(def.moved);
  if (back?.about && back.about !== s.name) return no(`${setting} was ${back.about}, and is ${s.name} now: another one has its number`);
  if (back && (back.texts === null || typeof back.texts !== 'object' || Array.isArray(back.texts))) return no('its line in the actions file does not say what was there');
  // The value may be back by another way while the line Sonde kept is still there: undo then only takes the line away.
  const unkeeps = Boolean(back) && !back.answers && keptBy(m, def, how, back);
  if (back && !unkeeps && def.files.every((f, i) => back.texts[f]?.was === now[i]) && def.files.some((f, i) => back.texts[f].now !== now[i])) return { ...no(`it is already ${spoken(s.value)}, as it was before`), asWas: true };
  if (back && !(unkeeps && def.files.every((f, i) => back.texts[f]?.was === now[i])) && !def.files.every((f, i) => back.texts[f]?.now === now[i])) return no(`${s.name} is ${spoken(s.value)} now, and not the ${spoken(back.now)} Sonde left: someone changed it since`);
  const read = def.files.map((f) => (back ? backText(def, back.texts[f]?.was) : readValue(def, value)));
  const wrong = read.find((r) => r.why); if (wrong) return no(wrong.why);
  if (s.why) return no(s.why);
  const texts = read.map((r) => r.text); const to = valueOf(def, texts); const same = texts.every((t, i) => t === now[i]);
  const judged = read.map((r) => def.check?.(r.value)).find(Boolean); if (judged) return no(judged);
  const lost = def.run ? null : def.files.map((f) => elsewhere(m, f)).find(Boolean); if (lost) return no(lost);
  if (same && !keep && !back?.keep) return no(`it is already ${spoken(s.value)}`);
  // Protecting less than now asks for the name; less than now or than at startup, it is never kept.
  const less = [s.value, s.boot].map((x) => Boolean(def.lowers?.(read[0].value, x))); const lowers = less[0] && !same; const confirm = def.confirm ?? (lowers ? def.id : undefined);
  const leans = [...(def.leans ?? []), ...(lowers ? [`it lowers a protection: ${def.loses}`] : [])];
  const can = s.risk ? { why: 'it could cut you off again each time the machine starts, so it is not kept' } : less.some(Boolean) ? { why: 'it protects less, so it lasts until the machine restarts at most' } : planKeep(m, how, texts, def.setBy);
  if (keep && can.why) return no(`it cannot be kept after a restart: ${can.why}`);
  if (knows !== undefined && knows !== confirm) return no(`you confirmed ${quote(knows)}, and ${confirm ? `the name is ${confirm}` : 'this asks for no name'}`);
  if (leans.length > 0 && knows !== confirm) return { ...no(...leans), risky: true, confirm };
  // Said now, by trying what is there: an undo that would be refused is not promised.
  const ways = now.map((t) => backText(def, t)); const undoWhy = ways.map((r) => r.why ?? def.check?.(r.value)).find(Boolean) ?? null; const undoable = undoWhy === null;

  const holding = Boolean(def.holds) && !same && undoable && !back?.answers; const keptWas = how.never ? null : keptFor(m, how);
  // A machine that is asked may give no answer just after: it then holds what its program was told.
  const taken = () => textsOf(m, def).map((t, i) => (t === null && def.run ? texts[i] : t));
  const write = () => {
    const done = [];
    // A program may fail, or not end, once it did what it was asked: what is there now says it.
    if (!same && def.run) { const r = ctx.run(def.run(texts[0])); if (r.code !== 0 && textsOf(m, def).every((t, i) => t === now[i])) throw new Error(r.why); }
    try { if (!same && !def.run) def.files.forEach((f, i) => { writeIn(join(m.base, f), texts[i]); done.push(i); }); } catch (e) { done.forEach((i) => { try { writeIn(join(m.base, def.files[i]), now[i]); } catch { /* the first reason is the one to say */ } }); throw e; }
    if (!same) ctx.played?.({ verb: 'set', files: def.files.map((file, i) => ({ file, text: texts[i], listed: def.listed ? def.values : null })) });
    const got = taken(); const took = got.every((t, i) => t === texts[i]);
    if (!same && got.every((t, i) => t === now[i])) throw new Error(`it is still ${spoken(s.value)}`);
    const more = took ? {} : { now: valueOf(def, got), texts: Object.fromEntries(def.files.map((f, i) => [f, { was: now[i], now: got[i] }])) };
    // An undo that itself waits for its answer may not last: the line only goes with the answer.
    if (back && !holding) unkeep(m, def, how, back);
    if (!keep || holding) return more;
    if (!took) return { ...more, keptWhy: `${m.who} took ${spoken(more.now)} in its place` };
    try { writeKept(m, how, texts); return { ...more, ...keptAs(can) }; } catch (e) { if (same) throw e; return { ...more, keptWhy: whyOf(e) }; }
  };
  return {
    verb: 'set', setting, name: s.name, was: s.value, value: to, writes: same || def.run ? [] : def.files.map((f, i) => ({ file: `/${f}`, text: texts[i] })), command: def.run && !same ? wordsOf(def.run(texts[0]), ctx.system.programs) : null, rooted: Boolean(def.run) && !same && !ctx.system.entitled(ctx), leans, undoable, undoWhy, holding,
    lasts: how.itself || (keep && can.others.length === 0) ? 'kept' : 'until restart', keep: { asked: Boolean(keep), can: !can.why, why: can.why ?? null, file: can.file ?? null, lines: can.lines ?? [], others: can.others ?? [] },
    ...(unkeeps && !holding ? { unkeeps: { file: `/${FILES[how.sysctl ? 'sysctl' : 'tmpfiles']}`, lines: linesOf(how, def.files.map((f) => back.texts[f].now)), again: back.keptWas ? linesOf(how, back.keptWas) : [] } } : {}),
    entry: { verb: 'set', domain: domain.id, setting, about: s.name, was: s.value, now: to, texts: Object.fromEntries(def.files.map((f, i) => [f, { was: now[i], now: texts[i] }])), ...(confirm ? { confirm } : {}), ...(undoable ? {} : { undoable: false }), ...(keep ? { keep: true, keptWas } : {}) },
    act: write, after: () => ({ now: valueOf(def, taken()) }),
  };
};

// --- undo, and the answer to "Keep it?" --------------------------------------------------------------------
// `forced` is Sonde's own, when the time is over: it skips one question, whether the change still waits, and no refusal.
// `held` is what whoever asked remembers of it, for when the actions file does not say it any more.
const NOT_OURS = 'it is not a change that waits for an answer, whatever its line in the actions file says';
const planUndo = (ctx, { action, knows, forced, held }) => {
  const a = action === undefined ? lastAction(ctx.m) : actionsOf(ctx.m).find((x) => x.id === action) ?? (forced ? held : undefined);
  if (!a) return { ...refuse(action === undefined ? 'nothing to undo' : `no action ${quote(action)}: "sonde actions" lists them`), none: true };
  const no = (why) => ({ ...refuse(why), undoes: a.id, setting: a.setting ?? null });
  if (a.undone) return no('it was undone already');
  if (a.state === 'failed') return no('it changed nothing');
  if (a.undoable === false) return no(`${a.unit ? `${a.do} ${a.unit}` : a.about ?? a.setting} cannot be undone`);
  // While it waits for its answer, an undo can itself be taken back.
  const asked = forced || waits(ctx, a.id);
  if (a.undoes && !asked) return no('it was itself an undo: ask for the change again');
  const answers = asked && holdable(ctx, a); if (forced && !answers) return no(NOT_OURS);
  const domain = actor(ctx, a.verb); const back = (name) => (a.verb === 'set' ? planSet(ctx, { setting: a.setting, knows: name, back: { ...a, answers } }) : domain?.backwards ? domain.acts[a.verb](ctx, domain.backwards(a, name)) : refuse('this Sonde does not know how to undo it'));
  // Going back while Sonde still asks "Keep it?" needs no name said again: that is what the question is for. The name is
  // the one the plan of now asks for, not the one the line gives.
  let p = back(answers ? undefined : knows); if (answers && p.risky) p = back(p.confirm);
  if (forced && a.verb !== 'set' && !p.refused && !p.holding) return no(NOT_OURS);
  return p.refused ? { ...p, undoes: a.id } : { ...p, undoes: a.id, holding: p.holding && !answers, entry: { ...p.entry, undoes: a.id } };
};
const planAnswer = (ctx, { action }) => {
  const a = waitingIn(ctx.m).find((x) => x.id === action && holdable(ctx, x)); const other = a ? null : waiting(ctx);
  if (!a) return refuse(other ? `another change waits for its answer: ${other.id}` : 'no change waits for an answer');
  return { verb: 'keep', setting: a.setting, name: a.about ?? a.unit, was: a.was, value: a.now, writes: [], command: null, leans: [], undoable: true, undoWhy: null, holding: false, lasts: a.lasts ?? 'until restart', answers: a };
};
const answer = (ctx, p) => {
  const { m } = ctx; const a = p.answers; let more = {}; const first = a.undoes ? actionsOf(m).find((x) => x.id === a.undoes) : null;
  // The yes is noted before anything is kept by it: what is not noted is not done.
  try { note(m, { answer: a.id, stays: true }, ctx.now); } catch (e) { return refuse(`the answer cannot be noted: ${whyOf(e)}`); }
  // Asked to last, it is only written now that a person said it works; and undone, its line only goes now.
  if (a.keep || first?.keep) {
    const found = survey(ctx, { only: domainIn(ctx, a) }).defs.get(a.setting); const texts = found && textsOf(m, found.def);
    const can = !found ? { why: 'it is not there any more' } : a.keep && found.setting.risk ? { why: 'it could cut you off again each time the machine starts, so it is not kept' } : a.keep ? planKeep(m, found.how, texts, found.def.setBy) : {};
    const why = can.why ?? (found.def.files.every((f, i) => a.texts?.[f]?.now === texts[i]) ? null : 'its value changed since');
    try { if (why) throw new Error(why); if (a.keep) { writeKept(m, found.how, texts); more = keptAs(can); } else unkeep(m, found.def, found.how, first); } catch (e) { more = a.keep ? { keptWhy: whyOf(e) } : { why: `its line for the next start is still there: ${whyOf(e)}` }; }
    if (Object.keys(more).length > 0) try { note(m, { answer: a.id, ...more }, ctx.now); } catch { /* the yes is noted, and an undo looks at the file itself */ }
  }
  return { ...p, ...more, action: a.id, now: a.now };
};

// --- the one plan and the one apply -------------------------------------------------------------------------
export const plan = (ctx, asked) => {
  // What a program said a while ago may not be true any more.
  ctx.run?.forget?.();
  const act = actor(ctx, asked.verb)?.acts[asked.verb];
  const p = asked.verb === 'set' ? planSet(ctx, asked) : asked.verb === 'undo' ? planUndo(ctx, asked) : asked.verb === 'keep' ? planAnswer(ctx, asked) : act ? act(ctx, asked) : refuse(`"${asked.verb}" is not something Sonde does`);
  const held = !p.refused && p.holding ? waiting(ctx) : null; if (held) return { ...refuse(stillWaits(held)), setting: p.setting };
  return p;
};
export const apply = (ctx, asked) => {
  const p = plan(ctx, asked); if (p.refused) return p;
  if (p.answers) return answer(ctx, p);
  // By the clock on the wall for a person, by the time the machine is up for Sonde.
  const from = () => (p.holding ? { until: new Date(ctx.now() + HOLD).toISOString(), up: ctx.up() } : {});
  const entry = { ...p.entry, by: ctx.by, ...(ctx.server ? { server: ctx.server } : {}), boot: bootOf(ctx.m), ...from() };
  // A command may take a while: the minute starts when it is over. Its guard is there before anything is done.
  const r = carry(ctx.m, entry, (id) => { if (p.holding) { alone(ctx, id); ctx.guard?.({ root: ctx.m.base, action: id, ...(ctx.system.open ? { journal: ctx.m.journal, outside: ctx.system.outside } : {}) }); } return { ...p.act(), ...from() }; }, ctx.now, { anyway: asked.forced === true });
  return r.refused ? { ...r, setting: p.setting, unit: p.unit, device: p.device, undoes: p.undoes } : { ...p, action: r.action, kept: r.kept, keptWhy: r.keptWhy, ...p.after(), ...(r.state ? { state: r.state, why: r.why } : {}), ...(r.unnoted ? { unnoted: r.unnoted } : {}), held: heldOf(ctx) };
};

const TRIES_FOR = 3_600_000;
// Nobody answered in time: what was there comes back, as an action of its own. Called by whoever looks at the clock.
const settleOne = (ctx, a, { mine, lost }) => {
  const left = leftFor(ctx, a); const name = a.about ?? a.unit;
  const over = (why) => { if (!lost) try { note(ctx.m, { answer: a.id, stays: true, unanswered: true, why }, ctx.now); } catch { /* nothing can be noted: the next look tries again */ } };
  if (left === null) { const why = 'the machine restarted since: nothing was put back'; over(why); return { refused: [why], undoes: a.id, name, restarted: true }; }
  if (!mine && left > 0) return null;
  const r = { name, ...apply({ ...ctx, by: 'clock', server: undefined }, { verb: 'undo', action: a.id, forced: true, ...(lost ? { held: a } : {}) }) };
  // What cannot go back yet is tried again for as long as its guard looks, an hour: then it stops waiting, and says why.
  const late = typeof a.up === 'number' ? ctx.up() - a.up - HOLD : ctx.now() - Date.parse(a.until);
  if (!r.refused || (r.later && late < TRIES_FOR)) return r;
  // Somebody else who counts the same time was first.
  if (!lost && !waits(ctx, a.id)) return null;
  // It cannot come back: someone changed it since, or it is back and could not be noted. It stops waiting, and says why.
  const { later, ...last } = r; over(r.asWas ? 'it is as it was before' : `not put back: ${r.refused[0]}`); return last;
};
// Whoever can no longer be answered says so with `now`, and names what it asked itself, by its action or by where it was
// asked from: the change of somebody else goes on to its own time. A page's line that names no server is one of an older
// Sonde: any server answers for it. `held` is what the asker remembers of its action: without a line, it still goes back.
// → every wait that ended here, or tried to. The latest goes back first: what it found there is what the other one left.
export const settleAll = (ctx, { now = false, action, by, server, held } = {}) => {
  const lost = Boolean(held) && !actionsOf(ctx.m).some((a) => a.id === held.id);
  const all = lost ? [held] : waitingIn(ctx.m).toReversed().filter((a) => !held || a.id === held.id);
  const mine = (a) => now && (action === undefined || a.id === action) && (by === undefined || a.by === by) && (server === undefined || a.server === undefined || a.server === server);
  return all.map((a) => settleOne(ctx, a, { mine: mine(a), lost })).filter(Boolean);
};
export const settle = (ctx, more) => { const all = settleAll(ctx, more); return all.find((r) => !r.later) ?? all[0] ?? null; };

// Which domain an action belongs to, without reading the machine: a token is judged on it first.
export const domainOf = (ctx, asked) => {
  const { m } = ctx;
  if (asked.verb === 'set') return typeof asked.setting === 'string' ? asked.setting.split('.')[0] : null;
  if (asked.verb === 'undo' || asked.verb === 'keep') { const a = asked.action === undefined ? lastAction(m) : actionsOf(m).find((x) => x.id === asked.action); return a ? domainIn(ctx, a) : null; }
  return actor(ctx, asked.verb)?.id ?? null;
};

// What a page or a program is told: the plan as it is, without what Sonde does it with. Files are named as the machine
// names them, and the root they are under is said apart when it is not "/".
export const told = (p, base = '/') => {
  const { entry, act, after, holding, answers, none, device, risks, risky, asWas, later, rooted, ...rest } = p;
  const root = (p.writes ?? []).some(({ file }) => { try { accessSync(join(base, file), constants.W_OK); return false; } catch { return true; } });
  return { ...rest, ...(base !== '/' && (p.writes ?? []).length > 0 ? { root: base } : {}), ...(device ? { device: { bus: device.bus, id: device.id, name: device.name, keeps: device.keeps } } : {}), ...(risks ? { risks } : {}), ...(risky ? { risky } : {}), ...(p.refused ? {} : { holds: holding ? HOLD / 1000 : null, needs: root || rooted ? 'root' : null, kept: p.kept || p.keptWhy ? Boolean(p.kept) && !p.keptWhy : null, keptWhy: p.keptWhy ?? null }) };
};
