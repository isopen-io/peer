// POWER AND HEAT of a Mac: the battery, when the screen and the machine sleep, what slows the processor down.

import { fact, group, look } from '../../facts.mjs';
import { BATTERY, CHARGE, chargeIn, HEAT, heatIn, POWER, powerIn, reportIn } from '../asks.mjs';

const healthIn = (text) => reportIn(text); const ITSELF = { itself: true, never: 'macOS keeps it by itself' };
const FLAG = { ac: ['-c', 'plugged in'], battery: ['-b', 'on battery'] };
const minutes = (max = 180) => ({ kind: 'number', values: { min: 0, max, step: 1, unit: 'min' } }); const toggle = { kind: 'toggle', values: [false, true] };
const KEYS = {
  displaysleep: ['Screen off', 'After this long without a key or a mouse. 0 never does.', minutes()], sleep: ['Sleep', 'After this long without use. 0 never does, and some programs keep it awake.', minutes()], disksleep: ['Disks stop', 'After this long without use. It matters to disks that spin. 0 never does.', minutes()],
  lowpowermode: ['Low Power Mode', 'Slower and quieter, and the battery lasts longer.', toggle], powernap: ['Power Nap', 'It fetches mail and updates while it sleeps.', toggle], womp: ['Wake for the network', 'Another machine may wake it to reach it.', toggle], autorestart: ['Start again after a power failure', 'Useful to a Mac that serves others.', toggle],
};
const setting = (key, source, text) => { const [name, help, form] = KEYS[key]; const [flag, when] = FLAG[source]; const whole = form.kind === 'number' && Number(text) > form.values.max ? { ...form, values: { ...form.values, max: Number(text) } } : form; return { id: `power.${key}.${source}`, name: `${name}, ${when}`, help, ...whole, files: [`pmset/${source}/${key}`], source: `pmset ${flag} ${key}`, keep: ITSELF, run: (value) => ['pmset', flag, key, value] }; };

// Its health is in the long report: the charge itself is asked often.
const batteriesOf = (m) => {
  const report = (m.say(BATTERY, healthIn).Power ?? []).map((x) => x.sppower_battery_health_info).filter(Boolean);
  return m.say(CHARGE, chargeIn).batteries.map((b, i) => { const h = report[i] ?? {}; const part = Number(String(h.sppower_battery_health_maximum_capacity ?? '').match(/(\d+)\s*%/)?.[1]); return { ...b, name: i === 0 ? 'Battery' : `Battery ${i + 1}`, drains: /^discharging/.test(b.says), health: part > 0 ? part : null, cycles: Number(h.sppower_battery_cycle_count) || null, word: h.sppower_battery_health ?? null }; });
};

export default {
  id: 'power', order: 40, sets: true, name: 'Power and heat', summary: 'The battery, sleep, and what slows it down',
  read: ({ m }) => {
    const known = m.say(POWER, powerIn); const batteries = batteriesOf(m); const { from } = m.say(CHARGE, chargeIn); const heat = m.say(HEAT, heatIn); const slowed = heat !== null && heat.speed < 100; const warm = heat !== null && heat.warning > 0; const worn = batteries.filter((b) => (b.word && !/^(good|normal)$/i.test(b.word)) || (b.health !== null && b.health < 80));
    return {
      groups: [
        group('supply', 'Power', [fact('mains', 'Runs on', from && ({ 'AC Power': 'mains', 'Battery Power': 'battery' }[from] ?? from), { kind: 'state' }), ...batteries.flatMap((b) => [
          fact(`battery.${b.id}`, b.name, b.charge, { unit: '%', kind: 'bar', max: 100, state: b.drains && b.charge <= 15 ? 'bad' : 'good', detail: b.says }),
          fact(`battery.${b.id}.health`, `${b.name}: what it still holds`, b.health, { unit: '%', kind: 'bar', max: 100, state: b.health < 60 ? 'bad' : b.health < 80 ? 'warn' : 'good', detail: [b.cycles && `after ${b.cycles} charges`, b.word && `macOS says: ${b.word.toLowerCase()}`].filter(Boolean).join(', ') || null }),
        ])]),
        ...Object.keys(known).map((source) => group(`sleep.${source}`, source === 'ac' ? 'Plugged in' : 'On battery', [], Object.keys(KEYS).filter((k) => known[source].has(k)).map((k) => setting(k, source, known[source].get(k))))),
        group('heat', 'Heat', [fact('speed', 'Speed of the processor', heat && (slowed ? `held at ${heat.speed} %` : warm ? 'macOS warns of heat' : 'not slowed by heat'), { kind: 'state', state: slowed || warm ? 'warn' : 'good', detail: 'macOS gives no temperature to a program that is not its own: it says when heat slows it.' })]),
      ],
      attention: [
        ...(slowed ? [look(`Heat or power holds the processor at ${heat.speed} % of its speed`)] : warm ? [look('This Mac is hot: macOS warns that it may slow down')] : []), ...batteries.filter((b) => b.drains && b.charge <= 15).map((b) => look(`${b.name} is at ${b.charge} %: plug this Mac in`)),
        ...worn.map((b) => look(`${b.name}: ${b.word && !/^(good|normal)$/i.test(b.word) ? `macOS says "${b.word}"` : `it holds ${b.health} % of what it held when new`}`)),
      ],
    };
  },
};
