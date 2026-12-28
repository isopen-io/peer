// DEVICES of a Mac: what is in it and what is plugged in it. macOS gives each its driver by itself: Sonde only reads.

import { fact, group, look } from '../../facts.mjs';

export default {
  id: 'devices', order: 20, name: 'Devices', summary: 'What is in this Mac, and what is connected to it',
  read: ({ scanned, system }) => {
    const { devices, modules, findings } = scanned(); const buses = system.words.buses;
    return {
      groups: [
        group('count', 'In this Mac', [fact('devices', 'Devices', devices.length), fact('extensions', 'Kernel extensions', modules.length), fact('outside', 'Extensions of others than Apple', modules.filter((x) => x.outside).length)]),
        ...Object.keys(buses).map((bus) => group(`bus.${bus}`, buses[bus], devices.filter((d) => d.bus === bus).map((d) => fact(`device.${bus}.${d.id}`, d.name, d.what, { kind: 'state', detail: [d.maker, d.module].filter(Boolean).join(', ') || null })))).filter((g) => g.facts.length > 0),
      ],
      attention: findings.map((f) => look(`${f.about}: ${f.says[0].toLowerCase()}${f.says.slice(1)}`)),
    };
  },
};
