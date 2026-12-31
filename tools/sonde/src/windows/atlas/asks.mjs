// WHAT THE ATLAS ASKS WINDOWS, beside what the domains already ask: what runs, who talks to whom, and where the memory
// goes. The same classes for everybody, and no word a program was started with: the property that holds them is not named.

import { dateIn, from, parts, script } from '../asks.mjs';

export const PEOPLE = script({ all: from('$v', 'Win32_Process', 'ProcessId ParentProcessId Name ExecutablePath WorkingSetSize PrivatePageCount ThreadCount HandleCount CreationDate KernelModeTime UserModeTime') });
export const TALKS = script({ tcp: from('$n', 'MSFT_NetTCPConnection', 'LocalAddress LocalPort RemoteAddress RemotePort State OwningProcess'), udp: from('$n', 'MSFT_NetUDPEndpoint', 'LocalAddress LocalPort OwningProcess') });
export const MEMORY = script({ perf: from('$v', 'Win32_PerfRawData_PerfOS_Memory', 'FreeAndZeroPageListBytes StandbyCacheCoreBytes StandbyCacheNormalPriorityBytes StandbyCacheReserveBytes ModifiedPageListBytes PoolNonpagedBytes PoolPagedResidentBytes SystemCodeResidentBytes SystemDriverResidentBytes CommittedBytes CommitLimit'), swap: from('$v', 'Win32_PageFileUsage', 'Name AllocatedBaseSize CurrentUsage') });

const n = (x) => (Number.isFinite(Number(x)) && x !== null ? Number(x) : 0); const PER_SECOND = 1e7;
// → Map(pid → process). Its own memory is what no other can use, in memory or not.
export const peopleIn = (text, at) => new Map((parts(text).all ?? []).filter((p) => Number.isInteger(p.ProcessId) && p.ProcessId !== 0).map((p) => {
  const born = dateIn(p.CreationDate); const name = String(p.Name ?? '').replace(/[\p{C}]+/gu, ' ').replace(/\.exe$/i, '') || 'unnamed'; const exe = typeof p.ExecutablePath === 'string' && p.ExecutablePath ? p.ExecutablePath : null;
  return [p.ProcessId, { pid: p.ProcessId, parent: p.ParentProcessId, name, exe, kernel: p.ProcessId === 4, family: familyOf(exe, name), threads: n(p.ThreadCount), handles: n(p.HandleCount), bytes: n(p.PrivatePageCount), resident: n(p.WorkingSetSize), spent: (n(p.KernelModeTime) + n(p.UserModeTime)) / PER_SECOND, born: born?.getTime() ?? null, up: born ? Math.max(0, (at - born.getTime()) / 1000) : null, cpu: 0 }];
}));
// What came with Windows is one family; anything else is the program itself.
export const familyOf = (exe, name) => (exe === null || /^[A-Z]:\\Windows\\/i.test(exe) ? 'Windows' : name);
const LISTENS = 2; const ESTABLISHED = 5; const PASSING = [1, 11, 100]; const EVERY = /^(0\.0\.0\.0|::)$/;
const end = (host, port) => ({ host: EVERY.test(host) ? '*' : String(host).replace(/%\w+$/, ''), port: String(port) });
export const talksIn = (text, people) => {
  const { tcp, udp } = parts(text); const of = (t, protocol, state, there) => ({ protocol, state, here: end(t.LocalAddress, t.LocalPort), there, p: people.get(t.OwningProcess) ?? null, user: 'another user' });
  return [...(tcp ?? []).filter((t) => !PASSING.includes(t.State)).map((t) => of(t, 'TCP', t.State === LISTENS ? 'LISTEN' : t.State === ESTABLISHED ? 'ESTABLISHED' : 'OTHER', t.State === LISTENS ? null : end(t.RemoteAddress, t.RemotePort))), ...(udp ?? []).map((t) => of(t, 'UDP', 'LISTEN', null))];
};
export const memoryIn = (text) => { const { perf, swap } = parts(text); const p = perf?.[0]; return { told: Boolean(p), of: (...names) => names.reduce((s, k) => s + n(p?.[k]), 0), swap: (swap ?? []).map((x) => ({ path: x.Name, total: n(x.AllocatedBaseSize) * 1024 ** 2, used: n(x.CurrentUsage) * 1024 ** 2 })) }; };
