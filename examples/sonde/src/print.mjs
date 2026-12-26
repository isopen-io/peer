// WHAT THE TERMINAL SHOWS: plain text, columns that fit, no colour that carries a meaning alone.

const wide = (rows) => rows[0].map((_, i) => Math.max(...rows.map((r) => String(r[i]).length)));
export const table = (head, rows, width = 100) => {
  if (rows.length === 0) return ['  none'];
  const all = [head, ...rows]; const sizes = wide(all); const last = sizes.length - 1;
  const room = Math.max(20, width - 2 - sizes.slice(0, last).reduce((t, s) => t + s + 2, 0));
  const cut = (t) => (t.length > room ? `${t.slice(0, room - 1)}…` : t);
  return all.map((r) => `  ${r.map((c, i) => (i === last ? cut(String(c)) : String(c).padEnd(sizes[i]))).join('  ')}`.trimEnd());
};
export const size = (bytes) => { const units = ['B', 'kB', 'MB', 'GB', 'TB']; let n = bytes; let i = 0; while (n >= 1000 && i < 4) { n /= 1000; i += 1; } return `${n >= 100 || i === 0 ? n.toFixed(0) : n.toFixed(1)} ${units[i]}`; };
// Memory is counted in powers of two, as it is sold.
export const memory = (bytes) => `${(bytes / 1024 ** 3).toFixed(1)} GiB`;
export const lasting = (seconds) => { const d = Math.floor(seconds / 86400); const h = Math.floor((seconds % 86400) / 3600); return d > 0 ? `${d} d ${h} h` : h > 0 ? `${h} h ${Math.floor((seconds % 3600) / 60)} min` : `${Math.floor(seconds / 60)} min`; };
const mark = { serious: '!!', warning: ' !', note: ' ·' };

export const scanText = (s, width) => {
  const { machine: m } = s;
  return [
    [m.name, m.model].filter(Boolean).join(' · ') || 'This machine',
    `  ${[m.processor && `${m.processor}, ${m.cores} threads`, m.memory && `${memory(m.memory.total)} of memory, ${memory(m.memory.free)} free`].filter(Boolean).join(' · ')}`,
    `  ${[m.kernel && `Linux ${m.kernel}`, m.up !== null && `up ${lasting(m.up)}`, m.load !== null && `load ${m.load}`].filter(Boolean).join(' · ')}`,
    '', 'To look at', ...(s.findings.length === 0 ? ['  nothing'] : s.findings.flatMap((f) => [`${mark[f.level]} ${f.about}${f.device ? ` (${f.device})` : ''}`, `     ${f.says}`, `     ${f.try}`])),
    '', 'Devices', ...table(['BUS', 'DEVICE', 'DRIVER', 'KEEP', 'WHAT'], s.devices.map((d) => [d.bus, d.id, d.driver ?? '-', d.keeps.length > 0 ? 'yes' : '', d.name]), width),
    ...(s.devices.some((d) => d.keeps.length > 0) ? ['  KEEP: the machine leans on it. "sonde unbind" says why, and refuses.'] : []),
    '', 'Temperatures', ...table(['SENSOR', 'NOW', 'LIMIT'], s.temperatures.map((t) => [t.name, `${t.now.toFixed(0)} °C`, t.limit ? `${t.limit.toFixed(0)} °C` : '-']), width),
    '', 'Disks', ...table(['DISK', 'SIZE', 'DRIVER', 'MODEL'], s.disks.map((d) => [d.id, size(d.bytes), d.driver ?? '-', d.name ?? '-']), width),
    '', 'Networks', ...table(['NAME', 'STATE', 'DRIVER', 'RECEIVED', 'SENT'], s.networks.map((n) => [n.id, n.state, n.driver ?? '-', size(n.received ?? 0), size(n.sent ?? 0)]), width),
  ].join('\n');
};
export const driversText = (s, width) => table(['BUS', 'DRIVER', 'MODULE', 'HOLDS', 'COULD TAKE'], s.drivers.map((d) => [d.bus, d.name, d.module ?? 'in the kernel', d.holds.join(' ') || '-', d.could.join(' ') || '-']), width).join('\n');
export const actionsText = (list, width) => table(['WHEN', 'ACTION', 'DEVICE', 'DRIVER', 'STATE'], list.map((a) => [a.at.slice(0, 19).replace('T', ' '), `${a.undoes ? 'undo: ' : ''}${a.verb}`, `${a.bus} ${a.device}`, a.driver, `${a.state}${a.undone ? ', undone' : ''}${a.why ? `: ${a.why}` : ''}`]), width).join('\n');
