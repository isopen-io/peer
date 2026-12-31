// AN OBJECT IN A TERMINAL: what it is, what it is made of, and the words to type to go to the next one.

const UNIT = [['TiB', 1024 ** 4], ['GiB', 1024 ** 3], ['MiB', 1024 ** 2], ['KiB', 1024]];
const ROOM = [['TB', 1e12], ['GB', 1e9], ['MB', 1e6], ['kB', 1e3]];
const sizeText = (n, units) => { const u = units.find(([, x]) => n >= x); return u ? `${(n / u[1]).toFixed(1)} ${u[0]}` : `${n} B`; };
const time = (s) => (s >= 86400 ? `${Math.floor(s / 86400)} d ${Math.floor((s % 86400) / 3600)} h` : s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : `${Math.floor(s / 60)} min`);
export const valueText = (value, unit) => (unit === 'memory' ? sizeText(value, UNIT) : unit === 'bytes' ? sizeText(value, ROOM) : unit === 'seconds' ? time(value) : unit === 'date' ? String(value).slice(0, 16).replace('T', ' ') : unit === 'count' ? value.toLocaleString('en') : typeof value === 'number' ? `${Number(value.toFixed(1))}${unit ? ` ${unit}` : ''}` : `${value}${unit ? ` ${unit}` : ''}`);
// A file may have a name that would move the cursor.
const safe = (t) => String(t ?? '').replace(/\p{C}/gu, '?'); const cut = (t, n) => (t.length > n ? `${t.slice(0, n - 1)}…` : t); const MOST = 20;

export const objectText = (o, width = 120) => {
  const wide = Math.max(60, width); const [m] = o.measures; const top = Math.max(1, ...o.parts.map((p) => p.weights[m?.id] ?? 0)); const line = (t) => cut(safe(t), wide);
  return [
    line(`${o.name}: ${o.what}`), ...(o.road.length > 0 ? [line(`  in ${o.road.map((r) => r.name).join(' / ')}`)] : []), '',
    ...o.facts.map((f) => line(`  ${f.name}: ${valueText(f.value, f.unit)}`)),
    ...(o.parts.length > 0 ? ['', `${m.name}${o.counting ? ', still being counted' : ''}`, ...o.parts.slice(0, MOST).map((p) => { const n = p.weights[m.id] ?? 0; return line(`  ${'█'.repeat(Math.round((n / top) * 12)).padEnd(12, '·')} ${(m.unit ? valueText(n, m.unit) : '').padStart(m.unit ? 10 : 0)}  ${p.name}${p.key ? `  → ${p.key}` : ''}`); }), ...(o.count > MOST ? [`  and ${o.count - MOST} more`] : [])] : []),
    ...o.doors.flatMap((d) => ['', d.name, ...d.items.slice(0, 8).map((i) => line(`  ${i.name}${i.times > 1 ? ` (${i.times})` : ''}  → ${i.key}`)), ...(d.count > 8 ? [`  and ${d.count - 8} more`] : [])]),
    ...(o.notes.length > 0 ? ['', ...o.notes.map((n) => safe(n))] : []), ...(o.doors.length > 0 || o.parts.some((p) => p.key) ? ['', 'Go to one of them: sonde look <object>'] : []),
  ].join('\n');
};
