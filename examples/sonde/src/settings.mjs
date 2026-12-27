// THE ONE WAY TO CHANGE: plan, apply, undo, and the hold.
//
// plan reads and changes nothing. apply notes the action, does it, reads back. undo is a new plan that every rule judges
// again, and it never writes an old value over a newer one. A change that could cut the person's own way in waits for
// "Keep it?": without an answer, what was there comes back.

import { accessSync, constants } from 'node:fs';
import { join } from 'node:path';
import { bootOf, DOMAINS, survey } from './domains.mjs';
import { backText, readValue, spoken, textsOf, valueOf } from './facts.mjs';
import { HOLD, leftOf, starter, upNow } from './hold.mjs';
import { actionsOf, carry, lastAction, note, whyOf, writeIn } from './journal.mjs';
import { keptFor, planKeep, writeKept } from './keep.mjs';
import { roomAt, runner } from './run.mjs';

const refuse = (...reasons) => ({ refused: reasons });

// What Sonde works with: the machine, the commands, the clocks, what a machine that is only files does by itself, and
// what stands guard over a change that waits. The demo lives in this process alone, and so does what guards it.
export const contextOf = (m, { demo = false, played, run, room, now = Date.now, up = upNow, guard = demo ? null : starter, by = 'terminal' } = {}) => ({ m, demo, played, now, up, guard, by, first: new Map(), run: run ?? runner({ root: m.base, demo }), room: room ?? roomAt({ root: m.base, demo }) });

// --- the change that waits for an answer -----------------------------------------------------------------
const waiting = (m) => actionsOf(m).findLast((a) => a.until && !a.answered && !a.undone && a.state !== 'failed') ?? null;
export const heldId = ({ m }) => waiting(m)?.id ?? null;
const leftFor = (ctx, a) => leftOf(a, { up: ctx.up(), now: ctx.now(), boot: bootOf(ctx.m) });
// `until` is told by the clock of now, whatever it said when the change was made.
export const heldOf = (ctx) => { const a = waiting(ctx.m); const left = a && leftFor(ctx, a); return a && left !== null ? { action: a.id, setting: a.setting, until: new Date(ctx.now() + left).toISOString(), by: a.by ?? null } : null; };

