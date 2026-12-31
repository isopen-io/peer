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
  const { machine: m } = s; const short = (id) => (id.length > 48 ? `${id.slice(0, 47)}…` : id);
  return [
    [m.name, m.model].filter(Boolean).join(' · ') || 'This machine',
    `  ${[m.processor && `${m.processor}, ${m.cores} threads`, m.memory && `${memory(m.memory.total)} of memory, ${memory(m.memory.free)} free`].filter(Boolean).join(' · ')}`,
    `  ${[m.kernel && `${s.system?.system ?? 'Linux'} ${m.kernel}`, m.up !== null && `up ${lasting(m.up)}`, m.load !== null && `load ${m.load}`].filter(Boolean).join(' · ')}`,
    '', 'To look at', ...(s.findings.length === 0 ? ['  nothing'] : s.findings.flatMap((f) => [`${mark[f.level]} ${f.about}${f.device ? ` (${f.device})` : ''}`, `     ${f.says}`, `     ${f.try}`])),
    '', 'Devices', ...table(['BUS', 'DEVICE', 'DRIVER', 'KEEP', 'WHAT'], s.devices.map((d) => [d.bus, short(d.id), d.driver ?? '-', d.keeps.length > 0 ? 'yes' : '', d.name]), width),
    ...(s.devices.some((d) => d.keeps.length > 0) ? ['  KEEP: the machine leans on it. "sonde unbind" says why, and refuses.'] : []),
    '', 'Temperatures', ...table(['SENSOR', 'NOW', 'LIMIT'], s.temperatures.map((t) => [t.name, `${t.now.toFixed(0)} °C`, t.limit ? `${t.limit.toFixed(0)} °C` : '-']), width),
    '', 'Disks', ...table(['DISK', 'SIZE', 'DRIVER', 'MODEL'], s.disks.map((d) => [d.id, size(d.bytes), d.driver ?? '-', d.name ?? '-']), width),
    '', 'Networks', ...table(['NAME', 'STATE', 'DRIVER', 'RECEIVED', 'SENT'], s.networks.map((n) => [n.id, n.state, n.driver ?? '-', size(n.received ?? 0), size(n.sent ?? 0)]), width),
  ].join('\n');
};
export const driversText = (s, width) => table(['BUS', 'DRIVER', 'MODULE', 'HOLDS', 'COULD TAKE'], s.drivers.map((d) => [d.bus, d.name, d.module ?? 'in the kernel', d.holds.join(' ') || '-', d.could.join(' ') || '-']), width).join('\n');
export const spoken = (v) => (v === true ? 'on' : v === false ? 'off' : v === null || v === undefined ? 'several values' : String(v));
const range = (s) => (Array.isArray(s.values) ? s.values.map(spoken).join(', ') : `${s.values.min} to ${s.values.max}${s.values.unit ? ` ${s.values.unit}` : ''}`);
export const settingsText = (state, width) => state.domains.filter((d) => d.groups.some((g) => g.settings.length > 0)).flatMap((d, i) => [
  ...(i > 0 ? [''] : []), d.name, ...table(['SETTING', 'VALUE', 'LASTS', 'WHAT', 'MAY BE'], d.groups.flatMap((g) => g.settings).map((id) => { const s = state.settings[id]; return [id, `${spoken(s.value)}${s.boot !== s.value ? ` (was ${spoken(s.boot)})` : ''}`, s.lasts, s.name, s.writable ? range(s) : `not now: ${s.why}`]; }), width),
]).join('\n') || '  none';
export const settingText = (s) => [spoken(s.value), `  ${s.id}: ${s.name}. ${s.help}`, `  May be: ${range(s)}${s.writable ? '' : `. Not now: ${s.why}`}`, `  Lasts: ${s.lasts}. When Sonde first saw it: ${spoken(s.boot)}`, `  Read from: ${s.source}`].join('\n');
export const servicesText = (list, width) => table(['SERVICE', 'RUNS', 'STARTS', 'KEEP', 'WHAT'], list.map((u) => [u.unit, u.runs, u.starts, u.leans ? 'yes' : '', u.description || '-']), width).join('\n');
export const attentionText = (domains, width) => { const own = domains.filter((d) => d.id !== 'overview' && d.id !== 'devices').flatMap((d) => d.attention.map((a) => [d.name, a.text])); return own.length === 0 ? [] : ['', 'And in its settings', ...table(['PART', 'WHAT'], own, Math.max(width, 160))]; };
const change = (a) => (a.verb === 'set' ? `${spoken(a.was)} to ${spoken(a.now)}` : a.verb === 'service' ? `${a.was} to ${a.now}` : a.driver);
export const actionsText = (list, width) => table(['WHEN', 'ACTION', 'ID', 'ON', 'WHAT', 'STATE'], list.map((a) => [a.at.slice(0, 19).replace('T', ' '), `${a.undoes ? 'undo: ' : ''}${a.do ?? a.verb}`, a.id.slice(0, 8), a.unit ?? a.setting ?? `${a.bus} ${a.device}`, change(a), `${a.state}${a.undone ? ', undone' : ''}${a.kept && !a.keptWhy ? ', kept' : ''}${a.why ? `: ${a.why}` : ''}`]), width).join('\n');
// How the time to answer ended, for whoever looks next.
const unseen = (why) => `what was there was asked back, and Sonde did not see how it ended${why ? `: ${why}` : ''}`;
const near = (now, was) => `it is ${spoken(now)} now, and was ${spoken(was)} before`;
const unnoted = (r) => (r.unnoted ? `, though it could not be noted: ${r.unnoted}` : '');
export const settledText = (r) => {
  const it = `${r.name ?? r.unit ?? 'a change'} waited for "Keep it?"`; if (r.restarted) return `${it}, and ${r.refused[0]}`;
  return `${it} and nobody answered${r.later ? ': it cannot go back yet, and Sonde tries again' : r.refused ? `. It was not put back: ${r.refused[0]}` : r.state === 'unknown' ? `: ${unseen(r.why)}` : r.now !== r.value ? `: ${near(r.now, r.value)}` : `: what was there was put back${unnoted(r)}`}`;
};
// The same for the terminal that asked, when it is the one that puts back.
export const backText = (r) => (r.later ? `Not put back yet: ${r.refused[0]}. Sonde tries again until it can` : r.asWas ? 'No yes: it is as it was before' : r.refused ? `No yes, and not put back: ${r.refused[0]}` : `No yes: ${r.state === 'unknown' ? unseen(r.why) : r.now !== r.value ? near(r.now, r.value) : `what was there is back${unnoted(r)}`}`);
// And when somebody else was first: what the actions file says became of it.
export const fateText = ({ is, entry, back }) => {
  if (is === 'answered') return 'It was answered elsewhere: it stays';
  if (is === 'over') return `No yes: ${entry.why ?? 'it no longer waits'}`;
  if (is === 'undone') return `No yes: ${back?.state === 'interrupted' ? 'what was there is being put back, and "sonde actions" says how it ends' : back?.state === 'unknown' ? unseen(back.why) : back && back.now !== entry.was ? near(back.now, entry.was) : 'what was there is back'}`;
  if (is === 'failed') return 'It changed nothing';
  return 'It is not said to stay: what was there comes back when the 60 seconds are over';
};
