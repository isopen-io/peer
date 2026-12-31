// MACOS ITSELF: its version, its memory, its extensions and its parameters. All are shown; only the named ones below are
// ever written, and macOS forgets them when it restarts.

import { fact, group, look, memory } from '../../facts.mjs';
import { sysctlsOf } from '../scan.mjs';

const FORGETS = { never: 'macOS reads no file of parameters when it starts, so it forgets this one' };
const sysctl = (id, name, help, key, values) => ({ id: `kernel.${id}`, name, help, kind: 'number', values: { step: 1, unit: null, ...values }, files: [`sysctl/${key}`], source: `sysctl ${key}`, keep: FORGETS, run: (text) => ['sysctl', `${key}=${text}`] });
// Under what is open now, the next file would be refused to every program.
const least = (s) => Math.max(12_288, Math.ceil(((Number(s.get('kern.num_files')) || 0) * 1.5) / 1024) * 1024);
// What names a person or this very machine, or holds a secret, is not shown.
const PRIVATE = /uuid|serial|secret|passw|hostname|domainname|bootargs|macaddr/i;
const PRESSURE = { 1: ['normal', 'good'], 2: ['high', 'warn'], 4: ['critical', 'bad'] };
const megabytes = (text, word) => { const x = text?.match(new RegExp(`${word} = ([\\d.]+)M`)); return x ? Number(x[1]) * 1024 ** 2 : null; };

export default {
  id: 'kernel', order: 30, sets: true, name: 'macOS', summary: 'Its version, its memory, its extensions and its parameters',
  read: ({ m, scanned }) => {
    const s = sysctlsOf(m); const { machine, modules } = scanned(); const swap = s.get('vm.swapusage'); const used = megabytes(swap, 'used'); const [level, tone] = PRESSURE[s.get('kern.memorystatus_vm_pressure_level')] ?? []; const outside = modules.filter((x) => x.outside);
    const limits = [['files', 'Open files, at most', 'How many files the whole machine may hold open.', 'kern.maxfiles', { min: least(s), max: 10_000_000 }], ['files_each', 'Open files of one program, at most', 'Editors, builds and servers may need many.', 'kern.maxfilesperproc', { min: 10_240, max: 10_000_000 }], ['waiting', 'Connections that wait, at most', 'How many may wait for a server on this Mac to answer. 128 is the choice of macOS.', 'kern.ipc.somaxconn', { min: 128, max: 32_767 }]];
    return {
      groups: [
        group('about', 'This macOS', [
          fact('version', 'Version', machine.kernel && `macOS ${machine.kernel}`), fact('darwin', 'Kernel', s.get('kern.osrelease') && `Darwin ${s.get('kern.osrelease')}`, { detail: s.get('hw.optional.arm64') === '1' ? 'Apple silicon' : 'Intel' }),
          fact('virtual', 'Runs on', s.get('kern.hv_vmm_present') === '1' ? 'a virtual machine' : 'its own hardware'),
        ]),
        group('memory', 'Memory', [
          level && fact('pressure', 'Memory pressure', level, { kind: 'state', state: tone }),
          fact('swap', 'Swap', used === null ? null : used === 0 ? 'not used' : `${memory(used)} used`, { detail: swap?.includes('encrypted') ? 'encrypted on the disk' : null }),
        ]),
        group('limits', 'Limits', [], limits.map((x) => sysctl(...x))),
        group('modules', 'Kernel extensions', modules.map((x) => fact(`module.${x.name}`, x.name, x.version, { detail: [x.outside ? 'not from Apple' : null, x.uses > 0 && `used by ${x.uses}`].filter(Boolean).join(', ') || null }))),
        group('parameters', 'Every parameter', [...s].filter(([k]) => !PRIVATE.test(k)).map(([k, v]) => fact(`parameter.${k}`, k, v.length > 400 ? `${v.slice(0, 399)}…` : v || 'empty'))),
      ],
      attention: [...(tone === 'warn' || tone === 'bad' ? [look(tone === 'warn' ? 'Memory runs short' : 'Memory is almost gone: macOS may end programs')] : []), ...(outside.length > 0 ? [look(`Kernel extensions that are not from Apple are loaded: ${outside.map((x) => x.name).join(', ')}`)] : [])],
    };
  },
};
