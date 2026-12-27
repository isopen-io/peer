// THE KERNEL: its version, its modules, and its parameters. All are shown; only the named ones below are ever written.

import { choices, fact, group, look } from '../facts.mjs';
import { once } from '../names.mjs';
import { modulesOf } from '../scan.mjs';

const TAINT = { 0: 'a closed module', 1: 'a module loaded by force', 4: 'a hardware error', 7: 'the kernel failed once (oops)', 9: 'a warning of the kernel', 12: 'a module from outside the kernel', 13: 'a module that is not signed', 14: 'a processor that stayed stuck' };
const taintOf = (m) => { const n = m.number('proc/sys/kernel/tainted'); return n === null ? null : { n, why: Object.entries(TAINT).filter(([bit]) => Math.floor(n / 2 ** Number(bit)) % 2 === 1).map(([, w]) => w) }; };

// Every file under proc/sys, but the one folder that mounts something when it is opened.
const parametersOf = (m, at = 'proc/sys', depth = 0) => (depth > 8 || at === 'proc/sys/fs/binfmt_misc' ? [] : m.list(at).flatMap((name) => { const path = `${at}/${name}`; return m.folder(path) ? parametersOf(m, path, depth + 1) : [path]; }));
const parameterFacts = (m) => parametersOf(m).map((path) => { const text = m.shown(path); const name = path.slice(9); return text === null ? null : fact(`parameter.${name}`, name.replaceAll('/', '.'), text.length > 400 ? `${text.slice(0, 399)}…` : text || 'empty'); });

const moduleFacts = (m) => {
  const loaded = new Map(modulesOf(m).map((x) => [x.name, x]));
  return [...new Set([...loaded.keys(), ...m.list('sys/module').filter((n) => m.list(`sys/module/${n}/parameters`).length > 0)])].sort().map((n) => {
    const x = loaded.get(n); const given = m.list(`sys/module/${n}/parameters`).map((p) => [p, m.shown(`sys/module/${n}/parameters/${p}`)]).filter(([, v]) => v !== null).map(([p, v]) => `${p} = ${v || 'empty'}`);
    return fact(`module.${n}`, n, given, { kind: 'list', detail: [x ? 'loaded' : 'in the kernel', x?.outside && 'from outside the kernel', x?.closed && 'closed licence'].filter(Boolean).join(', ') });
  });
};

const sysctl = (id, name, help, key, kind, values, more = {}) => ({ id: `kernel.${id}`, name, help, kind, values, files: [`proc/sys/${key.replaceAll('.', '/')}`], keep: { sysctl: key }, ...more });
const number = (min, max, step = 1, unit = null) => ({ min, max, step, unit });
const TOGGLE = [false, true];

// A ratio reads 0 when a number of bytes is used in its place, and writing it would drop that number for good.
const ratio = (m, which) => ((m.number(`proc/sys/vm/${which}_bytes`) ?? 0) > 0 ? `vm.${which}_bytes is used in its place, and writing this would drop it` : null);
// Asking for another discipline makes the kernel load a module: only those that are there are offered.
const disciplines = (m) => {
  const release = m.text('proc/sys/kernel/osrelease') ?? ''; const now = m.shown('proc/sys/net/core/default_qdisc');
  const builtIn = /^[\w.+-]+$/.test(release) ? once(m, `lib/modules/${release}/modules.builtin`, (t) => t) ?? '' : '';
  return ['fq_codel', 'fq', 'cake', 'sfq', 'pfifo_fast'].filter((q) => q === now || q === 'pfifo_fast' || m.there(`sys/module/sch_${q}`) || builtIn.includes(`/sch_${q}.ko`));
};

