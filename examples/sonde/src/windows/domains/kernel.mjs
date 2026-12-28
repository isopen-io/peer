// WINDOWS ITSELF: its version, its memory, the drivers that run in it. It only reads.

import { fact, group, memory, size } from '../../facts.mjs';
import { dateIn } from '../asks.mjs';
import { storageOf, systemOf, tidy } from '../scan.mjs';

const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
export default {
  id: 'kernel', order: 30, name: 'Windows', summary: 'Its version, its memory, and the drivers that run in it',
  read: ({ m, scanned }) => {
    const { os, version, cpu, sticks } = systemOf(m); const { machine, drivers } = scanned(); const started = dateIn(os?.[0]?.LastBootUpTime); const [c] = cpu ?? []; const swap = storageOf(m).swap ?? [];
    return {
      groups: [
        group('about', 'This Windows', [
          fact('version', 'Version', machine.kernel && `Windows ${machine.kernel}`), fact('kind', 'Kind', { Client: 'for a person', Server: 'for a server' }[version?.[0]?.InstallationType] ?? tidy(version?.[0]?.InstallationType), { detail: tidy(os?.[0]?.OSArchitecture) }),
          fact('started', 'Started', started && started.toISOString().slice(0, 16).replace('T', ' '), { detail: started && 'In universal time. With "fast startup", switching the machine off does not start Windows anew.' }),
        ]),
        group('memory', 'Processor and memory', [
          fact('processor', 'Processor', machine.processor, { detail: [c?.NumberOfCores && plural(cpu.reduce((t, x) => t + (x.NumberOfCores ?? 0), 0), 'core'), machine.cores && plural(machine.cores, 'thread'), c?.MaxClockSpeed && `${(c.MaxClockSpeed / 1000).toFixed(1)} GHz`].filter(Boolean).join(', ') }),
          fact('sticks', 'Memory', (sticks ?? []).map((s) => [tidy(s.DeviceLocator), memory(Number(s.Capacity) || 0), s.Speed && `${s.Speed} MT/s`].filter(Boolean).join(', ')), { kind: 'list' }),
          ...swap.map((p) => fact(`swap.${p.Name}`, 'Page file', p.CurrentUsage * 1024 ** 2 === 0 ? 'not used now' : `${size(p.CurrentUsage * 1024 ** 2)} used`, { detail: `${p.Name}, ${size((p.AllocatedBaseSize ?? 0) * 1024 ** 2)}` })),
        ]),
        group('modules', 'Drivers that run', drivers.map((d) => fact(`module.${d.name}`, d.name, d.holds.length > 0 ? d.holds : 'no device of its own', { kind: d.holds.length > 0 ? 'list' : 'text', detail: d.module }))),
      ],
      attention: [],
    };
  },
};
