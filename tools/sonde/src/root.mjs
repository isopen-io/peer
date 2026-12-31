// THE MACHINE, read as files under one root: "/" for this one, any folder for a test or a copy.
//
// A file that is missing or refused is null: a kernel offers what it can, and no page breaks for the rest.
// Nothing read here is trusted: a USB key chooses the name it shows.

import { lstatSync, readdirSync, readFileSync, readlinkSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

export const clean = (text) => text.replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ').trim();

export const machineAt = (root = '/', kept = null) => {
  const base = realpathSync(root);
  const quietly = (read) => { try { return read(); } catch { return null; } };
  // Where a path really is, as seen from the root; null when it is missing or leads out of the root.
  const real = (path) => quietly(() => { const found = relative(base, realpathSync(join(base, path))); return found === '..' || found.startsWith(`..${sep}`) ? null : found; });
  // A tree someone else made may hold links to this machine's own files: what leads out of it is not there.
  const at = (path) => { if (base !== sep && real(path) === null) throw new Error('it leads out of the root'); return join(base, path); };
  // The same for what is not followed itself, such as a link that is only read.
  const beside = (path) => { at(dirname(path)); return join(base, path); };
  const read = (path) => quietly(() => readFileSync(at(path), 'utf8'));
  const raw = (path) => { if (!kept) return read(path); if (!kept.has(path)) kept.set(path, read(path)); return kept.get(path); };
  const text = (path) => { const t = raw(path); return t === null ? null : clean(t); };
  // What only root reads is never shown, whoever Sonde runs as: the file's mode decides, and two secrets by their name.
  const secret = (path) => /(^|\/)(stable_secret|tcp_fastopen_key)$/.test(path) || !((quietly(() => statSync(at(path)).mode) ?? 0) & 0o004);
  return {
    base, raw, real, text,
    // Who takes or refuses a value here, where Sonde notes what it does, and what changes each time the machine starts.
    who: 'the kernel', journal: 'var/lib/sonde/actions.jsonl', boot: () => text('proc/sys/kernel/random/boot_id'),
    // The same machine for one look at it: each file is read once.
    still: () => machineAt(root, new Map()),
    shown: (path) => (secret(path) ? null : text(path)),
    there: (path) => quietly(() => statSync(at(path))) !== null,
    folder: (path) => quietly(() => lstatSync(beside(path)).isDirectory()) === true,
    // As root, every file seems writable: the mode says what the kernel takes.
    takes: (path) => ((quietly(() => statSync(at(path)).mode) ?? 0) & 0o222) !== 0,
    // Where a link says it leads, there or not.
    points: (path) => quietly(() => readlinkSync(beside(path))),
    lines: (path) => (raw(path) ?? '').split('\n').map((l) => l.trim()).filter(Boolean),
    number: (path) => { const t = text(path); return t !== null && /^-?\d+$/.test(t) ? Number(t) : null; },
    list: (path) => (quietly(() => readdirSync(at(path))) ?? []).sort((a, b) => a.localeCompare(b, 'en', { numeric: !path.startsWith('sys/bus/pci') })),
    linked: (path) => { const to = real(path); return to === null ? null : to.split(sep).at(-1); },
  };
};
