// POWER AND HEAT on Windows: the plan, when the screen goes off and the machine sleeps, the battery.

import { fact, group, look } from '../../facts.mjs';
import { PLANS, plansIn, powerValues } from '../asks.mjs';
import { planId, planName, settingOf, TIMEOUT } from '../power.mjs';
import { powerOf } from '../scan.mjs';

const ITSELF = { itself: true, never: 'Windows keeps it by itself' }; const SOURCES = { ac: 'plugged in', dc: 'on battery' };
const HELP = { screen: 'After this long without a key or a mouse. 0 never does.', sleep: 'The machine goes on where it was when it wakes. 0 never does.', hibernate: 'Asleep this long, it writes its memory to the disk and stops spending. 0 never does.' };
const NAME = { screen: 'Screen off', sleep: 'Sleep', hibernate: 'Hibernate' };
const timeout = (which, source, used) => ({ id: `power.${which}.${source}`, name: `${NAME[which]}, ${SOURCES[source]}`, help: HELP[which], kind: 'number', values: { min: 0, max: 1440, step: 1, unit: 'min' }, files: [`powercfg/${used}/${source}/${which}`], source: `powercfg /change ${TIMEOUT[which]}-${source}`, moved: 'another power plan is in use now: go back to the one that was changed first', keep: ITSELF, run: (text) => ['powercfg', '/change', `${TIMEOUT[which]}-${source}`, text] });
const plan = (plans) => ({ id: 'power.plan', name: 'Power plan', help: 'What Windows prefers between speed and spending.', kind: 'choice', values: plans.map(planName), files: ['plan/used'], source: 'powercfg /setactive', stuck: plans.length === 1 ? 'Windows has only one plan here' : null, keep: ITSELF, run: (text) => ['powercfg', '/setactive', planId(text)] });

// 1 is on battery; 2 is on mains; 3 and more say how it charges.
const batteriesOf = (m) => { const p = powerOf(m); return (p.batteries ?? []).map((b, i) => { const [full, made] = [p.full?.[i]?.FullChargedCapacity, p.made?.[i]?.DesignedCapacity]; return { id: `battery${i + 1}`, name: p.batteries.length === 1 ? 'Battery' : `Battery ${i + 1}`, charge: Math.min(100, b.EstimatedChargeRemaining ?? 0), drains: [1, 4, 5].includes(b.BatteryStatus), health: full > 0 && made > 0 ? Math.min(100, Math.round((full / made) * 100)) : null, cycles: p.cycles?.[i]?.CycleCount || null }; }); };

export default {
  id: 'power', order: 40, sets: true, name: 'Power and heat', summary: 'The battery, the plan, sleep and temperatures',
  read: ({ m, scanned }) => {
    const plans = m.say(PLANS, plansIn); const batteries = batteriesOf(m); const known = powerValues(m.say); const named = plans.filter((p) => planName(p) === p.id);
    const used = plans.find((p) => p.used)?.id;
    const sources = batteries.length > 0 ? ['ac', 'dc'] : ['ac'];
    return {
      groups: [
        group('plan', 'Plan', named.map((p) => fact(`plan.${p.id}`, 'A plan made on this machine', !p.name || p.name.includes('\uFFFD') ? 'its name cannot be read' : p.name, { detail: p.id })), plans.length > 0 ? [plan(plans)] : []),
        group('screen', 'Screen and sleep', [], ['screen', 'sleep', 'hibernate'].filter((w) => used && known.has(settingOf(w))).flatMap((w) => sources.map((s) => timeout(w, s, used)))),
        group('battery', 'Battery', batteries.flatMap((b) => [
          fact(`battery.${b.id}`, b.name, b.charge, { unit: '%', kind: 'bar', max: 100, state: b.drains && b.charge <= 15 ? 'bad' : 'good', detail: b.drains ? 'on battery' : 'plugged in' }),
          fact(`battery.${b.id}.health`, `${b.name}: what it still holds`, b.health, { unit: '%', kind: 'bar', max: 100, state: b.health < 60 ? 'bad' : b.health < 80 ? 'warn' : 'good', detail: b.cycles ? `after ${b.cycles} charges` : null }),
        ])),
        group('heat', 'Temperatures', scanned().temperatures.map((t) => fact(`heat.${t.id}`, t.name, Math.round(t.now * 10) / 10, { unit: '°C', kind: 'gauge', max: 110, state: t.now >= 95 ? 'bad' : t.now >= 85 ? 'warn' : 'good' }))),
      ],
      attention: [
        ...batteries.filter((b) => b.drains && b.charge <= 15).map((b) => look(`${b.name} is at ${b.charge} %: plug the machine in`)),
        ...batteries.filter((b) => b.health !== null && b.health < 60).map((b) => look(`${b.name} holds ${b.health} % of what it held when new`)),
      ],
    };
  },
};
