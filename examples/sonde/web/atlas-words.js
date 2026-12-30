// HOW A MEASURE IS SAID, with its unit. The console of Peer says those of an atlas with this same file.

const NARROW = '\u00a0';
const number = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
// The kernel's way to say that there is no limit.
const ENDLESS = '9223372036854775807';

export const spoken = (v, unit = null) => {
  if (v === true) return 'on'; if (v === false) return 'off'; if (v === null || v === undefined || v === '') return 'several values';
  if (String(v) === ENDLESS) return 'no limit';
  const text = typeof v === 'number' ? number.format(v) : String(v);
  return unit ? `${text}${NARROW}${unit}` : text;
};

export const size = (bytes) => { const units = ['B', 'kB', 'MB', 'GB', 'TB']; let n = bytes ?? 0; let i = 0; while (n >= 1000 && i < 4) { n /= 1000; i += 1; } return `${n >= 100 || i === 0 ? n.toFixed(0) : n.toFixed(1)}${NARROW}${units[i]}`; };
const BINARY = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
const held = (bytes) => { let n = bytes; let i = 0; while (n >= 1024 && i < 4) { n /= 1024; i += 1; } return `${n >= 100 || i === 0 ? n.toFixed(0) : n.toFixed(1)}${NARROW}${BINARY[i]}`; };
export const lasting = (t) => { const d = Math.floor(t / 86400); const o = Math.floor((t % 86400) / 3600); const m = Math.floor((t % 3600) / 60); return d ? `${d} d ${o} h` : o ? `${o} h ${m} min` : `${m} min`; };
// A measure of an object of the atlas (src/mac/atlas/object.mjs says which units there are).
export const measured = (value, unit) => {
  if (unit === 'memory') return held(value); if (unit === 'bytes') return size(value); if (unit === 'count') return number.format(value);
  if (unit === 'seconds') return value < 60 ? `${Math.round(value)}${NARROW}s` : lasting(value);
  if (unit === 'date') return new Date(value).toLocaleString('en', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  return spoken(value, unit);
};