const memory = (m) => [
  sysctl('swappiness', 'Swappiness', 'How willingly memory is moved to swap. A low value keeps programs in memory longer.', 'vm.swappiness', 'number', number(0, 200)),
  sysctl('dirty_ratio', 'Unwritten data, at most', 'The part of memory that may hold data not yet on disk before a program that writes has to wait.', 'vm.dirty_ratio', 'number', number(1, 100, 1, '%'), { stuck: ratio(m, 'dirty') }),
  sysctl('dirty_background_ratio', 'Unwritten data, before writing starts', 'The part of memory that may hold such data before the kernel writes it in the background.', 'vm.dirty_background_ratio', 'number', number(0, 100, 1, '%'), { stuck: ratio(m, 'dirty_background') }),
  sysctl('cache_pressure', 'Cache pressure', 'How quickly the kernel forgets the names of files when it needs memory. 100 is its own choice.', 'vm.vfs_cache_pressure', 'number', number(1, 1000)),
];
const network = (m) => [
  sysctl('ipv4_forwarding', 'Forward IPv4', 'This machine passes on what is not for it, as a router does. Containers and virtual machines need it.', 'net.ipv4.ip_forward', 'toggle', TOGGLE, { holds: true }),
  sysctl('ipv6_forwarding', 'Forward IPv6', 'The same for IPv6. Turned on, the machine may stop taking its own way out from the router.', 'net.ipv6.conf.all.forwarding', 'toggle', TOGGLE, { holds: true, risk: 'careful' }),
  sysctl('congestion_control', 'Congestion control', 'How new connections find the speed the network can carry.', 'net.ipv4.tcp_congestion_control', 'choice', choices(m.shown('proc/sys/net/ipv4/tcp_available_congestion_control'))),
  sysctl('queue_discipline', 'Queue discipline', 'How packets wait their turn on interfaces that come up from now on.', 'net.core.default_qdisc', 'choice', disciplines(m)),
];
const files = () => [
  sysctl('inotify_watches', 'Watched files, at most', 'How many files the programs of one person may watch. Editors and builds need many.', 'fs.inotify.max_user_watches', 'number', number(8192, 16_777_216)),
  sysctl('inotify_instances', 'Watchers, at most', 'How many programs of one person may watch files at once.', 'fs.inotify.max_user_instances', 'number', number(128, 65_536)),
  sysctl('file_handles', 'Open files, at most', 'How many files the whole machine may hold open.', 'fs.file-max', 'number', number(65_536, Number.MAX_SAFE_INTEGER), { also: ['9223372036854775807'] }),
];
const safety = () => [
  sysctl('sysrq', 'SysRq keys', 'What the emergency keys may do: 0 nothing, 1 everything, or the sum of what is allowed.', 'kernel.sysrq', 'number', number(0, 511)),
  sysctl('dmesg_restrict', 'Kernel messages for root only', 'Other people cannot read what the kernel says.', 'kernel.dmesg_restrict', 'toggle', TOGGLE),
  sysctl('kptr_restrict', 'Hide the kernel\'s addresses', '0 shows them, 1 hides them from everyone but root, 2 hides them from all.', 'kernel.kptr_restrict', 'number', number(0, 2)),
  sysctl('perf_event_paranoid', 'Limits on measuring', 'What a person who is not root may measure: -1 everything, 4 nothing where the kernel knows it.', 'kernel.perf_event_paranoid', 'number', number(-1, 4)),
];

export default {
  id: 'kernel', order: 30, sets: true, name: 'Kernel', summary: 'Its version, its modules and its parameters',
  read: ({ m }) => {
    const taint = taintOf(m);
    return {
      groups: [
        group('about', 'This kernel', [
          fact('version', 'Version', m.shown('proc/sys/kernel/osrelease'), { detail: m.shown('proc/version') }),
          fact('command_line', 'Boot command line', m.shown('proc/cmdline')),
          taint && fact('taint', 'Taint', taint.n === 0 ? 'none' : taint.why.join(', ') || `mark ${taint.n}`, { kind: 'state', state: taint.n === 0 ? 'good' : 'warn', detail: taint.n === 0 ? null : 'Kernel developers ask for a kernel without it before they read a report.' }),
        ]),
        group('memory', 'Memory', [], memory(m)), group('network', 'Network', [], network(m)), group('files', 'Files', [], files()), group('safety', 'What others may see and do', [], safety()),
        group('modules', 'Modules and their parameters', moduleFacts(m)),
        group('parameters', 'Every parameter', parameterFacts(m)),
      ],
      attention: taint?.why.some((w) => /failed once|hardware error|stuck/.test(w)) ? [look(`The kernel reported ${taint.why.join(', ')} since it started`)] : [],
    };
  },
};
