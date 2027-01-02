// WHAT THE MODELS OF A PROVIDER COST: tokens, and money where a price is written, by day, by work and by role.
//
//   mind   decides what comes next        hand   makes it        judge   verifies it
//
// Counted answer by answer, from what the provider says. A limit is looked at before each question: it is passed by the answers
// under way at most. What a provider bills beside the tokens, a search on the web for example, is not seen from here.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME, hostFailure, machine, Spent, Stop } from '../config.mjs';
import { exclusively } from '../slots.mjs';

const FILE = join(HOME, 'spend.json'); const KEPT = 92; const DAY = 24 * 3_600_000;
const COUNTED = ['calls', 'in', 'out', 'cached', 'written', 'money'];
const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const added = (a, b) => Object.fromEntries(COUNTED.map((k) => [k, (a?.[k] ?? 0) + (b[k] ?? 0)]).concat(a?.guessed || b.guessed ? [['guessed', true]] : []));
const read = () => { try { const all = JSON.parse(readFileSync(FILE, 'utf8')); return { days: isMap(all?.days) ? all.days : {}, works: isMap(all?.works) ? all.works : {} }; } catch { return { days: {}, works: {} }; } };
// The day of whoever lives here.
export const dayOf = (at = Date.now()) => { const d = new Date(at); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-'); };

// Prices are for a million tokens. Without its own, what comes from the memory of a provider counts as read again, and what goes
// there a quarter more, as the ones that bill it do: rather too much than too little.
export const costOf = (used, price) => (price ? ((used.in - used.cached - used.written) * price.in + used.cached * (price.cached ?? price.in) + used.written * (price.written ?? price.in * 1.25) + used.out * price.out) / 1e6 : 0);

// The work under way, which src/host.mjs knows: { key, since }, `since` being when a person last spoke of it. Null: none.
let working = () => null; export const workIs = (tell) => { working = tell; };
export const spend = ({ agent, role, used }) => {
  const money = costOf(used, agent.price); const one = { ...used, calls: 1, money }; const at = Date.now(); const day = dayOf(at); const work = working(); const model = agent.entry ?? agent.model;
  exclusively('spend', () => {
    const { days, works } = read(); const today = days[day]; const before = work && works[work.key];
    days[day] = { ...added(today, one), roles: { ...today?.roles, [role]: added(today?.roles?.[role], one) }, models: { ...today?.models, [model]: added(today?.models?.[model], one) } };
    if (work) works[work.key] = { ...added(before, one), roles: { ...before?.roles, [role]: added(before?.roles?.[role], one) }, last: at, since: work.since, counted: (before?.since === work.since ? before.counted : 0) + money };
    const next = { days: Object.fromEntries(Object.entries(days).filter(([d]) => d > dayOf(at - KEPT * DAY))), works: Object.fromEntries(Object.entries(works).filter(([, w]) => at - w.last < KEPT * DAY)) };
    // It only informs, unless a limit rests on it: what is not written there would never be counted.
    try { mkdirSync(HOME, { recursive: true }); writeFileSync(`${FILE}.${process.pid}`, JSON.stringify(next)); renameSync(`${FILE}.${process.pid}`, FILE); } catch (e) { const { day: d, work: w } = machine().limits.spend; if (agent.price && (d || w)) hostFailure(`what was spent cannot be written, and limits.spend needs it: ${e.message}`); }
  }, { always: true });
  return { ...one, model, role };
};

// --- the limits -------------------------------------------------------------------------------------
const rounded = (x) => (x === 0 ? '0' : x < 0.01 ? 'less than 0.01' : x.toFixed(2)); export const moneyText = (x, currency = machine().currency) => `${rounded(x)} ${currency}`;
export const spentToday = () => read().days[dayOf()] ?? { ...added({}, {}), roles: {}, models: {} };
export const spentDays = (most = 7) => Object.entries(read().days).sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, most);
// The works that were paid for, the last one first: [[key, what it used]].
export const spentWorks = (most = 20) => Object.entries(read().works).sort(([, a], [, b]) => (b.last ?? 0) - (a.last ?? 0)).slice(0, most);
export const spentOn = (key) => read().works[key] ?? null;
// The names that the settings choose somewhere, whatever they choose.
const names = (v) => (typeof v === 'string' ? [v] : v !== null && typeof v === 'object' ? Object.values(v).flatMap(names) : []);
export const chosenOf = ({ use, agents, flow, projects, models }) => { const all = new Set(names([use, agents, flow, Object.values(projects).map(({ use: u, agents: a, flow: f, parts }) => [u, a, f, parts])])); return Object.keys(models).filter((n) => all.has(n)); };
// Peer waits for the next day, like for a battery: unless nothing that has a price is used any more.
export const dayFull = (m = machine()) => {
  const most = m.limits.spend?.day; if (!most || !chosenOf(m).some((n) => m.models[n].price)) return null;
  const { money } = spentToday(); return money >= most ? `${moneyText(money, m.currency)} spent today, and limits.spend.day is ${most}` : null;
};
// → null, or what ends the question before it leaves: the day, which passes, or the work, which a person gives more to.
export const overSpent = (agent, m = machine()) => {
  if (!agent.price) return null; const full = dayFull(m); if (full) return new Spent(`${full}: Peer goes on tomorrow, or once you raise it`);
  const work = working(); const most = m.limits.spend?.work; if (!work || !most) return null; const on = read().works[work.key]; const money = on?.since === work.since ? on.counted : 0;
  // No other way of doing it is tried by itself: each of them costs too.
  return money >= most ? Object.assign(new Stop(`${moneyText(money, m.currency)} spent on this work, and limits.spend.work is ${most}: raise it, or "peer retry" gives it as much again`), { person: true }) : null;
};

// --- what a person reads ----------------------------------------------------------------------------
const short = (x) => (x >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : x >= 1e3 ? `${Math.round(x / 1e3)}k` : String(x));
export const usedText = (u, currency) => `${short(u.in)} tokens read${u.cached > 0 ? ` (${short(u.cached)} again)` : ''}, ${short(u.out)} written, in ${u.calls} answer(s)${u.money > 0 ? `: ${moneyText(u.money, currency)}` : ''}${u.guessed ? ', a part of it guessed' : ''}`;
export const spendLines = (m = machine()) => spentDays().map(([day, u]) => `${day}  ${usedText(u, m.currency)}  ·  ${Object.entries(u.roles ?? {}).map(([r, x]) => `${r} ${x.money > 0 ? moneyText(x.money, m.currency) : short(x.in + x.out)}`).join(', ')}`);
