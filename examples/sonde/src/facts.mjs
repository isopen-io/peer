// THE WORDS OF A DOMAIN: a fact, a group of them, and how a setting is told.
//
// A setting, as a domain gives it: { id, name, help, kind, values, files, … } and, when it needs them:
//   on, off     the two texts of a toggle ("1" and "0")
//   listed      the kernel shows every choice and puts the current one between brackets
//   also        a text out of the range that the kernel itself gives ("no limit")
//   stuck       why nobody can change it now
//   moved       why a change noted under another path cannot be taken back here
//   check       (value) => why this value is refused, or null
//   leans       what leans on it: `confirm` must then be repeated to go on
//   lowers      (value, now) => whether this value protects less than the one now: it then asks for the setting's name,
//               and is never kept; `loses` says what is lost
//   risk, holds as in the plan
//   keep        { sysctl: key } | { tmpfiles: files, udev } | { never: why }
//   setBy       the services that set it themselves when they run

import { plainPath } from './keep.mjs';

export { lasting, memory, size, spoken } from './print.mjs';

export const fact = (id, name, value, more = {}) => (value === null || value === undefined || value === '' ? null : { id, name, value, unit: null, kind: 'text', max: null, state: null, detail: null, ...more });
export const group = (id, name, facts = [], settings = []) => ({ id, name, facts: facts.filter(Boolean), settings: settings.filter(Boolean) });
export const look = (text, setting = null) => ({ text, setting });

export const words = (text) => (text ?? '').split(/\s+/).filter(Boolean);
export const choices = (text) => words(text?.replace(/[[\]]/g, ''));
// The name of a device that goes in a setting's name and in a path.
export const plain = (name) => /^[A-Za-z0-9_.:-]{1,64}$/.test(name) && !/^\.+$/.test(name);

// Where a device hangs in the machine, to read and write it there: the number the kernel gave it (eth0, sda, rfkill1) may be
// another one's after a restart, and an undo only goes back to the very files that were noted. The first of these names
// that can be written down: its real place, `others`, then the name it was given.
export const placeOf = (m, named, ...others) => [m.real(named), ...others].find((p) => p && plainPath(p) && m.there(p)) ?? named;

const picked = (text) => text.match(/\[([^\]]+)\]/)?.[1] ?? null;
export const textsOf = (m, def) => def.files.map((f) => { const t = m.shown(f); return t === null ? null : def.listed ? picked(t) : t; });
const fromText = (def, text) => {
  if (text === null) return null;
  if (def.kind === 'toggle') return text === (def.on ?? '1') ? true : text === (def.off ?? '0') ? false : null;
  if (def.kind === 'number') return /^-?\d+$/.test(text) ? (Number.isSafeInteger(Number(text)) ? Number(text) : text) : null;
  return text;
};
// Several files, one setting: when they do not agree it has no one value.
export const valueOf = (def, texts) => (texts.length > 0 && texts.every((t) => t === texts[0]) ? fromText(def, texts[0]) : null);

const ON = ['on', 'true', '1']; const OFF = ['off', 'false', '0'];
// What a person or a page gave → { text, value } or { why }.
export const readValue = (def, given) => {
  const said = typeof given === 'string' ? given : typeof given === 'number' || typeof given === 'boolean' ? String(given) : null;
  if (said === null || said.length > 64) return { why: `${def.name} takes one value` };
  if (def.kind === 'toggle') {
    if (!ON.includes(said) && !OFF.includes(said)) return { why: `${JSON.stringify(said)} is neither on nor off` };
    const value = ON.includes(said); return { text: value ? def.on ?? '1' : def.off ?? '0', value };
  }
  if (def.kind === 'number') {
    if (def.also?.includes(said)) return { text: said, value: fromText(def, said) };
    const { min, max, step = 1 } = def.values; const n = Number(said);
    if (!/^-?\d{1,16}$/.test(said) || n < min || n > max) return { why: `${JSON.stringify(said)} is not a whole number from ${min} to ${max}` };
    return (n - min) % step === 0 ? { text: String(n), value: n } : { why: `${n} is not a multiple of ${step}` };
  }
  return def.kind === 'choice' && def.values.includes(said) ? { text: said, value: said } : { why: `${JSON.stringify(said)} is not one of ${def.values?.join(', ') ?? 'its values'}` };
};
// What was there comes back exactly as it was noted, even where Sonde itself would not go; only its form is judged.
export const backText = (def, text) => (typeof text === 'string' && (def.kind === 'number' ? /^-?\d{1,20}$/ : /^[\w.:+-]{1,64}$/).test(text) ? { text, value: fromText(def, text) } : { why: `what was there, ${JSON.stringify(text ?? null).slice(0, 80)}, is not something Sonde can write back` });
