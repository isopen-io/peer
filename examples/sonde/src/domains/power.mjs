// POWER AND HEAT. A fan, a thermal zone and sys/power/state are read or left alone: nothing here writes them.

import { choices, fact, group, look, placeOf, plain } from '../facts.mjs';
import { temperaturesOf } from '../scan.mjs';

const MANAGERS = ['power-profiles-daemon.service', 'tlp.service', 'tuned.service', 'auto-cpufreq.service'];
const CPU = 'sys/devices/system/cpu';
const same = (lists) => (lists.length === 0 ? [] : lists[0].filter((x) => lists.every((l) => l.includes(x))));

// One choice for every processor: only what all of them list.
const forAll = (m, id, name, help, file, list) => {
  const files = m.list(`${CPU}/cpufreq`).filter((p) => /^policy\d+$/.test(p)).map((p) => `${CPU}/cpufreq/${p}`).filter((p) => m.shown(`${p}/${file}`) !== null);
  return files.length === 0 ? null : { id: `power.${id}`, name, help, kind: 'choice', values: same(files.map((p) => choices(m.shown(`${p}/${list}`)))), files: files.map((p) => `${p}/${file}`), source: `/${CPU}/cpufreq/policy*/${file}`, keep: { tmpfiles: files.map((p) => `${p}/${file}`) }, setBy: MANAGERS };
};
const turbo = (m) => {
  const [file, on, off] = m.there(`${CPU}/intel_pstate/no_turbo`) ? [`${CPU}/intel_pstate/no_turbo`, '0', '1'] : [`${CPU}/cpufreq/boost`, '1', '0'];
  return { id: 'power.turbo', name: 'Turbo', help: 'The processor goes above its usual speed for a while. Off, it is slower, cooler and quieter.', kind: 'toggle', values: [false, true], on, off, files: [file], keep: { tmpfiles: [file] }, setBy: MANAGERS };
};
const supplies = (m, kind) => m.list('sys/class/power_supply').filter((b) => plain(b) && m.text(`sys/class/power_supply/${b}/type`) === kind);
const batteriesOf = (m) => supplies(m, 'Battery').filter((b) => m.text(`sys/class/power_supply/${b}/scope`) !== 'Device').map((b) => {
  const at = `sys/class/power_supply/${b}`; const n = (f) => m.number(`${at}/${f}`); const full = n('energy_full') ?? n('charge_full'); const made = n('energy_full_design') ?? n('charge_full_design');
  return { id: b, at, charge: n('capacity'), status: m.shown(`${at}/status`), cycles: n('cycle_count'), health: full && made ? Math.round((full / made) * 100) : null, start: n('charge_control_start_threshold'), end: n('charge_control_end_threshold') };
});
const thresholds = (m, b) => ['start', 'end'].map((side) => {
  const file = `${b.at}/charge_control_${side}_threshold`;
  return { id: `power.battery.${b.id}.${side}`, name: `${b.id}: ${side === 'start' ? 'charge again under' : 'stop charging at'}`, help: side === 'start' ? 'Plugged in, the battery waits until it is under this before it charges.' : 'A battery that stays plugged in lasts longer when it stops near 80 %.', kind: 'number', values: { min: side === 'start' ? 0 : 1, max: side === 'start' ? 99 : 100, step: 1, unit: '%' }, files: [file],
    check: (v) => (side === 'start' && b.end !== null && v >= b.end ? `it must stay under the end, ${b.end} %` : side === 'end' && b.start !== null && v <= b.start ? `it must stay above the start, ${b.start} %` : null),
    keep: { tmpfiles: [file] }, setBy: ['tlp.service'] };
});
const backlights = (m) => m.list('sys/class/backlight').filter(plain).map((l) => ({ id: `power.backlight.${l}`, name: `Brightness of the screen (${l})`, help: 'Never fully dark: 1 is the least.', kind: 'number', values: { min: 1, max: m.number(`sys/class/backlight/${l}/max_brightness`) ?? 1, step: 1, unit: null }, files: [`${placeOf(m, `sys/class/backlight/${l}`)}/brightness`], source: `/sys/class/backlight/${l}/brightness`, keep: { never: 'systemd gives the screen back its last brightness by itself (systemd-backlight)' } }));
const fans = (m) => m.list('sys/class/hwmon').flatMap((h) => m.list(`sys/class/hwmon/${h}`).map((f) => f.match(/^fan(\d+)_input$/)?.[1]).filter(Boolean).map((n) => fact(`fan.${h}.${n}`, m.shown(`sys/class/hwmon/${h}/fan${n}_label`) ?? `${m.shown(`sys/class/hwmon/${h}/name`) ?? h}, fan ${n}`, m.number(`sys/class/hwmon/${h}/fan${n}_input`), { unit: 'turns a minute', kind: 'gauge', max: m.number(`sys/class/hwmon/${h}/fan${n}_max`) })));

