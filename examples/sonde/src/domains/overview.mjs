// THE OVERVIEW: what every other domain wants looked at, in one list, and the gauges that move. It sets nothing.

import { fact, group, lasting, memory } from '../facts.mjs';

// What can stop the machine or lose something comes first; what is only good to know, last.
const RANK = ['power', 'storage', 'services', 'network', 'devices', 'kernel', 'identity', 'history'];
const rank = (d) => (RANK.includes(d.id) ? RANK.indexOf(d.id) : RANK.length);

export default {
  id: 'overview', order: 10, after: true, name: 'Overview', summary: 'This machine, and what to look at first',
  read: ({ scanned, system }, others) => {
    const { machine: x, temperatures } = scanned(); const used = x.memory && x.memory.total - x.memory.free; const hot = temperatures.filter((t) => t.limit).sort((a, b) => b.now / b.limit - a.now / a.limit)[0];
    const part = used && Math.round((used / x.memory.total) * 100); const load = x.load !== null && x.cores > 0 ? x.load / x.cores : null;
    const from = (id, test) => others.find((d) => d.id === id)?.groups.flatMap((g) => g.facts).filter(test) ?? [];
    return {
      groups: [
        group('machine', 'This machine', [fact('name', 'Name', x.name), fact('model', 'Model', x.model), fact('processor', 'Processor', x.processor, { detail: x.cores ? `${x.cores} threads` : null }), fact('kernel', system.id === 'linux' ? 'Kernel' : 'System', x.kernel && `${system.words.system} ${x.kernel}`), fact('up', 'Up for', x.up === null ? null : lasting(x.up))]),
        group('live', 'Now', [
          fact('memory', 'Memory used', part, { unit: '%', kind: 'gauge', max: 100, state: part >= 95 ? 'bad' : part >= 85 ? 'warn' : 'good', detail: x.memory && `${memory(used)} of ${memory(x.memory.total)}` }),
          fact('load', 'Load', x.load, { kind: 'gauge', max: x.cores || null, state: load === null ? null : load > 2 ? 'bad' : load > 1 ? 'warn' : 'good', detail: x.cores ? `${x.cores} is every thread at work` : null }),
          hot && fact('heat', 'Hottest part', Math.round(hot.now * 10) / 10, { unit: '°C', kind: 'gauge', max: hot.limit, state: hot.now >= hot.limit - 10 ? 'bad' : hot.now >= hot.limit - 20 ? 'warn' : 'good', detail: hot.name }),
          ...from('storage', (f) => f.id.startsWith('mount.') && f.kind === 'bar').sort((a, b) => b.value - a.value).slice(0, 2).map((f) => ({ ...f, name: `Disk space used on ${f.name}` })),
          ...from('power', (f) => /^battery\.[^.]+$/.test(f.id)).map((f) => ({ ...f, name: f.name.startsWith('Battery') ? f.name : `Battery (${f.name})` })),
        ]),
      ],
      attention: others.toSorted((a, b) => rank(a) - rank(b)).flatMap((d) => d.attention.map((a) => ({ ...a, domain: d.id }))),
    };
  },
};
