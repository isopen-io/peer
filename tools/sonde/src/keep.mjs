// KEEPING A VALUE AFTER RESTART: one line in a file Sonde owns, read by the system when it starts.
//
// A line only ever holds a key a domain wrote and a value of a strict form, so nothing a person or a device chose can
// add another one. The file is Sonde's by its first line; any other is left alone.

import { randomBytes } from 'node:crypto';
import { closeSync, constants, fsyncSync, lstatSync, openSync, renameSync, rmSync, writeSync } from 'node:fs';
import { join } from 'node:path';

export const FILES = { sysctl: 'etc/sysctl.d/90-sonde.conf', tmpfiles: 'etc/tmpfiles.d/90-sonde.conf' };
const FIRST = '# Written by Sonde (sonde set --keep). Undo there rather than here: another first line makes Sonde leave this file alone.';
const OURS = /^# Written by Sonde\b/;
const VALUE = /^[A-Za-z0-9_.:+-]{1,64}$/; const PART = /^[A-Za-z0-9_.:-]+$/;
const FOLDERS = ['etc', 'run', 'usr/local/lib', 'usr/lib', 'lib'];

export const plainPath = (path) => path.split('/').every((p) => PART.test(p) && p !== '.' && p !== '..');
// { sysctl: key } or { tmpfiles: [files] } → the keys of its lines.
const keysOf = (how) => (how.sysctl ? [how.sysctl] : how.tmpfiles.map((f) => `/${f}`));
const kindOf = (how) => (how.sysctl ? 'sysctl' : 'tmpfiles');
const lineOf = (kind, key, value) => (kind === 'sysctl' ? `${key} = ${value}` : `w ${key} - - - - ${value}`);
const readLine = (kind, line) => { const f = kind === 'sysctl' ? line.match(/^(\S+) = (\S+)$/) : line.match(/^w (\S+) - - - - (\S+)$/); return f ? [f[1], f[2]] : null; };

// A unit that runs leaves a mark systemd makes itself, so a copy of a machine tells it too.
export const running = (m, unit) => m.list('run/systemd/units').includes(`invocation:${unit}`) || m.list('sys/fs/cgroup/system.slice').includes(unit);

const stateOf = (m, kind) => {
  const path = FILES[kind]; const folder = path.split('/').slice(0, -1).join('/');
  if (!m.there(folder)) return { why: `/${folder} is not there: this system does not read values from it when it starts` };
  if (m.real(folder) !== folder) return { why: `/${folder} leads elsewhere` };
  let is; try { is = lstatSync(join(m.base, path)); } catch (e) { return e.code === 'ENOENT' ? { path, lines: [] } : { why: `/${path} cannot be read` }; }
  if (is.isSymbolicLink()) return { why: `/${path} is a link: Sonde writes through none` };
  const text = is.isFile() ? m.raw(path) : null;
  if (text === null || !OURS.test(text)) return { why: `/${path} is not Sonde's: its first line does not say so` };
  return { path, lines: text.split('\n').slice(1).filter(Boolean) };
};

// What Sonde keeps for these keys now: one value for each, or null.
export const keptFor = (m, how) => { const s = stateOf(m, kindOf(how)); if (s.why) return null; const have = new Map(s.lines.map((l) => readLine(kindOf(how), l)).filter(Boolean)); const values = keysOf(how).map((k) => have.get(k)); return values.every((v) => v !== undefined) ? values : null; };

// The lines that say these values, as a person reads them.
export const linesOf = (how, texts) => keysOf(how).map((k, i) => lineOf(kindOf(how), k, texts[i]));

const like = (pattern, key) => new RegExp(`^${pattern.replace(/[.+^${}()|\\[\]]/g, '\\$&').replaceAll('*', '.*').replaceAll('?', '.')}$`).test(key);
// The other files of the system that have the last word on these keys. Files are read by name, whatever their folder, and
// one in /etc stands for its namesakes. For sysctl the last one wins; for tmpfiles the first one, or both are played:
// there, any other one is a doubt, and a doubt is not "kept".
export const others = (m, how) => {
  const kind = kindOf(how); const keys = keysOf(how); const mine = FILES[kind].split('/').at(-1); const seen = new Map();
  for (const f of FOLDERS) for (const name of m.list(`${f}/${kind}.d`)) if (name.endsWith('.conf') && !seen.has(name)) seen.set(name, `${f}/${kind}.d/${name}`);
  const sets = (path) => m.lines(path).some((l) => {
    if (/^[#;]/.test(l)) return false;
    if (kind === 'sysctl') { const k = l.match(/^-?([^=\s]+)\s*=/)?.[1]; return Boolean(k) && keys.some((x) => like(k.replaceAll('/', '.'), x)); }
    const [type, path2] = l.split(/\s+/); return /^w/.test(type) && Boolean(path2) && keys.some((x) => like(path2, x) || (m.real(path2.slice(1)) ?? path2) === m.real(x.slice(1)));
  });
  const files = [...seen].filter(([name]) => (kind === 'sysctl' ? name > mine : name !== mine)).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, path]) => path);
  // Read last by some systems, through a link by others.
  if (kind === 'sysctl') files.push('etc/sysctl.conf');
  const rules = how.udev ? FOLDERS.flatMap((f) => m.list(`${f}/udev/rules.d`).map((n) => `${f}/udev/rules.d/${n}`)).filter((f) => f.endsWith('.rules') && m.lines(f).some((l) => !l.startsWith('#') && l.includes(how.udev))) : [];
  return [...new Set([...files.filter(sets), ...rules].map((f) => `/${f}`))];
};

// Whether these values can be kept, and what would be written: { file, lines, others } or { why }.
export const planKeep = (m, how, texts, setBy = []) => {
  if (how.never) return { why: how.never };
  const keys = keysOf(how); const kind = kindOf(how);
  const by = setBy.find((unit) => running(m, unit));
  if (by) return { why: `${by} runs and sets it itself: choose the value there` };
  if (!texts.every((t) => VALUE.test(t))) return { why: 'this value has not the form of one that can be kept' };
  if (!(kind === 'sysctl' ? PART.test(keys[0]) : how.tmpfiles.every(plainPath))) return { why: 'its name has not the form of one that can be kept' };
  const s = stateOf(m, kind); if (s.why) return { why: s.why };
  return { file: `/${s.path}`, lines: keys.map((k, i) => lineOf(kind, k, texts[i])), others: others(m, how) };
};

// Puts one value for each key, or takes the lines away with null. Throws when it cannot.
export const writeKept = (m, how, texts) => {
  const kind = kindOf(how); const keys = keysOf(how); const s = stateOf(m, kind); if (s.why) throw new Error(s.why);
  if (texts && !texts.every((t) => VALUE.test(t))) throw new Error('this value has not the form of one that can be kept');
  const rest = s.lines.filter((l) => !keys.includes(readLine(kind, l)?.[0])); const lines = [...rest, ...(texts ? keys.map((k, i) => lineOf(kind, k, texts[i])) : [])];
  const file = join(m.base, s.path);
  if (lines.length === 0) { rmSync(file, { force: true }); return; }
  // Its name does not end in .conf: a system that starts at this very moment does not read half a file.
  const beside = `${file}.${randomBytes(6).toString('hex')}`;
  try {
    const f = openSync(beside, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o644);
    try { writeSync(f, `${[FIRST, ...lines].join('\n')}\n`); fsyncSync(f); } finally { closeSync(f); }
    renameSync(beside, file);
  } catch (e) { rmSync(beside, { force: true }); throw e; }
};
