// DEVICES AND DRIVERS: what scan.mjs sees, and the two actions of control.mjs, bind and unbind.

import { backwards, entryOf, holder, plan, play } from '../control.mjs';
import { fact, group, look } from '../facts.mjs';

const act = (ctx, asked) => {
  const p = plan(ctx.m, asked);
  if (p.refused) return { ...p, ...(p.risky ? { confirm: p.device.id } : {}) };
  return { ...p, setting: null, name: p.device.name, writes: [p.write], leans: p.risks, undoable: true, entry: entryOf(p), act: () => play(ctx.m, p, ctx.played), after: () => ({ now: holder(ctx.m, p.device) }) };
};

export default {
  id: 'devices', order: 20, sets: true, name: 'Devices and drivers', summary: 'Every device, and the driver that holds it',
  acts: { bind: act, unbind: act },
  backwards: (a, knows) => backwards(a, knows),
  read: ({ scanned }) => {
    const { devices, drivers, findings } = scanned(); const wanted = new Set(findings.map((f) => f.device));
    return {
      groups: [
        group('count', 'In this machine', [fact('devices', 'Devices', devices.length), fact('drivers', 'Drivers', drivers.length), fact('free', 'Without a driver', devices.filter((d) => !d.driver).length, { detail: 'Some need none: a bridge, a block of memory.' })]),
        ...['pci', 'usb', 'virtio', 'platform'].map((bus) => group(`bus.${bus}`, { pci: 'PCI', usb: 'USB', virtio: 'Virtual', platform: 'Parts of the board' }[bus], devices.filter((d) => d.bus === bus).map((d) => fact(`device.${bus}.${d.id}`, d.name, d.driver ?? 'no driver', { kind: 'state', state: !d.driver && wanted.has(`${d.bus} ${d.id}`) ? 'warn' : null, detail: [d.id, d.maker, d.keeps.length > 0 && 'in use'].filter(Boolean).join(', ') })))).filter((g) => g.facts.length > 0),
      ],
      attention: findings.filter((f) => f.device).map((f) => look(`${f.about}: ${f.says[0].toLowerCase()}${f.says.slice(1)}`)),
    };
  },
};
