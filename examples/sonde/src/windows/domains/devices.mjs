// DEVICES AND DRIVERS, as Windows lists them. It only reads: Device Manager is where a driver is changed.

import { fact, group, look } from '../../facts.mjs';

export default {
  id: 'devices', order: 20, name: 'Devices and drivers', summary: 'Every device, and the driver that holds it',
  read: ({ scanned, system }) => {
    const { devices, drivers, findings } = scanned(); const buses = system.words.buses;
    return {
      groups: [
        group('count', 'In this machine', [fact('devices', 'Devices', devices.length), fact('drivers', 'Drivers that run', drivers.length), fact('wrong', 'That do not work', findings.length, { kind: 'state', state: findings.length > 0 ? 'warn' : 'good' })]),
        ...Object.keys(buses).map((bus) => group(`bus.${bus}`, buses[bus], devices.filter((d) => d.bus === bus).map((d) => fact(`device.${bus}.${d.id}`, d.name, d.driver ?? 'no driver of its own', { kind: 'state', state: d.wrong ? 'warn' : null, detail: [d.maker, d.module].filter(Boolean).join(', ') || null })))).filter((g) => g.facts.length > 0),
      ],
      attention: findings.map((f) => look(`${f.about}: ${f.says[0].toLowerCase()}${f.says.slice(1)}`)),
    };
  },
};