export default {
  id: 'power', order: 40, sets: true, name: 'Power and heat', summary: 'How fast it runs, what it spends, and how warm it gets',
  read: ({ m }) => {
    const batteries = batteriesOf(m); const mains = supplies(m, 'Mains').some((s) => m.number(`sys/class/power_supply/${s}/online`) === 1);
    return {
      groups: [
        group('processor', 'Processor', [], [
          forAll(m, 'governor', 'Governor', 'Who chooses the speed of the processor. "performance" keeps it high, "powersave" lets it fall.', 'scaling_governor', 'scaling_available_governors'),
          forAll(m, 'energy', 'Energy preference', 'Between speed and battery, what the processor should prefer.', 'energy_performance_preference', 'energy_performance_available_preferences'), turbo(m),
          { id: 'power.profile', name: 'Profile of the machine', help: 'What its maker prepared: quieter and cooler, or faster.', kind: 'choice', values: choices(m.shown('sys/firmware/acpi/platform_profile_choices')), files: ['sys/firmware/acpi/platform_profile'], keep: { tmpfiles: ['sys/firmware/acpi/platform_profile'] }, setBy: MANAGERS },
        ]),
        group('battery', 'Battery', batteries.flatMap((b) => [
          fact(`battery.${b.id}`, b.id, b.charge, { unit: '%', kind: 'bar', max: 100, state: b.status === 'Discharging' && b.charge <= 15 ? 'bad' : 'good', detail: b.status }),
          fact(`battery.${b.id}.health`, `${b.id}: what it still holds`, b.health, { unit: '%', kind: 'bar', max: 100, state: b.health < 60 ? 'bad' : b.health < 80 ? 'warn' : 'good', detail: b.cycles ? `after ${b.cycles} charges` : null }),
        ]), batteries.flatMap((b) => thresholds(m, b))),
        group('screen', 'Screen and sleep', [], [...backlights(m), { id: 'power.sleep', name: 'Kind of sleep', help: '"deep" spends the least; "s2idle" wakes sooner.', kind: 'choice', listed: true, values: choices(m.shown('sys/power/mem_sleep')), files: ['sys/power/mem_sleep'], keep: { tmpfiles: ['sys/power/mem_sleep'] }, setBy: ['tlp.service'] }]),
        group('heat', 'Temperatures', temperaturesOf(m).map((t) => fact(`heat.${t.id}`, t.name, Math.round(t.now * 10) / 10, { unit: '°C', kind: 'gauge', max: t.limit, state: t.limit ? (t.now >= t.limit - 10 ? 'bad' : t.now >= t.limit - 20 ? 'warn' : 'good') : null }))),
        group('fans', 'Fans', fans(m)),
      ],
      attention: [
        ...temperaturesOf(m).filter((t) => t.limit && t.now >= t.limit - 10).map((t) => look(`${t.name} is at ${t.now.toFixed(0)} °C, and stops at ${t.limit.toFixed(0)} °C`)),
        ...batteries.filter((b) => b.status === 'Discharging' && b.charge <= 15).map((b) => look(`${b.id} is at ${b.charge} %: plug the machine in`)),
        ...batteries.filter((b) => mains && b.end === 100).map((b) => look(`${b.id} is plugged in and charges to 100 %: stopping at 80 % makes it last longer`, `power.battery.${b.id}.end`)),
        ...batteries.filter((b) => b.health !== null && b.health < 60).map((b) => look(`${b.id} holds ${b.health} % of what it held when new`)),
      ],
    };
  },
};
