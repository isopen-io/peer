// HOW THINGS ARE SAID: a value and its unit, a time, a change. No page here: the tests read it without a browser.

const NARROW = '\u00a0';
const number = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
// The kernel's way to say that there is no limit.
const ENDLESS = '9223372036854775807';
// The name of a thing, such as wlan0, keeps its own letters.
export const upper = (t) => (t && !/^\S*(\d|[./_]\S)/.test(t) ? t[0].toUpperCase() + t.slice(1) : t ?? '');
export const ended = (t) => (/[.!?]$/.test(t) ? t : `${t}.`);

export const spoken = (v, unit = null) => {
  if (v === true) return 'on'; if (v === false) return 'off'; if (v === null || v === undefined || v === '') return 'several values';
  if (String(v) === ENDLESS) return 'no limit';
  const text = typeof v === 'number' ? number.format(v) : String(v);
  return unit ? `${text}${NARROW}${unit}` : text;
};
export const unitOf = (setting) => (Array.isArray(setting?.values) ? null : setting?.values?.unit ?? null);
export const valueOf = (setting, v = setting.value) => spoken(v, unitOf(setting));
export const rangeOf = ({ values: { min, max, step = 1, unit } }) => {
  const most = max >= Number.MAX_SAFE_INTEGER ? `${number.format(min)} or more` : `${number.format(min)} to ${number.format(max)}`;
  return [`${most}${unit ? `${NARROW}${unit}` : ''}`, step > 1 && `in steps of ${step}`].filter(Boolean).join(', ');
};
// What a person typed → null when it can be asked for, or what is wrong with it.
export const wrongWith = (setting, text) => {
  const { min, max, step = 1 } = setting.values; const n = Number(text);
  if (!/^-?\d{1,16}$/.test(String(text).trim()) || n < min || n > max) return `A whole number, ${rangeOf(setting)}`;
  return (n - min) % step === 0 ? null : `A multiple of ${step}`;
};
// "nvme0n1: read ahead" under the title "nvme0n1" is only "Read ahead".
export const nameIn = (group, name) => (group && name.startsWith(`${group}: `) ? upper(name.slice(group.length + 2)) : name);

// Which control a setting calls for.
export const controlOf = (s) => {
  if (s.kind === 'toggle') return 'switch';
  if (s.kind === 'choice') return s.values.length <= 4 && s.values.join('').length <= 34 ? 'segments' : 'list';
  if (s.kind !== 'number') return 'text';
  const { min, max, step = 1 } = s.values; if (max - min <= 6 && step === 1) return 'segments';
  // A slider where more and less mean something: never for a sum of marks such as SysRq's.
  return s.values.unit === '%' || s.id.startsWith('power.backlight.') || (max - min >= 20 && max <= 2000 && max % 10 === 0) ? 'slider' : 'field';
};
export const choicesOf = (s) => (Array.isArray(s.values) ? s.values : Array.from({ length: s.values.max - s.values.min + 1 }, (_, i) => s.values.min + i));

export const size = (bytes) => { const units = ['B', 'kB', 'MB', 'GB', 'TB']; let n = bytes ?? 0; let i = 0; while (n >= 1000 && i < 4) { n /= 1000; i += 1; } return `${n >= 100 || i === 0 ? n.toFixed(0) : n.toFixed(1)}${NARROW}${units[i]}`; };
export const memory = (bytes) => `${(bytes / 1024 ** 3).toFixed(1)}${NARROW}GiB`;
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

const dayOf = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
export const dayName = (iso, now = new Date()) => {
  const d = new Date(iso); const before = new Date(now); before.setDate(before.getDate() - 1);
  return dayOf(d) === dayOf(now) ? 'Today' : dayOf(d) === dayOf(before) ? 'Yesterday' : d.toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
};
export const clock = (iso) => new Date(iso).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', hour12: false });

// The words of the system this state is of: the server gives them, and a test that has none speaks of Linux.
const LINUX = { system: 'Linux', buses: { pci: 'PCI', usb: 'USB', virtio: 'Virtual', platform: 'Parts of the board' }, short: { platform: 'Board' }, manager: 'systemd', taker: 'the kernel', parameters: 'All that /proc/sys says', modules: 'What is loaded in the kernel, and how each was set', root: ['Only root may write this: start it with ', 'sudo sonde serve'], driverless: 'No driver needed', failed: 'journalctl -u {unit}', starts: {}, binds: true };
export const tongue = (state) => state?.system ?? LINUX;
export const busName = (state, bus) => { const t = tongue(state); return t.short?.[bus] ?? t.buses[bus] ?? bus; };
export const DOES = { start: 'Start', stop: 'Stop', restart: 'Restart', enable: 'Start with the machine', disable: 'No longer start with the machine' };
export const runsWord = { active: ['Running', 'good'], inactive: ['Stopped', 'calm'], failed: ['Failed', 'bad'], activating: ['Starting', 'warn'], deactivating: ['Stopping', 'warn'], reloading: ['Reloading', 'warn'] };
export const startsWord = (starts, own = {}) => ({ enabled: 'Starts with the machine', disabled: 'Does not start with the machine', static: 'Started by others when needed', masked: 'Never runs: someone chose so', ...own }[starts] ?? `Start: ${starts}`);

// As src/run.mjs runs it.
export const commandOf = (does, unit) => ['systemctl', '--no-pager', '--no-ask-password', does, '--', unit];
// One action of the journal, in a few words: what it touched, and what it did there.
export const actionOf = (a, { settings = {}, devices = [], services = [] } = {}) => {
  if (a.verb === 'set') { const s = settings[a.setting]; return { name: a.about ?? s?.name ?? a.setting, from: valueOf(s ?? {}, a.was), to: valueOf(s ?? {}, a.now), where: s?.source ?? a.setting, row: a.setting }; }
  if (a.verb === 'service') { const u = services.find((x) => x.unit === a.unit); return { name: u?.description || a.unit, does: DOES[a.do] ?? a.do, where: commandOf(a.do, a.unit).join(' '), row: `service.${a.unit}` }; }
  const d = devices.find((x) => x.bus === a.bus && x.id === a.device);
  return { name: d?.name ?? a.device, does: a.verb === 'bind' ? `Given to the driver ${a.driver}` : `Taken from the driver ${a.driver}`, where: `/sys/bus/${a.bus}/drivers/${a.driver}/${a.verb}`, row: `device.${a.bus}.${a.device}` };
};
export const byWhom = (a) => ({ page: 'from the page', terminal: 'from the terminal', clock: 'by Sonde: nobody answered “Keep it?”' }[a.by] ?? null);
export const canUndo = (a) => a.state !== 'failed' && !a.undone && !a.undoes && a.undoable !== false;