// --- a setting -------------------------------------------------------------------------------------------
const quote = (x) => JSON.stringify(typeof x === 'string' ? x.slice(0, 80) : x ?? '');
// The kernel's own file: its folder may be reached through links, the file itself may not be one.
const elsewhere = (m, file) => { const at = file.lastIndexOf('/'); const real = m.real(file); return real !== null && real === `${m.real(file.slice(0, at))}${file.slice(at)}` && /^(sys|proc\/sys)\//.test(real) ? null : `${file} leads elsewhere${real ? `, to ${real}` : ''}`; };

// The line of a change that is undone goes, or the one it replaced comes back; not when another change wrote it since.
const unkeep = (m, def, how, first) => { if (first.keep && keptFor(m, how)?.every((t, i) => t === first.texts[def.files[i]]?.now)) writeKept(m, how, first.keptWas ?? null); };
// "Kept" is only said when nothing else has the last word.
const keptAs = (can) => ({ kept: can.file, ...(can.others.length > 0 ? { keptWhy: `${can.others[0]} has the last word when the machine starts` } : {}) });

const planSet = (ctx, { setting, value, keep, knows, back }) => {
  const { m } = ctx; const domain = typeof setting === 'string' ? DOMAINS.find((d) => d.id === setting.split('.')[0]) : null;
  const found = domain && survey(ctx, { only: domain.id }).defs.get(setting);
  if (!found) return refuse(`no setting ${quote(setting)}: "sonde settings" lists them`);
  const { def, setting: s, how } = found; const no = (...reasons) => ({ ...refuse(...reasons), setting, name: s.name });
  const now = textsOf(m, def);
  if (back && (back.texts === null || typeof back.texts !== 'object' || Array.isArray(back.texts))) return no('its line in the actions file does not say what was there');
  if (back && def.files.every((f, i) => back.texts[f]?.was === now[i]) && def.files.some((f, i) => back.texts[f].now !== now[i])) return { ...no(`it is already ${spoken(s.value)}, as it was before`), asWas: true };
  if (back && !def.files.every((f, i) => back.texts[f]?.now === now[i])) return no(`${s.name} is ${spoken(s.value)} now, and not the ${spoken(back.now)} Sonde left: someone changed it since`);
  const read = def.files.map((f) => (back ? backText(def, back.texts[f]?.was) : readValue(def, value)));
  const wrong = read.find((r) => r.why); if (wrong) return no(wrong.why);
  if (s.why) return no(s.why);
  const texts = read.map((r) => r.text); const to = valueOf(def, texts); const same = texts.every((t, i) => t === now[i]);
  const judged = read.map((r) => def.check?.(r.value)).find(Boolean); if (judged) return no(judged);
  const lost = def.files.map((f) => elsewhere(m, f)).find(Boolean); if (lost) return no(lost);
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
  const write = () => {
    const done = [];
    try { if (!same) def.files.forEach((f, i) => { writeIn(join(m.base, f), texts[i]); done.push(i); }); } catch (e) { done.forEach((i) => { try { writeIn(join(m.base, def.files[i]), now[i]); } catch { /* the first reason is the one to say */ } }); throw e; }
    if (!same) ctx.played?.({ verb: 'set', files: def.files.map((file, i) => ({ file, text: texts[i], listed: def.listed ? def.values : null })) });
    const got = textsOf(m, def); const took = got.every((t, i) => t === texts[i]);
    if (!same && got.every((t, i) => t === now[i])) throw new Error(`it is still ${spoken(s.value)}`);
    const more = took ? {} : { now: valueOf(def, got), texts: Object.fromEntries(def.files.map((f, i) => [f, { was: now[i], now: got[i] }])) };
    // An undo that itself waits for its answer may not last: the line only goes with the answer.
    if (back && !holding) unkeep(m, def, how, back);
    if (!keep || holding) return more;
    if (!took) return { ...more, keptWhy: `the kernel took ${spoken(more.now)} in its place` };
    try { writeKept(m, how, texts); return { ...more, ...keptAs(can) }; } catch (e) { if (same) throw e; return { ...more, keptWhy: whyOf(e) }; }
  };
  return {
    verb: 'set', setting, name: s.name, was: s.value, value: to, writes: same ? [] : def.files.map((f, i) => ({ file: `/${f}`, text: texts[i] })), command: null, leans, undoable, undoWhy, holding,
    lasts: keep && can.others.length === 0 ? 'kept' : 'until restart', keep: { asked: Boolean(keep), can: !can.why, why: can.why ?? null, file: can.file ?? null, lines: can.lines ?? [], others: can.others ?? [] },
    entry: { verb: 'set', domain: domain.id, setting, about: s.name, was: s.value, now: to, texts: Object.fromEntries(def.files.map((f, i) => [f, { was: now[i], now: texts[i] }])), ...(confirm ? { confirm } : {}), ...(undoable ? {} : { undoable: false }), ...(keep ? { keep: true, keptWas } : {}) },
    act: write, after: () => ({ now: valueOf(def, textsOf(m, def)) }),
  };
};

// --- undo, and the answer to "Keep it?" --------------------------------------------------------------------
const planUndo = (ctx, { action, knows, forced }) => {
  const a = action === undefined ? lastAction(ctx.m) : actionsOf(ctx.m).find((x) => x.id === action);
  if (!a) return { ...refuse(action === undefined ? 'nothing to undo' : `no action ${quote(action)}: "sonde actions" lists them`), none: true };
  const no = (why) => ({ ...refuse(why), undoes: a.id, setting: a.setting ?? null });
  if (a.undone) return no('it was undone already');
  if (a.state === 'failed') return no('it changed nothing');
  if (a.undoable === false) return no(`${a.unit ? `${a.do} ${a.unit}` : a.about ?? a.setting} cannot be undone`);
  // While it waits for its answer, an undo can itself be taken back.
  if (a.undoes && !forced && waiting(ctx.m)?.id !== a.id) return no('it was itself an undo: ask for the change again');
  // Going back while Sonde still asks "Keep it?" needs no name said again: that is what the question is for.
  const domain = DOMAINS.find((d) => d.id === a.domain); const answers = waiting(ctx.m)?.id === a.id; const known = answers ? a.confirm : knows;
  const p = a.verb === 'set' ? planSet(ctx, { setting: a.setting, knows: known, back: { ...a, answers } }) : domain?.backwards ? domain.acts[a.verb](ctx, domain.backwards(a, known)) : refuse('this Sonde does not know how to undo it');
  return p.refused ? { ...p, undoes: a.id } : { ...p, undoes: a.id, holding: p.holding && !answers, entry: { ...p.entry, undoes: a.id } };
};
const planAnswer = ({ m }, { action }) => {
  const a = waiting(m); if (!a || a.id !== action) return refuse(a ? `another change waits for its answer: ${a.id}` : 'no change waits for an answer');
  return { verb: 'keep', setting: a.setting, name: a.about ?? a.unit, was: a.was, value: a.now, writes: [], command: null, leans: [], undoable: true, undoWhy: null, holding: false, lasts: a.lasts ?? 'until restart', answers: a };
};
const answer = (ctx, p) => {
  const { m } = ctx; const a = p.answers; let more = {}; const first = a.undoes ? actionsOf(m).find((x) => x.id === a.undoes) : null;
  // The yes is noted before anything is kept by it: what is not noted is not done.
  try { note(m, { answer: a.id, stays: true }, ctx.now); } catch (e) { return refuse(`the answer cannot be noted: ${whyOf(e)}`); }
  // Asked to last, it is only written now that a person said it works; and undone, its line only goes now.
  if (a.keep || first?.keep) {
    const found = survey(ctx, { only: a.domain }).defs.get(a.setting); const texts = found && textsOf(m, found.def);
    const can = !found ? { why: 'it is not there any more' } : a.keep ? planKeep(m, found.how, texts, found.def.setBy) : {};
    const why = can.why ?? (found.def.files.every((f, i) => a.texts?.[f]?.now === texts[i]) ? null : 'its value changed since');
    try { if (why) throw new Error(why); if (a.keep) { writeKept(m, found.how, texts); more = keptAs(can); } else unkeep(m, found.def, found.how, first); } catch (e) { more = a.keep ? { keptWhy: whyOf(e) } : { why: `its line for the next start is still there: ${whyOf(e)}` }; }
    if (Object.keys(more).length > 0) try { note(m, { answer: a.id, ...more }, ctx.now); } catch { /* the yes is noted, and an undo looks at the file itself */ }
  }
  return { ...p, ...more, action: a.id, now: a.now };
};

// --- the one plan and the one apply -------------------------------------------------------------------------
export const plan = (ctx, asked) => {
  const act = DOMAINS.find((d) => d.acts && Object.hasOwn(d.acts, asked.verb ?? ''))?.acts[asked.verb];
  const p = asked.verb === 'set' ? planSet(ctx, asked) : asked.verb === 'undo' ? planUndo(ctx, asked) : asked.verb === 'keep' ? planAnswer(ctx, asked) : act ? act(ctx, asked) : refuse(`"${asked.verb}" is not something Sonde does`);
  const held = waiting(ctx.m);
  if (!p.refused && p.holding && held && held.id !== p.undoes) return { ...refuse(`${held.about ?? held.unit ?? 'another change'} still waits for "Keep it?": answer it first`), setting: p.setting };
  return p;
};
export const apply = (ctx, asked) => {
  const p = plan(ctx, asked); if (p.refused) return p;
  if (p.answers) return answer(ctx, p);
  // By the clock on the wall for a person, by the time the machine is up for Sonde.
  const from = () => (p.holding ? { until: new Date(ctx.now() + HOLD).toISOString(), up: ctx.up() } : {});
  const entry = { ...p.entry, by: ctx.by, boot: bootOf(ctx.m), ...from() };
  // A command may take a while: the minute starts when it is over. Its guard is there before anything is done.
  const r = carry(ctx.m, entry, (id) => { if (p.holding) ctx.guard?.({ root: ctx.m.base, action: id }); return { ...p.act(), ...from() }; }, ctx.now, { anyway: asked.forced === true });
  return r.refused ? { ...r, setting: p.setting, unit: p.unit, device: p.device, undoes: p.undoes } : { ...p, action: r.action, kept: r.kept, keptWhy: r.keptWhy, ...p.after(), ...(r.state ? { state: r.state, why: r.why } : {}), ...(r.unnoted ? { unnoted: r.unnoted } : {}), held: heldOf(ctx) };
};

// Nobody answered in time: what was there comes back, as an action of its own. Called by whoever looks at the clock.
// Whoever can no longer be answered says so with `now`, and names what it asked itself, by its action or by where it
// was asked from: the change of somebody else goes on to its own time.
export const settle = (ctx, { now = false, action, by } = {}) => {
  const a = waiting(ctx.m); if (!a) return null; const left = leftFor(ctx, a);
  const mine = now && (action === undefined || a.id === action) && (by === undefined || a.by === by);
  const over = (why) => { try { note(ctx.m, { answer: a.id, stays: true, why }, ctx.now); } catch { /* nothing can be noted: the next look tries again */ } };
  if (left === null) { const why = 'the machine restarted since: nothing was put back'; over(why); return { refused: [why], undoes: a.id, name: a.about ?? a.unit, restarted: true }; }
  if (!mine && left > 0) return null;
  const r = { name: a.about ?? a.unit, ...apply({ ...ctx, by: 'clock' }, { verb: 'undo', action: a.id, forced: true }) };
  if (!r.refused || r.later) return r;
  // Somebody else who counts the same time was first.
  if (waiting(ctx.m)?.id !== a.id) return null;
  // It cannot come back: someone changed it since, or it is back and could not be noted. It stops waiting, and says why.
  over(r.asWas ? 'it is as it was before' : `not put back: ${r.refused[0]}`); return r;
};

// Which domain an action belongs to, without reading the machine: a token is judged on it first.
export const domainOf = ({ m }, asked) => {
  if (asked.verb === 'set') return typeof asked.setting === 'string' ? asked.setting.split('.')[0] : null;
  if (asked.verb === 'undo' || asked.verb === 'keep') return (asked.action === undefined ? lastAction(m) : actionsOf(m).find((a) => a.id === asked.action))?.domain ?? null;
  return DOMAINS.find((d) => d.acts && Object.hasOwn(d.acts, asked.verb ?? ''))?.id ?? null;
};

// What a page or a program is told: the plan as it is, without what Sonde does it with. Files are named as the machine
// names them, and the root they are under is said apart when it is not "/".
export const told = (p, base = '/') => {
  const { entry, act, after, holding, answers, none, device, risks, risky, asWas, later, ...rest } = p;
  const root = (p.writes ?? []).some(({ file }) => { try { accessSync(join(base, file), constants.W_OK); return false; } catch { return true; } });
  return { ...rest, ...(base !== '/' && (p.writes ?? []).length > 0 ? { root: base } : {}), ...(device ? { device: { bus: device.bus, id: device.id, name: device.name, keeps: device.keeps } } : {}), ...(risks ? { risks } : {}), ...(risky ? { risky } : {}), ...(p.refused ? {} : { holds: holding ? HOLD / 1000 : null, needs: root ? 'root' : null, kept: p.kept || p.keptWhy ? Boolean(p.kept) && !p.keptWhy : null, keptWhy: p.keptWhy ?? null }) };
};
